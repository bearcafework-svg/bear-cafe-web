import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { discordFetch } from "../_shared/discord-fetch.ts";
import { ensureUserPoints } from "../_shared/ensure-user-points.ts";
import { getCheckinToday } from "../_shared/checkin-date.ts";
import { grantBigReward } from "../_shared/checkin-big-reward.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

// Maps reward_type to the user_points column name
const POINT_COLUMN: Record<string, string> = {
  points: "points",
  ticket_point: "ticket_point",
  ticket_piece_point: "ticket_piece_point",
};

Deno.serve(async (req): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { discord_id, day_number } = await req.json();
    if (!discord_id || day_number == null) {
      return json({ ok: false, error: "missing_params" }, 400);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ ok: false, error: "missing_auth" }, 401);

    const sb = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await sb.auth.getUser(token);
    if (authError || !user) return json({ ok: false, error: "invalid_token" }, 401);

    const userDiscordId = user.user_metadata?.discord_id || user.user_metadata?.provider_id;
    if (userDiscordId !== discord_id) return json({ ok: false, error: "forbidden" }, 403);

    if (day_number < 1 || day_number > 28) {
      return json({ ok: false, error: "invalid_day" }, 400);
    }

    const { year, month, day: todayDay } = getCheckinToday();

    if (day_number !== todayDay) {
      return json({ ok: false, error: "day_mismatch" }, 400);
    }

    await ensureUserPoints(sb, discord_id);

    // Load daily reward first so we don't claim a slot if reward is missing
    const { data: reward } = await sb
      .from("checkin_daily_rewards")
      .select("*")
      .eq("year", year)
      .eq("month", month)
      .eq("day_number", day_number)
      .eq("is_active", true)
      .maybeSingle();

    if (!reward) {
      return json({ ok: false, error: "reward_not_configured" }, 404);
    }

    // Atomically lock checkin_cycles & claim day_number BEFORE granting reward
    // (prevents concurrent double-checkin TOCTOU race condition)
    const { data: slotRes, error: slotErr } = await sb.rpc("claim_checkin_day_slot", {
      _discord_id: discord_id,
      _year: year,
      _month: month,
      _day_number: day_number,
      _is_makeup: false,
      _makeup_max: 5,
    });

    if (slotErr) throw new Error(slotErr.message);
    if (!slotRes?.ok) {
      return json({ ok: false, error: slotRes?.error ?? "already_checked_in" }, 409);
    }

    const cycleId: string = slotRes.cycle_id;
    const updatedCompleted: number[] = slotRes.completed_days ?? [];
    const makeupDays: number[] = slotRes.makeup_days ?? [];
    const bigRewardAlreadyClaimed: boolean = Boolean(slotRes.big_reward_claimed);

    // Grant reward
    const rewardSnapshot: Record<string, unknown> = { reward_type: reward.reward_type };

    if (reward.reward_type in POINT_COLUMN) {
      const col = POINT_COLUMN[reward.reward_type];
      const amount = reward.reward_amount ?? 0;
      rewardSnapshot.reward_amount = amount;

      const { data: up } = await sb
        .from("user_points")
        .select("points, max_cap, ticket_point, ticket_piece_point")
        .eq("discord_id", discord_id)
        .maybeSingle();

      const current = (up as unknown as Record<string, number>)?.[col] ?? 0;
      let nextPoints = current + amount;

      if (col === "points") {
        const maxCap = (up as unknown as Record<string, number>)?.max_cap && (up as unknown as Record<string, number>).max_cap > 0
          ? (up as unknown as Record<string, number>).max_cap
          : 750;
        if (nextPoints > maxCap) nextPoints = maxCap;
      }

      await sb
        .from("user_points")
        .update({ [col]: nextPoints })
        .eq("discord_id", discord_id);
    } else if (reward.reward_type === "role" && reward.role_id) {
      rewardSnapshot.role_id = reward.role_id;

      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const grantRes = await discordFetch(
        `${supabaseUrl}/functions/v1/grant-discord-role`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${serviceKey}` },
          body: JSON.stringify({ discordUserId: discord_id, discordRoleId: reward.role_id }),
        },
      );
      if (!grantRes.ok) {
        const errBody = await grantRes.json().catch(() => ({}));
        rewardSnapshot.role_grant_error = (errBody as Record<string, string>).error ?? "unknown";
      }
    }

    // Write audit log
    await sb.from("checkin_logs").insert({
      discord_id,
      year,
      month,
      day_number,
      action: "daily",
      reward_type: reward.reward_type,
      reward_value: rewardSnapshot,
    });

    // Check big reward: all 28 days filled
    const allDays = new Set([...updatedCompleted, ...makeupDays]);
    let bigRewardGranted = false;

    if (allDays.size === 28 && !bigRewardAlreadyClaimed) {
      bigRewardGranted = await grantBigReward(sb, discord_id, authHeader, cycleId, year, month);
    }

    return json({
      ok: true,
      reward: rewardSnapshot,
      cycle: {
        year,
        month,
        completed_days: updatedCompleted,
        makeup_days: makeupDays,
        big_reward_claimed: bigRewardGranted ? true : bigRewardAlreadyClaimed,
      },
      big_reward_granted: bigRewardGranted,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "internal_error";
    return json({ ok: false, error: message }, 500);
  }
});
