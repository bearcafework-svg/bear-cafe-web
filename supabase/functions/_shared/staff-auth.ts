import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export interface StaffAuthOptions {
  /** Page IDs accepted via has_any_page_access (Owner & Admin/Moderator always pass) */
  allowedPages?: string[];
  /** Allow Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY> (default: true) */
  allowServiceRole?: boolean;
  /** Allow x-cron-secret matching CRON_SECRET env var (default: false) */
  allowCronSecret?: boolean;
  /** Allow any valid authenticated user JWT without admin/staff role (default: false) */
  allowAnyAuthenticated?: boolean;
}

export interface StaffAuthSuccess {
  ok: true;
  isService: boolean;
  operatorName: string;
  userId: string | null;
  profileId: string | null;
}

export interface StaffAuthFailure {
  ok: false;
  response: Response;
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function requireStaffOrServiceAuth(
  req: Request,
  corsHeaders: Record<string, string>,
  options: StaffAuthOptions = {},
): Promise<StaffAuthSuccess | StaffAuthFailure> {
  const {
    allowedPages = [],
    allowServiceRole = true,
    allowCronSecret = false,
    allowAnyAuthenticated = false,
  } = options;

  const jsonError = (error: string, status: number): StaffAuthFailure => ({
    ok: false,
    response: new Response(JSON.stringify({ error }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    }),
  });

  // 1. Optional Cron Secret header
  if (allowCronSecret) {
    const expectedCron = (Deno.env.get("CRON_SECRET") ?? "").trim();
    const providedCron = (req.headers.get("x-cron-secret") ?? "").trim();
    if (expectedCron && providedCron && timingSafeEqual(providedCron, expectedCron)) {
      return {
        ok: true,
        isService: true,
        operatorName: "Cron Service",
        userId: null,
        profileId: null,
      };
    }
  }

  // 2. Bearer token required
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return jsonError("Unauthorized - Missing authorization header", 401);
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return jsonError("Unauthorized - Empty token", 401);
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").trim();
  const supabaseServiceKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();

  if (!supabaseUrl || !supabaseServiceKey) {
    return jsonError("Server configuration error", 500);
  }

  // 3. Service role Bearer bypass (server-to-server / bot / cron)
  if (allowServiceRole && timingSafeEqual(token, supabaseServiceKey)) {
    return {
      ok: true,
      isService: true,
      operatorName: "System Service",
      userId: null,
      profileId: null,
    };
  }

  // 4. Verify user JWT
  const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: { user }, error: authError } = await adminClient.auth.getUser(token);
  if (authError || !user) {
    return jsonError("Unauthorized - Invalid token", 401);
  }

  if (allowAnyAuthenticated) {
    return {
      ok: true,
      isService: false,
      operatorName: user.user_metadata?.username || user.email || "User",
      userId: user.id,
      profileId: null,
    };
  }

  // 5. Load profile (fail-closed if missing)
  const discordId = user.user_metadata?.discord_id || user.user_metadata?.provider_id;
  let { data: profile } = await adminClient
    .from("profiles")
    .select("id, role, username, nickname, discord_username")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile && discordId) {
    const fallbackRes = await adminClient
      .from("profiles")
      .select("id, role, username, nickname, discord_username")
      .eq("discord_id", discordId)
      .maybeSingle();
    profile = fallbackRes.data;
  }

  if (!profile) {
    return jsonError("Forbidden - Profile not found", 403);
  }

  const operatorName =
    profile.nickname || profile.discord_username || profile.username || "Staff";

  // 6. Owner / Admin check on profiles.role (protected by BEFORE UPDATE trigger)
  if (profile.role === "owner" || profile.role === "admin") {
    return {
      ok: true,
      isService: false,
      operatorName,
      userId: user.id,
      profileId: profile.id,
    };
  }

  // 7. Admin / Moderator role check on user_roles
  // Note: public.app_role enum only contains ('admin', 'moderator', 'user') — never include 'owner' here!
  const targetUserIds = Array.from(new Set([profile.id, user.id]));
  const { data: roleRows } = await adminClient
    .from("user_roles")
    .select("role")
    .in("user_id", targetUserIds)
    .in("role", ["admin", "moderator"]);

  if (roleRows && roleRows.length > 0) {
    return {
      ok: true,
      isService: false,
      operatorName,
      userId: user.id,
      profileId: profile.id,
    };
  }

  // 8. Custom page access check (direct table query first, then RPC fallback)
  if (allowedPages.length > 0) {
    const { data: ucpRows } = await adminClient
      .from("user_custom_permissions")
      .select("permission_id, custom_permissions(allowed_pages)")
      .in("user_id", targetUserIds);

    if (ucpRows && ucpRows.length > 0) {
      const grantedPages = new Set<string>();
      for (const row of ucpRows as Array<{
        permission_id?: string | null;
        custom_permissions?: { allowed_pages?: string[] | null } | null;
      }>) {
        const pages = row.custom_permissions?.allowed_pages;
        if (Array.isArray(pages)) {
          for (const p of pages) grantedPages.add(p);
        }
      }

      if (allowedPages.some((p) => grantedPages.has(p))) {
        return {
          ok: true,
          isService: false,
          operatorName,
          userId: user.id,
          profileId: profile.id,
        };
      }
    }

    // Fallback: RPC check for both profile.id and auth user.id
    for (const candidateId of targetUserIds) {
      const { data: hasAccess } = await adminClient.rpc("has_any_page_access", {
        _user_id: candidateId,
        _pages: allowedPages,
      });
      if (hasAccess) {
        return {
          ok: true,
          isService: false,
          operatorName,
          userId: user.id,
          profileId: profile.id,
        };
      }
    }
  }

  return jsonError("Forbidden - Insufficient permissions", 403);
}
