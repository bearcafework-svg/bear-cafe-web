import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  AdminPageSection,
  AdminToolbar,
  AdminSearch,
  AdminFilterBar,
  AdminDataTable,
  AdminTable,
  AdminTableHeader,
  AdminTableBody,
  AdminTableRow,
  AdminTableHead,
  AdminTableCell,
  AdminStatusBadge,
  AdminEmptyState,
  AdminSkeletonTable,
} from '@/components/admin/ui';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth-context';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  Copy,
  Check,
  Gift,
  Crown,
  Award,
  Sparkles,
  Flame,
  User,
  ShieldCheck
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

const TIER_BADGES: Record<'god' | 'epic' | 'rare' | 'common', { label: string; badgeClass: string; icon: React.ReactNode }> = {
  god: {
    label: 'God 🌟',
    badgeClass: 'bg-amber-500/20 text-amber-500 border-amber-500/40',
    icon: <Crown className="h-3 w-3 inline mr-1 text-amber-500" />
  },
  epic: {
    label: 'Epic 🔮',
    badgeClass: 'bg-purple-500/20 text-purple-400 border-purple-500/40',
    icon: <Award className="h-3 w-3 inline mr-1 text-purple-400" />
  },
  rare: {
    label: 'Rare 💎',
    badgeClass: 'bg-sky-500/20 text-sky-400 border-sky-500/40',
    icon: <Sparkles className="h-3 w-3 inline mr-1 text-sky-400" />
  },
  common: {
    label: 'Common 🍃',
    badgeClass: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
    icon: <Flame className="h-3 w-3 inline mr-1 text-emerald-400" />
  }
};

export function GiftClaimsManagement() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [rolls, setRolls] = useState<CoinRoll[]>([]);
  const [stats, setStats] = useState({ pending: 0, claimed: 0, total: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'pending' | 'claimed' | 'all'>('pending');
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

      const { data, error } = await query.limit(200);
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

  // ── Filtered Rolls ─────────────────────────────────────────────────────────
  const filteredRolls = useMemo(() => {
    return rolls.filter((r) => {
      const matchesSearch =
        !search ||
        r.discord_id.includes(search) ||
        r.reward_name.toLowerCase().includes(search.toLowerCase());
      return matchesSearch;
    });
  }, [rolls, search]);

  const hasGiftFilters = Boolean(search.trim() || filter !== 'pending');
  const resetGiftFilters = () => {
    setSearch('');
    setFilter('pending');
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
          </AdminFilterBar>

          {isLoading ? (
            <AdminSkeletonTable rows={5} cols={7} />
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
            <AdminDataTable>
              <AdminTable>
                <AdminTableHeader>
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
                  {filteredRolls.map((roll) => {
                    const tierBadge = TIER_BADGES[roll.tier] || TIER_BADGES.common;
                    const createdDate = new Date(roll.created_at);
                    const expiresDate = roll.expires_at ? new Date(roll.expires_at) : null;
                    const isExpired = expiresDate && expiresDate.getTime() < Date.now();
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
                            <div className={cn(isExpired && !roll.is_claimed ? 'text-[var(--admin-status-danger)] font-medium' : 'text-[var(--admin-text-muted)]')}>
                              <div>{expiresDate.toLocaleDateString('th-TH')}</div>
                              {isExpired && !roll.is_claimed ? (
                                <span className="text-xs font-bold">⚠️ หมดเขตแล้ว</span>
                              ) : (
                                <span className="text-xs">มีเวลา 1 เดือน</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[var(--admin-text-muted)]">-</span>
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
                              className="h-8 text-xs gap-1.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-success)] hover:opacity-90 text-white shadow-sm"
                              onClick={() => setConfirmingRoll(roll)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              ยืนยันแจกแล้ว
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
            </AdminDataTable>
          )}
        </div>
      </AdminPageSection>

      {/* ── Dialog: Confirm Claim ─────────────────────────────────────────── */}
      <Dialog open={!!confirmingRoll} onOpenChange={(open) => !open && setConfirmingRoll(null)}>
        <DialogContent className="sm:max-w-[420px] rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--admin-status-success)]">
              <CheckCircle2 className="h-5 w-5" />
              ยืนยันการส่งมอบของขวัญ
            </DialogTitle>
            <DialogDescription className="text-[var(--admin-text-muted)]">
              คุณต้องการยืนยันว่าได้ส่งมอบของขวัญชิ้นนี้ให้แก่สมาชิกเรียบร้อยแล้วใช่หรือไม่?
            </DialogDescription>
          </DialogHeader>

          {confirmingRoll && (
            <div className="p-3.5 bg-[var(--admin-surface-card)] rounded-[var(--admin-radius-card)] space-y-2 text-sm border border-[var(--admin-border-default)] my-2">
              <div className="flex justify-between">
                <span className="text-[var(--admin-text-muted)]">สมาชิก:</span>
                <span className="font-mono font-bold text-[var(--admin-text-heading)]">{confirmingRoll.discord_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--admin-text-muted)]">ของรางวัล:</span>
                <span className="font-semibold text-[var(--admin-text-heading)]">{confirmingRoll.reward_name}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[var(--admin-text-muted)]">ระดับ:</span>
                <AdminStatusBadge
                  variant={confirmingRoll.tier === 'god' ? 'warning' : confirmingRoll.tier === 'common' ? 'success' : 'info'}
                  size="sm"
                >
                  {confirmingRoll.tier.toUpperCase()}
                </AdminStatusBadge>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setConfirmingRoll(null)}
              disabled={isClaiming}
              className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]"
            >
              ยกเลิก
            </Button>
            <Button
              className="h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-success)] hover:opacity-90 text-white"
              onClick={handleConfirmClaim}
              disabled={isClaiming}
            >
              {isClaiming ? 'กำลังบันทึก...' : 'ยืนยันการส่งมอบ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default GiftClaimsManagement;
