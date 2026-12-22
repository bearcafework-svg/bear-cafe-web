import { fetchReviewServerMeta } from './_lib/review-data.js';

export const config = {
  runtime: 'edge',
};

const DEFAULT_TITLE = 'Bear Café — รวมกลุ่มดิสคอร์ดไทย หาเพื่อนคุย และเซิร์ฟเวอร์น่าอยู่';
const DEFAULT_DESCRIPTION =
  'ค้นหาเซิร์ฟเวอร์ Discord คนไทยทั้งสายคุย เล่นเกม และคอมมูนิตี้หลากหลายสไตล์ พร้อมรีวิวจากสมาชิกจริง โปรโมทเซิร์ฟเวอร์และชวนบอทมินิเกมคุมะฟรี! 🐻☕';
const DEFAULT_THEME_COLOR = '#8C6239';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveThemeColor(highlightColor: string | null): string {
  if (!highlightColor) return DEFAULT_THEME_COLOR;
  return /^#[0-9a-f]{6}$/i.test(highlightColor.trim())
    ? highlightColor.trim()
    : DEFAULT_THEME_COLOR;
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const origin = url.origin;
  const reviewParam = url.searchParams.get('review') ?? '';

  const server = reviewParam
    ? await fetchReviewServerMeta(reviewParam).catch(() => null)
    : null;

  if (!server) {
    const fallbackImage = `${origin}/og-preview.png`;
    const html = `<!doctype html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(DEFAULT_TITLE)}</title>
    <meta name="description" content="${escapeHtml(DEFAULT_DESCRIPTION)}" />
    <meta name="theme-color" content="${DEFAULT_THEME_COLOR}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Bear Café" />
    <meta property="og:title" content="${escapeHtml(DEFAULT_TITLE)}" />
    <meta property="og:description" content="${escapeHtml(DEFAULT_DESCRIPTION)}" />
    <meta property="og:image" content="${escapeHtml(fallbackImage)}" />
    <meta property="og:url" content="${escapeHtml(url.toString())}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(DEFAULT_TITLE)}" />
    <meta name="twitter:description" content="${escapeHtml(DEFAULT_DESCRIPTION)}" />
    <meta name="twitter:image" content="${escapeHtml(fallbackImage)}" />
  </head>
  <body></body>
</html>`;
    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
      },
    });
  }

  const title = `${server.name} • รีวิวและข้อมูลชุมชน`;
  const ratingText =
    server.rating_count > 0 && server.avg_rating !== null
      ? `⭐ ${server.avg_rating}/5 (${server.rating_count} รีวิว)`
      : '⭐ ยังไม่มีรีวิว';
  const memberText =
    server.member_count && server.member_count > 0
      ? `👥 ${server.member_count.toLocaleString('en-US')} สมาชิก`
      : '';
  const statsLine = [ratingText, memberText].filter(Boolean).join(' • ');

  const rawDesc = (server.description || '').replace(/\s+/g, ' ').trim();
  const shortDesc =
    rawDesc.length > 140 ? `${rawDesc.slice(0, 137)}...` : rawDesc;
  const description = shortDesc ? `${statsLine}\n${shortDesc}` : statsLine;

  // Hybrid image strategy:
  // 1) Use server banner directly when available (fast + crisp)
  // 2) Otherwise render custom 1200x630 Bear Café OG Card via /api/review-og-card
  const ogImage = server.banner_url
    ? server.banner_url
    : `${origin}/api/review-og-card?review=${encodeURIComponent(reviewParam)}`;
  const themeColor = resolveThemeColor(server.highlight_color);
  const canonicalUrl = `${origin}/?review=${encodeURIComponent(server.custom_slug || server.id)}`;

  const html = `<!doctype html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="theme-color" content="${escapeHtml(themeColor)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Bear Café Discovery" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(ogImage)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  </head>
  <body></body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
