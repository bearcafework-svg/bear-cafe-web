/**
 * send-contract-notify
 * ส่งการแจ้งเตือนสัญญา (บ้านเช่า / ยศบูสต์ / ยศส่วนตัว / โฆษณา) ใกล้หมดผ่าน Discord Bot API (Components V2)
 * รับ: { member_id, end_unix, room_link?, channel_id?, avatar_url?, type?, role_name?, package_name? }
 */
import { sendDiscordBotMessage } from "../_shared/discord-webhook.ts";
import { requireStaffOrServiceAuth } from "../_shared/staff-auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DEFAULT_AVATAR_URL = "https://cdn.discordapp.com/embed/avatars/0.png";

/**
 * ดึง Channel ID จาก room_link (ตรงกับ logic ใน bearcafe-bot/src/services/contractNotifier.js)
 */
function extractChannelId(roomLink?: string): string | null {
  if (!roomLink) return null;
  const trimmed = roomLink.trim();
  const match = trimmed.match(/channels\/\d+\/(\d+)/);
  if (match) return match[1];
  if (/^\d{17,20}$/.test(trimmed)) return trimmed;
  return null;
}

async function resolveDiscordAvatarUrl(memberId: string, providedUrl?: string): Promise<string> {
  if (providedUrl && /^https?:\/\//i.test(providedUrl)) {
    return providedUrl;
  }

  const botToken = (Deno.env.get("DISCORD_BOT_TOKEN") ?? "").trim();
  if (botToken && /^\d{17,20}$/.test(memberId)) {
    try {
      const res = await fetch(`https://discord.com/api/v10/users/${memberId}`, {
        headers: { Authorization: `Bot ${botToken}` },
      });
      if (res.ok) {
        const user = await res.json();
        if (user?.avatar) {
          const ext = String(user.avatar).startsWith("a_") ? "gif" : "png";
          return `https://cdn.discordapp.com/avatars/${memberId}/${user.avatar}.${ext}?size=256`;
        }
        const index = Number((BigInt(memberId) >> 22n) % 6n);
        return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
      }
    } catch {
      // Fallback below
    }
  }

  return DEFAULT_AVATAR_URL;
}

