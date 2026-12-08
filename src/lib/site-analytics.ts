import { supabase } from '@/integrations/supabase/client';

const VISITOR_KEY = 'bear_cafe_visitor_id';
const SESSION_KEY = 'bear_cafe_visit_session_id';

export interface SiteDailyTraffic {
  date: string;
  visits: number;
  unique_visitors: number;
}

export interface SiteTopPath {
  path: string;
  visits: number;
  unique_visitors: number;
}

export interface SiteTrafficSummary {
  total_visits: number;
  unique_visitors: number;
  today_visits: number;
  today_unique_visitors: number;
  period_visits: number;
  period_unique_visitors: number;
  period_days: number;
  daily: SiteDailyTraffic[];
  top_paths: SiteTopPath[];
}

interface AnalyticsUserLike {
  discord_id?: string | null;
  is_admin?: boolean;
  is_owner?: boolean;
  allowed_pages?: string[] | null;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 11)}_${Date.now().toString(36)}`;
}

function getOrCreateStorageId(storage: Storage, key: string, prefix: string): string {
  try {
    let id = storage.getItem(key);
    if (!id || id.length < 8) {
      id = generateId(prefix);
      storage.setItem(key, id);
    }
    return id.slice(0, 80);
  } catch {
    return generateId(prefix).slice(0, 80);
  }
}

export function isStaffUser(user?: AnalyticsUserLike | null): boolean {
  if (!user) return false;
  return Boolean(
    user.is_owner ||
      user.is_admin ||
      (user.allowed_pages && user.allowed_pages.length > 0)
  );
}

let lastTrackedPath = '';
let lastTrackedAt = 0;

/**
 * Record a single public page view, skipping /admin routes and Staff accounts.
 */
export async function trackSitePageView(
  pathname: string,
  user?: AnalyticsUserLike | null
): Promise<void> {
  try {
    const cleanPath = (pathname || '/').trim().slice(0, 200) || '/';
    if (cleanPath.startsWith('/admin')) return;
    if (isStaffUser(user)) return;

    const now = Date.now();
    if (cleanPath === lastTrackedPath && now - lastTrackedAt < 5000) {
      return;
    }
    lastTrackedPath = cleanPath;
    lastTrackedAt = now;

    const visitorId = getOrCreateStorageId(window.localStorage, VISITOR_KEY, 'vis');
    const sessionId = getOrCreateStorageId(window.sessionStorage, SESSION_KEY, 'ses');

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.from('site_page_views' as any).insert({
      visitor_id: visitorId,
      session_id: sessionId,
      user_id: user?.discord_id || null,
      path: cleanPath,
    }) as any);
  } catch (err) {
    console.debug('[SiteAnalytics]', err);
  }
}

export async function fetchSiteTrafficSummary(days = 30): Promise<SiteTrafficSummary | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('get_site_traffic_summary', {
    p_days: days,
  });

  if (error) {
    throw error;
  }

  return (data as SiteTrafficSummary) || null;
}
