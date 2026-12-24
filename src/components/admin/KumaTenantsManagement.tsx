import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AdminPageSection,
  AdminToolbar,
  AdminSearch,
  AdminDataTable,
  AdminTable,
  AdminTableHeader,
  AdminTableBody,
  AdminTableHead,
  AdminTableRow,
  AdminTableCell,
  AdminStatusBadge,
  AdminEmptyState,
  AdminConfirmDialog,
  AdminPagination,
} from '@/components/admin/ui';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import {
  Bot,
  Crown,
  RefreshCw,
  Plus,
  Calendar,
  AlertTriangle,
  Gamepad2,
  Trash2,
  Sparkles,
  Copy,
  Check,
  Server,
  Users,
  ExternalLink,
  Link2,
  BarChart3,
  Flame,
  Trophy,
  Activity,
  MoreHorizontal,
  Eye,
  ArrowUpDown,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { KumaUsageAnalyticsSection } from './KumaUsageAnalyticsSection';
import { cn } from '@/lib/utils';

interface TenantConfig {
  guild_id: string;
  guild_name: string | null;
  status: string | null;
  plan: string | null;
  expires_at: string | null;
  icon_url?: string | null;
  member_count?: number | null;
  owner_id?: string | null;
  owner_name?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  invite_url?: string | null;
}

interface TenantChannel {
  id: number;
  guild_id: string;
  game_id: number;
  channel_id: string;
  channel_name?: string | null;
  created_at?: string | null;
}

interface GuildStatSummary {
  guild_id: string;
  channel_count: number;
  player_count: number;
  total_wins: number;
  total_points: number;
}

interface TopGlobalPlayer {
  guild_id: string;
  user_id: string;
  points: number;
  wins: number;
}

interface SummaryRpcPayload {
  guild_stats: GuildStatSummary[];
  top_global_players: TopGlobalPlayer[];
  popular_games: { game_id: number; channel_count: number }[];
  totals: {
    total_channels: number;
    total_players: number;
    total_wins: number;
    total_points: number;
    active_guilds_count: number;
  };
  recent_lifecycle_7d?: {
    joins: number;
    leaves: number;
  };
}

type QuickFilter = 'all' | 'premium' | 'expiring' | 'active_games' | 'no_games' | 'left';
type SortKey = 'newest' | 'members' | 'players' | 'expiring';

const PAGE_SIZE = 20;

const GAME_NAMES: Record<number, { name: string; icon: string; short: string }> = {
  1: { name: 'เติมคำภาษาไทย', icon: '🇹🇭', short: 'เติมคำไทย' },
  2: { name: 'เติมคำภาษาอังกฤษ', icon: '🔤', short: 'เติมคำ ENG' },
  3: { name: 'คิดเลขเร็ว', icon: '🔢', short: 'คิดเลข' },
  4: { name: 'ทายคำใบ้ลับ', icon: '🕵️', short: 'ทายคำใบ้' },
  5: { name: 'ฟังเสียงภาษาอังกฤษ', icon: '🎧', short: 'ฟังเสียง ENG' },
  6: { name: 'แข่งพิมพ์ไวภาษาไทย', icon: '⚡', short: 'พิมพ์ไวไทย' },
  7: { name: 'แข่งพิมพ์ไวภาษาอังกฤษ', icon: '⌨️', short: 'พิมพ์ไว ENG' },
  8: { name: 'แปลศัพท์อังกฤษเป็นไทย', icon: '📖', short: 'แปล EN->TH' },
  9: { name: 'แปลศัพท์ไทยเป็นอังกฤษ', icon: '🌐', short: 'แปล TH->EN' },
  10: { name: 'เกมพยางค์ต่อพยางค์', icon: '🔗', short: 'ต่อพยางค์' },
  11: { name: 'ฟังเสียงภาษาไทย', icon: '🔊', short: 'ฟังเสียงไทย' },
  12: { name: 'ทายจริงหรือเท็จ (OX)', icon: '❓', short: 'จริง/เท็จ' },
  13: { name: 'เรียงประโยคภาษาอังกฤษ', icon: '🧩', short: 'เรียงประโยค' },
  15: { name: 'ทายธงประเทศ', icon: '🚩', short: 'ทายธง' },
  16: { name: 'นับจำนวนอีโมจิ', icon: '🔢', short: 'นับอีโมจิ' },
  17: { name: 'แก้สมการ & ลำดับคณิต', icon: '🧮', short: 'แก้สมการ' },
  18: { name: 'สำนวนไทย & สุภาษิต', icon: '📜', short: 'สำนวน/สุภาษิต' },
  19: { name: 'ทายจังหวัดไทย', icon: '📍', short: 'จังหวัดไทย' },
  20: { name: 'ทายสีจากการผสม', icon: '🎨', short: 'ผสมสี' },
};

function isTenantActive(tenant: TenantConfig): boolean {
  return tenant.status !== 'left';
}

function isTenantPremiumActive(tenant: TenantConfig): boolean {
  if (tenant.plan !== 'premium') return false;
  if (!tenant.expires_at) return true;
  return new Date(tenant.expires_at).getTime() > Date.now();
}

function getRemainingDays(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function KumaTenantsManagement() {
  const { toast } = useToast();

  // Core data (fast parallel fetch — no multi-thousand-row loops!)
  const [tenants, setTenants] = useState<TenantConfig[]>([]);
  const [summaryData, setSummaryData] = useState<SummaryRpcPayload>({
    guild_stats: [],
    top_global_players: [],
    popular_games: [],
    totals: {
      total_channels: 0,
      total_players: 0,
      total_wins: 0,
      total_points: 0,
      active_guilds_count: 0,
    },
    recent_lifecycle_7d: { joins: 0, leaves: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Tabs (lazy-load Usage tab only on first visit)
  const [activeTab, setActiveTab] = useState<'servers' | 'usage' | 'rankings'>('servers');
  const [usageTabVisited, setUsageTabVisited] = useState(false);

  // Filters, Sorting & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [currentPage, setCurrentPage] = useState(1);

  // Unified Server Detail Modal (On-Demand fetch for 1 guild only)
  const [detailTenant, setDetailTenant] = useState<TenantConfig | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailChannels, setDetailChannels] = useState<TenantChannel[]>([]);
  const [detailScores, setDetailScores] = useState<{ user_id: string; points: number; wins: number }[]>([]);
  const [detailLiveSessions, setDetailLiveSessions] = useState(0);
  const [deletingChannelId, setDeletingChannelId] = useState<number | null>(null);

  // Premium Modal
  const [isPremiumModalOpen, setIsPremiumModalOpen] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<TenantConfig | null>(null);
  const [premiumDays, setPremiumDays] = useState<number>(30);
  const [customDays, setCustomDays] = useState<string>('30');
  const [isSavingPremium, setIsSavingPremium] = useState(false);

  // Downgrade Confirm Dialog
  const [isDowngradeDialogOpen, setIsDowngradeDialogOpen] = useState(false);
  const [downgradeTarget, setDowngradeTarget] = useState<TenantConfig | null>(null);
  const [isDowngrading, setIsDowngrading] = useState(false);

  // Add Tenant Dialog
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newGuildId, setNewGuildId] = useState('');
  const [newGuildName, setNewGuildName] = useState('');
  const [newInviteUrl, setNewInviteUrl] = useState('');
  const [newPlan, setNewPlan] = useState<'standard' | 'premium'>('standard');
  const [newDays, setNewDays] = useState<number>(30);
  const [isCreatingTenant, setIsCreatingTenant] = useState(false);

  // Edit Invite Dialog
  const [isEditInviteOpen, setIsEditInviteOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<TenantConfig | null>(null);
  const [editInviteUrl, setEditInviteUrl] = useState('');
  const [isSavingInvite, setIsSavingInvite] = useState(false);

  // Copy Feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // ── Fast Parallel Fetch (RPC + tenant_configs) with Graceful Fallback ──────
  const fetchData = useCallback(async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sb = supabase as any;
      const [configsRes, rpcRes] = await Promise.all([
        sb
          .from('tenant_configs')
          .select('*')
          .order('created_at', { ascending: false, nullsFirst: false }),
        sb.rpc('get_kuma_tenants_summary'),
      ]);

      if (configsRes.error) throw configsRes.error;
      setTenants((configsRes.data || []) as TenantConfig[]);

      if (!rpcRes.error && rpcRes.data) {
        setSummaryData(rpcRes.data as SummaryRpcPayload);
      } else {
        // Lightweight fallback if SQL RPC migration hasn't been applied yet
        const [chRes, scRes] = await Promise.all([
          sb.from('tenant_minigame_channels').select('guild_id, game_id').limit(1000),
          sb
            .from('tenant_minigame_scores')
            .select('guild_id, user_id, points, wins')
            .order('points', { ascending: false })
            .limit(1000),
        ]);

        const chRows = (chRes.data || []) as { guild_id: string; game_id: number }[];
        const scRows = (scRes.data || []) as TopGlobalPlayer[];

        const map = new Map<string, GuildStatSummary>();
        const gameCountMap = new Map<number, number>();
        for (const c of chRows) {
          const cur = map.get(c.guild_id) || {
            guild_id: c.guild_id,
            channel_count: 0,
            player_count: 0,
            total_wins: 0,
            total_points: 0,
          };
          cur.channel_count += 1;
          map.set(c.guild_id, cur);
          gameCountMap.set(c.game_id, (gameCountMap.get(c.game_id) || 0) + 1);
        }

        let totalWins = 0;
        let totalPoints = 0;
        const activeSet = new Set<string>();
        for (const s of scRows) {
          const cur = map.get(s.guild_id) || {
            guild_id: s.guild_id,
            channel_count: 0,
            player_count: 0,
            total_wins: 0,
            total_points: 0,
          };
          cur.player_count += 1;
          cur.total_wins += Number(s.wins) || 0;
          cur.total_points += Number(s.points) || 0;
          map.set(s.guild_id, cur);
          totalWins += Number(s.wins) || 0;
          totalPoints += Number(s.points) || 0;
          activeSet.add(s.guild_id);
        }

        setSummaryData({
          guild_stats: [...map.values()],
          top_global_players: scRows.slice(0, 10),
          popular_games: [...gameCountMap.entries()]
            .map(([game_id, channel_count]) => ({ game_id, channel_count }))
            .sort((a, b) => b.channel_count - a.channel_count),
          totals: {
            total_channels: chRows.length,
            total_players: scRows.length,
            total_wins: totalWins,
            total_points: totalPoints,
            active_guilds_count: activeSet.size,
          },
          recent_lifecycle_7d: { joins: 0, leaves: 0 },
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'โปรดตรวจสอบการเชื่อมต่อฐานข้อมูล';
      console.error('[KumaTenants] Fetch error:', msg);
      toast({
        title: 'โหลดข้อมูลไม่สำเร็จ',
        description: msg,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Reset to page 1 when filters/search/sort change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, quickFilter, sortBy]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 1800);
    toast({ title: 'คัดลอกแล้ว', description: text });
  };

  // ── O(1) Lookup Maps (Zero nested .filter() during render!) ────────────────
  const guildStatsMap = useMemo(() => {
    const map = new Map<string, GuildStatSummary>();
    for (const row of summaryData.guild_stats || []) {
      map.set(row.guild_id, row);
    }
    return map;
  }, [summaryData.guild_stats]);

  const tenantByIdMap = useMemo(() => {
    const map = new Map<string, TenantConfig>();
    for (const t of tenants) {
      map.set(t.guild_id, t);
    }
    return map;
  }, [tenants]);

  // ── Aggregated KPIs & Counts (Active guilds only; left guilds counted separately) ──
  const stats = useMemo(() => {
    let totalMembers = 0;
    let premiumActive = 0;
    let expiringSoonCount = 0;
    let withGamesCount = 0;
    let activeCount = 0;
    let leftCount = 0;

    for (const t of tenants) {
      if (!isTenantActive(t)) {
        leftCount += 1;
        continue;
      }
      activeCount += 1;
      totalMembers += Number(t.member_count) || 0;
      const prem = isTenantPremiumActive(t);
      if (prem) {
        premiumActive += 1;
        const rem = getRemainingDays(t.expires_at);
        if (rem !== null && rem <= 7) expiringSoonCount += 1;
      }
      const gStat = guildStatsMap.get(t.guild_id);
      if ((gStat?.channel_count || 0) > 0) withGamesCount += 1;
    }

    const total = activeCount;
    const adoptionRate = total > 0 ? Math.round((withGamesCount / total) * 100) : 0;

    return {
      total,
      leftCount,
      totalMembers,
      premiumActive,
      expiringSoonCount,
      withGamesCount,
      noGamesCount: total - withGamesCount,
      adoptionRate,
      totalChannels: summaryData.totals?.total_channels || 0,
      joins7d: summaryData.recent_lifecycle_7d?.joins || 0,
      leaves7d: summaryData.recent_lifecycle_7d?.leaves || 0,
    };
  }, [tenants, guildStatsMap, summaryData]);

  // ── Filtered, Sorted & Paginated Tenants ───────────────────────────────────
  const filteredTenants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched = tenants.filter((t) => {
      const isActive = isTenantActive(t);
      if (quickFilter === 'left') {
        if (isActive) return false;
      } else {
        if (!isActive) return false;
      }

      const isPrem = isTenantPremiumActive(t);
      const rem = getRemainingDays(t.expires_at);
      const gStat = guildStatsMap.get(t.guild_id);
      const hasGames = (gStat?.channel_count || 0) > 0;

      if (quickFilter === 'premium' && !isPrem) return false;
      if (quickFilter === 'expiring' && !(isPrem && rem !== null && rem <= 7)) return false;
      if (quickFilter === 'active_games' && !hasGames) return false;
      if (quickFilter === 'no_games' && hasGames) return false;

      if (q) {
        const nameMatch = (t.guild_name || '').toLowerCase().includes(q);
        const idMatch = t.guild_id.toLowerCase().includes(q);
        const ownerMatch = (t.owner_name || '').toLowerCase().includes(q);
        if (!nameMatch && !idMatch && !ownerMatch) return false;
      }
      return true;
    });

    return [...matched].sort((a, b) => {
      if (sortBy === 'members') {
        return (b.member_count || 0) - (a.member_count || 0);
      }
      if (sortBy === 'players') {
        const pa = guildStatsMap.get(a.guild_id)?.player_count || 0;
        const pb = guildStatsMap.get(b.guild_id)?.player_count || 0;
        return pb - pa;
      }
      if (sortBy === 'expiring') {
        const aPrem = isTenantPremiumActive(a);
        const bPrem = isTenantPremiumActive(b);
        if (aPrem !== bPrem) return aPrem ? -1 : 1;
        const ra = getRemainingDays(a.expires_at) ?? 99999;
        const rb = getRemainingDays(b.expires_at) ?? 99999;
        return ra - rb;
      }
      // newest
      const da = new Date(a.created_at || a.updated_at || 0).getTime();
      const db = new Date(b.created_at || b.updated_at || 0).getTime();
      return db - da;
    });
  }, [tenants, searchQuery, quickFilter, sortBy, guildStatsMap]);

  const totalPages = Math.max(1, Math.ceil(filteredTenants.length / PAGE_SIZE));
  const paginatedTenants = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredTenants.slice(start, start + PAGE_SIZE);
  }, [filteredTenants, currentPage]);

  // ── Rankings Data (Tab 3) ──────────────────────────────────────────────────
  const serverRankings = useMemo(() => {
    return [...(summaryData.guild_stats || [])]
      .filter((g) => g.total_wins > 0 || g.player_count > 0)
      .sort((a, b) => b.total_wins - a.total_wins)
      .slice(0, 15)
      .map((stat) => {
        const t = tenantByIdMap.get(stat.guild_id);
        return {
          ...stat,
          guild_name: t?.guild_name || `Server ${stat.guild_id}`,
          icon_url: t?.icon_url || null,
        };
      });
  }, [summaryData.guild_stats, tenantByIdMap]);

  const topGlobalPlayers = useMemo(() => {
    return (summaryData.top_global_players || []).map((p) => {
      const t = tenantByIdMap.get(p.guild_id);
      return {
        ...p,
        guild_name: t?.guild_name || p.guild_id,
      };
    });
  }, [summaryData.top_global_players, tenantByIdMap]);

  const maxServerWins = serverRankings[0]?.total_wins || 1;

  // ── Unified Server Detail Modal (On-Demand Load for 1 Guild Only) ──────────
  const openServerDetail = async (tenant: TenantConfig) => {
    setDetailTenant(tenant);
    setIsDetailOpen(true);
    setDetailLoading(true);
    setDetailChannels([]);
    setDetailScores([]);
    setDetailLiveSessions(0);

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sb = supabase as any;
      const [chRes, scRes, liveRes] = await Promise.all([
        sb
          .from('tenant_minigame_channels')
          .select('*')
          .eq('guild_id', tenant.guild_id)
          .order('game_id', { ascending: true }),
        sb
          .from('tenant_minigame_scores')
          .select('user_id, points, wins')
          .eq('guild_id', tenant.guild_id)
          .order('points', { ascending: false })
          .limit(10),
        sb
          .from('tenant_minigame_active_sessions')
          .select('*', { count: 'exact', head: true })
          .eq('guild_id', tenant.guild_id),
      ]);

      setDetailChannels((chRes.data || []) as TenantChannel[]);
      setDetailScores((scRes.data || []) as { user_id: string; points: number; wins: number }[]);
      setDetailLiveSessions(liveRes.count || 0);
    } catch (err: unknown) {
      console.error('[KumaTenants] Detail fetch error:', err);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDeleteChannel = async (channelRow: TenantChannel) => {
    setDeletingChannelId(channelRow.id);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from('tenant_minigame_channels')
        .delete()
        .eq('id', channelRow.id);

      if (error) throw error;
      setDetailChannels((prev) => prev.filter((c) => c.id !== channelRow.id));
      toast({ title: 'ลบการผูกห้องเกมแล้ว' });
      fetchData();
    } catch (err: unknown) {
      toast({
        title: 'ลบห้องไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
        variant: 'destructive',
      });
    } finally {
      setDeletingChannelId(null);
    }
  };

  // ── Premium / Downgrade / Add / Invite Handlers ────────────────────────────
  const openPremiumModal = (tenant: TenantConfig) => {
    setSelectedTenant(tenant);
    setPremiumDays(30);
    setCustomDays('30');
    setIsPremiumModalOpen(true);
  };

  const previewNewExpiry = useMemo(() => {
    const days = parseInt(customDays, 10) || premiumDays || 30;
    let baseTime = Date.now();
    if (selectedTenant?.expires_at) {
      const existing = new Date(selectedTenant.expires_at).getTime();
      if (existing > baseTime) baseTime = existing;
    }
    return new Date(baseTime + days * 24 * 60 * 60 * 1000);
  }, [selectedTenant, customDays, premiumDays]);

  const handleSavePremium = async () => {
    if (!selectedTenant) return;
    setIsSavingPremium(true);
    try {
      const days = parseInt(customDays, 10) || premiumDays || 30;
      let baseTime = Date.now();
      if (selectedTenant.expires_at) {
        const existing = new Date(selectedTenant.expires_at).getTime();
        if (existing > baseTime) baseTime = existing;
      }
      const newExpiresAt = new Date(baseTime + days * 24 * 60 * 60 * 1000).toISOString();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: rpcErr } = await (supabase as any).rpc('grant_server_premium', {
        p_guild_id: selectedTenant.guild_id,
        p_source: 'admin_grant',
        p_plan_code: 'premium',
        p_days: days,
        p_set_lifetime: false,
      });

      if (rpcErr) {
        // Fallback for environments before unified entitlement migration
        const { error } = await (supabase as any)
          .from('tenant_configs')
          .update({
            plan: 'premium',
            status: 'active',
            expires_at: newExpiresAt,
            updated_at: new Date().toISOString(),
          })
          .eq('guild_id', selectedTenant.guild_id);

        if (error) throw error;
      }

      toast({
        title: 'บันทึกสิทธิ์ Premium สำเร็จ',
        description: `ต่ออายุ ${days} วัน ให้กับ ${selectedTenant.guild_name || selectedTenant.guild_id}`,
      });
      setIsPremiumModalOpen(false);
      await fetchData();
    } catch (err: unknown) {
      toast({
        title: 'บันทึกสิทธิ์ไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
        variant: 'destructive',
      });
    } finally {
      setIsSavingPremium(false);
    }
  };

  const handleConfirmDowngrade = async () => {
    if (!downgradeTarget) return;
    setIsDowngrading(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: rpcErr } = await (supabase as any).rpc('grant_server_premium', {
        p_guild_id: downgradeTarget.guild_id,
        p_source: 'revoke',
        p_plan_code: 'standard',
        p_days: 0,
        p_set_lifetime: false,
      });

      if (rpcErr) {
        const { error } = await (supabase as any)
          .from('tenant_configs')
          .update({
            plan: 'standard',
            status: 'active',
            expires_at: null,
            updated_at: new Date().toISOString(),
          })
          .eq('guild_id', downgradeTarget.guild_id);

        if (error) throw error;
      }
      toast({
        title: 'ปรับลดเป็น Standard สำเร็จ',
        description: `ยกเลิกสิทธิ์ Premium ของ ${downgradeTarget.guild_name || downgradeTarget.guild_id}`,
      });
      setIsDowngradeDialogOpen(false);
      await fetchData();
    } catch (err: unknown) {
      toast({
        title: 'ปรับลดแผนไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
        variant: 'destructive',
      });
    } finally {
      setIsDowngrading(false);
    }
  };

  const handleCreateTenant = async () => {
    if (!newGuildId.trim()) {
      toast({ title: 'กรุณากรอก Guild ID', variant: 'destructive' });
      return;
    }
    setIsCreatingTenant(true);
    try {
      const expiresAt =
        newPlan === 'premium'
          ? new Date(Date.now() + newDays * 24 * 60 * 60 * 1000).toISOString()
          : null;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from('tenant_configs')
        .upsert(
          {
            guild_id: newGuildId.trim(),
            guild_name: newGuildName.trim() || `Server ${newGuildId.trim()}`,
            invite_url: newInviteUrl.trim() || null,
            plan: newPlan,
            status: 'active',
            expires_at: expiresAt,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'guild_id' }
        );

      if (error) throw error;

      toast({ title: 'เพิ่มเซิร์ฟเวอร์สำเร็จ' });
      setIsAddModalOpen(false);
      setNewGuildId('');
      setNewGuildName('');
      setNewInviteUrl('');
      setNewPlan('standard');
      setNewDays(30);
      await fetchData();
    } catch (err: unknown) {
      toast({
        title: 'เพิ่มเซิร์ฟเวอร์ไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
        variant: 'destructive',
      });
    } finally {
      setIsCreatingTenant(false);
    }
  };

  const openEditInviteModal = (tenant: TenantConfig) => {
    setEditingTenant(tenant);
    setEditInviteUrl(tenant.invite_url || '');
    setIsEditInviteOpen(true);
  };

  const handleSaveInvite = async () => {
    if (!editingTenant) return;
    setIsSavingInvite(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from('tenant_configs')
        .update({
          invite_url: editInviteUrl.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('guild_id', editingTenant.guild_id);

      if (error) throw error;
      toast({ title: 'บันทึกลิงก์เชิญสำเร็จ' });
      setIsEditInviteOpen(false);
      await fetchData();
    } catch (err: unknown) {
      toast({
        title: 'บันทึกลิงก์ไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
        variant: 'destructive',
      });
    } finally {
      setIsSavingInvite(false);
    }
  };

  const quickFilterPills: { key: QuickFilter; label: string; count: number; highlight?: boolean }[] = [
    { key: 'all', label: 'ทั้งหมด', count: stats.total },
    { key: 'premium', label: '👑 Premium', count: stats.premiumActive },
    {
      key: 'expiring',
      label: '⚠️ ใกล้หมดอายุ (≤7 วัน)',
      count: stats.expiringSoonCount,
      highlight: stats.expiringSoonCount > 0,
    },
    { key: 'active_games', label: '🎮 เปิดเกมแล้ว', count: stats.withGamesCount },
    { key: 'no_games', label: '💤 ยังไม่เปิดเกม', count: stats.noGamesCount },
    ...(stats.leftCount > 0 ? [{ key: 'left' as QuickFilter, label: '🚪 บอทออกแล้ว', count: stats.leftCount }] : []),
  ];

  return (
    <div className="space-y-5">
      {/* ── Header ── */}
      <div className="rounded-[var(--admin-radius-section)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-5 sm:p-6 shadow-sm">
        <AdminToolbar
          left={
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-warning-bg)] flex items-center justify-center border border-[var(--admin-status-warning-border)] text-[var(--admin-status-warning-text)] shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[var(--admin-text-primary)] flex items-center gap-2">
                  จัดการ Kuma Tenants
                  <Badge
                    variant="outline"
                    className="text-xs font-normal border-[var(--admin-status-warning-border)] text-[var(--admin-status-warning-text)] bg-[var(--admin-status-warning-bg)] px-2 py-0.5 rounded-[var(--admin-radius-badge)]"
                  >
                    Multi-Tenant
                  </Badge>
                </h1>
                <p className="text-xs text-[var(--admin-text-muted)] mt-0.5">
                  ติดตามเซิร์ฟเวอร์ที่ติดตั้งบอทคุมะ สิทธิ์ Premium การใช้งานรายวัน และอันดับมินิเกม
                </p>
              </div>
            </div>
          }
          actions={
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                disabled={refreshing}
                className="h-9 gap-1.5 text-xs rounded-[var(--admin-radius-control)] text-[var(--admin-text-secondary)] hover:text-[var(--admin-text-primary)]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                รีเฟรช
              </Button>

              <Button
                size="sm"
                onClick={() => setIsAddModalOpen(true)}
                className="h-9 gap-1.5 text-xs rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มเซิร์ฟเวอร์
              </Button>
            </div>
          }
        />
      </div>

      {/* ── 4 Unified KPI Cards (No duplicated KPI blocks across tabs) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-[var(--admin-text-muted)] font-medium">เซิร์ฟเวอร์ที่บอทอยู่จริง</div>
            <div className="text-2xl font-bold tracking-tight text-[var(--admin-text-primary)] mt-0.5">
              {stats.total.toLocaleString()}
            </div>
            {(stats.joins7d > 0 || stats.leaves7d > 0 || stats.leftCount > 0) && (
              <div className="text-xs text-[var(--admin-text-muted)] mt-0.5 flex items-center gap-2 flex-wrap">
                {(stats.joins7d > 0 || stats.leaves7d > 0) && (
                  <>
                    <span className="text-[var(--admin-status-success-text)]">+{stats.joins7d}</span>
                    <span className="text-[var(--admin-status-danger-text)]">-{stats.leaves7d}</span>
                    <span>(7 วัน)</span>
                  </>
                )}
                {stats.leftCount > 0 && (
                  <span className="opacity-80">· ออกแล้ว {stats.leftCount.toLocaleString()}</span>
                )}
              </div>
            )}
          </div>
          <div className="w-9 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent-primary)] flex items-center justify-center shrink-0">
            <Server className="w-4 h-4" />
          </div>
        </div>

        <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-[var(--admin-text-muted)] font-medium">สมาชิกในระบบรวม</div>
            <div className="text-2xl font-bold tracking-tight text-[var(--admin-status-success-text)] mt-0.5">
              {stats.totalMembers.toLocaleString()}
            </div>
            <div className="text-xs text-[var(--admin-text-muted)] mt-0.5">
              ผู้เล่นเกม {(summaryData.totals?.total_players || 0).toLocaleString()} คน
            </div>
          </div>
          <div className="w-9 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success-text)] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
        </div>

        <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-[var(--admin-status-warning-text)] font-medium flex items-center gap-1">
              <Crown className="w-3 h-3" /> แผน Premium
            </div>
            <div className="text-2xl font-bold tracking-tight text-[var(--admin-status-warning-text)] mt-0.5">
              {stats.premiumActive}
              <span className="text-xs font-normal text-[var(--admin-text-muted)] ml-1.5">/ {stats.total}</span>
            </div>
            {stats.expiringSoonCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('servers');
                  setQuickFilter('expiring');
                }}
                className="text-xs text-[var(--admin-status-warning-text)] hover:underline mt-0.5 font-medium cursor-pointer"
              >
                ⚠️ ใกล้หมดอายุ {stats.expiringSoonCount} กิลด์
              </button>
            ) : (
              <div className="text-xs text-[var(--admin-text-muted)] mt-0.5">ปกติทุกเซิร์ฟเวอร์</div>
            )}
          </div>
          <div className="w-9 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
        </div>

        <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-[var(--admin-text-muted)] font-medium">อัตราการเปิดเล่นเกม</div>
            <div className="text-2xl font-bold tracking-tight text-[var(--admin-text-primary)] mt-0.5">
              {stats.adoptionRate}%
              <span className="text-xs font-normal text-[var(--admin-text-muted)] ml-1.5">
                ({stats.withGamesCount}/{stats.total})
              </span>
            </div>
            <div className="text-xs text-[var(--admin-text-muted)] mt-0.5">
              เปิดอยู่ {stats.totalChannels.toLocaleString()} ห้องเกม
            </div>
          </div>
          <div className="w-9 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent-primary)] flex items-center justify-center shrink-0">
            <Gamepad2 className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* ── 3 Clean Tabs ── */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          const next = val as 'servers' | 'usage' | 'rankings';
          setActiveTab(next);
          if (next === 'usage') setUsageTabVisited(true);
        }}
        className="space-y-4"
      >
        <TabsList className="bg-[var(--admin-surface-subtle)] p-1 border border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] flex-wrap h-auto">
          <TabsTrigger
            value="servers"
            className="gap-2 text-xs rounded-[calc(var(--admin-radius-control)-4px)] data-[state=active]:bg-[var(--admin-surface-card)]"
          >
            <Server className="w-3.5 h-3.5 shrink-0" />
            <span>เซิร์ฟเวอร์ ({stats.total})</span>
          </TabsTrigger>
          <TabsTrigger
            value="usage"
            className="gap-2 text-xs rounded-[calc(var(--admin-radius-control)-4px)] data-[state=active]:bg-[var(--admin-surface-card)]"
          >
            <Activity className="w-3.5 h-3.5 text-[var(--admin-accent-primary)] shrink-0" />
            <span>การใช้งานบอท (7/30 วัน)</span>
          </TabsTrigger>
          <TabsTrigger
            value="rankings"
            className="gap-2 text-xs rounded-[calc(var(--admin-radius-control)-4px)] data-[state=active]:bg-[var(--admin-surface-card)]"
          >
            <Trophy className="w-3.5 h-3.5 text-[var(--admin-status-warning-text)] shrink-0" />
            <span>อันดับมินิเกม</span>
          </TabsTrigger>
        </TabsList>

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: เซิร์ฟเวอร์ (Tenants)                                      */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="servers" className="space-y-3 m-0">
          {/* Quick Filter Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {quickFilterPills.map((pill) => {
              const active = quickFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setQuickFilter(pill.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--admin-accent-primary)] text-white border-[var(--admin-accent-primary)] shadow-xs'
                      : pill.highlight
                      ? 'bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)] border-[var(--admin-status-warning-border)] hover:opacity-90'
                      : 'bg-[var(--admin-surface-card)] text-[var(--admin-text-secondary)] border-[var(--admin-border-default)] hover:bg-[var(--admin-surface-hover)]'
                  )}
                >
                  <span>{pill.label}</span>
                  <span
                    className={cn(
                      'font-mono text-[11px] px-1.5 py-0.2 rounded-full',
                      active ? 'bg-white/20 text-white' : 'bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)]'
                    )}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Sort Toolbar */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <div className="flex-1 w-full">
              <AdminSearch
                placeholder="ค้นหาด้วยชื่อเซิร์ฟเวอร์, Guild ID, หรือชื่อเจ้าของ..."
                value={searchQuery}
                onChange={setSearchQuery}
              />
            </div>

            <Select value={sortBy} onValueChange={(val) => setSortBy(val as SortKey)}>
              <SelectTrigger className="w-full sm:w-[210px] h-9 text-xs bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]">
                <div className="flex items-center gap-1.5 truncate">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[var(--admin-text-muted)] shrink-0" />
                  <SelectValue placeholder="เรียงลำดับ" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">แอดบอทล่าสุด</SelectItem>
                <SelectItem value="members">สมาชิกมากสุด</SelectItem>
                <SelectItem value="players">ผู้เล่นเกมมากสุด</SelectItem>
                <SelectItem value="expiring">Premium ใกล้หมดอายุ</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Paginated Table (Single TooltipProvider) */}
          <TooltipProvider delayDuration={200}>
            <AdminDataTable>
              <AdminTable>
                <AdminTableHeader>
                  <AdminTableRow>
                    <AdminTableHead className="w-[290px]">เซิร์ฟเวอร์</AdminTableHead>
                    <AdminTableHead className="w-[100px]">สมาชิก</AdminTableHead>
                    <AdminTableHead className="w-[180px]">แผน & วันหมดอายุ</AdminTableHead>
                    <AdminTableHead className="w-[155px]">การใช้งานเกม</AdminTableHead>
                    <AdminTableHead className="w-[105px]">วันที่แอดบอท</AdminTableHead>
                    <AdminTableHead className="w-[140px] text-right">การจัดการ</AdminTableHead>
                  </AdminTableRow>
                </AdminTableHeader>
                <AdminTableBody>
                  {loading ? (
                    <AdminTableRow>
                      <AdminTableCell colSpan={6} className="text-center py-10 text-[var(--admin-text-muted)] text-xs">
                        <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2" />
                        กำลังโหลดข้อมูลเซิร์ฟเวอร์...
                      </AdminTableCell>
                    </AdminTableRow>
                  ) : paginatedTenants.length === 0 ? (
                    <AdminTableRow>
                      <AdminTableCell colSpan={6} className="p-4">
                        <AdminEmptyState icon={AlertTriangle} title="ไม่พบเซิร์ฟเวอร์ที่ตรงกับเงื่อนไข" />
                      </AdminTableCell>
                    </AdminTableRow>
                  ) : (
                    paginatedTenants.map((tenant) => {
                      const isPremium = isTenantPremiumActive(tenant);
                      const remaining = getRemainingDays(tenant.expires_at);
                      const gStat = guildStatsMap.get(tenant.guild_id);
                      const channelCount = gStat?.channel_count || 0;
                      const playerCount = gStat?.player_count || 0;
                      const remainingPct = remaining !== null ? Math.min(100, Math.round((remaining / 30) * 100)) : 100;

                      return (
                        <AdminTableRow key={tenant.guild_id}>
                          {/* Name & ID */}
                          <AdminTableCell>
                            <div className="flex items-center gap-2.5">
                              <Avatar className="w-8 h-8 border border-[var(--admin-border-default)] shrink-0">
                                <AvatarImage src={tenant.icon_url || undefined} alt={tenant.guild_name || 'Server'} />
                                <AvatarFallback className="bg-[var(--admin-surface-subtle)] text-xs font-bold text-[var(--admin-text-muted)]">
                                  {tenant.guild_name?.slice(0, 2).toUpperCase() || 'SV'}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  {tenant.invite_url ? (
                                    <a
                                      href={tenant.invite_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-medium text-[var(--admin-text-primary)] hover:text-[var(--admin-accent-primary)] transition-colors truncate max-w-[185px] flex items-center gap-1 text-xs"
                                      title={tenant.invite_url}
                                    >
                                      <span className="truncate">{tenant.guild_name || 'ไม่ทราบชื่อ'}</span>
                                      <ExternalLink className="w-3 h-3 text-[var(--admin-accent-primary)] shrink-0" />
                                    </a>
                                  ) : (
                                    <span
                                      className="font-medium text-[var(--admin-text-primary)] truncate max-w-[200px] text-xs"
                                      title={tenant.guild_name || ''}
                                    >
                                      {tenant.guild_name || 'ไม่ทราบชื่อ'}
                                    </span>
                                  )}
                                  {!isTenantActive(tenant) && (
                                    <AdminStatusBadge variant="danger">บอทออกแล้ว</AdminStatusBadge>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 text-xs text-[var(--admin-text-muted)] mt-0.5">
                                  <span className="font-mono text-[11px]">{tenant.guild_id}</span>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] p-0"
                                    onClick={() => copyToClipboard(tenant.guild_id)}
                                    title="คัดลอก Guild ID"
                                  >
                                    {copiedId === tenant.guild_id ? (
                                      <Check className="w-3 h-3 text-[var(--admin-status-success-text)]" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </Button>
                                </div>
                              </div>
                            </div>
                          </AdminTableCell>

                          {/* Member Count */}
                          <AdminTableCell>
                            <span className="text-xs font-medium text-[var(--admin-text-primary)] font-mono">
                              {(tenant.member_count || 0).toLocaleString()}
                            </span>
                            <span className="text-[var(--admin-text-muted)] text-xs ml-1">คน</span>
                          </AdminTableCell>

                          {/* Plan & Expiry Progress */}
                          <AdminTableCell>
                            {isPremium ? (
                              <div className="space-y-1 max-w-[150px]">
                                <div className="flex items-center justify-between gap-1.5">
                                  <AdminStatusBadge variant="warning" icon={<Crown className="w-3 h-3" />}>
                                    Premium
                                  </AdminStatusBadge>
                                  <span
                                    className={cn(
                                      'text-xs font-mono',
                                      remaining !== null && remaining <= 7
                                        ? 'text-[var(--admin-status-warning-text)] font-semibold'
                                        : 'text-[var(--admin-text-muted)]'
                                    )}
                                  >
                                    {remaining === null ? 'ถาวร' : remaining === 0 ? 'วันนี้' : `${remaining} วัน`}
                                  </span>
                                </div>
                                {remaining !== null && (
                                  <div className="h-1 w-full rounded-full bg-[var(--admin-surface-subtle)] overflow-hidden">
                                    <div
                                      className={cn(
                                        'h-full rounded-full',
                                        remaining <= 7
                                          ? 'bg-[var(--admin-status-danger)]'
                                          : 'bg-[var(--admin-status-warning)]'
                                      )}
                                      style={{ width: `${Math.max(8, remainingPct)}%` }}
                                    />
                                  </div>
                                )}
                              </div>
                            ) : (
                              <AdminStatusBadge variant="neutral">Standard</AdminStatusBadge>
                            )}
                          </AdminTableCell>

                          {/* Game Usage */}
                          <AdminTableCell>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => openServerDetail(tenant)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--admin-radius-control)] text-xs border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:bg-[var(--admin-accent-soft)] text-[var(--admin-text-primary)] transition-colors cursor-pointer"
                              >
                                <Gamepad2 className="w-3.5 h-3.5 text-[var(--admin-accent-primary)]" />
                                <span>{channelCount} ห้อง</span>
                              </button>
                              {playerCount > 0 && (
                                <AdminStatusBadge variant="success" icon={<Flame className="w-3 h-3" />}>
                                  {playerCount}
                                </AdminStatusBadge>
                              )}
                            </div>
                          </AdminTableCell>

                          {/* Joined Date */}
                          <AdminTableCell className="text-xs text-[var(--admin-text-muted)]">
                            {tenant.created_at || tenant.updated_at
                              ? new Date(tenant.created_at || tenant.updated_at || '').toLocaleDateString('th-TH', {
                                  dateStyle: 'short',
                                })
                              : '—'}
                          </AdminTableCell>

                          {/* Actions */}
                          <AdminTableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-soft)] rounded-[var(--admin-radius-control)]"
                                    onClick={() => openServerDetail(tenant)}
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>ดูรายละเอียดเซิร์ฟเวอร์</TooltipContent>
                              </Tooltip>

                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 px-2.5 text-xs text-[var(--admin-status-warning-text)] hover:bg-[var(--admin-status-warning-bg)] gap-1 font-medium rounded-[var(--admin-radius-control)]"
                                onClick={() => openPremiumModal(tenant)}
                              >
                                <Crown className="w-3.5 h-3.5" />
                                <span>{isPremium ? 'ต่ออายุ' : 'อัปเกรด'}</span>
                              </Button>

                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] rounded-[var(--admin-radius-control)]"
                                  >
                                    <MoreHorizontal className="w-4 h-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48">
                                  <DropdownMenuItem onClick={() => openServerDetail(tenant)} className="gap-2 text-xs">
                                    <BarChart3 className="w-3.5 h-3.5" />
                                    <span>รายละเอียด & สถิติ</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => openEditInviteModal(tenant)} className="gap-2 text-xs">
                                    <Link2 className="w-3.5 h-3.5" />
                                    <span>แก้ไขลิงก์เชิญ</span>
                                  </DropdownMenuItem>
                                  {isPremium && (
                                    <>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem
                                        onClick={() => {
                                          setDowngradeTarget(tenant);
                                          setIsDowngradeDialogOpen(true);
                                        }}
                                        className="gap-2 text-xs text-[var(--admin-status-danger-text)] focus:text-[var(--admin-status-danger-text)]"
                                      >
                                        <AlertTriangle className="w-3.5 h-3.5" />
                                        <span>ปรับลดเป็น Standard</span>
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </AdminTableCell>
                        </AdminTableRow>
                      );
                    })
                  )}
                </AdminTableBody>
              </AdminTable>
            </AdminDataTable>
          </TooltipProvider>

          {/* Pagination */}
          <AdminPagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            totalItems={filteredTenants.length}
            itemLabel="เซิร์ฟเวอร์"
          />
        </TabsContent>

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: การใช้งานบอท (Lazy Mounted on First Visit)                 */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="usage" className="m-0">
          {usageTabVisited && <KumaUsageAnalyticsSection />}
        </TabsContent>

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* TAB 3: อันดับมินิเกม (Server Rankings & Top 10 Global Players)    */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="rankings" className="space-y-4 m-0">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <AdminPageSection
              title="Top 15 เซิร์ฟเวอร์ที่เล่นเยอะที่สุด"
              description={`รวมทั้งหมด ${(summaryData.totals?.total_wins || 0).toLocaleString()} รอบชนะ`}
            >
              {serverRankings.length === 0 ? (
                <AdminEmptyState icon={Trophy} title="ยังไม่มีข้อมูลการเล่นในระบบ" />
              ) : (
                <div className="space-y-2.5">
                  {serverRankings.map((stat, idx) => {
                    const pct = Math.max(4, Math.round((stat.total_wins / maxServerWins) * 100));
                    return (
                      <div
                        key={stat.guild_id}
                        className="p-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold w-6 text-center shrink-0">
                              {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                            </span>
                            <Avatar className="w-6 h-6 border border-[var(--admin-border-default)] shrink-0">
                              <AvatarImage src={stat.icon_url || undefined} />
                              <AvatarFallback className="text-[10px] font-bold">SV</AvatarFallback>
                            </Avatar>
                            <span className="font-medium text-[var(--admin-text-primary)] truncate">
                              {stat.guild_name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 font-mono">
                            <span className="text-[var(--admin-status-success-text)]">{stat.player_count} คน</span>
                            <span className="font-semibold text-[var(--admin-status-warning-text)]">
                              {stat.total_wins.toLocaleString()} ชนะ
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--admin-surface-subtle)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--admin-status-warning)]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </AdminPageSection>

            <AdminPageSection
              title="Top 10 ผู้เล่นคะแนนสูงสุดทั่วระบบ"
              description={`แต้มสะสมรวม ${(summaryData.totals?.total_points || 0).toLocaleString()}`}
            >
              <AdminDataTable>
                <AdminTable>
                  <AdminTableHeader>
                    <AdminTableRow>
                      <AdminTableHead className="w-[52px]">อันดับ</AdminTableHead>
                      <AdminTableHead>Discord UID</AdminTableHead>
                      <AdminTableHead>เซิร์ฟเวอร์</AdminTableHead>
                      <AdminTableHead className="text-right w-[72px]">ชนะ</AdminTableHead>
                      <AdminTableHead className="text-right w-[90px]">แต้ม</AdminTableHead>
                    </AdminTableRow>
                  </AdminTableHeader>
                  <AdminTableBody>
                    {topGlobalPlayers.length === 0 ? (
                      <AdminTableRow>
                        <AdminTableCell colSpan={5} className="text-center py-8 text-xs text-[var(--admin-text-muted)]">
                          ยังไม่มีข้อมูลผู้เล่นในระบบ
                        </AdminTableCell>
                      </AdminTableRow>
                    ) : (
                      topGlobalPlayers.map((player, idx) => (
                        <AdminTableRow key={`${player.guild_id}-${player.user_id}`}>
                          <AdminTableCell className="font-bold text-xs">
                            {idx === 0 ? '👑' : idx === 1 ? '⭐' : idx === 2 ? '✨' : `#${idx + 1}`}
                          </AdminTableCell>
                          <AdminTableCell>
                            <div className="flex items-center gap-1 font-mono text-xs text-[var(--admin-text-primary)]">
                              <span className="truncate max-w-[115px]">{player.user_id}</span>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 p-0 text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)]"
                                onClick={() => copyToClipboard(player.user_id)}
                                title="คัดลอก Discord UID"
                              >
                                {copiedId === player.user_id ? (
                                  <Check className="w-3 h-3 text-[var(--admin-status-success-text)]" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </Button>
                            </div>
                          </AdminTableCell>
                          <AdminTableCell className="text-xs text-[var(--admin-text-muted)] truncate max-w-[120px]">
                            {player.guild_name}
                          </AdminTableCell>
                          <AdminTableCell className="text-right font-mono text-xs text-[var(--admin-text-muted)]">
                            {player.wins.toLocaleString()}
                          </AdminTableCell>
                          <AdminTableCell className="text-right font-mono text-xs font-semibold text-[var(--admin-status-warning-text)]">
                            {player.points.toLocaleString()}
                          </AdminTableCell>
                        </AdminTableRow>
                      ))
                    )}
                  </AdminTableBody>
                </AdminTable>
              </AdminDataTable>
            </AdminPageSection>
          </div>
        </TabsContent>
      </Tabs>

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* UNIFIED SERVER DETAIL MODAL (On-Demand Load for 1 Guild)          */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-xl max-h-[88vh] overflow-y-auto rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5 text-base font-bold text-[var(--admin-text-primary)]">
              <Avatar className="w-8 h-8 border border-[var(--admin-border-default)]">
                <AvatarImage src={detailTenant?.icon_url || undefined} />
                <AvatarFallback className="text-xs font-bold">SV</AvatarFallback>
              </Avatar>
              <span className="truncate">{detailTenant?.guild_name || detailTenant?.guild_id}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)] font-mono">
              Guild ID: {detailTenant?.guild_id}
            </DialogDescription>
          </DialogHeader>

          {detailTenant && (
            <Tabs defaultValue="overview" className="space-y-3">
              <TabsList className="bg-[var(--admin-surface-subtle)] p-1 border border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] w-full grid grid-cols-3">
                <TabsTrigger value="overview" className="text-xs">ภาพรวม</TabsTrigger>
                <TabsTrigger value="channels" className="text-xs">ห้องเกม ({detailChannels.length})</TabsTrigger>
                <TabsTrigger value="players" className="text-xs">Top ผู้เล่น ({detailScores.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-3 m-0">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] text-center">
                    <div className="text-xs text-[var(--admin-text-muted)]">สมาชิก</div>
                    <div className="text-lg font-bold text-[var(--admin-text-primary)] mt-0.5">
                      {(detailTenant.member_count || 0).toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] text-center">
                    <div className="text-xs text-[var(--admin-text-muted)]">กำลังเล่นสด</div>
                    <div className="text-lg font-bold text-[var(--admin-status-success-text)] mt-0.5">
                      {detailLoading ? '...' : detailLiveSessions} ห้อง
                    </div>
                  </div>
                  <div className="p-3 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] text-center">
                    <div className="text-xs text-[var(--admin-text-muted)]">แผนปัจจุบัน</div>
                    <div className="mt-1">
                      {isTenantPremiumActive(detailTenant) ? (
                        <AdminStatusBadge variant="warning" icon={<Crown className="w-3 h-3" />}>Premium</AdminStatusBadge>
                      ) : (
                        <AdminStatusBadge variant="neutral">Standard</AdminStatusBadge>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--admin-text-muted)]">ลิงก์เชิญเซิร์ฟเวอร์</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs px-2 gap-1"
                      onClick={() => openEditInviteModal(detailTenant)}
                    >
                      <Link2 className="w-3 h-3" /> แก้ไข
                    </Button>
                  </div>
                  {detailTenant.invite_url ? (
                    <a
                      href={detailTenant.invite_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--admin-accent-primary)] hover:underline break-all flex items-center gap-1"
                    >
                      {detailTenant.invite_url}
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="text-[var(--admin-text-muted)]">ยังไม่ได้ระบุลิงก์เชิญ</span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={() => {
                      setIsDetailOpen(false);
                      openPremiumModal(detailTenant);
                    }}
                    className="gap-1.5 text-xs bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    จัดการสิทธิ์ Premium
                  </Button>
                </div>
              </TabsContent>

              <TabsContent value="channels" className="space-y-2 m-0">
                {detailLoading ? (
                  <div className="py-8 text-center text-xs text-[var(--admin-text-muted)]">
                    <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2" /> กำลังโหลดห้องเกม...
                  </div>
                ) : detailChannels.length === 0 ? (
                  <AdminEmptyState icon={Gamepad2} title="เซิร์ฟเวอร์นี้ยังไม่ได้ผูกห้องมินิเกม" />
                ) : (
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                    {detailChannels.map((ch) => {
                      const g = GAME_NAMES[ch.game_id];
                      return (
                        <div
                          key={ch.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[var(--admin-text-primary)] truncate">
                              {g ? `${g.icon} ${g.name}` : `เกม #${ch.game_id}`}
                            </div>
                            <div className="text-[var(--admin-text-muted)] font-mono text-[11px]">
                              #{ch.channel_name || ch.channel_id}
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)] shrink-0"
                            disabled={deletingChannelId === ch.id}
                            onClick={() => handleDeleteChannel(ch)}
                            title="ลบการผูกห้องนี้"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="players" className="space-y-2 m-0">
                {detailLoading ? (
                  <div className="py-8 text-center text-xs text-[var(--admin-text-muted)]">
                    <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2" /> กำลังโหลดผู้เล่น...
                  </div>
                ) : detailScores.length === 0 ? (
                  <AdminEmptyState icon={Users} title="ยังไม่มีผู้เล่นในเซิร์ฟเวอร์นี้" />
                ) : (
                  <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                    {detailScores.map((p, idx) => (
                      <div
                        key={p.user_id}
                        className="flex items-center justify-between p-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] text-xs"
                      >
                        <div className="flex items-center gap-2 font-mono">
                          <span className="font-bold w-6">#{idx + 1}</span>
                          <span>{p.user_id}</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono">
                          <span className="text-[var(--admin-text-muted)]">{p.wins} ชนะ</span>
                          <span className="font-semibold text-[var(--admin-status-warning-text)]">
                            {p.points.toLocaleString()} แต้ม
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Premium Modal ── */}
      <Dialog open={isPremiumModalOpen} onOpenChange={setIsPremiumModalOpen}>
        <DialogContent className="max-w-md rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--admin-text-primary)]">
              <Crown className="w-4 h-4 text-[var(--admin-status-warning-text)]" />
              จัดการสิทธิ์ Premium
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              {selectedTenant?.guild_name || selectedTenant?.guild_id}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="grid grid-cols-4 gap-2">
              {[7, 30, 90, 365].map((d) => (
                <Button
                  key={d}
                  type="button"
                  variant={Number(customDays) === d ? 'default' : 'outline'}
                  size="sm"
                  className="text-xs h-9"
                  onClick={() => {
                    setPremiumDays(d);
                    setCustomDays(String(d));
                  }}
                >
                  +{d} วัน
                </Button>
              ))}
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--admin-text-secondary)]">จำนวนวัน (กำหนดเอง)</label>
              <Input
                type="number"
                min={1}
                value={customDays}
                onChange={(e) => setCustomDays(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] p-3 text-xs flex items-center justify-between">
              <span className="text-[var(--admin-text-muted)] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> วันหมดอายุใหม่
              </span>
              <span className="font-semibold text-[var(--admin-text-primary)]">
                {previewNewExpiry.toLocaleDateString('th-TH', { dateStyle: 'medium' })}
              </span>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsPremiumModalOpen(false)} disabled={isSavingPremium}>
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleSavePremium}
              disabled={isSavingPremium}
              className="bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white"
            >
              {isSavingPremium ? 'กำลังบันทึก...' : 'ยืนยันต่ออายุ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Downgrade Confirm Dialog ── */}
      <AdminConfirmDialog
        open={isDowngradeDialogOpen}
        onOpenChange={setIsDowngradeDialogOpen}
        title="ยืนยันการปรับลดเป็น Standard"
        description={`คุณต้องการยกเลิกสิทธิ์ Premium ของ "${downgradeTarget?.guild_name || downgradeTarget?.guild_id}" ใช่หรือไม่?`}
        confirmText={isDowngrading ? 'กำลังดำเนินการ...' : 'ยืนยันปรับลด'}
        variant="destructive"
        onConfirm={handleConfirmDowngrade}
      />

      {/* ── Add Tenant Dialog ── */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="max-w-md rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[var(--admin-text-primary)]">เพิ่มเซิร์ฟเวอร์ใหม่</DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              เพิ่ม Guild ID เข้าระบบ Kuma Multi-Tenant ด้วยตนเอง
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-xs font-medium">Discord Guild ID *</label>
              <Input value={newGuildId} onChange={(e) => setNewGuildId(e.target.value)} placeholder="123456789012345678" className="h-9 text-xs font-mono" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">ชื่อเซิร์ฟเวอร์</label>
              <Input value={newGuildName} onChange={(e) => setNewGuildName(e.target.value)} placeholder="Bear Café Community" className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">ลิงก์เชิญ (ถ้ามี)</label>
              <Input value={newInviteUrl} onChange={(e) => setNewInviteUrl(e.target.value)} placeholder="https://discord.gg/..." className="h-9 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-medium">แผนเริ่มต้น</label>
                <Select value={newPlan} onValueChange={(v) => setNewPlan(v as 'standard' | 'premium')}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="premium">Premium</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {newPlan === 'premium' && (
                <div className="space-y-1">
                  <label className="text-xs font-medium">จำนวนวัน Premium</label>
                  <Input type="number" min={1} value={newDays} onChange={(e) => setNewDays(Number(e.target.value) || 30)} className="h-9 text-xs" />
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsAddModalOpen(false)} disabled={isCreatingTenant}>ยกเลิก</Button>
            <Button size="sm" onClick={handleCreateTenant} disabled={isCreatingTenant} className="bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white">
              {isCreatingTenant ? 'กำลังบันทึก...' : 'เพิ่มเซิร์ฟเวอร์'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit Invite Dialog ── */}
      <Dialog open={isEditInviteOpen} onOpenChange={setIsEditInviteOpen}>
        <DialogContent className="max-w-md rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[var(--admin-text-primary)]">แก้ไขลิงก์เชิญเซิร์ฟเวอร์</DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              {editingTenant?.guild_name || editingTenant?.guild_id}
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <Input
              value={editInviteUrl}
              onChange={(e) => setEditInviteUrl(e.target.value)}
              placeholder="https://discord.gg/..."
              className="h-9 text-xs"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsEditInviteOpen(false)} disabled={isSavingInvite}>ยกเลิก</Button>
            <Button size="sm" onClick={handleSaveInvite} disabled={isSavingInvite} className="bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white">
              {isSavingInvite ? 'กำลังบันทึก...' : 'บันทึกลิงก์'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
