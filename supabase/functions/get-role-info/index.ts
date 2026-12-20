/**
 * get-role-info — ดึงชื่อและไอคอนของ role จาก Discord Bot API โดยใช้ role_id
 * ไม่ต้องการ admin permission — authenticated user ทุกคนเรียกได้
 */
import { requireStaffOrServiceAuth } from "../_shared/staff-auth.ts";
import { checkRateLimit, getClientIp } from "../_shared/rate-limit.ts";
import { getGuildRoles } from "../_shared/guild-roles-cache.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const auth = await requireStaffOrServiceAuth(req, corsHeaders, {
    allowAnyAuthenticated: true,
    allowServiceRole: true,
  });
  if (!auth.ok) return auth.response;

  const clientIp = getClientIp(req);
  const rateCheck = checkRateLimit(`get-role-info:${auth.userId ?? clientIp}`, 60, 60_000);
  if (!rateCheck.allowed) {
    return new Response(
      JSON.stringify({ error: "Too many requests" }),
      { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    const botToken = Deno.env.get("DISCORD_BOT_TOKEN") ?? "";
    const guildId = Deno.env.get("DISCORD_GUILD_ID") ?? "";

    if (!botToken || !guildId) {
      return new Response(
        JSON.stringify({ error: "Missing bot configuration" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const roleId: string = body.role_id ?? "";

    if (!roleId) {
      return new Response(
        JSON.stringify({ error: "role_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch guild roles via shared cache to avoid Discord rate-limit abuse
    let roles: any[];
    try {
      roles = await getGuildRoles(guildId, botToken);
    } catch (e) {
      console.error("Discord roles API error:", e);
      return new Response(
        JSON.stringify({ error: "Discord API error" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const role = roles.find((r) => r.id === roleId);

    if (!role) {
      return new Response(
        JSON.stringify({ error: "Role not found", role_id: roleId }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const iconUrl = role.icon
      ? `https://cdn.discordapp.com/role-icons/${role.id}/${role.icon}.png?size=64`
      : null;

    const colorHex = role.color && role.color !== 0
      ? `#${role.color.toString(16).padStart(6, "0")}`
      : null;

    return new Response(
      JSON.stringify({
        id: role.id,
        name: role.name,
        icon: iconUrl,
        unicode_emoji: role.unicode_emoji ?? null,
        color: colorHex,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err) {
    console.error("get-role-info error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
