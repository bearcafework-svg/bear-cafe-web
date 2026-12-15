// src/lib/server-entitlements.ts
// Unified Server Entitlements (Single Source of Truth shared with Kuma Bot)
// Reads from public.v_server_entitlements with graceful fallback to tenant_configs.

import { supabase } from '@/integrations/supabase/client';

export type PremiumSource = 'paid' | 'earned' | 'lifetime' | 'none';

export interface ServerEntitlement {
  guildId: string;
  plan: string;
  isPremium: boolean;
  premiumSource: PremiumSource;
  expiresAt: string | null;
  paidExpiresAt: string | null;
  earnedExpiresAt: string | null;
  earnedDaysMonthKey: string | null;
  earnedDaysThisMonth: number;
  activeStreakDays: number;
  kumaBoostExpiresAt: string | null;
  isKumaBoostActive: boolean;
  planDisplayName: string;
  maxMinigames: number;
  allowHeavyGames: boolean;
  maxStoreItems: number;
  maxCalendarEvents: number;
  allowEventReminders: boolean;
  allowEventSpotlight: boolean;
  allowLiveVoiceRooms: boolean;
  allowCustomSlug: boolean;
  bumpCooldownDays: number;
  extraFeatures: Record<string, unknown>;
}

export const DEFAULT_STANDARD_ENTITLEMENT: Omit<ServerEntitlement, 'guildId'> = {
  plan: 'standard',
  isPremium: false,
  premiumSource: 'none',
  expiresAt: null,
  paidExpiresAt: null,
  earnedExpiresAt: null,
  earnedDaysMonthKey: null,
  earnedDaysThisMonth: 0,
  activeStreakDays: 0,
  kumaBoostExpiresAt: null,
  isKumaBoostActive: false,
  planDisplayName: 'Standard',
  maxMinigames: 5,
  allowHeavyGames: false,
  maxStoreItems: 10,
  maxCalendarEvents: 1,
  allowEventReminders: false,
  allowEventSpotlight: false,
  allowLiveVoiceRooms: false,
  allowCustomSlug: false,
  bumpCooldownDays: 7,
  extraFeatures: {},
};

export function createStandardEntitlement(
  guildId: string,
  overrides?: Partial<ServerEntitlement>
): ServerEntitlement {
  return {
    guildId,
    ...DEFAULT_STANDARD_ENTITLEMENT,
    ...overrides,
  };
}

export function normalizeEntitlementRow(row: any): ServerEntitlement {
  const isPremium = Boolean(row?.is_premium);
  const hasBoost = Boolean(row?.is_kuma_boost_active);
  return {
    guildId: String(row?.guild_id || ''),
    plan: String(row?.effective_plan || (isPremium ? 'premium' : 'standard')),
    isPremium,
    premiumSource: (row?.premium_source as PremiumSource) || (isPremium ? 'paid' : 'none'),
    expiresAt: row?.effective_expires_at ?? null,
    paidExpiresAt: row?.paid_expires_at ?? null,
    earnedExpiresAt: row?.earned_expires_at ?? null,
    earnedDaysMonthKey: row?.earned_days_month_key ?? null,
    earnedDaysThisMonth: Number(row?.earned_days_this_month) || 0,
    activeStreakDays: Number(row?.active_streak_days) || 0,
    kumaBoostExpiresAt: row?.kuma_boost_expires_at ?? null,
    isKumaBoostActive: hasBoost,
    planDisplayName: String(row?.plan_display_name || (isPremium ? 'Bear Café Premium' : 'Standard')),
    maxMinigames: Number(row?.max_minigames) || (isPremium ? 99 : 5),
    allowHeavyGames: Boolean(row?.allow_heavy_games),
    maxStoreItems: Number(row?.max_store_items) || (isPremium ? 30 : 10),
    maxCalendarEvents: Number(row?.max_calendar_events) || (isPremium ? 3 : 1),
    allowEventReminders: Boolean(row?.allow_event_reminders),
    allowEventSpotlight: Boolean(row?.allow_event_spotlight),
    allowLiveVoiceRooms: Boolean(row?.allow_live_voice_rooms),
    allowCustomSlug: Boolean(row?.allow_custom_slug),
    bumpCooldownDays: Number(row?.effective_bump_cooldown_days) || (isPremium || hasBoost ? 3 : 7),
    extraFeatures:
      row?.extra_features && typeof row.extra_features === 'object' ? row.extra_features : {},
  };
}

/**
 * Fetch all server entitlements for a list of guild IDs in one batch query.
 * Automatically falls back to legacy tenant_configs if v_server_entitlements is not yet deployed.
 */
export async function fetchServerEntitlementsMap(
  guildIds: string[]
): Promise<Map<string, ServerEntitlement>> {
  const map = new Map<string, ServerEntitlement>();
  const uniqueIds = Array.from(new Set(guildIds.filter(Boolean)));
  if (uniqueIds.length === 0) return map;

  try {
    const { data, error } = await (supabase
      .from('v_server_entitlements' as any)
      .select('*')
      .in('guild_id', uniqueIds) as any);

    if (!error && Array.isArray(data)) {
      data.forEach((row: any) => {
        if (row?.guild_id) {
          map.set(String(row.guild_id), normalizeEntitlementRow(row));
        }
      });
      return map;
    }

    // Fallback to legacy tenant_configs
    const { data: legacyRows } = await (supabase
      .from('tenant_configs' as any)
      .select('guild_id, plan, expires_at')
      .in('guild_id', uniqueIds) as any);

    const now = Date.now();
    if (Array.isArray(legacyRows)) {
      legacyRows.forEach((t: any) => {
        if (!t?.guild_id) return;
        const isPremium =
          t.plan === 'premium' &&
          (!t.expires_at || new Date(t.expires_at).getTime() > now);
        map.set(
          String(t.guild_id),
          createStandardEntitlement(String(t.guild_id), {
            plan: isPremium ? 'premium' : 'standard',
            isPremium,
            premiumSource: isPremium ? (t.expires_at ? 'paid' : 'lifetime') : 'none',
            expiresAt: t.expires_at ?? null,
            paidExpiresAt: isPremium ? (t.expires_at ?? null) : null,
            planDisplayName: isPremium ? 'Bear Café Premium' : 'Standard',
            maxMinigames: isPremium ? 99 : 5,
            allowHeavyGames: isPremium,
            maxStoreItems: isPremium ? 30 : 10,
            maxCalendarEvents: isPremium ? 3 : 1,
            allowEventReminders: isPremium,
            allowEventSpotlight: isPremium,
            allowLiveVoiceRooms: isPremium,
            allowCustomSlug: isPremium,
            bumpCooldownDays: isPremium ? 3 : 7,
          })
        );
      });
    }
  } catch {
    // Graceful silent fallback
  }

  return map;
}

export async function fetchSingleServerEntitlement(
  guildId: string | null | undefined
): Promise<ServerEntitlement> {
  if (!guildId) return createStandardEntitlement('');
  const map = await fetchServerEntitlementsMap([guildId]);
  return map.get(guildId) || createStandardEntitlement(guildId);
}

export function formatPremiumSourceLabel(source: PremiumSource): string {
  switch (source) {
    case 'lifetime':
      return 'Premium ถาวร';
    case 'paid':
      return 'Paid Premium';
    case 'earned':
      return 'Earned Premium (ฟรีจากกิจกรรม)';
    default:
      return 'Standard';
  }
}
