/**
 * send-installment-notify
 * ส่งการ์ดแจ้งเตือนสัญญาผ่อนชำระ (Components V2, flags: 32768) ไปยังห้อง Discord 1524123469011357705
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendDiscordBotMessage } from "../_shared/discord-webhook.ts";
import { requireStaffOrServiceAuth } from "../_shared/staff-auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DEFAULT_CHANNEL_ID = "1524123469011357705";
const DEFAULT_AVATAR_URL = "https://cdn.discordapp.com/embed/avatars/0.png";
const PAYMENT_CONTACT_URL = "https://discord.com/channels/1144251788493602848/1524124116053917747";

function formatBaht(val: number): string {
  const num = Number(val || 0);
  return num.toLocaleString("th-TH", {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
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

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const auth = await requireStaffOrServiceAuth(req, corsHeaders, {
    allowedPages: ["installments", "contracts"],
    allowServiceRole: true,
    allowCronSecret: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json().catch(() => ({}));
    const contractId = String(body.contract_id ?? "").trim();
    const channelId = String(body.channel_id ?? DEFAULT_CHANNEL_ID).trim() || DEFAULT_CHANNEL_ID;
    const memberId = String(body.member_id ?? "").trim();
    const productName = String(body.product_name ?? "-").trim() || "-";
    const installmentNo = Math.max(1, Number(body.installment_no ?? 1));
    const totalInstallments = Math.max(1, Number(body.total_installments ?? 1));
    const installmentRemaining = Number(body.installment_remaining ?? 0);
    const totalPaid = Number(body.total_paid ?? 0);
    const totalPrice = Number(body.total_price ?? 0);
    const remainingTotal = Number(body.remaining_total ?? Math.max(0, totalPrice - totalPaid));
    const dueUnix = Number(body.due_unix ?? 0);
    const graceEndUnix = Number(body.grace_end_unix ?? 0);
    const overdueDays = Math.max(0, Number(body.overdue_days ?? 0));
    const graceDays = Math.max(1, Number(body.grace_period_days ?? 7));
    const tier = String(body.tier ?? "day_1").trim();
    const mode = String(body.mode ?? "manual").trim() === "auto" ? "auto" : "manual";
    const sentBy = String(body.sent_by ?? auth.operatorName ?? "Admin").trim();

    if (!memberId || !dueUnix || !graceEndUnix) {
      return new Response(
        JSON.stringify({ error: "member_id, due_unix และ grace_end_unix จำเป็นต้องระบุ" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const avatarUrl = await resolveDiscordAvatarUrl(memberId, String(body.avatar_url ?? ""));

    const tierMap: Record<string, { accentColor: number; title: string; statusLine: string }> = {
      day_1: {
        accentColor: 16096779,
        title: `𝖭𝗈𝗍𝗂𝖼𝖾 ₊ แจ้งเตือนค่างวดผ่อนชำระ (วันที่ 1/${graceDays})`,
        statusLine: `*เริ่มเข้าสู่ระยะผ่อนผัน ${graceDays} วัน — กรุณาชำระภายในกำหนดเพื่อหลีกเลี่ยงสถานะผิดนัด*`,
      },
      day_4: {
        accentColor: 16347926,
        title: `𝖶𝖺𝗋𝗇𝗂𝗇𝗀 ₊ แจ้งเตือนค่างวดค้างชำระ (วันที่ 4/${graceDays})`,
        statusLine: `*อยู่ในระยะผ่อนผัน ${graceDays} วัน — กรุณาชำระภายในกำหนดเพื่อหลีกเลี่ยงสถานะผิดนัด*`,
      },
      day_7: {
        accentColor: 15680580,
        title: `𝖴𝗋𝗀𝖾𝗇𝗍 ₊ แจ้งเตือนวันสุดท้ายระยะผ่อนผัน (วันที่ ${graceDays}/${graceDays})`,
        statusLine: `*วันสุดท้ายของระยะผ่อนผัน — หากเกินกำหนดสถานะจะเปลี่ยนเป็นเกินกำหนด/ผิดนัดทันที*`,
      },
    };

    const cfg = tierMap[tier] || tierMap.day_1;

    const headerText = [
      `## <a:7596clock:1160230591892029510>︲__\` ${cfg.title} 𓂃 \`__`,
      `-# **สถานะ:** ${cfg.statusLine} <:cuteplant:1152834055528783872>`,
    ].join("\n");

    const detailText = [
      `> (👤)︰<@${memberId}> — \`${memberId}\``,
      `> (🛍️)︰**สินค้า:** ${productName}`,
      `> (📌)︰**งวดที่ค้าง:** งวดที่ \`${installmentNo} / ${totalInstallments}\` (ยอดงวดนี้คงเหลือ \`${formatBaht(installmentRemaining)}\` บาท)`,
      `> (💰)︰**ชำระแล้วสะสม:** \`${formatBaht(totalPaid)} / ${formatBaht(totalPrice)}\` บาท (คงเหลือ \`${formatBaht(remainingTotal)}\` บาท)`,
      `> (⏰)︰**วันครบกำหนด:** <t:${dueUnix}:D> (เลยกำหนดแล้ว \`${overdueDays}\` วัน)`,
      `> (⏳)︰**สิ้นสุดระยะผ่อนผัน:** <t:${graceEndUnix}:D> (<t:${graceEndUnix}:R>)`,
    ].join("\n");

    const payload = {
      flags: 32768,
      components: [
        {
          type: 17,
          accent_color: cfg.accentColor,
          components: [
            {
              type: 10,
              content: headerText,
            },
            {
              type: 14,
              spacing: 2,
              divider: true,
            },
            {
              type: 9,
              components: [
                {
                  type: 10,
                  content: detailText,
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
              type: 14,
              spacing: 1,
              divider: false,
            },
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 5,
                  label: "︲ติดต่อแจ้งชำระเงิน",
                  emoji: {
                    id: "1567249451477901465",
                    name: "shoppingcart",
                    animated: true,
                  },
                  url: PAYMENT_CONTACT_URL,
                },
              ],
            },
          ],
        },
      ],
    };

    const dedupKey = `installment_notify:${contractId || memberId}:${installmentNo}:${tier}:${mode === "manual" ? Date.now() : "auto"}`;
    const sendRes = await sendDiscordBotMessage(channelId, payload, { dedupKey });

    if (!sendRes.success) {
      return new Response(
        JSON.stringify({ error: sendRes.error || "ส่งข้อความไปยัง Discord ไม่สำเร็จ" }),
        { status: sendRes.status || 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Append notification log on contract if contract_id provided
    if (contractId) {
      const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").trim();
      const supabaseServiceKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();
      if (supabaseUrl && supabaseServiceKey) {
        const adminClient = createClient(supabaseUrl, supabaseServiceKey);
        const { data: existing } = await adminClient
          .from("installment_contracts")
          .select("notification_log")
          .eq("id", contractId)
          .maybeSingle();

        const currentLogs = Array.isArray(existing?.notification_log) ? existing.notification_log : [];
        const newEntry = {
          key: mode === "auto" ? `inst_${installmentNo}_${tier}` : `manual_${installmentNo}_${Date.now()}`,
          installment_no: installmentNo,
          tier: mode === "auto" ? tier : "manual",
          sent_at: new Date().toISOString(),
          mode,
          sent_by: sentBy,
        };

        await adminClient
          .from("installment_contracts")
          .update({ notification_log: [...currentLogs, newEntry] })
          .eq("id", contractId);
      }
    }

    return new Response(
      JSON.stringify({ success: true, messageId: sendRes.messageId }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err?.message || "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
