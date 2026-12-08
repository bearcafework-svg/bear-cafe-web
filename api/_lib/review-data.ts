export interface ReviewServerMeta {
  id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  icon_url: string | null;
  banner_url: string | null;
  highlight_color: string | null;
  is_verified: boolean;
  is_partner: boolean;
  custom_slug: string | null;
  avg_rating: number | null;
  rating_count: number;
}

const DEFAULT_SUPABASE_URL = 'https://fqzhcpzxdlnvhvlqspgc.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZxemhjcHp4ZGxudmh2bHFzcGdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc0MDQ4MjMsImV4cCI6MjEwMjk4MDgyM30._CJYD8aH-KWAlohbPRWj6yDw-YV43Ev3hSAmTY_UFa0';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSupabaseConfig() {
  const url =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL;
  const anonKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_ANON_KEY;
  return { url: url.replace(/\/$/, ''), anonKey };
}

async function supabaseRest<T>(path: string): Promise<T | null> {
  const { url, anonKey } = getSupabaseConfig();
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

const SERVER_SELECT =
  'id,name,description,member_count,icon_url,banner_url,highlight_color,is_verified,is_partner,custom_slug';

export async function fetchReviewServerMeta(
  reviewParam: string
): Promise<ReviewServerMeta | null> {
  const trimmed = reviewParam.trim();
  if (!trimmed) return null;

  const encoded = encodeURIComponent(trimmed);
  let serverRow: any = null;

  // 1. Match by UUID id
  if (UUID_REGEX.test(trimmed)) {
    const rows = await supabaseRest<any[]>(
      `discord_servers?select=${SERVER_SELECT}&id=eq.${encoded}&status=eq.approved&limit=1`
    );
    serverRow = rows?.[0] ?? null;
  }

  // 2. Match by discord_servers.custom_slug
  if (!serverRow) {
    const rows = await supabaseRest<any[]>(
      `discord_servers?select=${SERVER_SELECT}&custom_slug=eq.${encoded}&status=eq.approved&limit=1`
    );
    serverRow = rows?.[0] ?? null;
  }

  // 3. Fallback: match by server_profiles.custom_slug -> server_id
  if (!serverRow) {
    const profiles = await supabaseRest<{ server_id: string }[]>(
      `server_profiles?select=server_id&custom_slug=eq.${encoded}&limit=1`
    );
    const profileServerId = profiles?.[0]?.server_id;
    if (profileServerId) {
      const rows = await supabaseRest<any[]>(
        `discord_servers?select=${SERVER_SELECT}&id=eq.${encodeURIComponent(profileServerId)}&status=eq.approved&limit=1`
      );
      serverRow = rows?.[0] ?? null;
    }
  }

  if (!serverRow) return null;

  // 4. Fetch review ratings for average & count
  const reviews = await supabaseRest<{ rating: number }[]>(
    `server_ratings?select=rating&server_id=eq.${encodeURIComponent(serverRow.id)}`
  );
  const ratingCount = reviews?.length ?? 0;
  const avgRating =
    ratingCount > 0
      ? Number(
          (
            reviews!.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) /
            ratingCount
          ).toFixed(1)
        )
      : null;

  return {
    id: serverRow.id,
    name: serverRow.name,
    description: serverRow.description ?? null,
    member_count: serverRow.member_count ?? null,
    icon_url: serverRow.icon_url ?? null,
    banner_url: serverRow.banner_url ?? null,
    highlight_color: serverRow.highlight_color ?? null,
    is_verified: Boolean(serverRow.is_verified),
    is_partner: Boolean(serverRow.is_partner),
    custom_slug: serverRow.custom_slug ?? null,
    avg_rating: avgRating,
    rating_count: ratingCount,
  };
}
