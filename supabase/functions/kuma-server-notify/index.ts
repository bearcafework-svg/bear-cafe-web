import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";
import { checkRateLimit, getClientIp } from "../_shared/rate-limit.ts";
import { discordFetch } from "../_shared/discord-fetch.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

const DISCORD_API = "https://discord.com/api/v10";
const SNOWFLAKE_RE = /^\d{17,20}$/;
const FLAG_V2 = 32768;

function json(body: Record<string, unknown>, status = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, ...extraHeaders } });
}

interface DiscordChannelRaw {
  id: string;
  name: string;
  type: number;
  guild_id?: string;
  position?: number;
  parent_id?: string | null;
}

async function verifyChannelBelongsToGuild(
  channelId: string,
  expectedGuildId: string,
  discordHeaders: Record<string, string>
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const res = await discordFetch(`${DISCORD_API}/channels/${channelId}`, {
    headers: discordHeaders,
  });

  if (res.status === 403 || res.status === 404) {
    return {
      ok: false,
      error: "ไม่พบห้องนี้ หรือบอทคุมะไม่มีสิทธิ์เข้าถึงห้องดังกล่าว",
      status: 403,
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      error: `ไม่สามารถตรวจสอบห้องได้ (Discord HTTP ${res.status})`,
      status: 502,
    };
  }

  const ch = (await res.json().catch(() => null)) as DiscordChannelRaw | null;
  if (!ch || ch.guild_id !== expectedGuildId) {
    return {
      ok: false,
      error: "ห้องที่เลือกไม่ได้อยู่ในเซิร์ฟเวอร์นี้",
      status: 403,
    };
  }
  if (ch.type !== 0 && ch.type !== 5) {
    return {
      ok: false,
      error: "รองรับเฉพาะห้องข้อความ (Text) หรือห้องประกาศ (Announcement) เท่านั้น",
      status: 400,
    };
  }
  return { ok: true };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return json({ ok: false, error: "กรุณาเข้าสู่ระบบก่อนตั้งค่าแจ้งเตือน" }, 401);
    }

    const sb = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const {
      data: { user },
      error: authError,
    } = await sb.auth.getUser(token);
    if (authError || !user) {
      return json({ ok: false, error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" }, 401);
    }

    const { data: profile, error: profileErr } = await sb
      .from("profiles")
      .select("discord_id, role")
      .eq("id", user.id)
      .maybeSingle();

    const userDiscordId =
      profile?.discord_id ??
      (typeof user.user_metadata?.provider_id === "string" ? user.user_metadata.provider_id : null) ??
      null;

    const { data: ownerRole } = await sb
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "owner")
      .maybeSingle();

    const isSiteOwner = Boolean(ownerRole || profile?.role === "owner");
    if (profileErr || !userDiscordId) {
      return json({ ok: false, error: "ไม่พบข้อมูลบัญชี Discord ของคุณ" }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "inspect").trim();
    const serverId = String(body?.server_id ?? "").trim();

    // Rate limit per user + IP (stricter on test sends to avoid Discord 429)
    const clientIp = getClientIp(req);
    const limitMax = action === "test" ? 6 : 25;
    const rateCheck = checkRateLimit(`kuma-notify:${action}:${user.id}:${clientIp}`, limitMax, 60_000);
    if (!rateCheck.allowed) {
      return json(
        { ok: false, error: "ทำรายการถี่เกินไป กรุณารอสักครู่แล้วลองใหม่ครับ" },
        429,
        { "Retry-After": String(rateCheck.retryAfterSeconds ?? 30) }
      );
    }

    if (!serverId) {
      return json({ ok: false, error: "กรุณาระบุ server_id" }, 400);
    }

    const { data: server, error: serverErr } = await sb
      .from("discord_servers")
      .select(
        "id, name, discord_id, owner_id, status, has_akari_bot, notify_join_channel_id, notify_review_channel_id, notify_join_guest_clicks"
      )
      .eq("id", serverId)
      .maybeSingle();

    if (serverErr || !server) {
      return json({ ok: false, error: "ไม่พบข้อมูลเซิร์ฟเวอร์นี้" }, 404);
    }

    if (server.owner_id !== userDiscordId && !isSiteOwner) {
      return json({ ok: false, error: "คุณไม่ใช่เจ้าของเซิร์ฟเวอร์นี้" }, 403);
    }

    if (server.status !== "approved") {
      return json(
        { ok: false, error: "เซิร์ฟเวอร์ต้องได้รับการอนุมัติก่อนจึงจะตั้งค่าแจ้งเตือนได้" },
        400
      );
    }

    if (!server.discord_id || !SNOWFLAKE_RE.test(server.discord_id)) {
      return json(
        { ok: false, error: "ไม่พบรหัส Discord Guild ID ของเซิร์ฟเวอร์นี้ กรุณารีโหลดข้อมูลเซิร์ฟเวอร์ก่อน" },
        400
      );
    }

    const kumaToken = (Deno.env.get("KUMA_BOT_TOKEN") ?? "").trim();
    if (!kumaToken) {
      return json(
        {
          ok: false,
          error: "ระบบยังไม่ได้ตั้งค่า KUMA_BOT_TOKEN บน Supabase Edge Function Secrets",
        },
        503
      );
    }

    const discordHeaders = {
      Authorization: `Bot ${kumaToken}`,
      "Content-Type": "application/json",
    };

    // ─── ACTION: INSPECT (Single Discord call checks live bot presence + fetches channels) ───
    if (action === "inspect") {
      const channelsRes = await discordFetch(`${DISCORD_API}/guilds/${server.discord_id}/channels`, {
        headers: discordHeaders,
      });

      if (channelsRes.status === 403 || channelsRes.status === 404) {
        if (server.has_akari_bot !== false) {
          await sb
            .from("discord_servers")
            .update({ has_akari_bot: false })
            .eq("id", server.id);
        }
        return json({
          ok: true,
          bot_in_guild: false,
          channels: [],
          settings: {
            notify_join_channel_id: server.notify_join_channel_id ?? null,
            notify_review_channel_id: server.notify_review_channel_id ?? null,
            notify_join_guest_clicks: Boolean(server.notify_join_guest_clicks),
          },
        });
      }

      if (channelsRes.status === 429) {
        return json(
          { ok: false, error: "Discord กำลังจำกัดคำขอชั่วคราว กรุณารอสักครู่แล้วกดรีเฟรชอีกครั้ง" },
          429
        );
      }

      if (!channelsRes.ok) {
        return json(
          { ok: false, error: `ไม่สามารถดึงรายชื่อห้องได้ (Discord HTTP ${channelsRes.status})` },
          502
        );
      }

      if (server.has_akari_bot !== true) {
        await sb
          .from("discord_servers")
          .update({ has_akari_bot: true })
          .eq("id", server.id);
      }

      const rawChannels = (await channelsRes.json().catch(() => [])) as DiscordChannelRaw[];
      const categories = new Map<string, { name: string; position: number }>();
      for (const ch of rawChannels) {
        if (ch.type === 4) {
          categories.set(ch.id, { name: ch.name, position: ch.position ?? 0 });
        }
      }

      const textChannels = rawChannels
        .filter((ch) => ch.type === 0 || ch.type === 5) // GuildText | GuildAnnouncement
        .map((ch) => {
          const cat = ch.parent_id ? categories.get(ch.parent_id) : null;
          return {
            id: ch.id,
            name: ch.name,
            type: ch.type === 5 ? "announcement" : "text",
            category: cat?.name ?? null,
            category_position: cat ? cat.position : -1,
            position: ch.position ?? 0,
          };
        })
        .sort((a, b) => {
          if (a.category_position !== b.category_position) {
            return a.category_position - b.category_position;
          }
          return a.position - b.position;
        });

      return json({
        ok: true,
        bot_in_guild: true,
        guild_name: server.name,
        channels: textChannels,
        settings: {
          notify_join_channel_id: server.notify_join_channel_id ?? null,
          notify_review_channel_id: server.notify_review_channel_id ?? null,
          notify_join_guest_clicks: Boolean(server.notify_join_guest_clicks),
        },
      });
    }

    // ─── ACTION: SAVE ───
    if (action === "save") {
      const joinCh = body?.notify_join_channel_id ? String(body.notify_join_channel_id).trim() : null;
      const reviewCh = body?.notify_review_channel_id
        ? String(body.notify_review_channel_id).trim()
        : null;
      const guestClicks = Boolean(body?.notify_join_guest_clicks);

      if (joinCh && !SNOWFLAKE_RE.test(joinCh)) {
        return json({ ok: false, error: "รหัสห้องแจ้งเตือนเข้าเซิร์ฟเวอร์ไม่ถูกต้อง" }, 400);
      }
      if (reviewCh && !SNOWFLAKE_RE.test(reviewCh)) {
        return json({ ok: false, error: "รหัสห้องแจ้งเตือนรีวิวไม่ถูกต้อง" }, 400);
      }

      // Security: verify every target channel actually belongs to this guild
      if (joinCh) {
        const checkJoin = await verifyChannelBelongsToGuild(joinCh, server.discord_id, discordHeaders);
        if (!checkJoin.ok) {
          return json({ ok: false, error: `ห้องแจ้งเตือนเข้าเซิร์ฟ: ${checkJoin.error}` }, checkJoin.status);
        }
      }
      if (reviewCh && reviewCh !== joinCh) {
        const checkReview = await verifyChannelBelongsToGuild(reviewCh, server.discord_id, discordHeaders);
        if (!checkReview.ok) {
          return json({ ok: false, error: `ห้องแจ้งเตือนรีวิว: ${checkReview.error}` }, checkReview.status);
        }
      }

      const { error: updateErr } = await sb
        .from("discord_servers")
        .update({
          notify_join_channel_id: joinCh,
          notify_review_channel_id: reviewCh,
          notify_join_guest_clicks: guestClicks,
        })
        .eq("id", server.id);

      if (updateErr) {
        return json({ ok: false, error: `บันทึกไม่สำเร็จ: ${updateErr.message}` }, 500);
      }

      return json({
        ok: true,
        settings: {
          notify_join_channel_id: joinCh,
          notify_review_channel_id: reviewCh,
          notify_join_guest_clicks: guestClicks,
        },
      });
    }

    // ─── ACTION: TEST (Send a Components V2 sample to verify bot permissions in channel) ───
    if (action === "test") {
      const channelId = String(body?.channel_id ?? "").trim();
      const testType = body?.type === "review" ? "review" : "join";

      if (!SNOWFLAKE_RE.test(channelId)) {
        return json({ ok: false, error: "กรุณาเลือกห้องก่อนทดสอบส่ง" }, 400);
      }

      // Security: verify channel belongs to this guild before sending
      const checkCh = await verifyChannelBelongsToGuild(channelId, server.discord_id, discordHeaders);
      if (!checkCh.ok) {
        return json({ ok: false, error: checkCh.error }, checkCh.status);
      }

      const timestamp = Math.floor(Date.now() / 1000);
      const avatarUrl =
        typeof user.user_metadata?.avatar_url === "string" && user.user_metadata.avatar_url
          ? user.user_metadata.avatar_url
          : "https://cdn.discordapp.com/embed/avatars/0.png";

      const payloadV2 =
        testType === "join"
          ? {
              flags: FLAG_V2,
              components: [
                {
                  type: 17,
                  accent_color: 2278750,
                  components: [
                    {
                      type: 10,
                      content:
                        "## <a:420497bell:1579507331820159036>︰__`[𝖳𝖾𝗌𝗍] 𝖭𝖾𝗐 𝖬𝖾𝗆𝖻𝖾𝗋 ₊ ทดสอบแจ้งเตือนสมาชิกเข้าเซิร์ฟเวอร์ 𓂃 `__",
                    },
                    { type: 14, spacing: 2 },
                    {
                      type: 9,
                      components: [
                        {
                          type: 10,
                          content:
                            `- สมาชิก︰<@${userDiscordId}> — \`${userDiscordId}\`\n` +
                            `- เซิร์ฟเวอร์︰**__${server.name}__**\n` +
                            `- แหล่งที่มา︰\`test\`\n` +
                            `- เวลาที่ทดสอบ︰<t:${timestamp}:F> (<t:${timestamp}:R>)`,
                        },
                      ],
                      accessory: {
                        type: 11,
                        media: { url: avatarUrl },
                      },
                    },
                    { type: 14, spacing: 1, divider: false },
                    {
                      type: 1,
                      components: [
                        {
                          type: 2,
                          style: 5,
                          label: "︲เช็กโปรโมตของคุณ",
                          emoji: {
                            id: "1569807842242728026",
                            name: "391906fire",
                            animated: true,
                          },
                          url: "https://bearcafe4commu.vercel.app/",
                        },
                      ],
                    },
                  ],
                },
              ],
            }
          : {
              flags: FLAG_V2,
              components: [
                {
                  type: 17,
                  accent_color: 16098851,
                  components: [
                    {
                      type: 10,
                      content:
                        "## <a:19097stary:1578903645888708818>︰__`[𝖳𝖾𝗌𝗍] 𝖭𝖾𝗐 𝖱𝖾𝗏𝗂𝖾𝗐 ₊ ทดสอบแจ้งเตือนรีวิวบนเว็บไซต์ 𓂃 `__",
                    },
                    { type: 14, spacing: 2 },
                    {
                      type: 9,
                      components: [
                        {
                          type: 10,
                          content:
                            `- ผู้รีวิว︰<@${userDiscordId}> — \`${userDiscordId}\`\n` +
                            `- เซิร์ฟเวอร์︰**__${server.name}__**\n` +
                            `- คะแนนที่ได้รับ︰⭐⭐⭐⭐⭐ **__(5/5)__**\n` +
                            `- ข้อความรีวิว︰ข้อความทดสอบการแจ้งเตือนจากหน้าตั้งค่า Bear Café\n` +
                            `- เวลาที่ทดสอบ︰<t:${timestamp}:F> (<t:${timestamp}:R>)`,
                        },
                      ],
                      accessory: {
                        type: 11,
                        media: { url: avatarUrl },
                      },
                    },
                    { type: 14, spacing: 1, divider: false },
                    {
                      type: 1,
                      components: [
                        {
                          type: 2,
                          style: 5,
                          label: "︲ดูรีวิวทั้งหมด",
                          emoji: {
                            id: "1569807842242728026",
                            name: "391906fire",
                            animated: true,
                          },
                          url: `https://bearcafe4commu.vercel.app/?review=${encodeURIComponent(server.id)}`,
                        },
                      ],
                    },
                  ],
                },
              ],
            };

      const sendRes = await discordFetch(`${DISCORD_API}/channels/${channelId}/messages`, {
        method: "POST",
        headers: discordHeaders,
        body: JSON.stringify(payloadV2),
      });

      if (sendRes.status === 403) {
        return json(
          {
            ok: false,
            error:
              "บอทคุมะไม่มีสิทธิ์ส่งข้อความในห้องนี้ กรุณาให้สิทธิ์ View Channel, Send Messages และ Embed Links แล้วลองใหม่ครับ",
          },
          403
        );
      }

      if (!sendRes.ok) {
        return json(
          { ok: false, error: `ส่งข้อความทดสอบไม่สำเร็จ (Discord HTTP ${sendRes.status})` },
          502
        );
      }

      return json({ ok: true });
    }

    return json({ ok: false, error: "Unknown action" }, 400);
  } catch (err) {
    console.error("[kuma-server-notify] unexpected error:", err);
    return json({ ok: false, error: "เกิดข้อผิดพลาดที่ไม่คาดคิด กรุณาลองใหม่อีกครั้ง" }, 500);
  }
});
