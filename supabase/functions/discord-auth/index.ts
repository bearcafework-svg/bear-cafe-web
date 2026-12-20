import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { verifyTurnstile } from "../_shared/turnstile.ts";
import { checkRateLimit, getClientIp } from "../_shared/rate-limit.ts";

type DiscordTokenResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
};

type DiscordUser = {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
};

type DiscordGuildMember = {
  user?: DiscordUser;
  nick?: string | null;
  roles?: string[];
};

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: corsHeaders,
  });
}

function parseCsvEnv(name: string): string[] {
  return (Deno.env.get(name) ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function normalizeUrl(value: string): string | null {
  try {
    const url = new URL(value);
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function callbackUrlForOrigin(origin: string): string | null {
  const normalized = normalizeUrl(origin);
  if (!normalized) return null;
  const url = new URL(normalized);
  url.pathname = "/auth/callback";
  url.search = "";
  url.hash = "";
  return url.toString();
}

function buildAllowedRedirectUris(params: {
  defaultRedirectUri: string;
  allowedOrigins: string[];
}): Set<string> {
  const allowed = new Set<string>();
  const add = (value: string | null | undefined) => {
    if (!value) return;
    const normalized = normalizeUrl(value);
    if (normalized) allowed.add(normalized);
  };

  add(params.defaultRedirectUri);

  for (const redirectUri of parseCsvEnv("DISCORD_REDIRECT_URIS")) {
    add(redirectUri);
  }

  for (const origin of params.allowedOrigins) {
    add(callbackUrlForOrigin(origin));
  }

  add("https://bearcafe4commu.vercel.app/auth/callback");

  if (Deno.env.get("ALLOW_LOCALHOST_REDIRECTS") !== "false") {
    add("http://localhost:8080/auth/callback");
    add("http://127.0.0.1:8080/auth/callback");
    add("http://localhost:5173/auth/callback");
    add("http://127.0.0.1:5173/auth/callback");
    add("http://localhost:3000/auth/callback");
    add("http://localhost:4173/auth/callback");
  }

  return allowed;
}

function getRequestedRedirectUri(body: Record<string, unknown>): string | null {
  const redirectUri = typeof body.redirectUri === "string" ? body.redirectUri : null;
  const redirectUrl = typeof body.redirectUrl === "string" ? body.redirectUrl : null;
  return normalizeUrl(redirectUri ?? redirectUrl ?? "");
}

function resolveRedirectUri(params: {
  requestedRedirectUri: string | null;
  defaultRedirectUri: string;
  allowedRedirectUris: Set<string>;
  requestOrigin: string;
}): { redirectUri: string | null; error?: "redirect_uri_not_allowed" | "redirect_origin_mismatch" } {
  const defaultRedirectUri = normalizeUrl(params.defaultRedirectUri);
  if (!defaultRedirectUri) return { redirectUri: null, error: "redirect_uri_not_allowed" };

  const requested = params.requestedRedirectUri;
  if (!requested) return { redirectUri: defaultRedirectUri };

  if (!params.allowedRedirectUris.has(requested)) {
    return { redirectUri: null, error: "redirect_uri_not_allowed" };
  }

  const normalizedOrigin = normalizeUrl(params.requestOrigin);
  if (normalizedOrigin) {
    const requestOrigin = new URL(normalizedOrigin).origin;
    const redirectOrigin = new URL(requested).origin;
    if (requestOrigin !== redirectOrigin) {
      return { redirectUri: null, error: "redirect_origin_mismatch" };
    }
  }

  return { redirectUri: requested };
}

async function fetchDiscordToken(params: {
  code: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<DiscordTokenResponse> {
  const body = new URLSearchParams({
    client_id: params.clientId,
    client_secret: params.clientSecret,
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
  });

  const res = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  const data = (await res.json()) as DiscordTokenResponse;
  if (!res.ok || !data.access_token) {
    throw new Error(
      `oauth_exchange_failed:${data.error_description ?? data.error ?? `HTTP ${res.status}`}`,
    );
  }
  return data;
}

async function fetchDiscordUser(accessToken: string): Promise<DiscordUser> {
  const res = await fetch("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const data = await res.json();
  if (!res.ok || !data?.id) {
    throw new Error(`discord_user_failed:HTTP_${res.status}`);
  }

  return data as DiscordUser;
}

async function fetchGuildMember(params: {
  guildId: string;
  botToken: string;
  discordUserId: string;
}): Promise<DiscordGuildMember | null> {
  const res = await fetch(
    `https://discord.com/api/v10/guilds/${params.guildId}/members/${params.discordUserId}`,
    {
      headers: { Authorization: `Bot ${params.botToken}` },
    },
  );

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`discord_member_failed:HTTP_${res.status}`);
  }

  return (await res.json()) as DiscordGuildMember;
}

/**
 * Inline role-ban check:
 * - DISCORD_BANNED_ROLE_IDS=1,2,3
 * - DISCORD_BANNED_ROLE_NAMES=Muted,Banned
 */
async function isRoleBanned(params: {
  guildId: string;
  botToken: string;
  memberRoles: string[];
}): Promise<{ banned: boolean; bannedRoleName?: string }> {
  const bannedRoleIds = new Set(parseCsvEnv("DISCORD_BANNED_ROLE_IDS"));
  const bannedRoleNames = parseCsvEnv("DISCORD_BANNED_ROLE_NAMES").map((n) => n.toLowerCase());

  // Resolve role names -> IDs if names are configured
  const roleIdToName = new Map<string, string>();
  if (bannedRoleNames.length > 0) {
    const rolesRes = await fetch(
      `https://discord.com/api/v10/guilds/${params.guildId}/roles`,
      {
        headers: { Authorization: `Bot ${params.botToken}` },
      },
    );

    if (rolesRes.ok) {
      const guildRoles = (await rolesRes.json()) as Array<{ id: string; name: string }>;
      for (const role of guildRoles) {
        if (bannedRoleNames.includes(role.name.toLowerCase())) {
          bannedRoleIds.add(role.id);
          roleIdToName.set(role.id, role.name);
        }
      }
    }
  }

  if (bannedRoleIds.size === 0) return { banned: false };

  const matched = params.memberRoles.find((roleId) => bannedRoleIds.has(roleId));
  if (!matched) return { banned: false };

  return {
    banned: true,
    bannedRoleName: roleIdToName.get(matched),
  };
}

async function getOrCreateSupabaseSession(params: {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  discordUser: DiscordUser;
}) {
  const supabaseAdmin = createClient(params.supabaseUrl, params.supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const supabaseAnon = createClient(params.supabaseUrl, params.supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Check if profile already exists in profiles table for this discord_id (for existing 800 members)
  const { data: existingProfile } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("discord_id", params.discordUser.id)
    .maybeSingle();

  const targetUserId = existingProfile?.id;

  // Use bear-cafe.internal domain — consistent with discord-callback
  const email = `discord_${params.discordUser.id}@bear-cafe.internal`;
  // Cryptographically random password (never deterministic / never used for client login)
  const generateRandomPassword = () =>
    `${crypto.randomUUID()}-${crypto.randomUUID()}-${crypto.randomUUID()}`;

  const issueMagicLinkSession = async () => {
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (linkError) {
      return { session: null, user: null, error: linkError };
    }
    const hashedToken = linkData?.properties?.hashed_token;
    if (!hashedToken) {
      return { session: null, user: null, error: new Error("magiclink_hashed_token_missing") };
    }
    const { data: verifyData, error: verifyError } = await supabaseAnon.auth.verifyOtp({
      token_hash: hashedToken,
      type: "magiclink",
    });
    if (verifyError || !verifyData?.session || !verifyData?.user) {
      return { session: null, user: null, error: verifyError ?? new Error("otp_session_not_created") };
    }
    return { session: verifyData.session, user: verifyData.user, error: null };
  };

  // Step 1: Try issuing a server-side session for an existing auth user via one-time magiclink token
  const existingSignIn = await issueMagicLinkSession();

  if (!existingSignIn.error && existingSignIn.session && existingSignIn.user) {
    // If target profile exists, verify that auth.users.id matches profiles.id
    if (!targetUserId || existingSignIn.user.id === targetUserId) {
      return { session: existingSignIn.session, userId: existingSignIn.user.id };
    }
    // Mismatch detected: auth.users.id != profiles.id (legacy or unaligned)
    // Delete the mismatched auth user so we can recreate it with targetUserId
    await supabaseAdmin.auth.admin.deleteUser(existingSignIn.user.id);
  }

  // Step 2: Try to create user (specifying targetUserId to match profiles.id) with random password
  const createPayload: Record<string, unknown> = {
    email,
    password: generateRandomPassword(),
    email_confirm: true,
    user_metadata: {
      discord_id: params.discordUser.id,
      discord_username: params.discordUser.username,
    },
  };
  if (targetUserId) {
    createPayload.id = targetUserId;
  }

  const createResult = await supabaseAdmin.auth.admin.createUser(createPayload as any);

  if (!createResult.error && createResult.data.user) {
    const newSignIn = await issueMagicLinkSession();
    if (newSignIn.error || !newSignIn.session) {
      throw new Error(`auth_sign_in_failed:${newSignIn.error?.message ?? "session_not_created"}`);
    }
    return { session: newSignIn.session, userId: createResult.data.user.id };
  }

  const createMsg = createResult.error?.message ?? "";
  const alreadyExists = createMsg.toLowerCase().includes("already") ||
    createMsg.toLowerCase().includes("registered");

  if (!alreadyExists) {
    throw new Error(`auth_create_user_failed:${createMsg}`);
  }

  // Step 3: User exists but ID may be mismatched — find and align
  let foundUserId: string | null = null;
  let page = 1;
  while (!foundUserId) {
    const listResult = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (listResult.error) throw new Error(`auth_list_users_failed:${listResult.error.message}`);
    const users = listResult.data?.users ?? [];
    if (users.length === 0) break;
    const found = users.find((u) => (u.email ?? "").toLowerCase() === email.toLowerCase());
    if (found) { foundUserId = found.id; break; }
    if (users.length < 200) break;
    page++;
    if (page > 50) break;
  }

  if (!foundUserId) throw new Error("auth_existing_user_not_found");

  // If found user has mismatched ID from profiles table, delete and recreate with targetUserId
  if (targetUserId && foundUserId !== targetUserId) {
    await supabaseAdmin.auth.admin.deleteUser(foundUserId);
    const retryCreate = await supabaseAdmin.auth.admin.createUser(createPayload as any);
    if (!retryCreate.error && retryCreate.data.user) {
      foundUserId = retryCreate.data.user.id;
    }
  } else {
    // Rotate any legacy password to a random unguessable secret
    await supabaseAdmin.auth.admin.updateUserById(foundUserId, {
      password: generateRandomPassword(),
    });
  }

  const retrySignIn = await issueMagicLinkSession();
  if (retrySignIn.error || !retrySignIn.session) {
    throw new Error(`auth_sign_in_failed:${retrySignIn.error?.message ?? "session_not_created"}`);
  }

  return { session: retrySignIn.session, userId: foundUserId };
}

serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error_type: "method_not_allowed" }, 405);
  }

  const debugId = crypto.randomUUID();

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    const DISCORD_CLIENT_ID = Deno.env.get("DISCORD_CLIENT_ID");
    const DISCORD_CLIENT_SECRET = Deno.env.get("DISCORD_CLIENT_SECRET");
    const DISCORD_GUILD_ID = Deno.env.get("DISCORD_GUILD_ID");
    const DISCORD_BOT_TOKEN = Deno.env.get("DISCORD_BOT_TOKEN");

    if (
      !SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY ||
      !DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET || !DISCORD_GUILD_ID || !DISCORD_BOT_TOKEN
    ) {
      return jsonResponse({
        ok: false,
        error_type: "internal_error",
        message: "Server OAuth configuration is incomplete",
        debug_id: debugId,
      }, 500);
    }

    // DISCORD_REDIRECT_URI is the legacy/default callback.
    // DISCORD_REDIRECT_URIS can add more callbacks, comma-separated.
    // ALLOWED_ORIGINS validates who can request OAuth URLs and also contributes
    // origin + /auth/callback entries to the callback allowlist.
    const DISCORD_REDIRECT_URI = Deno.env.get("DISCORD_REDIRECT_URI") ?? "";
    const ALLOWED_ORIGINS = parseCsvEnv("ALLOWED_ORIGINS");

    if (!DISCORD_REDIRECT_URI) {
      return jsonResponse({
        ok: false,
        error_type: "internal_error",
        message: "DISCORD_REDIRECT_URI is not configured",
        debug_id: debugId,
      }, 500);
    }

    // Validate request Origin against ALLOWED_ORIGINS whitelist (with default fallbacks)
    const defaultAllowedOrigins = [
      "https://bearcafe4commu.vercel.app",
      "http://localhost:8080",
      "http://127.0.0.1:8080",
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:3000",
      "http://localhost:4173",
    ];
    const allAllowedOrigins = Array.from(new Set([...ALLOWED_ORIGINS, ...defaultAllowedOrigins]));

    const requestOrigin = req.headers.get("origin") ?? "";
    if (requestOrigin && !allAllowedOrigins.includes(requestOrigin)) {
      console.warn(`[discord-auth] Blocked origin: ${requestOrigin}`);
      return jsonResponse({
        ok: false,
        error_type: "internal_error",
        message: "Origin not allowed",
        debug_id: debugId,
      }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const code = typeof body?.code === "string" ? body.code : "";
    const turnstileToken = typeof body?.turnstileToken === "string" ? body.turnstileToken : null;
    const allowedRedirectUris = buildAllowedRedirectUris({
      defaultRedirectUri: DISCORD_REDIRECT_URI,
      allowedOrigins: ALLOWED_ORIGINS,
    });
    const redirectResult = resolveRedirectUri({
      requestedRedirectUri: getRequestedRedirectUri(body),
      defaultRedirectUri: DISCORD_REDIRECT_URI,
      allowedRedirectUris,
      requestOrigin,
    });

    if (!redirectResult.redirectUri) {
      console.warn("[discord-auth] Blocked redirect URI", {
        reason: redirectResult.error,
        requestOrigin,
      });
      return jsonResponse({
        ok: false,
        error_type: "internal_error",
        message: "Redirect URI is not allowed",
        debug_id: debugId,
      }, 403);
    }

    // ─── ACTION: Check guild membership on demand ───────────────────────────
    if (body?.action === "check_membership") {
      const clientIp = getClientIp(req);
      const rateCheck = checkRateLimit(`discord-auth:membership:${clientIp}`, 10, 60_000);
      if (!rateCheck.allowed) {
        return jsonResponse({ ok: false, message: "Too many requests", debug_id: debugId }, 429);
      }

      const authHeader = req.headers.get("Authorization") ?? "";
      const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (!jwt) {
        return jsonResponse({ ok: false, message: "Unauthorized", debug_id: debugId }, 401);
      }

      const discordUserId = typeof body.discord_id === "string" ? body.discord_id.trim() : "";
      if (!discordUserId || !/^\d{15,22}$/.test(discordUserId)) {
        return jsonResponse({ ok: false, message: "Invalid or missing discord_id", debug_id: debugId }, 400);
      }

      const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const { data: { user: authUser }, error: authErr } = await supabaseAdmin.auth.getUser(jwt);
      if (authErr || !authUser) {
        return jsonResponse({ ok: false, message: "Unauthorized", debug_id: debugId }, 401);
      }

      const { data: callerProfile } = await supabaseAdmin
        .from("profiles")
        .select("discord_id")
        .eq("id", authUser.id)
        .maybeSingle();

      const isSelf = callerProfile?.discord_id === discordUserId;
      let isAdminOrOwner = false;
      if (!isSelf) {
        const { data: roleRows } = await supabaseAdmin
          .from("user_roles")
          .select("role")
          .eq("user_id", authUser.id);
        isAdminOrOwner = (roleRows ?? []).some((r: { role: string }) => r.role === "owner" || r.role === "admin");
      }

      if (!isSelf && !isAdminOrOwner) {
        return jsonResponse({ ok: false, message: "Forbidden", debug_id: debugId }, 403);
      }

      const member = await fetchGuildMember({
        guildId: DISCORD_GUILD_ID,
        botToken: DISCORD_BOT_TOKEN,
        discordUserId,
      });

      const isBearMember = Boolean(member);

      await supabaseAdmin
        .from("profiles")
        .update({
          is_bear_member: isBearMember,
          updated_at: new Date().toISOString(),
        })
        .eq("discord_id", discordUserId);

      return jsonResponse({
        ok: true,
        is_bear_member: isBearMember,
      });
    }

    // ─── MODE 1: Generate authUrl (frontend calls with turnstileToken) ───────
    if (!code && (turnstileToken !== null || !body?.code)) {
      const clientIp = getClientIp(req);
      const rateCheck = checkRateLimit(`discord-auth:init:${clientIp}`, 20, 60_000);
      if (!rateCheck.allowed) {
        return jsonResponse({ ok: false, error_type: "rate_limited", message: "Too many login attempts", debug_id: debugId }, 429);
      }

      // Enforce Turnstile whenever TURNSTILE_SECRET_KEY is configured
      if (Deno.env.get("TURNSTILE_SECRET_KEY")) {
        const tsResult = await verifyTurnstile(turnstileToken);
        if (!tsResult.success) {
          return jsonResponse(
            { ok: false, error_type: "internal_error", message: tsResult.error || "Turnstile verification failed", debug_id: debugId },
            403
          );
        }
      }

      const scope = encodeURIComponent("identify guilds");
      const rawState = typeof body?.state === "string" ? body.state.trim() : "";
      const validState = /^[a-zA-Z0-9_-]{16,128}$/.test(rawState) ? rawState : "";
      const stateQuery = validState ? `&state=${encodeURIComponent(validState)}` : "";
      const authUrl = `https://discord.com/api/oauth2/authorize?client_id=${DISCORD_CLIENT_ID}&redirect_uri=${encodeURIComponent(redirectResult.redirectUri)}&response_type=code&scope=${scope}${stateQuery}`;
      return new Response(JSON.stringify({ authUrl }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ─── MODE 2: Exchange code for session ───────────────────────────────────
    if (!code) {
      return jsonResponse({
        ok: false,
        error_type: "oauth_invalid_code",
        message: "Missing code",
        debug_id: debugId,
      }, 400);
    }

    const redirectUri = redirectResult.redirectUri;

    // 1) Exchange OAuth code -> token
    const tokenData = await fetchDiscordToken({
      code,
      redirectUri,
      clientId: DISCORD_CLIENT_ID,
      clientSecret: DISCORD_CLIENT_SECRET,
    });

    // 2) Fetch Discord profile
    const discordUser = await fetchDiscordUser(tokenData.access_token);

    // 3) Guild membership check (do not block non-members, allow external users)
    const member = await fetchGuildMember({
      guildId: DISCORD_GUILD_ID,
      botToken: DISCORD_BOT_TOKEN,
      discordUserId: discordUser.id,
    });

    const isBearMember = Boolean(member);

    // 4) Role-ban check (only if member is in guild)
    if (member) {
      const memberRoles = member.roles ?? [];
      const roleBan = await isRoleBanned({
        guildId: DISCORD_GUILD_ID,
        botToken: DISCORD_BOT_TOKEN,
        memberRoles,
      });

      if (roleBan.banned) {
        return jsonResponse({
          ok: false,
          error_type: "banned_role",
          message: roleBan.bannedRoleName
            ? `Blocked by banned role: ${roleBan.bannedRoleName}`
            : "Blocked by banned role",
          debug_id: debugId,
        }, 403);
      }
    }

    // 5) Create real Supabase auth session
    const { session, userId: authUserId } = await getOrCreateSupabaseSession({
      supabaseUrl: SUPABASE_URL,
      supabaseAnonKey: SUPABASE_ANON_KEY,
      supabaseServiceRoleKey: SUPABASE_SERVICE_ROLE_KEY,
      discordUser,
    });

    // 6) Upsert profiles using auth UUID as id (matches profiles.id = auth.uid() constraint)
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const avatarUrl = discordUser.avatar
      ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
      : null;

    const nickname = discordUser.global_name || discordUser.username;

    // Check if profile already exists by discord_id (for existing 800 members)
    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("discord_id", discordUser.id)
      .maybeSingle();

    let profile;
    if (existingProfile) {
      // Update existing profile — keep id intact, just refresh data & membership
      const { data: updated, error: updateError } = await supabaseAdmin
        .from("profiles")
        .update({
          username: discordUser.username,
          avatar_url: avatarUrl,
          is_bear_member: isBearMember,
          updated_at: new Date().toISOString(),
        })
        .eq("discord_id", discordUser.id)
        .select("*")
        .single();
      if (updateError) throw new Error(`profile_update_failed:${updateError.message}`);
      profile = updated;
    } else {
      // Insert new profile with auth UUID as id
      const { data: inserted, error: insertError } = await supabaseAdmin
        .from("profiles")
        .insert({
          id: authUserId,
          discord_id: discordUser.id,
          username: discordUser.username,
          avatar_url: avatarUrl,
          is_bear_member: isBearMember,
        })
        .select("*")
        .single();
      if (insertError) throw new Error(`profile_insert_failed:${insertError.message}`);
      profile = inserted;
    }

    return jsonResponse({
      ok: true,
      session: {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        token_type: session.token_type,
        expires_in: session.expires_in,
        expires_at: session.expires_at,
      },
      profile,
      debug_id: debugId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown_error";
    const mappedType = message.startsWith("oauth_exchange_failed")
      ? "oauth_exchange_failed"
      : "internal_error";

    return jsonResponse({
      ok: false,
      error_type: mappedType,
      message,
      debug_id: debugId,
    }, 400);
  }
});