Deno.serve(async (req): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const auth = await requireStaffOrServiceAuth(req, corsHeaders, {
    allowedPages: ["contracts"],
    allowServiceRole: true,
    allowCronSecret: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json().catch(() => ({}));
    const member_id: string = String(body.member_id ?? "").trim();
    const end_unix: number = Number(body.end_unix ?? 0);
    const room_link: string = String(body.room_link ?? "-").trim() || "-";
    const type: string = String(body.type ?? "house").trim();
    const role_name: string = String(body.role_name ?? "").trim();
    const package_name: string = String(body.package_name ?? "").trim();
    const providedAvatarUrl: string = String(body.avatar_url ?? "").trim();
    const explicitChannelId: string = String(body.channel_id ?? "").trim();
    const extractedChannelId: string = extractChannelId(room_link) ?? "";
    const fallbackChannelId: string = String(Deno.env.get("DISCORD_CONTRACT_NOTIFY_CHANNEL_ID") ?? "").trim();
    const channelId: string = explicitChannelId || extractedChannelId || fallbackChannelId;

    if (!member_id || !end_unix) {
      return new Response(
        JSON.stringify({ error: "member_id and end_unix are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!channelId) {
      return new Response(
        JSON.stringify({
          error: "ยังไม่ได้ตั้งค่าห้องแจ้งเตือน (กรุณาระบุ DISCORD_CONTRACT_NOTIFY_CHANNEL_ID ใน Environment Variables หรือระบุ channel_id ใน request)",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // สร้างหัวข้อ + สาเหตุตามประเภทสัญญา
    let causeText = "*บ้านเช่าของคุณใกล้หมดแล้ว หากไม่อยากให้บ้านถูกยึด ต่อด่วน ต่อด่วน ต่อด่วน!* <:cuteplant:1152834055528783872>";
    const detailLines: string[] = [
      `> (👤)︰<@${member_id}> — ${member_id}`,
      `> (⏰)︰<t:${end_unix}:F> (<t:${end_unix}:R>)`,
    ];

    if (type === "boost_role") {
      causeText = `*สัญญายศบูสต์ ${role_name ? `**${role_name}** ` : ""}ของคุณใกล้หมดอายุแล้ว หากต้องการต่ออายุยศ อย่าลืมต่อสัญญานะคะ* <:cuteplant:1152834055528783872>`;
      if (role_name) detailLines.push(`> (🎖️)︰ยศ ${role_name}`);
    } else if (type === "personal_role") {
      causeText = `*สัญญายศส่วนตัว ${role_name ? `**${role_name}** ` : ""}ของคุณใกล้หมดอายุแล้ว หากต้องการต่ออายุยศ อย่าลืมต่อสัญญานะคะ* <:cuteplant:1152834055528783872>`;
      if (role_name) detailLines.push(`> (🎖️)︰ยศ ${role_name}`);
    } else if (type === "ad") {
      causeText = `*สัญญาโฆษณา ${package_name ? `**${package_name}** ` : ""}ของคุณใกล้หมดอายุแล้ว ห้องโฆษณาจะถูกลบอัตโนมัติเมื่อสิ้นสุดสัญญา* <:cuteplant:1152834055528783872>`;
      if (package_name) detailLines.push(`> (📢)︰แพ็กเกจ ${package_name}`);
    } else {
      detailLines.push(`> (🏡)︰${room_link}`);
    }

    const headerText = [
      `## <a:bearg11:1396016056035840140>︲__\` 𝖭𝗈𝗍𝗂𝖼𝖾 ₊ แจ้งเตือนสัญญาใกล้หมดอายุ 𓂃 \`__`,
      `-# **สาเหตุ:** ${causeText}`,
    ].join("\n");

    const avatarUrl = await resolveDiscordAvatarUrl(member_id, providedAvatarUrl);
    const bannerUrl = (Deno.env.get("CONTRACT_NOTIFY_BANNER_URL") ?? "").trim();

    const containerComponents: Record<string, unknown>[] = [];
    if (bannerUrl) {
      containerComponents.push({
        type: 12, // Media Gallery (only included when bannerUrl exists; Discord rejects empty items[])
        items: [{ media: { url: bannerUrl } }],
      });
    }

    containerComponents.push(
      {
        type: 10, // Text Display
        content: headerText,
      },
      {
        type: 14, // Separator
        spacing: 2,
        divider: true,
      },
      {
        type: 9, // Section with user avatar thumbnail
        components: [
          {
            type: 10,
            content: detailLines.join("\n"),
          },
        ],
        accessory: {
          type: 11,
          media: {
            url: avatarUrl,
          },
        },
      },
      {
        type: 14, // Separator
        spacing: 1,
        divider: false,
      },
      {
        type: 1, // Action Row
        components: [
          {
            type: 2, // Button
            style: 5, // Link — ห้ามมี custom_id
            label: "︲ต่อสัญญา",
            url: "https://discord.com/channels/1144251788493602848/1524124116053917747",
            emoji: {
              id: "1212856675053346897",
              name: "bearcafe_star",
              animated: false,
            },
          },
        ],
      },
    );

    const payload: Record<string, unknown> = {
      flags: 32768,
      components: [
        {
          type: 17, // Container
          components: containerComponents,
        },
      ],
    };

    const result = await sendDiscordBotMessage(channelId, payload, {
      dedupKey: `contract-notify:${member_id}:${end_unix}:${type}`,
    });

    if (!result.success) {
      console.error("[send-contract-notify] Discord send failed", {
        member_id,
        error: result.error,
        errorCode: result.errorCode ?? null,
        errorCategory: result.errorCategory ?? null,
        status: result.status ?? null,
        discordErrorCode: result.discordErrorCode ?? null,
      });
      const friendlyError =
        result.discordErrorCode === 10003
          ? `ไม่พบห้องแจ้งเตือนใน Discord (Channel ID: ${channelId}) กรุณาตรวจสอบลิงก์ห้องหรือตั้งค่า DISCORD_CONTRACT_NOTIFY_CHANNEL_ID ใหม่`
          : "Discord API failed";
      return new Response(
        JSON.stringify({
          error: friendlyError,
          details: result.error,
          errorCode: result.errorCode ?? null,
          errorCategory: result.errorCategory ?? null,
          discordErrorCode: result.discordErrorCode ?? null,
          discordStatus: result.status ?? null,
          channelId,
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, message_id: result.messageId }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[send-contract-notify] Error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error", details: String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
