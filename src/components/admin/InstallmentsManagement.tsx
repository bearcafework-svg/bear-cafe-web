import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { DatePicker } from '@/components/ui/date-picker';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AdminConfirmDialog,
  AdminEmptyState,
  AdminFilterBar,
  AdminPageSection,
  AdminPagination,
  AdminSearch,
  AdminSkeletonCards,
  AdminStatusBadge,
  AdminToolbar,
} from '@/components/admin/ui';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Edit2,
  Eye,
  FileText,
  History,
  Loader2,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Trash2,
  User,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  bkkDateToUnix,
  computeInstallmentSchedule,
  computeMonthlyAmount,
  formatThaiShortDate,
  getBangkokTodayIso,
  roundMoney,
  type ComputedContractStatus,
  type ComputedContractSummary,
  type InstallmentContractRecord,
  type InstallmentPaymentRecord,
  type NotifyTier,
} from '@/lib/installment-calculator';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const EDGE_SEND_INSTALLMENT_NOTIFY = `${SUPABASE_URL}/functions/v1/send-installment-notify`;
const INSTALLMENT_NOTIFY_CHANNEL_ID = '1524123469011357705';
const ITEMS_PER_PAGE = 9;

interface ProfileLite {
  id: string;
  discord_id: string | null;
  username: string | null;
  discord_username: string | null;
  nickname: string | null;
  avatar_url: string | null;
}

interface UnifiedBillOption {
  id: string;
  source: 'orders' | 'trading_history';
  member_id: string;
  transaction_date: string;
  amount: number;
  item_label: string;
  type_bill: string | null;
  slip_url: string | null;
}

interface EnrichedContract {
  contract: InstallmentContractRecord;
  payments: InstallmentPaymentRecord[];
  summary: ComputedContractSummary;
  profile: ProfileLite | null;
}

