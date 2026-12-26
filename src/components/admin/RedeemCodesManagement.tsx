import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { DateTimePicker } from '@/components/ui/date-picker';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { RichSelect, type RichSelectItem } from '@/components/ui/rich-select';
import { useToast } from '@/hooks/use-toast';
import {
  Copy, Edit, Check, ChevronsUpDown, Loader2, Plus, Power, Trash2,
  Pencil, RotateCcw, MinusCircle, PlusCircle, Ticket, History, Users,
} from 'lucide-react';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import {
  AdminPageSection,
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
  AdminPagination,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminSkeletonTable,
} from '@/components/admin/ui';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { IconDisplay } from '@/components/bear-cafe/IconDisplay';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn, formatNumber } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { formatThaiDate } from '@/lib/thai-date';

type RewardType = 'points' | 'gacha_coins' | 'role' | 'both';
type StatusFilter = 'all' | 'enabled' | 'disabled' | 'expired' | 'not_started';

type RedeemCode = {
  code: string;
  reward_type: string | null;
  points: number | null;
  gacha_coins?: number | null;
  role_id: string | null;
  max_uses: number | null;
  used_count: number | null;
  start_at: string | null;
  end_at: string | null;
  is_enabled: boolean | null;
  channel_id?: string | null;
  reply_message?: string | null;
  reaction_emoji?: string | null;
  created_at: string | null;
};

type RedeemLog = {
  id: string;
  redeemed_at: string | null;
  discord_id: string | null;
  code: string | null;
  reward_details: any;
};

type UserPoint = {
  discord_id: string;
  points: number;
  max_cap: number;
  gacha_coins?: number | null;
  updated_at: string | null;
};

type FormState = {
  code: string;
  rewardType: RewardType;
  points: string;
  gachaCoins: string;
  roleId: string;
  startAt: string;
  endAt: string;
  maxUses: string;
  enabled: boolean;
  channelId: string;
  replyMessage: string;
  reactionEmoji: string;
};

const defaultForm: FormState = {
  code: '', rewardType: 'points', points: '0', gachaCoins: '0', roleId: '',
  startAt: '', endAt: '', maxUses: '0', enabled: true,
  channelId: '', replyMessage: '', reactionEmoji: '',
};

const REWARD_TYPE_RICH_OPTIONS: RichSelectItem[] = [
  {
    id: 'reward-points',
    label: 'แต้มสะสม (Points)',
    value: 'points',
    description: 'มอบแต้มสะสมสำหรับใช้แลกซื้อไอเทมหรือบริการในคาเฟ่',
    icon: '🍓',
    badge: 'แต้มคาเฟ่',
    badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
  },
  {
    id: 'reward-gacha-coins',
    label: 'เหรียญกาชา (Gacha Coins)',
    value: 'gacha_coins',
    description: 'มอบเหรียญกาชาเข้าบัญชีผู้ใช้ (บวกเพิ่มทันทีไม่ติดเพดานแต้ม)',
    icon: '🪙',
    badge: 'เหรียญกาชา',
    badgeColor: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25',
  },
  {
    id: 'reward-role',
    label: 'ยศ Discord (Role)',
    value: 'role',
    description: 'มอบบทบาทยศพิเศษในเซิร์ฟเวอร์ Discord ให้ผู้ใช้งานทันที',
    icon: '🛡️',
    badge: 'ยศดิสคอร์ด',
    badgeColor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25',
  },
  {
    id: 'reward-both',
    label: 'แพ็กเกจรวม (แต้ม / เหรียญกาชา / ยศ)',
    value: 'both',
    description: 'มอบหลายรางวัลพร้อมกันในโค้ดเดียว เลือกกรอกเฉพาะช่องที่ต้องการแจกได้',
    icon: '🎁',
    badge: 'แพ็กเกจรวม',
    badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  },
];

const STATUS_FILTER_RICH_OPTIONS: RichSelectItem[] = [
  {
    id: 'status-all',
    label: 'สถานะทั้งหมด',
    value: 'all',
    description: 'แสดงโค้ดแลกรับทุกสถานะในระบบ',
    icon: '📋',
    badge: 'ทั้งหมด',
  },
  {
    id: 'status-enabled',
    label: 'เปิดใช้งาน',
    value: 'enabled',
    description: 'โค้ดที่สามารถใช้งานแลกรับของรางวัลได้ในขณะนี้',
    icon: '🟢',
    badge: 'เปิดใช้งาน',
    badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  },
  {
    id: 'status-disabled',
    label: 'ปิดใช้งาน',
    value: 'disabled',
    description: 'โค้ดที่ถูกปิดพักการใช้งานชั่วคราว',
    icon: '🔴',
    badge: 'ปิดใช้งาน',
    badgeColor: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25',
  },
  {
    id: 'status-not-started',
    label: 'ยังไม่เริ่ม',
    value: 'not_started',
    description: 'โค้ดที่มีกำหนดการเริ่มในอนาคต ยังไม่ถึงเวลาใช้งาน',
    icon: '⏳',
    badge: 'ยังไม่เริ่ม',
    badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
  },
  {
    id: 'status-expired',
    label: 'หมดอายุ',
    value: 'expired',
    description: 'โค้ดที่สิ้นสุดช่วงเวลาการใช้งานแล้ว',
    icon: '⌛',
    badge: 'หมดอายุ',
    badgeColor: 'bg-stone-500/10 text-stone-500 dark:text-stone-400 border-stone-500/25',
  },
];

const ITEMS_PER_PAGE = 20;

export function RedeemCodesManagement({ initialTab = 'codes' }: { initialTab?: string }) {
  return (
    <Tabs defaultValue={initialTab} className="space-y-4">
      <TabsList className="bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] p-1 h-auto">
        <TabsTrigger value="codes" className="rounded-[var(--admin-radius-control)] py-2 px-4 text-xs sm:text-sm font-semibold data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)]">โค้ดแลกรับ</TabsTrigger>
        <TabsTrigger value="logs" className="rounded-[var(--admin-radius-control)] py-2 px-4 text-xs sm:text-sm font-semibold data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)]">ประวัติการแลก</TabsTrigger>
        <TabsTrigger value="users" className="rounded-[var(--admin-radius-control)] py-2 px-4 text-xs sm:text-sm font-semibold data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)]">แต้มผู้ใช้ทั้งหมด</TabsTrigger>
      </TabsList>
      <TabsContent value="codes"><CodesTab /></TabsContent>
      <TabsContent value="logs"><LogsTab /></TabsContent>
      <TabsContent value="users"><UserPointsTab /></TabsContent>
    </Tabs>
  );
}

