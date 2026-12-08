import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { checkRateLimit, getClientIp } from "../_shared/rate-limit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ALLOWED_TRAIT_REGEX = /^[a-z0-9_-]{1,64}$/i;

function extractInviteCode(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 256) return null;
  const patterns = [
    /^https?:\/\/(?:www\.)?discord\.gg\/([a-zA-Z0-9-]{2,64})(?:[/?#].*)?$/i,
    /^https?:\/\/(?:www\.)?discord\.com\/invite\/([a-zA-Z0-9-]{2,64})(?:[/?#].*)?$/i,
    /^https?:\/\/(?:www\.)?discordapp\.com\/invite\/([a-zA-Z0-9-]{2,64})(?:[/?#].*)?$/i,
    /^discord\.gg\/([a-zA-Z0-9-]{2,64})$/i,
  ];
  for (const p of patterns) {
    const m = trimmed.match(p);
    if (m) return m[1];
  }
  if (/^[a-zA-Z0-9-]{2,64}$/.test(trimmed)) return trimmed;
  return null;
}

function buildIconUrl(guildId: string, iconHash: string | null): string | null {
  if (!iconHash) return null;
  const ext = iconHash.startsWith("a_") ? "gif" : "png";
  return `https://cdn.discordapp.com/icons/${guildId}/${iconHash}.${ext}?size=256`;
}

function buildBannerUrl(guildId: string, bannerHash: string | null): string | null {
  if (!bannerHash) return null;
  const ext = bannerHash.startsWith("a_") ? "gif" : "png";
  return `https://cdn.discordapp.com/banners/${guildId}/${bannerHash}.${ext}?size=512`;
}

function buildSplashUrl(guildId: string, splashHash: string | null): string | null {
  if (!splashHash) return null;
  return `https://cdn.discordapp.com/splashes/${guildId}/${splashHash}.png?size=512`;
}

Deno.serve(async (req): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const botToken = Deno.env.get("DISCORD_BOT_TOKEN") ?? "";

    if (!supabaseUrl || !supabaseServiceKey) {
      return new Response(
        JSON.stringify({ error: "Missing Supabase env vars" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Verify JWT (required)
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!token) {
      return new Response(
        JSON.stringify({ error: "กรุณาเข้าสู่ระบบก่อนส่งข้อมูลเซิร์ฟเวอร์" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: { user }, error: authError } = await adminClient.auth.getUser(token);
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "เซสชันไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userId = user.id;
    const { data: profile } = await adminClient
      .from("profiles")
      .select("discord_id")
      .eq("id", userId)
      .maybeSingle();
    const userDiscordId: string | null = profile?.discord_id ?? null;

    if (!userDiscordId) {
      return new Response(
        JSON.stringify({ error: "ไม่พบบัญชี Discord ที่เชื่อมโยงกับผู้ใช้" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Rate limit per authenticated user + IP
    const rateCheck = checkRateLimit(`resolve-invite:${userId}:${getClientIp(req)}`, 10, 60_000);
    if (!rateCheck.allowed) {
      return new Response(
        JSON.stringify({ error: "ส่งคำขอบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง" }),
        {
          status: 429,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
            "Retry-After": String(rateCheck.retryAfterSeconds ?? 60),
          },
        }
      );
    }

    // Parse & strictly validate body
    let invite_url: string;
    let category_id: string;
    let server_type: string = "community";
    let traits: string[] = [];
    let server_profile: Record<string, string> = {};
    try {
      const body = await req.json();
      invite_url = typeof body?.invite_url === "string" ? body.invite_url.trim() : "";
      category_id = typeof body?.category_id === "string" ? body.category_id.trim() : "";
      server_type = body?.server_type === "shop" ? "shop" : "community";
      traits = Array.isArray(body?.traits)
        ? body.traits
            .filter((t: unknown): t is string => typeof t === "string" && ALLOWED_TRAIT_REGEX.test(t.trim()))
            .map((t: string) => t.trim())
            .slice(0, 7)
        : [];
      if (body?.server_profile && typeof body.server_profile === "object" && !Array.isArray(body.server_profile)) {
        const rawProfile = body.server_profile as Record<string, unknown>;
        if (typeof rawProfile.primary_goal === "string" && rawProfile.primary_goal.trim().length > 0 && rawProfile.primary_goal.trim().length <= 64) {
          server_profile.primary_goal = rawProfile.primary_goal.trim();
        }
        if (typeof rawProfile.atmosphere === "string" && rawProfile.atmosphere.trim().length > 0 && rawProfile.atmosphere.trim().length <= 64) {
          server_profile.atmosphere = rawProfile.atmosphere.trim();
        }
      }
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid JSON body" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!invite_url || !category_id) {
      return new Response(
        JSON.stringify({ error: "invite_url and category_id are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const inviteCode = extractInviteCode(invite_url);
    if (!inviteCode) {
      return new Response(
        JSON.stringify({ error: "ลิงก์เชิญไม่ถูกต้อง" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Step 1: Resolve invite (public, no bot token needed) ──────────────────
    const discordRes = await fetch(
      `https://discord.com/api/v10/invites/${inviteCode}?with_counts=true&with_expiration=true`
    );

    if (!discordRes.ok) {
      const errText = await discordRes.text();
      console.error("Discord invite API error:", discordRes.status, errText);
      return new Response(
        JSON.stringify({ error: "ไม่สามารถดึงข้อมูลจาก Discord ได้ ลิงก์อาจหมดอายุหรือไม่ถูกต้อง" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const inviteData = await discordRes.json();
    const guild = inviteData.guild;

    if (!guild) {
      return new Response(
        JSON.stringify({ error: "ไม่พบเซิร์ฟเวอร์ในลิงก์เชิญนี้" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const guildId: string = guild.id;

    // ── Step 2: Verify ownership via Bot API ──────────────────────────────────
    // Bot API /guilds/{id} returns owner_id — this is the authoritative check
    if (botToken && userDiscordId) {
      const guildRes = await fetch(
        `https://discord.com/api/v10/guilds/${guildId}`,
        { headers: { Authorization: `Bot ${botToken}` } }
      );

      if (guildRes.ok) {
        const guildData = await guildRes.json();
        const guildOwnerId: string = guildData.owner_id ?? "";

        console.log(`Owner check: guild=${guildId}, owner=${guildOwnerId}, user=${userDiscordId}`);

        if (guildOwnerId && guildOwnerId !== userDiscordId) {
          return new Response(
            JSON.stringify({
              error: "คุณไม่ใช่เจ้าของเซิร์ฟเวอร์นี้ เฉพาะ Owner เท่านั้นที่สามารถเพิ่มเซิร์ฟเวอร์ได้",
            }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        // ✅ Owner confirmed — proceed
      } else if (guildRes.status === 403 || guildRes.status === 404) {
        // Bot not in guild — skip owner check, allow submission for manual review
        console.warn(`Bot cannot access guild ${guildId} (${guildRes.status}), skipping owner check`);
      } else {
        console.warn(`Guild API returned ${guildRes.status} for guild ${guildId}`);
      }
    } else {
      // No bot token or no discord_id — skip owner check
      console.warn(`Skipping owner check: botToken=${!!botToken}, userDiscordId=${userDiscordId}`);
    }

    // ── Step 3: Check duplicate ───────────────────────────────────────────────
    const { data: existing } = await adminClient
      .from("discord_servers")
      .select("id, status, owner_id")
      .eq("discord_id", guildId)
      .maybeSingle();

    if (existing) {
      if (existing.status === "rejected") {
        // หากเซิร์ฟเวอร์เดิมเคยถูกปฏิเสธ ให้อนุญาตอัปเดตและเปลี่ยนสถานะกลับเป็น pending เพื่อส่งตรวจสอบใหม่
        const { error: updateError } = await adminClient
          .from("discord_servers")
          .update({
            name: guild.name,
            description: guild.description ?? null,
            member_count: inviteData.approximate_member_count ?? null,
            icon_url: buildIconUrl(guildId, guild.icon ?? null),
            banner_url:
              buildBannerUrl(guildId, guild.banner ?? null) ||
              buildSplashUrl(guildId, guild.splash ?? null),
            invite_url: `https://discord.gg/${inviteCode}`,
            owner_id: userDiscordId || existing.owner_id,
            category_id,
            server_type,
            traits,
            server_profile,
            status: "pending",
            qc_comment: null,
          })
          .eq("id", existing.id);

        if (updateError) {
          console.error("Update resubmit error:", updateError.message);
          return new Response(
            JSON.stringify({ error: "ไม่สามารถส่งข้อมูลเพื่อขอตรวจสอบใหม่ได้" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        return new Response(
          JSON.stringify({ success: true, id: existing.id, server: { name: guild.name }, resubmitted: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          error: existing.status === "pending"
            ? "เซิร์ฟเวอร์นี้กำลังอยู่ระหว่างรอทีมงานตรวจสอบ"
            : "เซิร์ฟเวอร์นี้ถูกเพิ่มในระบบแล้ว"
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Step 4: Insert ────────────────────────────────────────────────────────
    const { data: newServer, error: insertError } = await adminClient
      .from("discord_servers")
      .insert({
        discord_id: guildId,
        name: guild.name,
        description: guild.description ?? null,
        member_count: inviteData.approximate_member_count ?? null,
        icon_url: buildIconUrl(guildId, guild.icon ?? null),
        banner_url:
          buildBannerUrl(guildId, guild.banner ?? null) ||
          buildSplashUrl(guildId, guild.splash ?? null),
        invite_url: `https://discord.gg/${inviteCode}`,
        owner_id: userDiscordId,
        category_id,
        server_type,
        traits,
        server_profile,
        status: "pending",
      })
      .select("id, name")
      .single();

    if (insertError) {
      console.error("Insert error:", insertError.message, insertError.details);
      return new Response(
        JSON.stringify({ error: "บันทึกข้อมูลไม่สำเร็จ" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, id: newServer.id, server: { name: guild.name } }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err) {
    console.error("resolve-discord-invite unhandled error:", err);
    return new Response(
      JSON.stringify({ error: "Internal error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
