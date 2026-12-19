import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  AdminPageSection,
  AdminToolbar,
  AdminSearch,
  AdminFilterBar,
  AdminTable,
  AdminTableHeader,
  AdminTableBody,
  AdminTableRow,
  AdminTableHead,
  AdminTableCell,
  AdminStatusBadge,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminSkeletonTable,
} from '@/components/admin/ui';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth-context';
import {
  Clock,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  Gift,
  Crown,
  Award,
  Sparkles,
  Flame,
  User,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CoinRoll {
  id: number;
  discord_id: string;
  reward_id: number | null;
  tier: 'god' | 'epic' | 'rare' | 'common';
  reward_name: string;
  history_name: string;
  reward_type: 'auto' | 'manual';
  is_claimed: boolean;
  claimed_at: string | null;
  claimed_by_admin_id: string | null;
  expires_at: string | null;
  created_at: string;
}

interface AdminProfile {
  id: string;
  discord_id?: string;
  username?: string;
  discord_username?: string;
  nickname?: string;
  avatar_url?: string;
}

const TIER_BADGES: Record<'god' | 'epic' | 'rare' | 'common', { label: string; icon: React.ReactNode }> = {
  god: {
    label: 'God 🌟',
    icon: <Crown className="h-3 w-3 inline mr-1 text-amber-500" />
  },
  epic: {
    label: 'Epic 🔮',
    icon: <Award className="h-3 w-3 inline mr-1 text-purple-400" />
  },
  rare: {
    label: 'Rare 💎',
    icon: <Sparkles className="h-3 w-3 inline mr-1 text-sky-400" />
  },
  common: {
    label: 'Common 🍃',
    icon: <Flame className="h-3 w-3 inline mr-1 text-emerald-400" />
  }
};

type ExpiryFilterTab = 'all' | 'claimable' | 'expiring_soon' | 'expired';

function getExpiryStatus(expiresAt: string | null, nowMs: number): {
  category: Exclude<ExpiryFilterTab, 'all'>;
  daysLeft: number | null;
  isExpired: boolean;
} {
  if (!expiresAt) {
    return { category: 'claimable', daysLeft: null, isExpired: false };
  }
  const diffMs = new Date(expiresAt).getTime() - nowMs;
  if (diffMs <= 0) {
    return { category: 'expired', daysLeft: 0, isExpired: true };
  }
  const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (daysLeft <= 7) {
    return { category: 'expiring_soon', daysLeft, isExpired: false };
  }
  return { category: 'claimable', daysLeft, isExpired: false };
}

export function GiftClaimsManagement() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [rolls, setRolls] = useState<CoinRoll[]>([]);
  const [stats, setStats] = useState({ pending: 0, claimed: 0, total: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'pending' | 'claimed' | 'all'>('pending');
  const [expiryTab, setExpiryTab] = useState<ExpiryFilterTab>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [confirmingRoll, setConfirmingRoll] = useState<CoinRoll | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [adminProfiles, setAdminProfiles] = useState<Record<string, AdminProfile>>({});

  // ── Fetch Rolls & Admin Profiles ───────────────────────────────────────────
  const fetchRolls = useCallback(async () => {
    setIsLoading(true);
    try {
      // ดึงสถิติจำนวนเฉพาะของรางวัล manual ("🎁 ติดต่อรับกับทีมงาน")
      const [pendingCountRes, claimedCountRes] = await Promise.all([
        supabase
          .from('gacha_coin_rolls')
          .select('*', { count: 'exact', head: true })
          .eq('reward_type', 'manual')
          .eq('is_claimed', false),
        supabase
          .from('gacha_coin_rolls')
          .select('*', { count: 'exact', head: true })
          .eq('reward_type', 'manual')
          .eq('is_claimed', true)
      ]);

      const pendingCount = pendingCountRes.count ?? 0;
      const claimedCount = claimedCountRes.count ?? 0;
      setStats({
        pending: pendingCount,
        claimed: claimedCount,
        total: pendingCount + claimedCount
      });

      // ดึงรายการ rolls เฉพาะ reward_type = 'manual' เสมอ
      let query = supabase
        .from('gacha_coin_rolls')
        .select('*')
        .eq('reward_type', 'manual')
        .order('created_at', { ascending: false });

      if (filter === 'pending') {
        query = query.eq('is_claimed', false);
      } else if (filter === 'claimed') {
        query = query.eq('is_claimed', true);
      }

      const { data, error } = await query.limit(1000);
      if (error) throw error;
      const fetchedRolls = (data as unknown as CoinRoll[]) || [];
      setRolls(fetchedRolls);

      // ดึงโปรไฟล์แอดมินที่เคยกดยืนยันแจกของ
      const adminIds = Array.from(
        new Set(fetchedRolls.map((r) => r.claimed_by_admin_id).filter(Boolean))
      ) as string[];

      if (adminIds.length > 0) {
        const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const uuidIds = adminIds.filter((id) => uuidPattern.test(id));
        const discordIds = adminIds.filter((id) => !uuidPattern.test(id));

        const orConditions: string[] = [];
        if (uuidIds.length > 0) orConditions.push(`id.in.(${uuidIds.join(',')})`);
        if (discordIds.length > 0) orConditions.push(`discord_id.in.(${discordIds.join(',')})`);

        if (orConditions.length > 0) {
          const { data: profilesData } = await supabase
            .from('profiles')
            .select('id, discord_id, username, discord_username, nickname, avatar_url')
            .or(orConditions.join(','));

          if (profilesData) {
            const map: Record<string, AdminProfile> = {};
            profilesData.forEach((p) => {
              if (p.id) map[p.id] = p;
              if (p.discord_id) map[p.discord_id] = p;
            });
            setAdminProfiles((prev) => ({ ...prev, ...map }));
          }
        }
      }
    } catch (err: unknown) {
      const e = err as Error;
      console.error('Error fetching coin rolls:', e);
      toast({
        variant: 'destructive',
        title: 'โหลดประวัติการสุ่มไม่สำเร็จ',
        description: e.message
      });
    } finally {
      setIsLoading(false);
    }
  }, [filter, toast]);

  useEffect(() => {
    fetchRolls();
  }, [fetchRolls]);

  // ── Mark as Claimed ────────────────────────────────────────────────────────
  const handleConfirmClaim = async () => {
    if (!confirmingRoll) return;
    setIsClaiming(true);

    try {
      const now = new Date().toISOString();
      const adminId = user?.discord_id || user?.id || 'admin';

      const { data: updatedRows, error } = await supabase
        .from('gacha_coin_rolls')
        .update({
          is_claimed: true,
          claimed_at: now,
          claimed_by_admin_id: adminId
        })
        .eq('id', confirmingRoll.id)
        .select('id, is_claimed');

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0 || !updatedRows[0].is_claimed) {
        throw new Error(
          'ไม่สามารถอัปเดตสถานะในฐานข้อมูลได้ (0 rows updated — อาจติดสิทธิ์ RLS หรือเข้าสู่ระบบแบบ Dev ที่ไม่มีสิทธิ์แก้ไข)'
        );
      }

      const confirmedId = confirmingRoll.id;
      setRolls((prev) =>
        filter === 'pending'
          ? prev.filter((r) => r.id !== confirmedId)
          : prev.map((r) =>
              r.id === confirmedId
                ? { ...r, is_claimed: true, claimed_at: now, claimed_by_admin_id: adminId }
                : r
            )
      );

      toast({
        title: 'ยืนยันการส่งมอบสำเร็จ ✨',
        description: `บันทึกการส่งมอบ "${confirmingRoll.reward_name}" เรียบร้อยแล้ว`
      });

      setConfirmingRoll(null);
      await fetchRolls();
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'เกิดข้อผิดพลาดในการยืนยัน', description: e.message });
    } finally {
      setIsClaiming(false);
    }
  };

  // ── Copy Discord ID ────────────────────────────────────────────────────────
  const copyDiscordId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // ── Filtered Rolls & Expiry Counts ─────────────────────────────────────────
  const searchedRolls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rolls.filter((r) => {
      if (!q) return true;
      return (
        r.discord_id.includes(q) ||
        r.reward_name.toLowerCase().includes(q)
      );
    });
  }, [rolls, search]);

  const expiryCounts = useMemo(() => {
    const nowMs = Date.now();
    let claimable = 0;
    let expiringSoon = 0;
    let expired = 0;
    for (const r of searchedRolls) {
      const { category } = getExpiryStatus(r.expires_at, nowMs);
      if (category === 'claimable') claimable++;
      else if (category === 'expiring_soon') expiringSoon++;
      else expired++;
    }
    return {
      all: searchedRolls.length,
      claimable,
      expiring_soon: expiringSoon,
      expired,
    };
  }, [searchedRolls]);

  const filteredRolls = useMemo(() => {
    if (expiryTab === 'all') return searchedRolls;
    const nowMs = Date.now();
    return searchedRolls.filter(
      (r) => getExpiryStatus(r.expires_at, nowMs).category === expiryTab
    );
  }, [searchedRolls, expiryTab]);

  // Reset to page 1 when filters or pageSize change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, filter, expiryTab, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRolls.length / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedRolls = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredRolls.slice(start, start + pageSize);
  }, [filteredRolls, safeCurrentPage, pageSize]);

  const pageTokens = useMemo(() => {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
      .filter((p) => {
        if (totalPages <= 5) return true;
        if (p === 1 || p === totalPages) return true;
        return Math.abs(p - safeCurrentPage) <= 1;
      })
      .reduce<(number | 'ellipsis')[]>((acc, p, i, arr) => {
        if (i > 0 && p - arr[i - 1] > 1) {
          acc.push('ellipsis');
        }
        acc.push(p);
        return acc;
      }, []);
  }, [totalPages, safeCurrentPage]);

  const hasGiftFilters = Boolean(search.trim() || filter !== 'pending' || expiryTab !== 'all');
  const resetGiftFilters = () => {
    setSearch('');
    setFilter('pending');
    setExpiryTab('all');
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="rounded-[var(--admin-radius-section)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-5 shadow-sm">
        <AdminToolbar
          title={
            <span className="flex items-center gap-2 text-lg sm:text-xl font-bold text-[var(--admin-text-heading)]">
              <ShieldCheck className="h-6 w-6 text-[var(--admin-status-success)] shrink-0" />
              ตรวจเช็กการรับของขวัญ (Gift Claims)
            </span>
          }
          left={
            <p className="text-xs sm:text-sm text-[var(--admin-text-muted)] w-full">
              ตรวจสอบประวัติการสุ่ม ค้นหา Discord ID สมาชิก และยืนยันการส่งมอบของขวัญแก่สมาชิกที่ติดต่อรับรางวัล
            </p>
          }
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={fetchRolls}
              disabled={isLoading}
              className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] gap-2"
            >
              <RefreshCw className={cn('h-4 w-4', isLoading && 'animate-spin')} />
              รีเฟรชข้อมูล
            </Button>
          }
        />
      </div>

      {/* ── Summary Stats ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className={cn(
          'rounded-[var(--admin-radius-card)] transition-all',
          stats.pending > 0
            ? 'border-[var(--admin-status-warning-border)] bg-[var(--admin-status-warning-bg)]'
            : 'border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]'
        )}>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[var(--admin-text-muted)] font-medium">รอมอบของขวัญ (Pending Claims)</p>
              <p className="text-2xl font-bold mt-1 text-[var(--admin-status-warning)]">{stats.pending} รายการ</p>
            </div>
            <Clock className="h-8 w-8 text-[var(--admin-status-warning)] opacity-40" />
          </CardContent>
        </Card>

        <Card className="rounded-[var(--admin-radius-card)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[var(--admin-text-muted)] font-medium">ส่งมอบสำเร็จแล้ว (Claimed)</p>
              <p className="text-2xl font-bold mt-1 text-[var(--admin-status-success)]">{stats.claimed} รายการ</p>
            </div>
            <CheckCircle2 className="h-8 w-8 text-[var(--admin-status-success)] opacity-35" />
          </CardContent>
        </Card>

        <Card className="rounded-[var(--admin-radius-card)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[var(--admin-text-muted)] font-medium">ของขวัญติดต่อรับทั้งหมด</p>
              <p className="text-2xl font-bold mt-1 text-[var(--admin-status-info)]">{stats.total} รายการ</p>
            </div>
            <Gift className="h-8 w-8 text-[var(--admin-status-info)] opacity-35" />
          </CardContent>
        </Card>
      </div>

      {/* ── Claims Table Section ──────────────────────────────────────────── */}
      <AdminPageSection
        icon={Gift}
        title="รายการขอรับของขวัญ"
        badge={<AdminStatusBadge variant="neutral" size="sm">{filteredRolls.length} รายการ</AdminStatusBadge>}
      >
        <div className="space-y-4">
          <AdminFilterBar
            title="ค้นหาและกรองรายการรับของขวัญ"
            hasActiveFilters={hasGiftFilters}
            onReset={resetGiftFilters}
          >
            <div className="flex flex-col md:flex-row gap-3 justify-between md:items-center">
              <div className="flex-1 max-w-sm">
                <AdminSearch
                  placeholder="ค้นหา Discord ID หรือชื่อของรางวัล..."
                  value={search}
                  onChange={setSearch}
                />
              </div>

              <div className="flex items-center gap-2">
                <Select value={filter} onValueChange={(v) => setFilter(v as 'pending' | 'claimed' | 'all')}>
                  <SelectTrigger className="w-[200px] h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs">
                    <SelectValue placeholder="สถานะการรับ" />
                  </SelectTrigger>
                  <SelectContent className="rounded-[var(--admin-radius-card)]">
                    <SelectItem value="pending">⏳ รอมอบของ (Pending)</SelectItem>
                    <SelectItem value="claimed">✅ ส่งมอบแล้ว (Claimed)</SelectItem>
                    <SelectItem value="all">ทั้งหมด (All Gifts)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* ── แท็บคัดกรองวันหมดอายุ ─────────────────────────────────────── */}
            <div className="flex flex-wrap items-center gap-2 pt-3 mt-3 border-t border-[var(--admin-border-subtle)]">
              <button
                type="button"
                onClick={() => setExpiryTab('all')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--admin-radius-control)] text-xs font-semibold border transition-all',
                  expiryTab === 'all'
                    ? 'bg-[var(--admin-text-heading)] text-[var(--admin-surface-card)] border-transparent shadow-xs'
                    : 'bg-[var(--admin-surface-card)] text-[var(--admin-text-body)] border-[var(--admin-border-default)] hover:bg-[var(--admin-surface-subtle)]'
                )}
              >
                <span>ทั้งหมด</span>
                <span className="px-1.5 py-0.5 rounded-full text-[11px] bg-black/10 dark:bg-white/15">
                  {expiryCounts.all}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setExpiryTab('claimable')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--admin-radius-control)] text-xs font-semibold border transition-all',
                  expiryTab === 'claimable'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                )}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>ยังรับได้</span>
                <span className={cn(
                  'px-1.5 py-0.5 rounded-full text-[11px]',
                  expiryTab === 'claimable' ? 'bg-white/20 text-white' : 'bg-emerald-500/15'
                )}>
                  {expiryCounts.claimable}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setExpiryTab('expiring_soon')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--admin-radius-control)] text-xs font-semibold border transition-all',
                  expiryTab === 'expiring_soon'
                    ? 'bg-orange-500 text-white border-orange-500 shadow-xs'
                    : 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/30 hover:bg-orange-500/20'
                )}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{'เหลือ <7 วัน'}</span>
                <span className={cn(
                  'px-1.5 py-0.5 rounded-full text-[11px]',
                  expiryTab === 'expiring_soon' ? 'bg-white/20 text-white' : 'bg-orange-500/15'
                )}>
                  {expiryCounts.expiring_soon}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setExpiryTab('expired')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--admin-radius-control)] text-xs font-semibold border transition-all',
                  expiryTab === 'expired'
                    ? 'bg-red-600 text-white border-red-600 shadow-xs'
                    : 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30 hover:bg-red-500/20'
                )}
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>หมดอายุ</span>
                <span className={cn(
                  'px-1.5 py-0.5 rounded-full text-[11px]',
                  expiryTab === 'expired' ? 'bg-white/20 text-white' : 'bg-red-500/15'
                )}>
                  {expiryCounts.expired}
                </span>
              </button>
            </div>
          </AdminFilterBar>

          {isLoading ? (
            <AdminSkeletonTable rows={5} columns={7} />
          ) : filteredRolls.length === 0 ? (
            <AdminEmptyState
              icon={Gift}
              title="ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหา"
              description="ลองปรับคำค้นหาหรือเปลี่ยนตัวกรองสถานะการรับ"
              action={
                hasGiftFilters ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={resetGiftFilters}
                    className="h-8 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]"
                  >
                    ล้างตัวกรอง
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] overflow-hidden">
                <div className="max-h-[540px] overflow-auto">
                  <AdminTable className="min-w-[960px]">
                    <AdminTableHeader className="sticky top-0 z-10 bg-[var(--admin-surface-subtle)] shadow-[0_1px_0_var(--admin-border-default)]">
                      <AdminTableRow>
                        <AdminTableHead className="w-[180px]">ผู้รับรางวัล (DiscordID)</AdminTableHead>
                        <AdminTableHead className="w-[220px]">ของรางวัลที่ได้รับ</AdminTableHead>
                        <AdminTableHead className="w-[140px]">วันเวลาที่สุ่มได้</AdminTableHead>
                        <AdminTableHead className="w-[150px]">เวลาคงเหลือ / หมดเขต</AdminTableHead>
                        <AdminTableHead className="w-[140px] text-center">สถานะการรับ</AdminTableHead>
                        <AdminTableHead className="w-[200px]">วันเวลารับ & ผู้ดำเนินการ</AdminTableHead>
                        <AdminTableHead className="w-[120px] text-right">ดำเนินการ</AdminTableHead>
                      </AdminTableRow>
                    </AdminTableHeader>
                    <AdminTableBody>
                      {paginatedRolls.map((roll) => {
                        const tierBadge = TIER_BADGES[roll.tier] || TIER_BADGES.common;
                        const createdDate = new Date(roll.created_at);
                        const expiresDate = roll.expires_at ? new Date(roll.expires_at) : null;
                        const { category: expiryCategory, daysLeft, isExpired } = getExpiryStatus(
                          roll.expires_at,
                          Date.now()
                        );
                        const adminProfile = roll.claimed_by_admin_id ? adminProfiles[roll.claimed_by_admin_id] : null;
                        const tierVariant =
                          roll.tier === 'god' ? 'warning' :
                          roll.tier === 'common' ? 'success' : 'info';

                        return (
                          <AdminTableRow
                            key={roll.id}
                            className={cn(!roll.is_claimed && roll.reward_type === 'manual' && 'bg-[var(--admin-status-warning-bg)]/40')}
                          >
                            {/* 1. Discord ID with Copy */}
                            <AdminTableCell>
                              <div className="flex items-center gap-1.5 font-mono text-xs">
                                <span className="font-semibold text-[var(--admin-text-heading)]">{roll.discord_id}</span>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-heading)]"
                                  onClick={() => copyDiscordId(roll.discord_id)}
                                  title="คัดลอก Discord ID"
                                >
                                  {copiedId === roll.discord_id ? (
                                    <Check className="h-3.5 w-3.5 text-[var(--admin-status-success)]" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </Button>
                              </div>
                            </AdminTableCell>

                            {/* 2. ของรางวัล + Tier */}
                            <AdminTableCell>
                              <div className="space-y-1">
                                <div className="font-medium text-sm flex items-center gap-1.5 flex-wrap">
                                  <AdminStatusBadge variant={tierVariant} size="sm">
                                    {tierBadge.icon}
                                    {roll.tier.toUpperCase()}
                                  </AdminStatusBadge>
                                  <span className="text-[var(--admin-text-heading)]">{roll.reward_name}</span>
                                </div>
                                <div className="text-xs text-[var(--admin-status-warning)] font-medium">
                                  🎁 ติดต่อรับกับทีมงาน
                                </div>
                              </div>
                            </AdminTableCell>

                            {/* 3. วันเวลาที่สุ่มได้ */}
                            <AdminTableCell className="text-xs text-[var(--admin-text-muted)]">
                              <div>{createdDate.toLocaleDateString('th-TH')}</div>
                              <div className="text-xs">{createdDate.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.</div>
                            </AdminTableCell>

                            {/* 4. เวลาคงเหลือ / หมดเขต */}
                            <AdminTableCell className="text-xs">
                              {expiresDate ? (
                                <div
                                  className={cn(
                                    expiryCategory === 'expired'
                                      ? 'text-red-600 dark:text-red-400 font-medium'
                                      : expiryCategory === 'expiring_soon'
                                        ? 'text-orange-600 dark:text-orange-400 font-medium'
                                        : 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  )}
                                >
                                  <div>{expiresDate.toLocaleDateString('th-TH')}</div>
                                  {isExpired ? (
                                    <span className={cn('text-xs', !roll.is_claimed && 'font-bold')}>
                                      {!roll.is_claimed ? '⚠️ หมดอายุแล้ว' : 'หมดอายุแล้ว'}
                                    </span>
                                  ) : (
                                    <span className="text-xs font-semibold">
                                      เหลือ {daysLeft} วัน
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                  ไม่มีวันหมดอายุ
                                </span>
                              )}
                            </AdminTableCell>

                            {/* 5. สถานะการรับ */}
                            <AdminTableCell className="text-center">
                              {roll.is_claimed ? (
                                <AdminStatusBadge variant="resolved" size="sm">
                                  รับแล้ว
                                </AdminStatusBadge>
                              ) : (
                                <AdminStatusBadge variant="pending" size="sm">
                                  รอรับ
                                </AdminStatusBadge>
                              )}
                            </AdminTableCell>

                            {/* 6. วันเวลารับ & ผู้ดำเนินการ */}
                            <AdminTableCell>
                              {roll.is_claimed && roll.claimed_at ? (
                                <div className="flex items-center gap-2">
                                  <Avatar className="h-7 w-7 border border-[var(--admin-border-default)]">
                                    <AvatarImage src={adminProfile?.avatar_url || ''} />
                                    <AvatarFallback className="text-xs bg-[var(--admin-surface-subtle)]">
                                      <User className="h-3.5 w-3.5" />
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className="text-xs">
                                    <p className="font-medium truncate max-w-[120px] text-[var(--admin-text-heading)]">
                                      {adminProfile?.nickname || adminProfile?.discord_username || adminProfile?.username || roll.claimed_by_admin_id || 'Admin'}
                                    </p>
                                    <p className="text-xs text-[var(--admin-text-muted)]">
                                      {new Date(roll.claimed_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}{' '}
                                      {new Date(roll.claimed_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                                    </p>
                                  </div>
                                </div>
                              ) : (
                                <span className="text-xs text-[var(--admin-text-muted)]">-</span>
                              )}
                            </AdminTableCell>

                            {/* 7. ปุ่มยืนยันการรับ */}
                            <AdminTableCell className="text-right">
                              {!roll.is_claimed ? (
                                <Button
                                  size="sm"
                                  disabled={isExpired}
                                  title={isExpired ? 'ของรางวัลหมดอายุแล้ว ไม่สามารถยืนยันแจกได้' : 'ยืนยันการส่งมอบของรางวัล'}
                                  className={cn(
                                    'h-8 text-xs gap-1.5 rounded-[var(--admin-radius-control)] shadow-sm',
                                    isExpired
                                      ? 'bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)] border border-[var(--admin-border-default)] cursor-not-allowed opacity-60'
                                      : 'bg-[var(--admin-status-success)] hover:opacity-90 text-white'
                                  )}
                                  onClick={() => !isExpired && setConfirmingRoll(roll)}
                                >
                                  {isExpired ? (
                                    <>
                                      <XCircle className="h-3.5 w-3.5" />
                                      หมดอายุแล้ว
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      ยืนยันแจกแล้ว
                                    </>
                                  )}
                                </Button>
                              ) : (
                                <span className="text-xs text-[var(--admin-status-success)] font-medium inline-flex items-center gap-1">
                                  <CheckCircle2 className="h-3.5 w-3.5" /> ส่งมอบแล้ว
                                </span>
                              )}
                            </AdminTableCell>
                          </AdminTableRow>
                        );
                      })}
                    </AdminTableBody>
                  </AdminTable>
                </div>
              </div>

              {/* ── Pagination Bar (หน้าแรก / ก่อนหน้า / เลขหน้า / ถัดไป / หน้าสุดท้าย) ── */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-3 text-xs text-[var(--admin-text-muted)] flex-wrap justify-center sm:justify-start">
                  <span>
                    แสดง{' '}
                    <span className="font-semibold text-[var(--admin-text-body)]">
                      {((safeCurrentPage - 1) * pageSize + 1).toLocaleString('th-TH')}–
                      {Math.min(safeCurrentPage * pageSize, filteredRolls.length).toLocaleString('th-TH')}
                    </span>{' '}
                    จาก{' '}
                    <span className="font-semibold text-[var(--admin-text-body)]">
                      {filteredRolls.length.toLocaleString('th-TH')}
                    </span>{' '}
                    รายการ (หน้า {safeCurrentPage} / {totalPages})
                  </span>

                  <Select
                    value={String(pageSize)}
                    onValueChange={(v) => setPageSize(Number(v))}
                  >
                    <SelectTrigger className="h-8 w-[116px] rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-[var(--admin-radius-card)]">
                      <SelectItem value="10">10 / หน้า</SelectItem>
                      <SelectItem value="20">20 / หน้า</SelectItem>
                      <SelectItem value="50">50 / หน้า</SelectItem>
                      <SelectItem value="100">100 / หน้า</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-1 flex-wrap justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(1)}
                    disabled={safeCurrentPage <= 1}
                    title="หน้าแรก"
                    className="h-8 px-2.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs font-medium gap-1"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">หน้าแรก</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(Math.max(1, safeCurrentPage - 1))}
                    disabled={safeCurrentPage <= 1}
                    title="ก่อนหน้า"
                    className="h-8 px-2.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs font-medium gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">ก่อนหน้า</span>
                  </Button>

                  {pageTokens.map((token, idx) =>
                    token === 'ellipsis' ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-xs text-[var(--admin-text-muted)] select-none"
                      >
                        …
                      </span>
                    ) : (
                      <Button
                        key={token}
                        type="button"
                        variant={safeCurrentPage === token ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setCurrentPage(token)}
                        className={cn(
                          'h-8 min-w-8 px-2 rounded-[var(--admin-radius-control)] text-xs font-semibold',
                          safeCurrentPage !== token &&
                            'border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)]',
                        )}
                      >
                        {token}
                      </Button>
                    ),
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(Math.min(totalPages, safeCurrentPage + 1))}
                    disabled={safeCurrentPage >= totalPages}
                    title="ถัดไป"
                    className="h-8 px-2.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs font-medium gap-1"
                  >
                    <span className="hidden sm:inline">ถัดไป</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={safeCurrentPage >= totalPages}
                    title="หน้าสุดท้าย"
                    className="h-8 px-2.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs font-medium gap-1"
                  >
                    <span className="hidden md:inline">หน้าสุดท้าย</span>
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </AdminPageSection>

      {/* ── Dialog: Confirm Claim ─────────────────────────────────────────── */}
      <AdminConfirmDialog
        open={!!confirmingRoll}
        onOpenChange={(open) => !open && setConfirmingRoll(null)}
        title="ยืนยันการส่งมอบของขวัญ"
        description={
          <span className="block space-y-3">
            <span className="block">
              คุณต้องการยืนยันว่าได้ส่งมอบของขวัญชิ้นนี้ให้แก่สมาชิกเรียบร้อยแล้วใช่หรือไม่?
            </span>
            {confirmingRoll && (
              <span className="block p-3.5 bg-[var(--admin-surface-card)] rounded-[var(--admin-radius-card)] space-y-2 text-sm border border-[var(--admin-border-default)]">
                <span className="flex justify-between gap-2">
                  <span className="text-[var(--admin-text-muted)]">สมาชิก:</span>
                  <span className="font-mono font-bold text-[var(--admin-text-heading)]">{confirmingRoll.discord_id}</span>
                </span>
                <span className="flex justify-between gap-2">
                  <span className="text-[var(--admin-text-muted)]">ของรางวัล:</span>
                  <span className="font-semibold text-[var(--admin-text-heading)] text-right">{confirmingRoll.reward_name}</span>
                </span>
                <span className="flex justify-between items-center gap-2">
                  <span className="text-[var(--admin-text-muted)]">ระดับ:</span>
                  <AdminStatusBadge
                    variant={confirmingRoll.tier === 'god' ? 'warning' : confirmingRoll.tier === 'common' ? 'success' : 'info'}
                    size="sm"
                  >
                    {confirmingRoll.tier.toUpperCase()}
                  </AdminStatusBadge>
                </span>
              </span>
            )}
          </span>
        }
        confirmLabel={isClaiming ? 'กำลังบันทึก...' : 'ยืนยันการส่งมอบ'}
        cancelLabel="ยกเลิก"
        variant="default"
        icon={<CheckCircle2 className="h-5 w-5 text-[var(--admin-status-success)]" />}
        onConfirm={handleConfirmClaim}
        loading={isClaiming}
      />
    </div>
  );
}

export default GiftClaimsManagement;