function formatBaht(value: number): string {
  return Number(value || 0).toLocaleString('th-TH', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function getDisplayName(profile: ProfileLite | null, fallbackId: string): string {
  if (!profile) return fallbackId;
  return profile.nickname || profile.discord_username || profile.username || fallbackId;
}

function statusMeta(status: ComputedContractStatus): {
  label: string;
  variant: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
} {
  switch (status) {
    case 'active':
      return { label: 'กำลังผ่อน', variant: 'info' };
    case 'grace_period':
      return { label: 'ระยะผ่อนผัน', variant: 'warning' };
    case 'overdue':
      return { label: 'เกินกำหนด / ผิดนัด', variant: 'danger' };
    case 'completed':
      return { label: 'ผ่อนครบแล้ว', variant: 'success' };
    case 'cancelled':
      return { label: 'ยกเลิก', variant: 'neutral' };
  }
}

// ─── Create / Edit Contract Dialog ──────────────────────────────────────────

interface ContractFormDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  editing: InstallmentContractRecord | null;
  profiles: ProfileLite[];
  operatorId: string | null;
  operatorName: string;
}

function ContractFormDialog({
  open,
  onClose,
  onSaved,
  editing,
  profiles,
  operatorId,
  operatorName,
}: ContractFormDialogProps) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  const [memberMode, setMemberMode] = useState<'select' | 'manual'>('select');
  const [profileSearch, setProfileSearch] = useState('');
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [memberId, setMemberId] = useState('');

  const [productName, setProductName] = useState('');
  const [totalPrice, setTotalPrice] = useState('');
  const [totalInstallments, setTotalInstallments] = useState('3');
  const [monthlyAmountOverride, setMonthlyAmountOverride] = useState('');
  const [firstDueDate, setFirstDueDate] = useState(getBangkokTodayIso());
  const [gracePeriodDays, setGracePeriodDays] = useState('7');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setMemberId(editing.member_id || '');
      setSelectedProfileId(editing.member_profile_id || '');
      setMemberMode(editing.member_profile_id ? 'select' : 'manual');
      setProductName(editing.product_name || '');
      setTotalPrice(String(editing.total_price ?? ''));
      setTotalInstallments(String(editing.total_installments ?? 3));
      setMonthlyAmountOverride(String(editing.monthly_amount ?? ''));
      setFirstDueDate(String(editing.first_due_date || getBangkokTodayIso()).slice(0, 10));
      setGracePeriodDays(String(editing.grace_period_days ?? 7));
      setNotes(editing.notes || '');
    } else {
      setMemberMode('select');
      setProfileSearch('');
      setSelectedProfileId('');
      setMemberId('');
      setProductName('');
      setTotalPrice('');
      setTotalInstallments('3');
      setMonthlyAmountOverride('');
      setFirstDueDate(getBangkokTodayIso());
      setGracePeriodDays('7');
      setNotes('');
    }
  }, [open, editing]);

  const parsedPrice = Number(totalPrice) || 0;
  const parsedCount = Math.max(1, Math.min(120, Math.floor(Number(totalInstallments) || 1)));
  const autoMonthly = useMemo(
    () => computeMonthlyAmount(parsedPrice, parsedCount),
    [parsedPrice, parsedCount],
  );
  const effectiveMonthly = Number(monthlyAmountOverride) > 0 ? Number(monthlyAmountOverride) : autoMonthly;

  const previewSummary = useMemo(() => {
    if (parsedPrice <= 0 || parsedCount < 1 || !firstDueDate) return null;
    return computeInstallmentSchedule(
      {
        total_price: parsedPrice,
        total_installments: parsedCount,
        monthly_amount: effectiveMonthly || autoMonthly || 1,
        first_due_date: firstDueDate,
        grace_period_days: Number(gracePeriodDays) || 7,
        status: 'active',
      },
      0,
    );
  }, [parsedPrice, parsedCount, effectiveMonthly, autoMonthly, firstDueDate, gracePeriodDays]);

  const filteredProfiles = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    const list = profiles.filter((p) => Boolean(p.discord_id));
    if (!q) return list.slice(0, 30);
    return list
      .filter((p) => {
        const hay = `${p.discord_id ?? ''} ${p.nickname ?? ''} ${p.discord_username ?? ''} ${p.username ?? ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 30);
  }, [profiles, profileSearch]);

  const handleSelectProfile = (p: ProfileLite) => {
    setSelectedProfileId(p.id);
    setMemberId(p.discord_id || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMemberId = memberId.trim();
    const cleanProductName = productName.trim();

    if (!cleanMemberId) {
      toast({ title: 'กรุณาระบุ Discord ID หรือเลือกสมาชิก', variant: 'destructive' });
      return;
    }
    if (!cleanProductName) {
      toast({ title: 'กรุณาระบุชื่อสินค้า', variant: 'destructive' });
      return;
    }
    if (parsedPrice <= 0) {
      toast({ title: 'กรุณาระบุราคาสินค้าให้มากกว่า 0', variant: 'destructive' });
      return;
    }
    if (!firstDueDate) {
      toast({ title: 'กรุณาเลือกวันกำหนดชำระงวดแรก', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      const matchedProfile =
        profiles.find((p) => p.id === selectedProfileId) ||
        profiles.find((p) => p.discord_id === cleanMemberId) ||
        null;

      const payload = {
        member_id: cleanMemberId,
        member_profile_id: matchedProfile ? matchedProfile.id : null,
        product_name: cleanProductName,
        total_price: roundMoney(parsedPrice),
        total_installments: parsedCount,
        monthly_amount: roundMoney(effectiveMonthly || autoMonthly),
        first_due_date: firstDueDate,
        grace_period_days: Math.max(0, Math.floor(Number(gracePeriodDays) || 7)),
        notes: notes.trim() || null,
        ...(editing ? {} : { operator_id: operatorId, operator_name: operatorName }),
      };

      if (editing) {
        const { error } = await supabase
          .from('installment_contracts' as any)
          .update(payload)
          .eq('id', editing.id);
        if (error) throw error;
        toast({ title: 'อัปเดตสัญญาผ่อนชำระเรียบร้อยแล้ว' });
      } else {
        const { error } = await supabase
          .from('installment_contracts' as any)
          .insert(payload);
        if (error) throw error;
        toast({ title: 'สร้างสัญญาผ่อนชำระเรียบร้อยแล้ว' });
      }

      onSaved();
      onClose();
    } catch (err: any) {
      toast({
        title: 'บันทึกสัญญาไม่สำเร็จ',
        description: err?.message || 'เกิดข้อผิดพลาด',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-amber-500" />
            {editing ? 'แก้ไขสัญญาผ่อนชำระ' : 'สร้างสัญญาผ่อนชำระใหม่'}
          </DialogTitle>
          <DialogDescription>
            กำหนดข้อมูลลูกค้า สินค้า จำนวนงวด และวันครบกำหนดชำระ ระบบจะคำนวณค่างวดมาตรฐานต่อเดือนให้อัตโนมัติ
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Customer Selection */}
          <div className="space-y-2 rounded-lg border border-border/60 p-3 bg-muted/20">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <Label className="text-sm font-semibold flex items-center gap-1.5">
                <User className="w-4 h-4 text-amber-500" /> ข้อมูลลูกค้า (Discord ID)
              </Label>
              <div className="flex gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant={memberMode === 'select' ? 'default' : 'outline'}
                  className="h-7 text-xs"
                  onClick={() => setMemberMode('select')}
                >
                  เลือกจากที่ล็อกอินเว็บ
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={memberMode === 'manual' ? 'default' : 'outline'}
                  className="h-7 text-xs"
                  onClick={() => setMemberMode('manual')}
                >
                  กรอก Discord ID เอง
                </Button>
              </div>
            </div>

            {memberMode === 'select' ? (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={profileSearch}
                    onChange={(e) => setProfileSearch(e.target.value)}
                    placeholder="ค้นหาชื่อผู้ใช้ / ชื่อเล่น / Discord ID..."
                    className="pl-9"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto rounded-md border border-border/60 divide-y divide-border/40 bg-background">
                  {filteredProfiles.length === 0 ? (
                    <div className="p-3 text-xs text-muted-foreground text-center">
                      ไม่พบสมาชิกที่ตรงกับการค้นหา
                    </div>
                  ) : (
                    filteredProfiles.map((p) => {
                      const isSelected = p.discord_id === memberId && Boolean(memberId);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectProfile(p)}
                          className={cn(
                            'w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-muted/50 transition-colors',
                            isSelected && 'bg-amber-500/15',
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar className="w-7 h-7 shrink-0">
                              <AvatarImage src={p.avatar_url || undefined} />
                              <AvatarFallback className="text-[10px]">
                                {(p.nickname || p.username || 'U').slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate">
                                {getDisplayName(p, p.discord_id || '')}
                              </div>
                              <div className="text-[11px] text-muted-foreground font-mono truncate">
                                {p.discord_id}
                              </div>
                            </div>
                          </div>
                          {isSelected && <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
                {memberId && (
                  <p className="text-xs text-muted-foreground">
                    เลือกแล้ว: <span className="font-mono font-medium text-foreground">{memberId}</span>
                  </p>
                )}
              </div>
            ) : (
              <Input
                value={memberId}
                onChange={(e) => {
                  setMemberId(e.target.value);
                  setSelectedProfileId('');
                }}
                placeholder="กรอก Discord User ID เช่น 1144251788493602848"
                className="font-mono"
              />
            )}
          </div>

          {/* Product Name */}
          <div className="space-y-1.5">
            <Label>ชื่อสินค้า *</Label>
            <Input
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="เช่น ยศตกแต่ง VIP, แพ็กเกจพิเศษ..."
              required
            />
          </div>

          {/* Price & Installments */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>ราคารวมทั้งหมด (บาท) *</Label>
              <Input
                type="number"
                min="1"
                step="0.01"
                value={totalPrice}
                onChange={(e) => {
                  setTotalPrice(e.target.value);
                  setMonthlyAmountOverride('');
                }}
                placeholder="เช่น 3000"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>จำนวนงวด (เดือน) *</Label>
              <Input
                type="number"
                min="1"
                max="120"
                value={totalInstallments}
                onChange={(e) => {
                  setTotalInstallments(e.target.value);
                  setMonthlyAmountOverride('');
                }}
                required
              />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {[2, 3, 4, 6, 12].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setTotalInstallments(String(n));
                      setMonthlyAmountOverride('');
                    }}
                    className={cn(
                      'px-2 py-0.5 text-[11px] rounded border transition-colors',
                      Number(totalInstallments) === n
                        ? 'bg-amber-500 text-black border-amber-500 font-semibold'
                        : 'border-border hover:bg-muted',
                    )}
                  >
                    {n} งวด
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>ค่างวดต่อเดือน (บาท)</Label>
              <Input
                type="number"
                min="1"
                step="0.01"
                value={monthlyAmountOverride || (autoMonthly > 0 ? String(autoMonthly) : '')}
                onChange={(e) => setMonthlyAmountOverride(e.target.value)}
                placeholder="คำนวณอัตโนมัติ"
              />
              <p className="text-[11px] text-muted-foreground">
                อัตโนมัติ: {formatBaht(autoMonthly)} ฿/เดือน
              </p>
            </div>
          </div>

          {/* Due Date & Grace Period */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>วันกำหนดชำระงวดแรก *</Label>
              <DatePicker
                value={firstDueDate}
                onChange={setFirstDueDate}
                placeholder="เลือกวันกำหนดชำระงวดแรก"
              />
              <p className="text-[11px] text-muted-foreground">
                งวดถัดไปจะยึดวันที่ของเดือนเดียวกันทุกเดือน
              </p>
            </div>

            <div className="space-y-1.5">
              <Label>ระยะผ่อนผัน (วัน)</Label>
              <Input
                type="number"
                min="0"
                max="30"
                value={gracePeriodDays}
                onChange={(e) => setGracePeriodDays(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                ค่าเริ่มต้น 7 วัน (แจ้งเตือนวันที่ 1 / 4 / 7)
              </p>
            </div>
          </div>

          {/* Live Schedule Preview */}
          {previewSummary && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-1.5">
              <div className="text-xs font-semibold text-amber-500 flex items-center justify-between">
                <span>ตัวอย่างตารางผ่อนชำระ ({parsedCount} งวด)</span>
                <span>
                  งวดละ {formatBaht(effectiveMonthly)} ฿
                  {previewSummary.schedule[parsedCount - 1]?.scheduledAmount !== effectiveMonthly && (
                    <> (งวดสุดท้าย {formatBaht(previewSummary.schedule[parsedCount - 1]?.scheduledAmount ?? 0)} ฿)</>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {previewSummary.schedule.slice(0, 6).map((row) => (
                  <span
                    key={row.index}
                    className="text-[11px] px-2 py-0.5 rounded bg-background border border-border/60"
                  >
                    งวด {row.index}: {formatThaiShortDate(row.dueDate)} ({formatBaht(row.scheduledAmount)} ฿)
                  </span>
                ))}
                {previewSummary.schedule.length > 6 && (
                  <span className="text-[11px] px-2 py-0.5 text-muted-foreground">
                    ... อีก {previewSummary.schedule.length - 6} งวด
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1.5">
            <Label>หมายเหตุเพิ่มเติม</Label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="รายละเอียดเงื่อนไขพิเศษ หรือช่องทางติดต่อ..."
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {editing ? 'บันทึกการแก้ไข' : 'สร้างสัญญาผ่อน'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Link Bill / Add Payment Dialog ─────────────────────────────────────────

interface AddPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  target: EnrichedContract | null;
  usedBillKeys: Set<string>;
  operatorId: string | null;
  operatorName: string;
}

function AddPaymentDialog({
  open,
  onClose,
  onSaved,
  target,
  usedBillKeys,
  operatorId,
  operatorName,
}: AddPaymentDialogProps) {
  const { toast } = useToast();
  const [tab, setTab] = useState<'bill' | 'manual'>('bill');
  const [loadingBills, setLoadingBills] = useState(false);
  const [bills, setBills] = useState<UnifiedBillOption[]>([]);
  const [billSearch, setBillSearch] = useState('');
  const [onlyThisMember, setOnlyThisMember] = useState(true);
  const [selectedBill, setSelectedBill] = useState<UnifiedBillOption | null>(null);

  // Manual form
  const [manualAmount, setManualAmount] = useState('');
  const [manualDate, setManualDate] = useState(getBangkokTodayIso());
  const [manualType, setManualType] = useState('ธนาคารทั่วไป');
  const [manualNote, setManualNote] = useState('');
  const [saving, setSaving] = useState(false);

  const loadBills = useCallback(async (memberFilter: string | null, keyword: string) => {
    setLoadingBills(true);
    try {
      const q = keyword.trim();

      let ordersQuery = supabase
        .from('orders')
        .select('id, member_id, transaction_date, total_amount, type_bill, slip_url, created_at, purchase_items(price_paid, product_catalog(display_name))')
        .order('created_at', { ascending: false })
        .limit(80);

      if (memberFilter) {
        ordersQuery = ordersQuery.eq('member_id', memberFilter);
      }

      let legacyQuery = supabase
        .from('trading_history')
        .select('id, member_id, transaction, item, amount, type_bill, slip_url, created_at')
        .order('created_at', { ascending: false })
        .limit(80);

      if (memberFilter) {
        legacyQuery = legacyQuery.eq('member_id', memberFilter);
      }

      const [ordersRes, legacyRes] = await Promise.all([ordersQuery, legacyQuery]);

      const merged: UnifiedBillOption[] = [];

      if (ordersRes.data) {
        for (const o of ordersRes.data as any[]) {
          const items = Array.isArray(o.purchase_items) ? o.purchase_items : [];
          const names = items
            .map((pi: any) => pi?.product_catalog?.display_name)
            .filter(Boolean);
          merged.push({
            id: o.id,
            source: 'orders',
            member_id: o.member_id || '',
            transaction_date: (o.transaction_date || o.created_at || '').slice(0, 10),
            amount: Number(o.total_amount) || 0,
            item_label: names.length > 0 ? names.join(', ') : 'บิลระบบใหม่',
            type_bill: o.type_bill || null,
            slip_url: o.slip_url || null,
          });
        }
      }

      if (legacyRes.data) {
        for (const t of legacyRes.data as any[]) {
          merged.push({
            id: t.id,
            source: 'trading_history',
            member_id: t.member_id || '',
            transaction_date: String(t.transaction || t.created_at || '').slice(0, 10),
            amount: Number(t.amount) || 0,
            item_label: t.item || 'บิลระบบเก่า',
            type_bill: t.type_bill || null,
            slip_url: t.slip_url || null,
          });
        }
      }

      merged.sort((a, b) => (b.transaction_date || '').localeCompare(a.transaction_date || ''));

      const filtered = q
        ? merged.filter((b) => {
            const hay = `${b.member_id} ${b.item_label} ${b.amount} ${b.transaction_date} ${b.type_bill ?? ''}`.toLowerCase();
            return hay.includes(q.toLowerCase());
          })
        : merged;

      setBills(filtered);
    } catch (err: any) {
      toast({
        title: 'โหลดข้อมูลบิลไม่สำเร็จ',
        description: err?.message,
        variant: 'destructive',
      });
    } finally {
      setLoadingBills(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!open || !target) return;
    setTab('bill');
    setSelectedBill(null);
    setBillSearch('');
    setOnlyThisMember(true);
    setManualAmount(String(target.summary.currentInstallment?.remainingAmount ?? target.contract.monthly_amount));
    setManualDate(getBangkokTodayIso());
    setManualType('ธนาคารทั่วไป');
    setManualNote('');
    loadBills(target.contract.member_id, '');
  }, [open, target, loadBills]);

  const incomingAmount = tab === 'bill' ? (selectedBill?.amount ?? 0) : (Number(manualAmount) || 0);

  const afterPreview = useMemo(() => {
    if (!target || incomingAmount <= 0) return null;
    return computeInstallmentSchedule(
      target.contract,
      roundMoney(target.summary.totalPaid + incomingAmount),
    );
  }, [target, incomingAmount]);

  const handleConfirm = async () => {
    if (!target) return;

    let payload: any;
    if (tab === 'bill') {
      if (!selectedBill) {
        toast({ title: 'กรุณาเลือกบิลที่ต้องการผูก', variant: 'destructive' });
        return;
      }
      if (usedBillKeys.has(`${selectedBill.source}:${selectedBill.id}`)) {
        toast({ title: 'บิลนี้ถูกผูกกับสัญญาอื่นแล้ว', variant: 'destructive' });
        return;
      }
      payload = {
        contract_id: target.contract.id,
        bill_source: selectedBill.source,
        bill_id: selectedBill.id,
        amount: roundMoney(selectedBill.amount),
        paid_date: selectedBill.transaction_date || getBangkokTodayIso(),
        slip_url: selectedBill.slip_url,
        type_bill: selectedBill.type_bill,
        note: `ผูกจากฐานข้อมูลบิล (${selectedBill.source === 'orders' ? 'บิลใหม่' : 'บิลเก่า'}): ${selectedBill.item_label}`,
        recorded_by: operatorId,
        recorded_by_name: operatorName,
      };
    } else {
      const amt = Number(manualAmount) || 0;
      if (amt <= 0) {
        toast({ title: 'กรุณาระบุจำนวนเงินให้มากกว่า 0', variant: 'destructive' });
        return;
      }
      payload = {
        contract_id: target.contract.id,
        bill_source: 'manual',
        bill_id: null,
        amount: roundMoney(amt),
        paid_date: manualDate || getBangkokTodayIso(),
        slip_url: null,
        type_bill: manualType || null,
        note: manualNote.trim() || null,
        recorded_by: operatorId,
        recorded_by_name: operatorName,
      };
    }

    setSaving(true);
    try {
      const { error: insertErr } = await supabase
        .from('installment_payments' as any)
        .insert(payload);
      if (insertErr) throw insertErr;

      // Sync DB status if contract is now fully paid
      const newTotalPaid = roundMoney(target.summary.totalPaid + Number(payload.amount));
      if (target.contract.status !== 'cancelled' && newTotalPaid >= Number(target.contract.total_price)) {
        await supabase
          .from('installment_contracts' as any)
          .update({ status: 'completed' })
          .eq('id', target.contract.id);
      }

      toast({
        title: 'เพิ่มยอดชำระเข้าระบบผ่อนสำเร็จ',
        description: `บันทึกยอด ${formatBaht(payload.amount)} บาท และคำนวณงวดใหม่เรียบร้อยแล้ว`,
      });
      onSaved();
      onClose();
    } catch (err: any) {
      toast({
        title: 'บันทึกยอดชำระไม่สำเร็จ',
        description: err?.message?.includes('idx_installment_payments_unique_bill')
          ? 'บิลนี้ถูกผูกกับสัญญาอื่นไปแล้ว ไม่สามารถผูกซ้ำได้'
          : err?.message,
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  if (!target) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-amber-500" />
            ผูกบิล / เพิ่มยอดชำระ — {target.contract.product_name}
          </DialogTitle>
          <DialogDescription>
            ลูกค้า: {getDisplayName(target.profile, target.contract.member_id)} ({target.contract.member_id}) •
            ค่างวดมาตรฐาน {formatBaht(target.contract.monthly_amount)} ฿/เดือน
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as 'bill' | 'manual')}>
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="bill" className="flex items-center gap-1.5">
              <Search className="w-4 h-4" /> ค้นหาจากฐานข้อมูลบิล
            </TabsTrigger>
            <TabsTrigger value="manual" className="flex items-center gap-1.5">
              <Wallet className="w-4 h-4" /> กรอกยอดชำระเอง (Manual)
            </TabsTrigger>
          </TabsList>

          <TabsContent value="bill" className="space-y-3 mt-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={billSearch}
                  onChange={(e) => setBillSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      loadBills(onlyThisMember ? target.contract.member_id : null, billSearch);
                    }
                  }}
                  placeholder="ค้นหา Discord ID, ชื่อรายการ, ยอดเงิน..."
                  className="pl-9"
                />
              </div>
              <Button
                type="button"
                variant={onlyThisMember ? 'default' : 'outline'}
                size="sm"
                className="shrink-0"
                onClick={() => {
                  const next = !onlyThisMember;
                  setOnlyThisMember(next);
                  loadBills(next ? target.contract.member_id : null, billSearch);
                }}
              >
                {onlyThisMember ? 'เฉพาะบิลลูกค้านี้' : 'บิลทั้งหมด'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="shrink-0"
                onClick={() => loadBills(onlyThisMember ? target.contract.member_id : null, billSearch)}
                disabled={loadingBills}
              >
                {loadingBills ? <Loader2 className="w-4 h-4 animate-spin" /> : 'ค้นหา'}
              </Button>
            </div>

            <div className="max-h-64 overflow-y-auto rounded-lg border border-border/60 divide-y divide-border/50">
              {loadingBills ? (
                <div className="p-6 flex items-center justify-center text-sm text-muted-foreground gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> กำลังค้นหาบิล...
                </div>
              ) : bills.length === 0 ? (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  ไม่พบบิลที่ตรงกับเงื่อนไข (ลองสลับเป็น "บิลทั้งหมด" หรือค้นหาด้วยคำอื่น)
                </div>
              ) : (
                bills.map((b) => {
                  const billKey = `${b.source}:${b.id}`;
                  const isUsed = usedBillKeys.has(billKey);
                  const isSelected = selectedBill?.id === b.id && selectedBill?.source === b.source;

                  return (
                    <button
                      key={billKey}
                      type="button"
                      disabled={isUsed}
                      onClick={() => setSelectedBill(b)}
                      className={cn(
                        'w-full flex items-center justify-between gap-3 p-3 text-left transition-colors',
                        isUsed
                          ? 'opacity-50 cursor-not-allowed bg-muted/30'
                          : 'hover:bg-muted/50',
                        isSelected && 'bg-amber-500/15 ring-1 ring-inset ring-amber-500/40',
                      )}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant="outline" className="text-[10px]">
                            {b.source === 'orders' ? 'บิลใหม่' : 'บิลเก่า'}
                          </Badge>
                          <span className="text-sm font-medium truncate">{b.item_label}</span>
                          {isUsed && (
                            <Badge variant="secondary" className="text-[10px]">
                              ผูกสัญญาแล้ว
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                          <span className="font-mono">{b.member_id}</span>
                          <span>•</span>
                          <span>{formatThaiShortDate(b.transaction_date)}</span>
                          {b.type_bill && (
                            <>
                              <span>•</span>
                              <span>{b.type_bill}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-amber-500">
                          {formatBaht(b.amount)} ฿
                        </div>
                        {isSelected && (
                          <span className="text-[10px] text-emerald-500 font-medium">เลือกแล้ว</span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </TabsContent>

          <TabsContent value="manual" className="space-y-3 mt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>จำนวนเงินที่โอน (บาท) *</Label>
                <Input
                  type="number"
                  min="1"
                  step="0.01"
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  placeholder="เช่น 500 หรือ 800"
                />
              </div>
              <div className="space-y-1.5">
                <Label>วันที่ชำระ</Label>
                <DatePicker
                  value={manualDate}
                  onChange={setManualDate}
                  placeholder="เลือกวันที่ชำระ"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>ช่องทางชำระ</Label>
                <Input
                  value={manualType}
                  onChange={(e) => setManualType(e.target.value)}
                  placeholder="ธนาคารทั่วไป / ทรูมันนี่"
                />
              </div>
              <div className="space-y-1.5">
                <Label>หมายเหตุ</Label>
                <Input
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="เช่น โอนเกินทบงวดถัดไป"
                />
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {/* Live Overpayment Waterfall Preview */}
        {afterPreview && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1.5">
            <div className="text-xs font-semibold text-emerald-500 flex items-center justify-between">
              <span>ผลลัพธ์หลังบันทึกยอด +{formatBaht(incomingAmount)} ฿</span>
              <span>
                สะสม {formatBaht(afterPreview.totalPaid)} / {formatBaht(target.contract.total_price)} ฿ (
                {afterPreview.progressPercent}%)
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {afterPreview.computedStatus === 'completed' ? (
                <>
                  ✅ ชำระครบทุกงวดแล้ว สัญญาจะเปลี่ยนสถานะเป็น <strong>ผ่อนครบแล้ว</strong>
                  {afterPreview.overpaidExcess > 0 && (
                    <> (มียอดโอนเกินราคาสัญญารวม {formatBaht(afterPreview.overpaidExcess)} ฿)</>
                  )}
                </>
              ) : (
                <>
                  งวดที่ชำระครบ: <strong>{afterPreview.paidInstallmentsCount}/{target.contract.total_installments}</strong> งวด •
                  งวดถัดไปที่ต้องชำระ: <strong>งวดที่ {afterPreview.currentInstallment?.index}</strong> (คงเหลือ{' '}
                  <strong>{formatBaht(afterPreview.currentInstallment?.remainingAmount ?? 0)} ฿</strong> ครบกำหนด{' '}
                  {formatThaiShortDate(afterPreview.currentInstallment?.dueDate)}) • ค่างวดมาตรฐานต่อเดือนยังเป็น{' '}
                  <strong>{formatBaht(target.contract.monthly_amount)} ฿</strong> เหมือนเดิม
                </>
              )}
            </p>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            ยกเลิก
          </Button>
          <Button type="button" onClick={handleConfirm} disabled={saving || incomingAmount <= 0}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            ยืนยันเพิ่มยอดชำระ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Contract Detail Dialog (Schedule + Edit/Delete Payments) ───────────────

interface ContractDetailDialogProps {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
  target: EnrichedContract | null;
  onOpenAddPayment: () => void;
}

function ContractDetailDialog({
  open,
  onClose,
  onChanged,
  target,
  onOpenAddPayment,
}: ContractDetailDialogProps) {
  const { toast } = useToast();
  const [editingPayment, setEditingPayment] = useState<InstallmentPaymentRecord | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);

  if (!target) return null;
  const { contract, payments, summary, profile } = target;

  const syncContractStatusAfterPaymentChange = async (newTotalPaid: number) => {
    if (contract.status === 'cancelled') return;
    const desiredStatus = newTotalPaid >= Number(contract.total_price) ? 'completed' : 'active';
    if (desiredStatus !== contract.status) {
      await supabase
        .from('installment_contracts' as any)
        .update({ status: desiredStatus })
        .eq('id', contract.id);
    }
  };

  const handleStartEditPayment = (p: InstallmentPaymentRecord) => {
    setEditingPayment(p);
    setEditAmount(String(p.amount));
    setEditDate(String(p.paid_date || '').slice(0, 10));
    setEditNote(p.note || '');
  };

  const handleSavePaymentEdit = async () => {
    if (!editingPayment) return;
    const amt = Number(editAmount) || 0;
    if (amt <= 0) {
      toast({ title: 'จำนวนเงินต้องมากกว่า 0', variant: 'destructive' });
      return;
    }
    setSavingEdit(true);
    try {
      const { error } = await supabase
        .from('installment_payments' as any)
        .update({
          amount: roundMoney(amt),
          paid_date: editDate || editingPayment.paid_date,
          note: editNote.trim() || null,
        })
        .eq('id', editingPayment.id);
      if (error) throw error;

      const newTotalPaid = roundMoney(summary.totalPaid - Number(editingPayment.amount) + amt);
      await syncContractStatusAfterPaymentChange(newTotalPaid);

      toast({ title: 'แก้ไขรายการชำระเรียบร้อยแล้ว' });
      setEditingPayment(null);
      onChanged();
    } catch (err: any) {
      toast({ title: 'แก้ไขไม่สำเร็จ', description: err?.message, variant: 'destructive' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePayment = async (p: InstallmentPaymentRecord) => {
    setDeletingPaymentId(p.id);
    try {
      const { error } = await supabase
        .from('installment_payments' as any)
        .delete()
        .eq('id', p.id);
      if (error) throw error;

      const newTotalPaid = roundMoney(Math.max(0, summary.totalPaid - Number(p.amount)));
      await syncContractStatusAfterPaymentChange(newTotalPaid);

      toast({ title: 'ลบรายการชำระและปลดการผูกบิลเรียบร้อยแล้ว' });
      onChanged();
    } catch (err: any) {
      toast({ title: 'ลบรายการชำระไม่สำเร็จ', description: err?.message, variant: 'destructive' });
    } finally {
      setDeletingPaymentId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 flex-wrap">
            <Package className="w-5 h-5 text-amber-500" />
            <span>{contract.product_name}</span>
            <AdminStatusBadge variant={statusMeta(summary.computedStatus).variant}>
              {statusMeta(summary.computedStatus).label}
            </AdminStatusBadge>
          </DialogTitle>
          <DialogDescription>
            ลูกค้า: {getDisplayName(profile, contract.member_id)} ({contract.member_id}) •
            ราคาเต็ม {formatBaht(contract.total_price)} ฿ • ค่างวดมาตรฐาน {formatBaht(contract.monthly_amount)} ฿/เดือน
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="schedule">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="schedule">ตารางงวด ({contract.total_installments})</TabsTrigger>
            <TabsTrigger value="payments">ประวัติชำระ ({payments.length})</TabsTrigger>
            <TabsTrigger value="logs">
              ประวัติแจ้งเตือน ({Array.isArray(contract.notification_log) ? contract.notification_log.length : 0})
            </TabsTrigger>
          </TabsList>

          {/* Schedule Tab */}
          <TabsContent value="schedule" className="mt-3">
            <div className="rounded-lg border border-border/60 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left">งวด</th>
                    <th className="px-3 py-2 text-left">ครบกำหนด</th>
                    <th className="px-3 py-2 text-left">สิ้นสุดผ่อนผัน</th>
                    <th className="px-3 py-2 text-right">ยอดตามงวด</th>
                    <th className="px-3 py-2 text-right">ชำระแล้ว</th>
                    <th className="px-3 py-2 text-right">คงเหลือ</th>
                    <th className="px-3 py-2 text-center">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {summary.schedule.map((row) => (
                    <tr key={row.index} className="hover:bg-muted/20">
                      <td className="px-3 py-2 font-semibold">งวดที่ {row.index}</td>
                      <td className="px-3 py-2">{formatThaiShortDate(row.dueDate)}</td>
                      <td className="px-3 py-2 text-muted-foreground">{formatThaiShortDate(row.graceEndDate)}</td>
                      <td className="px-3 py-2 text-right">{formatBaht(row.scheduledAmount)} ฿</td>
                      <td className="px-3 py-2 text-right text-emerald-500 font-medium">
                        {formatBaht(row.paidAmount)} ฿
                      </td>
                      <td className="px-3 py-2 text-right font-medium">
                        {formatBaht(row.remainingAmount)} ฿
                      </td>
                      <td className="px-3 py-2 text-center">
                        {row.status === 'paid' && <AdminStatusBadge variant="success">ชำระครบ</AdminStatusBadge>}
                        {row.status === 'partial' && <AdminStatusBadge variant="info">ชำระบางส่วน</AdminStatusBadge>}
                        {row.status === 'upcoming' && <AdminStatusBadge variant="neutral">รอชำระ</AdminStatusBadge>}
                        {row.status === 'grace_period' && (
                          <AdminStatusBadge variant="warning">
                            ผ่อนผัน ({row.overdueDays}/{contract.grace_period_days} วัน)
                          </AdminStatusBadge>
                        )}
                        {row.status === 'overdue' && (
                          <AdminStatusBadge variant="danger">เกินกำหนด {row.overdueDays} วัน</AdminStatusBadge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsContent>

          {/* Payments Tab */}
          <TabsContent value="payments" className="mt-3 space-y-3">
            <div className="flex justify-end">
              <Button size="sm" onClick={onOpenAddPayment}>
                <Plus className="w-4 h-4 mr-1.5" /> ผูกบิล / เพิ่มยอดชำระ
              </Button>
            </div>

            {payments.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground rounded-lg border border-dashed border-border">
                ยังไม่มีประวัติการชำระเงินสำหรับสัญญานี้
              </div>
            ) : (
              <div className="space-y-2">
                {payments.map((p) => {
                  const isEditingThis = editingPayment?.id === p.id;
                  return (
                    <div key={p.id} className="rounded-lg border border-border/60 p-3 space-y-2">
                      {isEditingThis ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <Input
                              type="number"
                              step="0.01"
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              placeholder="จำนวนเงิน"
                            />
                            <DatePicker
                              value={editDate}
                              onChange={setEditDate}
                              placeholder="เลือกวันที่ชำระ"
                            />
                            <Input
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              placeholder="หมายเหตุ"
                            />
                          </div>
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="outline" onClick={() => setEditingPayment(null)}>
                              ยกเลิก
                            </Button>
                            <Button size="sm" onClick={handleSavePaymentEdit} disabled={savingEdit}>
                              {savingEdit && <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />}
                              บันทึก
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-emerald-500">+{formatBaht(p.amount)} ฿</span>
                              <Badge variant="outline" className="text-[10px]">
                                {p.bill_source === 'orders'
                                  ? 'บิลระบบใหม่'
                                  : p.bill_source === 'trading_history'
                                    ? 'บิลระบบเก่า'
                                    : 'กรอกเอง (Manual)'}
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                วันที่ {formatThaiShortDate(p.paid_date)}
                              </span>
                            </div>
                            {p.note && <p className="text-xs text-muted-foreground">{p.note}</p>}
                            {p.slip_url && (
                              <a
                                href={p.slip_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-amber-500 hover:underline"
                              >
                                <FileText className="w-3 h-3" /> ดูรูปสลิป
                              </a>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => handleStartEditPayment(p)}
                              title="แก้ไขยอดชำระ"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => handleDeletePayment(p)}
                              disabled={deletingPaymentId === p.id}
                              title="ลบยอดชำระ"
                            >
                              {deletingPaymentId === p.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* Notification Log Tab */}
          <TabsContent value="logs" className="mt-3">
            {!Array.isArray(contract.notification_log) || contract.notification_log.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground rounded-lg border border-dashed border-border">
                ยังไม่มีประวัติการส่งแจ้งเตือน Discord
              </div>
            ) : (
              <div className="space-y-2">
                {[...contract.notification_log].reverse().map((log, idx) => (
                  <div
                    key={`${log.key}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Bell className="w-3.5 h-3.5 text-amber-500" />
                      <span className="font-medium">
                        งวดที่ {log.installment_no} • รอบ {log.tier} ({log.mode === 'auto' ? 'อัตโนมัติ' : 'ส่งเอง'})
                      </span>
                    </div>
                    <span className="text-muted-foreground">
                      {new Date(log.sent_at).toLocaleString('th-TH')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            ปิดหน้าต่าง
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Management Component ──────────────────────────────────────────────

export function InstallmentsManagement() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [contracts, setContracts] = useState<InstallmentContractRecord[]>([]);
  const [payments, setPayments] = useState<InstallmentPaymentRecord[]>([]);
  const [profiles, setProfiles] = useState<ProfileLite[]>([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ComputedContractStatus>('all');
  const [page, setPage] = useState(1);

  // Dialog states
  const [formOpen, setFormOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<InstallmentContractRecord | null>(null);
  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [paymentTargetId, setPaymentTargetId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InstallmentContractRecord | null>(null);
  const [notifyingId, setNotifyingId] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [contractsRes, paymentsRes, profilesRes] = await Promise.all([
        supabase
          .from('installment_contracts' as any)
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('installment_payments' as any)
          .select('*')
          .order('paid_date', { ascending: false }),
        supabase
          .from('profiles')
          .select('id, discord_id, username, discord_username, nickname, avatar_url')
          .not('discord_id', 'is', null)
          .order('updated_at', { ascending: false })
          .limit(500),
      ]);

      if (contractsRes.error) throw contractsRes.error;
      if (paymentsRes.error) throw paymentsRes.error;

      setContracts((contractsRes.data as any[]) || []);
      setPayments((paymentsRes.data as any[]) || []);
      setProfiles((profilesRes.data as ProfileLite[]) || []);
    } catch (err: any) {
      toast({
        title: 'โหลดข้อมูลสัญญาผ่อนชำระไม่สำเร็จ',
        description: err?.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const profileByDiscordId = useMemo(() => {
    const map = new Map<string, ProfileLite>();
    for (const p of profiles) {
      if (p.discord_id) map.set(p.discord_id, p);
    }
    return map;
  }, [profiles]);

  const usedBillKeys = useMemo(() => {
    const set = new Set<string>();
    for (const p of payments) {
      if (p.bill_id && p.bill_source !== 'manual') {
        set.add(`${p.bill_source}:${p.bill_id}`);
      }
    }
    return set;
  }, [payments]);

  const enrichedList: EnrichedContract[] = useMemo(() => {
    const paymentsByContract = new Map<string, InstallmentPaymentRecord[]>();
    for (const p of payments) {
      const arr = paymentsByContract.get(p.contract_id) || [];
      arr.push(p);
      paymentsByContract.set(p.contract_id, arr);
    }

    return contracts.map((c) => {
      const cPayments = paymentsByContract.get(c.id) || [];
      const totalPaid = roundMoney(cPayments.reduce((acc, item) => acc + (Number(item.amount) || 0), 0));
      const summary = computeInstallmentSchedule(c, totalPaid);
      const profile = profileByDiscordId.get(c.member_id) || null;
      return { contract: c, payments: cPayments, summary, profile };
    });
  }, [contracts, payments, profileByDiscordId]);

  const stats = useMemo(() => {
    const counts = {
      all: enrichedList.length,
      active: 0,
      grace_period: 0,
      overdue: 0,
      completed: 0,
      cancelled: 0,
      totalRemaining: 0,
    };
    for (const item of enrichedList) {
      counts[item.summary.computedStatus] += 1;
      if (item.summary.computedStatus !== 'cancelled') {
        counts.totalRemaining = roundMoney(counts.totalRemaining + item.summary.remainingTotal);
      }
    }
    return counts;
  }, [enrichedList]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedList.filter((item) => {
      if (statusFilter !== 'all' && item.summary.computedStatus !== statusFilter) return false;
      if (!q) return true;
      const name = getDisplayName(item.profile, item.contract.member_id).toLowerCase();
      return (
        item.contract.member_id.toLowerCase().includes(q) ||
        item.contract.product_name.toLowerCase().includes(q) ||
        name.includes(q) ||
        (item.contract.notes || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedList, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / ITEMS_PER_PAGE));
  const pagedList = filteredList.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const detailTarget = useMemo(
    () => enrichedList.find((x) => x.contract.id === detailTargetId) || null,
    [enrichedList, detailTargetId],
  );

  const paymentTarget = useMemo(
    () => enrichedList.find((x) => x.contract.id === paymentTargetId) || null,
    [enrichedList, paymentTargetId],
  );

  const handleToggleCancel = async (item: EnrichedContract) => {
    const nextStatus = item.contract.status === 'cancelled'
      ? (item.summary.remainingTotal <= 0 ? 'completed' : 'active')
      : 'cancelled';

    const { error } = await supabase
      .from('installment_contracts' as any)
      .update({ status: nextStatus })
      .eq('id', item.contract.id);

    if (error) {
      toast({ title: 'เปลี่ยนสถานะไม่สำเร็จ', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: nextStatus === 'cancelled' ? 'ยกเลิกสัญญาเรียบร้อยแล้ว' : 'กู้คืนสัญญาเรียบร้อยแล้ว' });
    fetchAll();
  };

  const handleDeleteContract = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase
      .from('installment_contracts' as any)
      .delete()
      .eq('id', deleteTarget.id);

    if (error) {
      toast({ title: 'ลบสัญญาไม่สำเร็จ', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'ลบสัญญาผ่อนชำระเรียบร้อยแล้ว' });
    setDeleteTarget(null);
    fetchAll();
  };

  const handleSendManualNotify = async (item: EnrichedContract) => {
    const cur = item.summary.currentInstallment;
    if (!cur) {
      toast({ title: 'สัญญานี้ชำระครบทุกงวดแล้ว' });
      return;
    }
    setNotifyingId(item.contract.id);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const tier: NotifyTier = item.summary.recommendedNotifyTier;
      const overdueDays = Math.max(1, cur.overdueDays || (tier === 'day_7' ? 7 : tier === 'day_4' ? 4 : 1));

      const res = await fetch(EDGE_SEND_INSTALLMENT_NOTIFY, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          contract_id: item.contract.id,
          channel_id: INSTALLMENT_NOTIFY_CHANNEL_ID,
          member_id: item.contract.member_id,
          avatar_url: item.profile?.avatar_url || undefined,
          product_name: item.contract.product_name,
          installment_no: cur.index,
          total_installments: item.contract.total_installments,
          installment_remaining: cur.remainingAmount,
          total_paid: item.summary.totalPaid,
          total_price: item.contract.total_price,
          remaining_total: item.summary.remainingTotal,
          due_unix: bkkDateToUnix(cur.dueDate),
          grace_end_unix: bkkDateToUnix(cur.graceEndDate),
          overdue_days: overdueDays,
          grace_period_days: item.contract.grace_period_days,
          tier,
          mode: 'manual',
          sent_by: user?.nickname || user?.username || 'Admin',
        }),
      });

      if (!res.ok) {
        const msg = await getEdgeFunctionErrorMessage(res, 'ส่งแจ้งเตือนไม่สำเร็จ');
        throw new Error(msg);
      }

      toast({
        title: 'ส่งแจ้งเตือน Discord สำเร็จ',
        description: `ส่งการ์ดแจ้งเตือนไปยังห้อง ${INSTALLMENT_NOTIFY_CHANNEL_ID} แล้ว`,
      });
      fetchAll();
    } catch (err: any) {
      toast({
        title: 'ส่งแจ้งเตือนไม่สำเร็จ',
        description: err?.message,
        variant: 'destructive',
      });
    } finally {
      setNotifyingId(null);
    }
  };

  const operatorId = user?.id || null;
  const operatorName = user?.nickname || user?.discord_username || user?.username || 'Admin';

  return (
    <AdminPageSection
      title="ระบบสัญญาผ่อนชำระ"
      description="จัดการสัญญาผ่อนสินค้า คำนวณงวดอัตโนมัติ ผูกบิลจากฐานข้อมูล รองรับยอดโอนเกินแบบทบงวด และแจ้งเตือนระยะผ่อนผัน 1 / 4 / 7 วัน"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchAll} disabled={loading}>
            <RefreshCw className={cn('w-4 h-4 mr-1.5', loading && 'animate-spin')} />
            รีเฟรช
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingContract(null);
              setFormOpen(true);
            }}
          >
            <Plus className="w-4 h-4 mr-1.5" /> สร้างสัญญาผ่อน
          </Button>
        </div>
      }
    >
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        <div className="rounded-xl border border-border/60 bg-card p-3.5">
          <div className="text-xs text-muted-foreground">กำลังผ่อน</div>
          <div className="text-2xl font-bold mt-1 text-sky-500">{stats.active}</div>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
          <div className="text-xs text-amber-500 font-medium">ระยะผ่อนผัน (1–7 วัน)</div>
          <div className="text-2xl font-bold mt-1 text-amber-500">{stats.grace_period}</div>
        </div>
        <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-3.5">
          <div className="text-xs text-red-500 font-medium">เกินกำหนด / ผิดนัด</div>
          <div className="text-2xl font-bold mt-1 text-red-500">{stats.overdue}</div>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
          <div className="text-xs text-emerald-500 font-medium">ผ่อนครบแล้ว</div>
          <div className="text-2xl font-bold mt-1 text-emerald-500">{stats.completed}</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-card p-3.5 col-span-2 lg:col-span-1">
          <div className="text-xs text-muted-foreground">ยอดค้างรับรวม</div>
          <div className="text-xl font-bold mt-1 text-amber-400">{formatBaht(stats.totalRemaining)} ฿</div>
        </div>
      </div>

      {/* Search & Status Filter */}
      <AdminToolbar>
        <AdminSearch
          value={search}
          onChange={setSearch}
          placeholder="ค้นหา Discord ID, ชื่อลูกค้า, ชื่อสินค้า..."
        />
        <AdminFilterBar
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as any)}
          options={[
            { value: 'all', label: `ทั้งหมด (${stats.all})` },
            { value: 'active', label: `กำลังผ่อน (${stats.active})` },
            { value: 'grace_period', label: `ระยะผ่อนผัน (${stats.grace_period})` },
            { value: 'overdue', label: `เกินกำหนด (${stats.overdue})` },
            { value: 'completed', label: `ผ่อนครบแล้ว (${stats.completed})` },
            { value: 'cancelled', label: `ยกเลิก (${stats.cancelled})` },
          ]}
        />
      </AdminToolbar>

      {/* Contract List */}
      {loading ? (
        <AdminSkeletonCards count={6} />
      ) : pagedList.length === 0 ? (
        <AdminEmptyState
          icon={CalendarClock}
          title="ยังไม่มีสัญญาผ่อนชำระในหมวดนี้"
          description="กดปุ่ม 'สร้างสัญญาผ่อน' เพื่อเริ่มต้นเพิ่มสัญญาและผูกบิลชำระเงิน"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mt-4">
          {pagedList.map((item) => {
            const { contract, summary, profile } = item;
            const meta = statusMeta(summary.computedStatus);
            const cur = summary.currentInstallment;

            return (
              <div
                key={contract.id}
                className={cn(
                  'rounded-xl border bg-card p-4 flex flex-col justify-between gap-3 transition-colors',
                  summary.computedStatus === 'overdue' && 'border-red-500/40',
                  summary.computedStatus === 'grace_period' && 'border-amber-500/40',
                  summary.computedStatus === 'completed' && 'border-emerald-500/30',
                  (summary.computedStatus === 'active' || summary.computedStatus === 'cancelled') && 'border-border/60',
                )}
              >
                <div className="space-y-3">
                  {/* Header: Customer & Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="w-9 h-9 shrink-0">
                        <AvatarImage src={profile?.avatar_url || undefined} />
                        <AvatarFallback className="text-xs">
                          {getDisplayName(profile, contract.member_id).slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">
                          {getDisplayName(profile, contract.member_id)}
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground truncate">
                          {contract.member_id}
                        </div>
                      </div>
                    </div>
                    <AdminStatusBadge variant={meta.variant}>
                      {summary.computedStatus === 'grace_period'
                        ? `ผ่อนผัน ${summary.overdueDays}/${contract.grace_period_days} วัน`
                        : summary.computedStatus === 'overdue'
                          ? `เกินกำหนด ${summary.overdueDays} วัน`
                          : meta.label}
                    </AdminStatusBadge>
                  </div>

                  {/* Product & Pricing */}
                  <div className="rounded-lg bg-muted/30 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm truncate">{contract.product_name}</span>
                      <span className="text-xs font-medium text-amber-500 shrink-0">
                        {formatBaht(contract.monthly_amount)} ฿/เดือน
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="space-y-1">
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            summary.computedStatus === 'completed'
                              ? 'bg-emerald-500'
                              : summary.computedStatus === 'overdue'
                                ? 'bg-red-500'
                                : summary.computedStatus === 'grace_period'
                                  ? 'bg-amber-500'
                                  : 'bg-sky-500',
                          )}
                          style={{ width: `${summary.progressPercent}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>
                          ชำระแล้ว <strong className="text-foreground">{formatBaht(summary.totalPaid)}</strong> /{' '}
                          {formatBaht(contract.total_price)} ฿
                        </span>
                        <span>
                          {summary.paidInstallmentsCount}/{contract.total_installments} งวด ({summary.progressPercent}%)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Current Due Info */}
                  {cur && summary.computedStatus !== 'cancelled' ? (
                    <div className="text-xs space-y-1 text-muted-foreground">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" /> งวดที่ {cur.index} ครบกำหนด:
                        </span>
                        <span className="font-medium text-foreground">{formatThaiShortDate(cur.dueDate)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>ยอดงวดนี้คงเหลือ:</span>
                        <span className="font-semibold text-amber-500">
                          {formatBaht(cur.remainingAmount)} ฿
                          {cur.paidAmount > 0 && (
                            <span className="text-[10px] text-emerald-500 ml-1">
                              (ทบมาแล้ว {formatBaht(cur.paidAmount)} ฿)
                            </span>
                          )}
                        </span>
                      </div>
                      {(summary.computedStatus === 'grace_period' || summary.computedStatus === 'overdue') && (
                        <div className="flex items-center justify-between text-amber-500">
                          <span className="flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" /> สิ้นสุดผ่อนผัน:
                          </span>
                          <span className="font-medium">{formatThaiShortDate(cur.graceEndDate)}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-emerald-500 font-medium flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      {summary.computedStatus === 'cancelled'
                        ? 'สัญญานี้ถูกยกเลิกแล้ว'
                        : 'ชำระครบทุกงวดเรียบร้อยแล้ว'}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="pt-2 border-t border-border/50 flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {summary.computedStatus !== 'cancelled' && (
                      <Button
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => setPaymentTargetId(contract.id)}
                      >
                        <CreditCard className="w-3.5 h-3.5 mr-1" /> ผูกบิล / ชำระ
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs"
                      onClick={() => setDetailTargetId(contract.id)}
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" /> ตารางงวด
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    {cur && summary.computedStatus !== 'cancelled' && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-amber-500 hover:text-amber-400"
                        onClick={() => handleSendManualNotify(item)}
                        disabled={notifyingId === contract.id}
                        title="ส่งแจ้งเตือน Discord ไปห้อง 1524123469011357705"
                      >
                        {notifyingId === contract.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => {
                        setEditingContract(contract);
                        setFormOpen(true);
                      }}
                      title="แก้ไขสัญญา"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => handleToggleCancel(item)}
                      title={contract.status === 'cancelled' ? 'กู้คืนสัญญา' : 'ยกเลิกสัญญา'}
                    >
                      {contract.status === 'cancelled' ? (
                        <History className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-muted-foreground" />
                      )}
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(contract)}
                      title="ลบสัญญา"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-4">
          <AdminPagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Dialogs */}
      <ContractFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={fetchAll}
        editing={editingContract}
        profiles={profiles}
        operatorId={operatorId}
        operatorName={operatorName}
      />

      <AddPaymentDialog
        open={Boolean(paymentTarget)}
        onClose={() => setPaymentTargetId(null)}
        onSaved={fetchAll}
        target={paymentTarget}
        usedBillKeys={usedBillKeys}
        operatorId={operatorId}
        operatorName={operatorName}
      />

      <ContractDetailDialog
        open={Boolean(detailTarget)}
        onClose={() => setDetailTargetId(null)}
        onChanged={fetchAll}
        target={detailTarget}
        onOpenAddPayment={() => {
          if (detailTarget) {
            setPaymentTargetId(detailTarget.contract.id);
          }
        }}
      />

      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="ยืนยันลบสัญญาผ่อนชำระ?"
        description={`ต้องการลบสัญญา "${deleteTarget?.product_name}" ของ ${deleteTarget?.member_id} ใช่หรือไม่? ประวัติการชำระและบิลที่ผูกไว้กับสัญญานี้จะถูกปลดออกทั้งหมด`}
        confirmLabel="ลบสัญญา"
        variant="danger"
        onConfirm={handleDeleteContract}
      />
    </AdminPageSection>
  );
}