/* ═══════════════════════════════════════════════════════
   Codes Tab
   ═══════════════════════════════════════════════════════ */
function CodesTab() {
  const { toast } = useToast();
  const [codes, setCodes] = useState<RedeemCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<RedeemCode | null>(null);
  const [formState, setFormState] = useState<FormState>(defaultForm);
  const [saving, setSaving] = useState(false);
  const [actionCode, setActionCode] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingDeleteCode, setPendingDeleteCode] = useState<RedeemCode | null>(null);
  const [deleteExpiredDialogOpen, setDeleteExpiredDialogOpen] = useState(false);
  const [deletingExpired, setDeletingExpired] = useState(false);
  const [discordRoles, setDiscordRoles] = useState<{ discord_role_id: string; display_name: string; emoji: string | null; color: string | null }[]>([]);
  const [discordRolesLoading, setDiscordRolesLoading] = useState(false);
  const replyInputRef = useRef<HTMLInputElement | null>(null);

  const REPLY_VARIABLES = [
    { token: '{user}', label: 'ผู้แลก' },
    { token: '{code}', label: 'รหัสโค้ด' },
    { token: '{points}', label: 'แต้ม' },
    { token: '{coins}', label: 'เหรียญกาชา' },
    { token: '{role}', label: 'ยศ' },
  ];

  const insertReplyVariable = (token: string) => {
    const input = replyInputRef.current;
    const current = formState.replyMessage;
    if (!input) {
      setFormState(p => ({ ...p, replyMessage: `${p.replyMessage}${token}` }));
      return;
    }
    const start = input.selectionStart ?? current.length;
    const end = input.selectionEnd ?? current.length;
    const nextValue = `${current.slice(0, start)}${token}${current.slice(end)}`;
    setFormState(p => ({ ...p, replyMessage: nextValue }));
    window.requestAnimationFrame(() => {
      input.focus();
      const cursor = start + token.length;
      input.setSelectionRange(cursor, cursor);
    });
  };

  useEffect(() => { fetchCodes(); }, []);

  useEffect(() => {
    if (dialogOpen && (formState.rewardType === 'role' || formState.rewardType === 'both')) {
      fetchDiscordRoles();
    }
  }, [dialogOpen, formState.rewardType]);

  async function fetchDiscordRoles() {
    if (discordRoles.length > 0) return;
    setDiscordRolesLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { data, error } = await supabase.functions.invoke('discord-roles', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error) throw error;
      const roles = (data?.roles ?? []) as { id: string; name: string; color: string | null; icon: string | null; unicode_emoji: string | null }[];
      setDiscordRoles(roles.map(r => ({
        discord_role_id: r.id, display_name: r.name,
        emoji: r.icon || r.unicode_emoji || null, color: r.color,
      })));
    } catch (e: unknown) {
      console.error('Failed to fetch discord roles:', e);
      toast({
        title: 'โหลดรายการยศไม่สำเร็จ',
        description: await getEdgeFunctionErrorMessage(e, 'ไม่สามารถโหลดรายการยศ Discord ได้'),
        variant: 'destructive',
      });
    } finally {
      setDiscordRolesLoading(false);
    }
  }

  async function fetchCodes() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('redeem_codes')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setCodes(data ?? []);
    } catch {
      toast({ title: 'เกิดข้อผิดพลาด', description: 'ไม่สามารถโหลดรายการโค้ดได้', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  const filteredCodes = useMemo(() => {
    return codes.filter(c => {
      if (!c.code.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (statusFilter === 'all') return true;
      return getStatus(c) === statusFilter;
    });
  }, [codes, searchQuery, statusFilter]);

  const handleOpenCreate = () => {
    setEditingCode(null);
    setFormState(defaultForm);
    setDialogOpen(true);
  };

  const handleOpenEdit = (c: RedeemCode) => {
    setEditingCode(c);
    setFormState({
      code: c.code,
      rewardType: (c.reward_type as RewardType) ?? 'points',
      points: `${c.points ?? 0}`,
      gachaCoins: `${c.gacha_coins ?? 0}`,
      roleId: c.role_id ?? '',
      startAt: formatDateTimeLocal(c.start_at),
      endAt: formatDateTimeLocal(c.end_at),
      maxUses: `${c.max_uses ?? 0}`,
      enabled: c.is_enabled ?? true,
      channelId: c.channel_id ?? '',
      replyMessage: c.reply_message ?? '',
      reactionEmoji: c.reaction_emoji ?? '',
    });
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (!formState.code.trim()) {
      toast({ title: 'กรุณากรอกโค้ด', variant: 'destructive' });
      return;
    }

    const pointsVal =
      formState.rewardType === 'points' || formState.rewardType === 'both'
        ? Math.max(0, Number(formState.points) || 0)
        : 0;
    const gachaCoinsVal =
      formState.rewardType === 'gacha_coins' || formState.rewardType === 'both'
        ? Math.max(0, Number(formState.gachaCoins) || 0)
        : 0;
    const roleIdVal =
      formState.rewardType === 'role' || formState.rewardType === 'both'
        ? formState.roleId.trim() || null
        : null;

    if (formState.rewardType === 'points' && pointsVal <= 0) {
      toast({ title: 'กรุณากรอกจำนวนแต้มที่มากกว่า 0', variant: 'destructive' });
      return;
    }
    if (formState.rewardType === 'gacha_coins' && gachaCoinsVal <= 0) {
      toast({ title: 'กรุณากรอกจำนวนเหรียญกาชาที่มากกว่า 0', variant: 'destructive' });
      return;
    }
    if (formState.rewardType === 'role' && !roleIdVal) {
      toast({ title: 'กรุณาเลือกหรือกรอก Role ID', variant: 'destructive' });
      return;
    }
    if (formState.rewardType === 'both' && pointsVal <= 0 && gachaCoinsVal <= 0 && !roleIdVal) {
      toast({ title: 'กรุณาระบุรางวัลอย่างน้อย 1 อย่าง (แต้ม, เหรียญกาชา หรือ ยศ)', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      const upsertData: any = {
        code: formState.code.trim().toUpperCase(),
        reward_type: formState.rewardType,
        points: pointsVal,
        gacha_coins: gachaCoinsVal,
        role_id: roleIdVal,
        max_uses: Number(formState.maxUses) || 0,
        is_enabled: formState.enabled,
        start_at: formState.startAt ? new Date(formState.startAt).toISOString() : null,
        end_at: formState.endAt ? new Date(formState.endAt).toISOString() : null,
        channel_id: formState.channelId.trim() || null,
        reply_message: formState.replyMessage.trim() || null,
        reaction_emoji: formState.reactionEmoji.trim() || null,
      };

      // If editing, don't change used_count
      if (!editingCode) {
        upsertData.used_count = 0;
      }

      const { error } = await supabase
        .from('redeem_codes')
        .upsert(upsertData, { onConflict: 'code' });

      if (error) throw error;
      await fetchCodes();
      toast({ title: 'บันทึกโค้ดเรียบร้อย' });
      setDialogOpen(false);
    } catch (e: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: e.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (c: RedeemCode) => {
    setActionCode(c.code);
    try {
      const { error } = await supabase
        .from('redeem_codes')
        .update({ is_enabled: !c.is_enabled })
        .eq('code', c.code);
      if (error) throw error;
      await fetchCodes();
      toast({ title: `${!c.is_enabled ? 'เปิด' : 'ปิด'}ใช้งานโค้ดแล้ว` });
    } catch {
      toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
    } finally {
      setActionCode(null);
    }
  };

  const handleDelete = async () => {
    if (!pendingDeleteCode) return;
    setActionCode(pendingDeleteCode.code);
    try {
      const { error } = await supabase
        .from('redeem_codes')
        .delete()
        .eq('code', pendingDeleteCode.code);
      if (error) throw error;
      await fetchCodes();
      toast({ title: 'ลบโค้ดเรียบร้อย' });
    } catch {
      toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
    } finally {
      setActionCode(null);
      setDeleteDialogOpen(false);
      setPendingDeleteCode(null);
    }
  };

  const expiredCodes = useMemo(
    () => codes.filter(c => getStatus(c) === 'expired'),
    [codes],
  );

  const handleDeleteExpired = async () => {
    if (expiredCodes.length === 0) return;
    setDeletingExpired(true);
    try {
      const codeList = expiredCodes.map(c => c.code);
      const { error } = await supabase
        .from('redeem_codes')
        .delete()
        .in('code', codeList);
      if (error) throw error;
      await fetchCodes();
      toast({ title: `ลบโค้ดหมดอายุเรียบร้อย ${codeList.length} โค้ด` });
    } catch {
      toast({ title: 'ลบโค้ดหมดอายุไม่สำเร็จ', variant: 'destructive' });
    } finally {
      setDeletingExpired(false);
      setDeleteExpiredDialogOpen(false);
    }
  };

  const hasCodeFilters = Boolean(searchQuery.trim() || statusFilter !== 'all');
  const resetCodeFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
  };

  return (
    <>
      <AdminPageSection
        icon={Ticket}
        title="โค้ดแลกรับ"
        description="จัดการโค้ดแลกรับแต้ม เหรียญกาชา และยศ"
        badge={<AdminStatusBadge variant="neutral" size="sm">{filteredCodes.length} โค้ด</AdminStatusBadge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {expiredCodes.length > 0 && (
              <Button
                variant="outline"
                onClick={() => setDeleteExpiredDialogOpen(true)}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-status-danger-border)] text-[var(--admin-status-danger)] hover:bg-[var(--admin-status-danger-bg)] gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                ลบโค้ดหมดอายุ ({expiredCodes.length})
              </Button>
            )}
            <Button onClick={handleOpenCreate} className="h-9 rounded-[var(--admin-radius-control)] gap-2">
              <Plus className="w-4 h-4" />
              เพิ่มโค้ดใหม่
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <AdminFilterBar
            title="ค้นหาและกรองโค้ดแลกรับ"
            hasActiveFilters={hasCodeFilters}
            onReset={resetCodeFilters}
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <AdminSearch value={searchQuery} onChange={setSearchQuery} placeholder="ค้นหาโค้ด" className="w-full lg:max-w-xs" />
              <div className="w-full lg:w-64">
                <RichSelect
                  value={statusFilter}
                  onValueChange={v => setStatusFilter(v as StatusFilter)}
                  data={STATUS_FILTER_RICH_OPTIONS}
                  placeholder="กรองสถานะ"
                  triggerClassName="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                />
              </div>
            </div>
          </AdminFilterBar>

          {loading ? (
            <AdminSkeletonTable rows={5} cols={6} />
          ) : filteredCodes.length === 0 ? (
            <AdminEmptyState
              icon={Ticket}
              title="ไม่พบรายการโค้ด"
              description={hasCodeFilters ? 'ลองปรับคำค้นหาหรือตัวกรองสถานะ' : 'ยังไม่มีโค้ดแลกรับในระบบ'}
              action={
                hasCodeFilters ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={resetCodeFilters}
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
                    <AdminTableHead>Code</AdminTableHead>
                    <AdminTableHead>Reward</AdminTableHead>
                    <AdminTableHead>ช่วงเวลา</AdminTableHead>
                    <AdminTableHead>Used / Max</AdminTableHead>
                    <AdminTableHead>สถานะ</AdminTableHead>
                    <AdminTableHead className="text-right">Actions</AdminTableHead>
                  </AdminTableRow>
                </AdminTableHeader>
                <AdminTableBody>
                  {filteredCodes.map(c => {
                    const status = getStatus(c);
                    return (
                      <AdminTableRow key={c.code}>
                        <AdminTableCell>
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-[var(--admin-text-heading)]">{c.code}</span>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-heading)]"
                                onClick={() => { navigator.clipboard.writeText(c.code); toast({ title: 'คัดลอกแล้ว' }); }}
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                            {(c.channel_id || c.reaction_emoji) && (
                              <div className="text-[11px] text-[var(--admin-text-muted)] flex flex-wrap gap-2">
                                {c.channel_id && <span>ห้อง: <code className="font-mono">{c.channel_id}</code></span>}
                                {c.reaction_emoji && <span>React: <code className="font-mono">{c.reaction_emoji}</code></span>}
                              </div>
                            )}
                          </div>
                        </AdminTableCell>
                        <AdminTableCell>{renderReward(c)}</AdminTableCell>
                        <AdminTableCell className="text-xs text-[var(--admin-text-muted)]">{renderDateRange(c)}</AdminTableCell>
                        <AdminTableCell className="font-mono text-xs">{`${c.used_count ?? 0} / ${c.max_uses === 0 || !c.max_uses ? '∞' : c.max_uses}`}</AdminTableCell>
                        <AdminTableCell>
                          <AdminStatusBadge variant={getStatusBadgeVariant(status)} size="sm">
                            {getStatusLabel(status)}
                          </AdminStatusBadge>
                        </AdminTableCell>
                        <AdminTableCell className="text-right">
                          <div className="flex justify-end">
                            <DropdownMenu
                              options={[
                                {
                                  label: "คัดลอกโค้ด",
                                  onClick: () => {
                                    navigator.clipboard.writeText(c.code);
                                    toast({ title: 'คัดลอกโค้ดแล้ว' });
                                  },
                                  Icon: <Copy className="h-3.5 w-3.5" />,
                                },
                                {
                                  label: "แก้ไข",
                                  onClick: () => handleOpenEdit(c),
                                  Icon: <Edit className="h-3.5 w-3.5" />,
                                },
                                {
                                  label: c.is_enabled ? "พักการใช้งาน" : "เปิดใช้งาน",
                                  onClick: () => handleToggle(c),
                                  Icon: <Power className="h-3.5 w-3.5" />,
                                  disabled: actionCode === c.code,
                                },
                                {
                                  label: "ลบโค้ด",
                                  onClick: () => {
                                    setPendingDeleteCode(c);
                                    setDeleteDialogOpen(true);
                                  },
                                  Icon: <Trash2 className="h-3.5 w-3.5" />,
                                  variant: "destructive",
                                  disabled: actionCode === c.code,
                                },
                              ]}
                            />
                          </div>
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

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--admin-text-heading)]">
              {editingCode ? 'แก้ไขโค้ดแลกรับ' : 'เพิ่มโค้ดใหม่'}
            </DialogTitle>
            <DialogDescription className="text-[var(--admin-text-muted)]">
              ตั้งค่ารหัสโค้ด รางวัล ช่วงเวลา และการตอบกลับใน Discord
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Section 1: Code & Reward */}
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-subtle)]/35 p-4 space-y-3.5">
              <p className="text-xs font-bold text-[var(--admin-text-heading)]">ข้อมูลโค้ดและรางวัล</p>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">รหัสโค้ด *</Label>
                  <Input
                    value={formState.code}
                    onChange={e => setFormState(p => ({ ...p, code: e.target.value }))}
                    placeholder="เช่น WELCOME2026"
                    disabled={!!editingCode}
                    className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] font-mono"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <RichSelect
                    label="ประเภทรางวัล"
                    value={formState.rewardType}
                    onValueChange={v => setFormState(p => ({ ...p, rewardType: v as RewardType }))}
                    data={REWARD_TYPE_RICH_OPTIONS}
                    placeholder="เลือกประเภทรางวัล..."
                    triggerClassName="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                  />
                </div>
                {(formState.rewardType === 'points' || formState.rewardType === 'both') && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">แต้มสะสม</Label>
                    <Input
                      type="number"
                      min="0"
                      value={formState.points}
                      onChange={e => setFormState(p => ({ ...p, points: e.target.value }))}
                      className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                    />
                  </div>
                )}
                {(formState.rewardType === 'gacha_coins' || formState.rewardType === 'both') && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">เหรียญกาชา</Label>
                    <Input
                      type="number"
                      min="0"
                      value={formState.gachaCoins}
                      onChange={e => setFormState(p => ({ ...p, gachaCoins: e.target.value }))}
                      className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                    />
                  </div>
                )}
                {(formState.rewardType === 'role' || formState.rewardType === 'both') && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">ยศ Discord</Label>
                    {discordRolesLoading ? (
                      <div className="flex items-center gap-2 text-sm text-[var(--admin-text-muted)] py-2"><Loader2 className="w-4 h-4 animate-spin" />กำลังโหลดยศ...</div>
                    ) : discordRoles.length === 0 ? (
                      <Input
                        value={formState.roleId}
                        onChange={e => setFormState(p => ({ ...p, roleId: e.target.value }))}
                        placeholder="กรอก Role ID"
                        className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                      />
                    ) : (
                      <RoleCombobox roles={discordRoles} value={formState.roleId} onSelect={roleId => setFormState(p => ({ ...p, roleId }))} />
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Section 2: Schedule & Limits */}
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-subtle)]/35 p-4 space-y-3.5">
              <p className="text-xs font-bold text-[var(--admin-text-heading)]">ช่วงเวลาและจำนวนสิทธิ์</p>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">วันเวลาเริ่ม</Label>
                  <DateTimePicker
                    value={formState.startAt}
                    onChange={val => setFormState(p => ({ ...p, startAt: val }))}
                    placeholder="เริ่มใช้งานได้ทันที"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">วันเวลาหมดอายุ</Label>
                  <DateTimePicker
                    value={formState.endAt}
                    onChange={val => setFormState(p => ({ ...p, endAt: val }))}
                    placeholder="ไม่มีวันหมดอายุ"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">จำนวนสิทธิ์</Label>
                  <Input
                    type="number"
                    min="0"
                    value={formState.maxUses}
                    onChange={e => setFormState(p => ({ ...p, maxUses: e.target.value }))}
                    className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                  />
                  <p className="text-[11px] text-[var(--admin-text-muted)]">ใส่ 0 = ไม่จำกัดจำนวนคน</p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">สถานะ</Label>
                  <div className="flex items-center gap-3 h-9 px-3 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
                    <Switch checked={formState.enabled} onCheckedChange={checked => setFormState(p => ({ ...p, enabled: checked }))} />
                    <span className="text-sm text-[var(--admin-text-body)]">
                      {formState.enabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3: Discord Settings */}
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-subtle)]/35 p-4 space-y-3.5">
              <p className="text-xs font-bold text-[var(--admin-text-heading)]">การตั้งค่าใน Discord</p>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">ห้องที่ใช้ได้</Label>
                  <Input
                    value={formState.channelId}
                    onChange={e => setFormState(p => ({ ...p, channelId: e.target.value }))}
                    placeholder="เช่น 1524124134387224828"
                    className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] font-mono text-xs"
                  />
                  <p className="text-[11px] text-[var(--admin-text-muted)]">เว้นว่าง = ทุกห้อง • หลายห้องคั่นด้วย ,</p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">อิโมจิตอบกลับ</Label>
                  <Input
                    value={formState.reactionEmoji}
                    onChange={e => setFormState(p => ({ ...p, reactionEmoji: e.target.value }))}
                    placeholder="เช่น 1358584609087946867 หรือ 🎉"
                    className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                  />
                  <p className="text-[11px] text-[var(--admin-text-muted)]">Emoji ID หรืออิโมจิทั่วไป • เว้นว่าง = ไม่ใส่</p>
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">ข้อความตอบกลับ</Label>
                    <span className="text-[11px] text-[var(--admin-text-muted)]">ลบอัตโนมัติใน 10 วิ • เว้นว่าง = ไม่ส่ง</span>
                  </div>
                  <Input
                    ref={replyInputRef}
                    value={formState.replyMessage}
                    onChange={e => setFormState(p => ({ ...p, replyMessage: e.target.value }))}
                    placeholder="เช่น ยินดีด้วย {user} รับ +{points} แต้ม จากโค้ด {code} เรียบร้อยค่ะ!"
                    className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] font-medium text-[var(--admin-text-muted)] mr-1">คลิกแทรกตัวแปร:</span>
                    {REPLY_VARIABLES.map(v => (
                      <button
                        key={v.token}
                        type="button"
                        onClick={() => insertReplyVariable(v.token)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:border-[var(--admin-accent-amber)] hover:bg-[var(--admin-accent-amber-soft)] text-xs transition-colors cursor-pointer"
                      >
                        <code className="font-mono font-bold text-[var(--admin-accent-amber)]">{v.token}</code>
                        <span className="text-[11px] text-[var(--admin-text-muted)]">{v.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="mt-2 gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving} className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]">ยกเลิก</Button>
            <Button onClick={handleSubmit} disabled={saving} className="h-9 rounded-[var(--admin-radius-control)]">{saving ? 'กำลังบันทึก...' : 'บันทึกโค้ด'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Single Code Dialog */}
      <AdminConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="ยืนยันการลบโค้ด"
        description={
          <>
            โค้ด <strong>{pendingDeleteCode?.code}</strong> จะถูกลบอย่างถาวร (ประวัติการแลกเดิมจะยังถูกเก็บไว้)
          </>
        }
        confirmLabel="ลบโค้ดถาวร"
        onConfirm={handleDelete}
        loading={Boolean(actionCode && actionCode === pendingDeleteCode?.code)}
        variant="destructive"
      />

      {/* Delete All Expired Codes Dialog */}
      <AdminConfirmDialog
        open={deleteExpiredDialogOpen}
        onOpenChange={setDeleteExpiredDialogOpen}
        title="ยืนยันลบโค้ดหมดอายุทั้งหมด"
        description={
          <>
            ระบบจะลบโค้ดที่หมดอายุไปแล้วจำนวน <strong>{expiredCodes.length} โค้ด</strong> ออกอย่างถาวร โดยจะเก็บประวัติการแลกเดิมไว้ทั้งหมด
          </>
        }
        confirmLabel={`ลบ ${expiredCodes.length} โค้ด`}
        onConfirm={handleDeleteExpired}
        loading={deletingExpired}
        variant="destructive"
      />
    </>
  );
}

/* ═══════════════════════════════════════════════════════
   Redeem Logs Tab
   ═══════════════════════════════════════════════════════ */
function LogsTab() {
  const { toast } = useToast();
  const [logs, setLogs] = useState<RedeemLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [matchedDiscordIds, setMatchedDiscordIds] = useState<string[]>([]);
  const [pendingDeleteLog, setPendingDeleteLog] = useState<RedeemLog | null>(null);
  const [deletingLog, setDeletingLog] = useState(false);

  const handleDeleteLog = async () => {
    if (!pendingDeleteLog) return;
    setDeletingLog(true);
    try {
      const { error: delError } = await supabase
        .from('redeem_logs')
        .delete()
        .eq('id', pendingDeleteLog.id);
      if (delError) throw delError;

      // Decrement used_count on the code so it can be redeemed again for testing
      if (pendingDeleteLog.code) {
        const { data: codeRow } = await supabase
          .from('redeem_codes')
          .select('used_count')
          .eq('code', pendingDeleteLog.code)
          .maybeSingle();
        if (codeRow && (codeRow.used_count ?? 0) > 0) {
          await supabase
            .from('redeem_codes')
            .update({ used_count: Math.max(0, (codeRow.used_count ?? 1) - 1) })
            .eq('code', pendingDeleteLog.code);
        }
      }

      await fetchLogs();
      toast({
        title: 'ลบประวัติการแลกแล้ว',
        description: 'ลดจำนวนการใช้งานโค้ดลง 1 แล้ว สามารถทดสอบแลกโค้ดนี้ซ้ำได้ทันที',
      });
    } catch {
      toast({ title: 'ลบประวัติการแลกไม่สำเร็จ', variant: 'destructive' });
    } finally {
      setDeletingLog(false);
      setPendingDeleteLog(null);
    }
  };

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      setMatchedDiscordIds([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await supabase
          .from('profiles')
          .select('discord_id')
          .or(`discord_id.ilike."%${trimmed}%",username.ilike."%${trimmed}%",discord_username.ilike."%${trimmed}%"`);
        setMatchedDiscordIds((data || []).map(p => p.discord_id));
      } catch (err) {
        console.error(err);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => { fetchLogs(); }, [page]);

  async function fetchLogs() {
    setLoading(true);
    try {
      let query = supabase
        .from('redeem_logs')
        .select('*', { count: 'exact' })
        .order('redeemed_at', { ascending: false })
        .range(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE - 1);

      const { data, error, count } = await query;
      if (error) throw error;
      setLogs(data ?? []);
      setTotal(count ?? 0);
    } catch {
      toast({ title: 'โหลดประวัติไม่สำเร็จ', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    if (!search) return logs;
    const q = search.toLowerCase().trim();
    return logs.filter(l => 
      l.discord_id?.toLowerCase().includes(q) || 
      l.code?.toLowerCase().includes(q) ||
      (l.discord_id && matchedDiscordIds.includes(l.discord_id))
    );
  }, [logs, search, matchedDiscordIds]);

  const totalPages = Math.ceil(total / ITEMS_PER_PAGE);

  return (
    <AdminPageSection
      icon={History}
      title="ประวัติการแลกโค้ด"
      badge={<AdminStatusBadge variant="neutral" size="sm">ทั้งหมด {total} รายการ</AdminStatusBadge>}
    >
      <div className="space-y-4">
        <AdminFilterBar
          title="ค้นหาประวัติการแลก"
          hasActiveFilters={Boolean(search.trim())}
          onReset={() => setSearch('')}
        >
          <AdminSearch
            value={search}
            onChange={setSearch}
            placeholder="ค้นหา Discord ID / Code"
            className="w-full max-w-xs"
          />
        </AdminFilterBar>

        {loading ? (
          <AdminSkeletonTable rows={5} cols={4} />
        ) : filtered.length === 0 ? (
          <AdminEmptyState
            icon={History}
            title="ไม่พบข้อมูล"
            description={search.trim() ? 'ลองปรับคำค้นหาใหม่' : 'ยังไม่มีประวัติการแลกโค้ด'}
          />
        ) : (
          <AdminDataTable>
            <AdminTable>
              <AdminTableHeader>
                <AdminTableRow>
                  <AdminTableHead>Discord ID</AdminTableHead>
                  <AdminTableHead>Code</AdminTableHead>
                  <AdminTableHead>Reward</AdminTableHead>
                  <AdminTableHead>เวลาแลก</AdminTableHead>
                  <AdminTableHead className="text-right">จัดการ</AdminTableHead>
                </AdminTableRow>
              </AdminTableHeader>
              <AdminTableBody>
                {filtered.map(l => (
                  <AdminTableRow key={l.id}>
                    <AdminTableCell className="font-mono text-xs">{l.discord_id ?? '-'}</AdminTableCell>
                    <AdminTableCell className="font-medium text-[var(--admin-text-heading)]">{l.code ?? '-'}</AdminTableCell>
                    <AdminTableCell className="text-sm">{formatRewardDetails(l.reward_details)}</AdminTableCell>
                    <AdminTableCell className="text-sm text-[var(--admin-text-muted)]">{formatThaiDate(l.redeemed_at)}</AdminTableCell>
                    <AdminTableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-status-danger)] hover:bg-[var(--admin-status-danger-bg)]"
                        onClick={() => setPendingDeleteLog(l)}
                        title="ลบประวัติเพื่อทดสอบแลกซ้ำ"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </AdminTableCell>
                  </AdminTableRow>
                ))}
              </AdminTableBody>
            </AdminTable>
          </AdminDataTable>
        )}

        <AdminPagination
          currentPage={page + 1}
          totalPages={totalPages}
          onPageChange={(p) => setPage(p - 1)}
          totalItems={total}
          itemLabel="รายการ"
        />

        <AdminConfirmDialog
          open={Boolean(pendingDeleteLog)}
          onOpenChange={(open) => {
            if (!open) setPendingDeleteLog(null);
          }}
          title="ลบประวัติการแลกโค้ด"
          description={
            <>
              ต้องการลบประวัติการแลกโค้ด <strong>{pendingDeleteLog?.code ?? '-'}</strong> ของ{' '}
              <span className="font-mono">{pendingDeleteLog?.discord_id ?? '-'}</span> ใช่หรือไม่?
              ระบบจะลดจำนวนการใช้งานโค้ดลง 1 (ไม่ดึงรางวัลคืน) เพื่อให้ทดสอบแลกซ้ำได้
            </>
          }
          confirmLabel="ลบประวัติ"
          onConfirm={handleDeleteLog}
          loading={deletingLog}
          variant="destructive"
        />
      </div>
    </AdminPageSection>
  );
}

/* ═══════════════════════════════════════════════════════
   User Points Tab
   ═══════════════════════════════════════════════════════ */
function UserPointsTab() {
  const { toast } = useToast();
  const [users, setUsers] = useState<UserPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');

  // Edit dialog state
  const [editUser, setEditUser] = useState<UserPoint | null>(null);
  const [editAction, setEditAction] = useState<'add' | 'sub' | 'set'>('add');
  const [editAmount, setEditAmount] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  useEffect(() => { fetchUsers(); }, [page, search]);

  async function fetchUsers() {
    setLoading(true);
    try {
      let query = supabase
        .from('user_points')
        .select('*', { count: 'exact' })
        .order('points', { ascending: false });

      if (search.trim()) {
        const q = search.trim();
        const { data: matchedProfiles } = await supabase
          .from('profiles')
          .select('discord_id')
          .or(`discord_id.ilike."%${q}%",username.ilike."%${q}%",discord_username.ilike."%${q}%"`);
        
        const matchedIds = (matchedProfiles || []).map(p => p.discord_id);
        if (!matchedIds.includes(q)) {
          matchedIds.push(q);
        }
        query = query.in('discord_id', matchedIds);
      }

      const { data, error, count } = await query
        .range(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE - 1);
      if (error) throw error;
      setUsers(data ?? []);
      setTotal(count ?? 0);
    } catch {
      toast({ title: 'โหลดข้อมูลไม่สำเร็จ', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  const filtered = users;

  const totalPages = Math.ceil(total / ITEMS_PER_PAGE);

  const openEdit = (u: UserPoint) => {
    setEditUser(u);
    setEditAction('add');
    setEditAmount('');
  };

  const handleEditSubmit = async () => {
    if (!editUser) return;
    const amt = Number(editAmount) || 0;
    if (editAction !== 'set' && amt <= 0) {
      toast({ title: 'กรุณากรอกจำนวนที่มากกว่า 0', variant: 'destructive' });
      return;
    }

    let newPoints: number;
    if (editAction === 'add') newPoints = editUser.points + amt;
    else if (editAction === 'sub') newPoints = editUser.points - amt;
    else newPoints = 0; // reset

    setEditSaving(true);
    try {
      const { data, error } = await supabase
        .from('user_points')
        .update({ points: newPoints, updated_at: new Date().toISOString() })
        .eq('discord_id', editUser.discord_id)
        .select()
        .single();
      if (error) throw error;
      if (!data) throw new Error('ไม่พบข้อมูล');

      toast({ title: 'อัปเดตแต้มเรียบร้อย', description: `${editUser.discord_id}: ${formatNumber(editUser.points)} → ${formatNumber(newPoints)}` });
      setEditUser(null);
      await fetchUsers();
    } catch (e: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: e.message, variant: 'destructive' });
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <>
      <AdminPageSection
        icon={Users}
        title="แต้มผู้ใช้ทั้งหมด"
        description="รวมแต้มติดลบและ 0"
        badge={<AdminStatusBadge variant="neutral" size="sm">ทั้งหมด {total} คน</AdminStatusBadge>}
      >
        <div className="space-y-4">
          <AdminFilterBar
            title="ค้นหาผู้ใช้"
            hasActiveFilters={Boolean(search.trim())}
            onReset={() => { setSearch(''); setPage(0); }}
          >
            <AdminSearch
              value={search}
              onChange={(v) => { setSearch(v); setPage(0); }}
              placeholder="ค้นหา Discord ID"
              className="w-full max-w-xs"
            />
          </AdminFilterBar>

          {loading ? (
            <AdminSkeletonTable rows={5} cols={7} />
          ) : filtered.length === 0 ? (
            <AdminEmptyState
              icon={Users}
              title="ไม่พบข้อมูล"
              description={search.trim() ? 'ลองปรับคำค้นหาใหม่' : 'ยังไม่มีข้อมูลแต้มผู้ใช้'}
            />
          ) : (
            <AdminDataTable>
              <AdminTable>
                <AdminTableHeader>
                  <AdminTableRow>
                    <AdminTableHead>Discord ID</AdminTableHead>
                    <AdminTableHead>Points</AdminTableHead>
                    <AdminTableHead>Max Cap</AdminTableHead>
                    <AdminTableHead>เหรียญกาชา</AdminTableHead>
                    <AdminTableHead>Progress</AdminTableHead>
                    <AdminTableHead>อัปเดตล่าสุด</AdminTableHead>
                    <AdminTableHead className="text-right">จัดการ</AdminTableHead>
                  </AdminTableRow>
                </AdminTableHeader>
                <AdminTableBody>
                  {filtered.map(u => {
                    const percent = u.max_cap > 0 ? Math.max(0, Math.min(100, (u.points / u.max_cap) * 100)) : 0;
                    const isNegative = u.points < 0;
                    return (
                      <AdminTableRow key={u.discord_id}>
                        <AdminTableCell className="font-mono text-xs">{u.discord_id}</AdminTableCell>
                        <AdminTableCell className={cn('font-bold', isNegative ? 'text-[var(--admin-status-danger)]' : 'text-[var(--admin-text-heading)]')}>
                          {u.points.toLocaleString()}
                        </AdminTableCell>
                        <AdminTableCell>{u.max_cap.toLocaleString()}</AdminTableCell>
                        <AdminTableCell className="font-semibold text-purple-600 dark:text-purple-400">
                          🪙 {Number(u.gacha_coins ?? 0).toLocaleString()}
                        </AdminTableCell>
                        <AdminTableCell className="w-32">
                          <Progress value={percent} className="h-2" />
                        </AdminTableCell>
                        <AdminTableCell className="text-sm text-[var(--admin-text-muted)]">
                          {formatThaiDate(u.updated_at)}
                        </AdminTableCell>
                        <AdminTableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-accent-amber)]"
                            onClick={() => openEdit(u)}
                            title="แก้ไขแต้ม"
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                        </AdminTableCell>
                      </AdminTableRow>
                    );
                  })}
                </AdminTableBody>
              </AdminTable>
            </AdminDataTable>
          )}

          <AdminPagination
            currentPage={page + 1}
            totalPages={totalPages}
            onPageChange={(p) => setPage(p - 1)}
            totalItems={total}
            itemLabel="คน"
          />
        </div>
      </AdminPageSection>

      {/* Edit Points Dialog */}
      <Dialog open={!!editUser} onOpenChange={open => { if (!open) setEditUser(null); }}>
        <DialogContent className="max-w-md rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--admin-text-heading)]">แก้ไขแต้ม</DialogTitle>
            <DialogDescription className="text-[var(--admin-text-muted)]">
              <span className="font-mono text-xs">{editUser?.discord_id}</span> — แต้มปัจจุบัน:{' '}
              <span className={cn('font-bold', (editUser?.points ?? 0) < 0 ? 'text-[var(--admin-status-danger)]' : 'text-[var(--admin-text-heading)]')}>{editUser?.points?.toLocaleString()}</span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <Button variant={editAction === 'add' ? 'default' : 'outline'} className="flex-1 h-9 rounded-[var(--admin-radius-control)] gap-1" onClick={() => setEditAction('add')}>
                <PlusCircle className="w-4 h-4" /> เพิ่ม
              </Button>
              <Button variant={editAction === 'sub' ? 'default' : 'outline'} className="flex-1 h-9 rounded-[var(--admin-radius-control)] gap-1" onClick={() => setEditAction('sub')}>
                <MinusCircle className="w-4 h-4" /> ลด
              </Button>
              <Button variant={editAction === 'set' ? 'destructive' : 'outline'} className="flex-1 h-9 rounded-[var(--admin-radius-control)] gap-1" onClick={() => setEditAction('set')}>
                <RotateCcw className="w-4 h-4" /> รีเซ็ต (0)
              </Button>
            </div>
            {editAction !== 'set' && (
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">จำนวน</Label>
                <Input
                  type="number"
                  min="1"
                  value={editAmount}
                  onChange={e => setEditAmount(e.target.value)}
                  placeholder="กรอกจำนวนแต้ม"
                  className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                />
              </div>
            )}
            {editUser && editAction !== 'set' && editAmount && Number(editAmount) > 0 && (
              <p className="text-sm text-[var(--admin-text-muted)]">
                ผลลัพธ์: {editUser.points.toLocaleString()} {editAction === 'add' ? '+' : '−'} {Number(editAmount).toLocaleString()} ={' '}
                <span className="font-bold text-[var(--admin-text-heading)]">
                  {(editAction === 'add' ? editUser.points + Number(editAmount) : editUser.points - Number(editAmount)).toLocaleString()}
                </span>
              </p>
            )}
            {editAction === 'set' && (
              <p className="text-sm text-[var(--admin-status-danger)] font-medium">แต้มจะถูกรีเซ็ตเป็น 0</p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditUser(null)} className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]">ยกเลิก</Button>
            <Button onClick={handleEditSubmit} disabled={editSaving} className="h-9 rounded-[var(--admin-radius-control)]">
              {editSaving && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
              ยืนยัน
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ═══════════════════════════════════════════════════════
   Helpers
   ═══════════════════════════════════════════════════════ */
function getStatus(c: RedeemCode): StatusFilter {
  if (!c.is_enabled) return 'disabled';
  const now = new Date();
  if (c.start_at && new Date(c.start_at) > now) return 'not_started';
  if (c.end_at && new Date(c.end_at) < now) return 'expired';
  return 'enabled';
}

function getStatusLabel(s: StatusFilter) {
  const map: Record<string, string> = { enabled: 'เปิดใช้งาน', disabled: 'ปิดใช้งาน', not_started: 'ยังไม่เริ่ม', expired: 'หมดอายุ' };
  return map[s] ?? 'ไม่ทราบ';
}

function getStatusBadgeVariant(s: StatusFilter): 'success' | 'neutral' | 'warning' | 'danger' {
  switch (s) {
    case 'enabled': return 'success';
    case 'disabled': return 'neutral';
    case 'not_started': return 'warning';
    case 'expired': return 'danger';
    default: return 'neutral';
  }
}

function renderReward(c: RedeemCode) {
  const parts: string[] = [];
  const pts = Number(c.points ?? 0);
  const coins = Number(c.gacha_coins ?? 0);

  if ((c.reward_type === 'points' || c.reward_type === 'both') && pts > 0) {
    parts.push(`+${formatNumber(pts)} แต้ม`);
  }
  if ((c.reward_type === 'gacha_coins' || c.reward_type === 'both') && coins > 0) {
    parts.push(`+${formatNumber(coins)} เหรียญกาชา`);
  }
  if ((c.reward_type === 'role' || c.reward_type === 'both') && c.role_id) {
    parts.push(c.reward_type === 'role' ? `ยศ: ${c.role_id}` : 'ยศ');
  }

  if (parts.length > 0) return parts.join(' + ');
  if (c.reward_type === 'gacha_coins') return `+${formatNumber(coins)} เหรียญกาชา`;
  if (c.reward_type === 'role') return `ยศ: ${c.role_id ?? '-'}`;
  return `+${formatNumber(pts)} แต้ม`;
}

function renderDateRange(c: RedeemCode) {
  return `${formatThaiDate(c.start_at)} – ${formatThaiDate(c.end_at)}`;
}

function formatRewardDetails(details: any): string {
  if (!details) return '-';
  const parts: string[] = [];
  if (details.pointsAdded) parts.push(`+${formatNumber(Number(details.pointsAdded))} แต้ม`);
  if (details.gachaCoinsAdded) parts.push(`+${formatNumber(Number(details.gachaCoinsAdded))} เหรียญกาชา`);
  if (details.roleGranted) parts.push(`ยศ: ${details.roleGranted}`);
  return parts.length > 0 ? parts.join(', ') : '-';
}

function formatDateTimeLocal(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (isNaN(date.getTime())) return '';
  const pad = (n: number) => `${n}`.padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/* ─── Role Combobox ─── */
function RoleCombobox({ roles, value, onSelect }: {
  roles: { discord_role_id: string; display_name: string; emoji: string | null; color: string | null }[];
  value: string;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = roles.find(r => r.discord_role_id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal">
          {selected ? (
            <span className="flex items-center gap-2 truncate">
              <IconDisplay icon={selected.emoji} fallback="🎭" size="sm" />
              {selected.display_name}
            </span>
          ) : <span className="text-muted-foreground">เลือกยศ Discord...</span>}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0 z-50 bg-popover" align="start">
        <Command>
          <CommandInput placeholder="ค้นหายศ..." />
          <CommandList>
            <CommandEmpty>ไม่พบยศที่ค้นหา</CommandEmpty>
            <CommandGroup>
              {roles.map(r => (
                <CommandItem key={r.discord_role_id} value={r.display_name} onSelect={() => { onSelect(r.discord_role_id); setOpen(false); }}>
                  <Check className={cn('mr-2 h-4 w-4', value === r.discord_role_id ? 'opacity-100' : 'opacity-0')} />
                  <IconDisplay icon={r.emoji} fallback="🎭" size="sm" />
                  <span style={r.color ? { color: r.color } : undefined} className="ml-2">{r.display_name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
