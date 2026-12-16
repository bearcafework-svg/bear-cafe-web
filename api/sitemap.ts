export const config = {
  runtime: 'edge',
};

const DEFAULT_SITE_URL = 'https://bearcafe4commu.vercel.app';
const DEFAULT_SUPABASE_URL = 'https://fqzhcpzxdlnvhvlqspgc.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZxemhjcHp4ZGxudmh2bHFzcGdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc0MDQ4MjMsImV4cCI6MjEwMjk4MDgyM30._CJYD8aH-KWAlohbPRWj6yDw-YV43Ev3hSAmTY_UFa0';

interface SitemapCategory {
  id: string;
}

interface SitemapServer {
  id: string;
  custom_slug: string | null;
  server_profile?: { custom_slug?: string | null } | null;
  bumped_at: string | null;
  created_at: string | null;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(value?: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

async function fetchSupabaseRest<T>(path: string): Promise<T[]> {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  ).replace(/\/$/, '');
  const anonKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_ANON_KEY;

  try {
    const res = await fetch(`${url}/rest/v1/${path}`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
}

export default async function handler(req: Request): Promise<Response> {
  const reqUrl = new URL(req.url);
  const siteOrigin = (
    process.env.VITE_SITE_URL ||
    (reqUrl.origin.includes('localhost') ? DEFAULT_SITE_URL : reqUrl.origin)
  ).replace(/\/$/, '');

  const [categories, servers] = await Promise.all([
    fetchSupabaseRest<SitemapCategory>(
      'discord_server_categories?select=id&order=sort_order.asc&limit=50',
    ),
    fetchSupabaseRest<SitemapServer>(
      'discord_servers?select=id,custom_slug,server_profile,bumped_at,created_at&status=eq.approved&order=bumped_at.desc&limit=1000',
    ),
  ]);

  const nowIso = new Date().toISOString();

  const staticEntries = [
    { loc: `${siteOrigin}/`, lastmod: nowIso, changefreq: 'hourly', priority: '1.0' },
    { loc: `${siteOrigin}/terms`, lastmod: null, changefreq: 'monthly', priority: '0.3' },
    { loc: `${siteOrigin}/privacy`, lastmod: null, changefreq: 'monthly', priority: '0.3' },
    { loc: `${siteOrigin}/term-of-service`, lastmod: null, changefreq: 'monthly', priority: '0.3' },
    { loc: `${siteOrigin}/privacy-policy`, lastmod: null, changefreq: 'monthly', priority: '0.3' },
  ];

  const categoryEntries = categories.map((cat) => ({
    loc: `${siteOrigin}/servers/category/${encodeURIComponent(cat.id)}`,
    lastmod: nowIso,
    changefreq: 'daily',
    priority: '0.8',
  }));

  const serverEntries = servers.map((srv) => ({
    loc: `${siteOrigin}/servers/${encodeURIComponent(
      srv.custom_slug || srv.server_profile?.custom_slug || srv.id,
    )}`,
    lastmod: toIsoDate(srv.bumped_at) || toIsoDate(srv.created_at),
    changefreq: 'weekly',
    priority: '0.7',
  }));

  const allEntries = [...staticEntries, ...categoryEntries, ...serverEntries];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allEntries
  .map(
    (entry) => `  <url>
    <loc>${escapeXml(entry.loc)}</loc>${
      entry.lastmod ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>` : ''
    }
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
