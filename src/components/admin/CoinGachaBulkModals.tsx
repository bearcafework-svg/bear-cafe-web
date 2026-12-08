import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Plus, Trash2, Loader2, ListPlus, ClipboardPaste, Layers } from 'lucide-react';
import type { CoinReward } from './CoinGachaManagement';

type TierKey = 'god' | 'epic' | 'rare' | 'common';

interface BulkRowDraft {
  uid: string;
  name: string;
  history_name: string;
  stock: string; // empty = unlimited
  points_reward: string;
}

function makeEmptyRow(): BulkRowDraft {
  return {
    uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: '',
    history_name: '',
    stock: '',
    points_reward: '0',
  };
}

// ─── 1. Bulk Add Rewards Modal ────────────────────────────────────────────────
interface BulkAddRewardsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTier: TierKey;
  existingTierCounts: Record<TierKey, number>;
  onSaved: () => void;
}

export function BulkAddRewardsModal({
  open,
  onOpenChange,
  defaultTier,
  existingTierCounts,
  onSaved,
}: BulkAddRewardsModalProps) {
  const { toast } = useToast();
  const [tier, setTier] = useState<TierKey>(defaultTier);
  const [rewardType, setRewardType] = useState<'manual' | 'auto'>('manual');
  const [mode, setMode] = useState<'rows' | 'paste'>('rows');
  const [rows, setRows] = useState<BulkRowDraft[]>([makeEmptyRow(), makeEmptyRow(), makeEmptyRow()]);
  const [pasteText, setPasteText] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTier(defaultTier);
      setRewardType('manual');
      setMode('rows');
      setRows([makeEmptyRow(), makeEmptyRow(), makeEmptyRow()]);
      setPasteText('');
    }
  }, [open, defaultTier]);

  const handleConvertPasteToRows = () => {
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      toast({ variant: 'destructive', title: 'กรุณาวางรายชื่อรางวัลอย่างน้อย 1 บรรทัด' });
      return;
    }

    const parsed: BulkRowDraft[] = lines.map((line) => {
      const parts = line.split('|').map((p) => p.trim());
      const name = parts[0] || '';
      const history_name = parts[1] || name;
      const stock = parts[2] && /^\d+$/.test(parts[2]) ? parts[2] : '';
      const points_reward = parts[3] && /^\d+$/.test(parts[3]) ? parts[3] : '0';
      return {
        uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        history_name,
        stock,
        points_reward,
      };
    });

    setRows(parsed);
    setMode('rows');
    toast({ title: `แปลงข้อมูลสำเร็จ ${parsed.length} รายการ`, description: 'ตรวจสอบแล้วกดบันทึกทั้งหมดได้เลย' });
  };

  const updateRow = (uid: string, field: keyof BulkRowDraft, value: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.uid !== uid) return r;
        const next = { ...r, [field]: value };
        // Auto-sync history_name if user hasn't customized it
        if (field === 'name' && (!r.history_name || r.history_name === r.name)) {
          next.history_name = value;
        }
        return next;
      })
    );
  };

  const validRows = rows.filter((r) => r.name.trim().length > 0);

  const handleSaveAll = async () => {
    if (validRows.length === 0) {
      toast({ variant: 'destructive', title: 'กรุณากรอกชื่อของรางวัลอย่างน้อย 1 รายการ' });
      return;
    }

    setIsSaving(true);
    try {
      const baseOrder = existingTierCounts[tier] || 0;
      const nowIso = new Date().toISOString();

      const payloads = validRows.map((r, idx) => {
        const trimmedStock = r.stock.trim();
        const isUnlimited = trimmedStock === '';
        return {
          name: r.name.trim(),
          history_name: (r.history_name.trim() || r.name.trim()),
          tier,
          reward_type: rewardType,
          role_id: null,
          points_reward: rewardType === 'auto' ? Math.max(0, Number(r.points_reward) || 0) : 0,
          is_unlimited: isUnlimited,
          stock: isUnlimited ? -1 : Math.max(0, Number(trimmedStock) || 0),
          is_active: true,
          sort_order: baseOrder + idx,
          updated_at: nowIso,
        };
      });

      const { error } = await (supabase as any)
        .from('gacha_coin_rewards')
        .insert(payloads)
        .select('id');

      if (error) throw error;

      toast({
        title: `เพิ่มของรางวัลสำเร็จ ${payloads.length} รายการ`,
        description: `เพิ่มเข้าสู่ระดับ ${tier.toUpperCase()} เรียบร้อยแล้ว`,
      });
      onOpenChange(false);
      onSaved();
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'เพิ่มหลายรายการไม่สำเร็จ', description: e.message });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--admin-text-heading)]">
            <ListPlus className="w-5 h-5 text-[var(--admin-accent-amber)]" />
            เพิ่มของรางวัลหลายรายการพร้อมกัน
          </DialogTitle>
          <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
            เลือกหมวดหมู่และประเภทครั้งเดียว แล้วเพิ่มหลายรายการพร้อมกันได้ทั้งแบบตารางหรือวางทีละบรรทัด
          </DialogDescription>
        </DialogHeader>

        {/* Common Settings */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)]">
          <div className="space-y-1">
            <Label className="text-xs font-medium">ระดับรางวัล (Tier)</Label>
            <Select value={tier} onValueChange={(v) => setTier(v as TierKey)}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="god">👑 God Tier</SelectItem>
                <SelectItem value="epic">💜 Epic Tier</SelectItem>
                <SelectItem value="rare">💙 Rare Tier</SelectItem>
                <SelectItem value="common">⚪ Common Tier</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-medium">รูปแบบการแจกรางวัล</Label>
            <Select value={rewardType} onValueChange={(v) => setRewardType(v as 'manual' | 'auto')}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">🎁 ติดต่อรับกับทีมงาน (Manual)</SelectItem>
                <SelectItem value="auto">⚡ อัตโนมัติ (บอทแจกแต้ม)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Tabs value={mode} onValueChange={(v) => setMode(v as 'rows' | 'paste')} className="space-y-3">
          <TabsList className="bg-[var(--admin-surface-subtle)] p-1 border border-[var(--admin-border-default)] h-auto">
            <TabsTrigger value="rows" className="text-xs gap-1.5 px-3 py-1.5">
              <Layers className="w-3.5 h-3.5" />
              กรอกแบบตาราง ({validRows.length})
            </TabsTrigger>
            <TabsTrigger value="paste" className="text-xs gap-1.5 px-3 py-1.5">
              <ClipboardPaste className="w-3.5 h-3.5" />
              วางทีละบรรทัด (Quick Paste)
            </TabsTrigger>
          </TabsList>

          <TabsContent value="rows" className="space-y-2.5 m-0">
            <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
              {rows.map((row, idx) => (
                <div
                  key={row.uid}
                  className="grid grid-cols-12 gap-2 items-center p-2 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)]"
                >
                  <span className="col-span-1 text-center text-xs font-mono text-[var(--admin-text-muted)]">
                    {idx + 1}
                  </span>
                  <Input
                    placeholder="ชื่อของรางวัล *"
                    value={row.name}
                    onChange={(e) => updateRow(row.uid, 'name', e.target.value)}
                    className={rewardType === 'auto' ? 'col-span-4 h-8 text-xs' : 'col-span-5 h-8 text-xs'}
                  />
                  <Input
                    placeholder="ชื่อในประวัติ"
                    value={row.history_name}
                    onChange={(e) => updateRow(row.uid, 'history_name', e.target.value)}
                    className="col-span-3 h-8 text-xs"
                  />
                  <Input
                    type="number"
                    min={0}
                    placeholder="สต็อก (ว่าง=∞)"
                    value={row.stock}
                    onChange={(e) => updateRow(row.uid, 'stock', e.target.value)}
                    className="col-span-2 h-8 text-xs font-mono"
                  />
                  {rewardType === 'auto' && (
                    <Input
                      type="number"
                      min={0}
                      placeholder="แต้ม"
                      value={row.points_reward}
                      onChange={(e) => updateRow(row.uid, 'points_reward', e.target.value)}
                      className="col-span-1 h-8 text-xs font-mono"
                    />
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="col-span-1 h-8 w-8 text-[var(--admin-status-danger-text)]"
                    disabled={rows.length <= 1}
                    onClick={() => setRows((prev) => prev.filter((r) => r.uid !== row.uid))}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRows((prev) => [...prev, makeEmptyRow()])}
              className="w-full h-9 text-xs border-dashed border-[var(--admin-border-default)] gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มแถวใหม่
            </Button>
          </TabsContent>

          <TabsContent value="paste" className="space-y-2.5 m-0">
            <Textarea
              rows={7}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`วาง 1 บรรทัดต่อ 1 รางวัล (คั่นด้วย | ได้ถ้าต้องการระบุชื่อประวัติ/สต็อก):\nNitro Basic 1 เดือน | Nitro Basic | 2\nบัตรทรูมันนี่ 50 บาท | ทรู 50 | 5\nสุ่มสติ๊กเกอร์ไลน์`}
              className="text-xs font-mono bg-[var(--admin-surface-card)]"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleConvertPasteToRows}
              className="h-9 text-xs gap-1.5"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              แปลงเป็นรายการในตาราง
            </Button>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={isSaving}>
            ยกเลิก
          </Button>
          <Button
            size="sm"
            onClick={handleSaveAll}
            disabled={isSaving || validRows.length === 0}
            className="gap-1.5 bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            บันทึกทั้งหมด ({validRows.length} รายการ)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── 2. Bulk Edit Rewards Modal (Per-Item Different Values Editor) ────────────
interface BulkEditRowDraft {
  id: number;
  name: string;
  history_name: string;
  tier: TierKey;
  reward_type: 'auto' | 'manual';
  points_reward: string;
  role_id: string;
  stock: string; // empty = unlimited
  is_active: boolean;
  dirty: boolean;
}

interface BulkEditRewardsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedRewards: CoinReward[];
  onSaved: () => void;
}

export function BulkEditRewardsModal({
  open,
  onOpenChange,
  selectedRewards,
  onSaved,
}: BulkEditRewardsModalProps) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<BulkEditRowDraft[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDrafts(
        selectedRewards.map((r) => ({
          id: r.id,
          name: r.name,
          history_name: r.history_name || r.name,
          tier: r.tier,
          reward_type: r.reward_type,
          points_reward: String(r.points_reward || 0),
          role_id: r.role_id || '',
          stock: r.is_unlimited ? '' : String(r.stock),
          is_active: r.is_active,
          dirty: false,
        }))
      );
    }
  }, [open, selectedRewards]);

  const updateDraft = <K extends keyof BulkEditRowDraft>(
    id: number,
    field: K,
    value: BulkEditRowDraft[K]
  ) => {
    setDrafts((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value, dirty: true } : row))
    );
  };

  const dirtyRows = drafts.filter((d) => d.dirty);

  const handleSaveAll = async () => {
    if (dirtyRows.length === 0) {
      onOpenChange(false);
      return;
    }

    const invalid = dirtyRows.find((r) => !r.name.trim());
    if (invalid) {
      toast({ variant: 'destructive', title: 'กรุณากรอกชื่อของรางวัลให้ครบทุกแถวที่แก้ไข' });
      return;
    }

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const results = await Promise.all(
        dirtyRows.map((row) => {
          const trimmedStock = row.stock.trim();
          const isUnlimited = trimmedStock === '';
          const patch = {
            name: row.name.trim(),
            history_name: row.history_name.trim() || row.name.trim(),
            tier: row.tier,
            reward_type: row.reward_type,
            role_id: row.reward_type === 'auto' && row.role_id.trim() ? row.role_id.trim() : null,
            points_reward: row.reward_type === 'auto' ? Math.max(0, Number(row.points_reward) || 0) : 0,
            is_unlimited: isUnlimited,
            stock: isUnlimited ? -1 : Math.max(0, Number(trimmedStock) || 0),
            is_active: row.is_active,
            updated_at: nowIso,
          };
          return (supabase as any)
            .from('gacha_coin_rewards')
            .update(patch)
            .eq('id', row.id)
            .select('id');
        })
      );

      const firstError = results.find((r) => r.error)?.error;
      if (firstError) throw firstError;

      toast({
        title: `บันทึกการแก้ไขสำเร็จ ${dirtyRows.length} รายการ`,
        description: 'อัปเดตข้อมูลแต่ละรายการเรียบร้อยแล้ว',
      });
      onOpenChange(false);
      onSaved();
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'บันทึกหลายรายการไม่สำเร็จ', description: e.message });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[96vw] max-h-[88vh] p-0 overflow-hidden flex flex-col rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
        <DialogHeader className="px-5 py-4 border-b border-[var(--admin-border-default)] shrink-0">
          <DialogTitle className="flex items-center justify-between gap-2 pr-6 text-base font-bold text-[var(--admin-text-heading)]">
            <span>แก้ไขหลายรายการพร้อมกัน ({drafts.length} ชิ้น)</span>
            {dirtyRows.length > 0 && (
              <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)] border border-[var(--admin-status-warning-border)]">
                แก้ไขแล้ว {dirtyRows.length}/{drafts.length} แถว
              </span>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
            ปรับชื่อ ระดับ ประเภท แต้ม สต็อก (เว้นว่าง = ไม่จำกัด) และสถานะของแต่ละรายการแยกกันได้อิสระ แล้วกดบันทึกทีเดียว
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {drafts.map((row, idx) => (
            <div
              key={row.id}
              className={`rounded-[var(--admin-radius-card)] p-4 border transition-colors space-y-3 ${
                row.dirty
                  ? 'bg-[var(--admin-surface-card)] border-[var(--admin-accent-primary)] shadow-sm'
                  : 'bg-[var(--admin-surface-card)] border-[var(--admin-border-default)]'
              }`}
            >
              {/* Card Header */}
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--admin-border-subtle)]">
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-md bg-[var(--admin-surface-subtle)] font-mono font-bold text-[var(--admin-text-primary)]">
                    #{idx + 1}
                  </span>
                  <span className="font-mono text-[var(--admin-text-muted)]">ID: {row.id}</span>
                  {row.dirty && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--admin-accent-soft)] text-[var(--admin-accent-primary)] font-semibold text-xs">
                      มีการแก้ไข
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--admin-text-muted)] font-medium">
                    {row.is_active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                  </span>
                  <Switch
                    checked={row.is_active}
                    onCheckedChange={(v) => updateDraft(row.id, 'is_active', v)}
                  />
                </div>
              </div>

              {/* Row 1: Full-width Names (50% / 50%) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[var(--admin-text-secondary)]">
                    ชื่อของรางวัล (แสดงตอนสุ่มได้) *
                  </Label>
                  <Input
                    value={row.name}
                    onChange={(e) => updateDraft(row.id, 'name', e.target.value)}
                    placeholder="ชื่อของรางวัล"
                    className="h-9 text-sm bg-[var(--admin-surface-section)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[var(--admin-text-secondary)]">
                    ชื่อในประวัติ (สั้น กระชับ)
                  </Label>
                  <Input
                    value={row.history_name}
                    onChange={(e) => updateDraft(row.id, 'history_name', e.target.value)}
                    placeholder="ชื่อในประวัติ"
                    className="h-9 text-sm bg-[var(--admin-surface-section)]"
                  />
                </div>
              </div>

              {/* Row 2: Tier, Type, Stock (Spacious 3 columns) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[var(--admin-text-secondary)]">
                    ระดับ (Tier)
                  </Label>
                  <Select
                    value={row.tier}
                    onValueChange={(v) => updateDraft(row.id, 'tier', v as TierKey)}
                  >
                    <SelectTrigger className="h-9 text-xs sm:text-sm bg-[var(--admin-surface-section)]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="god">👑 God</SelectItem>
                      <SelectItem value="epic">💜 Epic</SelectItem>
                      <SelectItem value="rare">💙 Rare</SelectItem>
                      <SelectItem value="common">⚪ Common</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[var(--admin-text-secondary)]">
                    รูปแบบการแจก
                  </Label>
                  <Select
                    value={row.reward_type}
                    onValueChange={(v) => updateDraft(row.id, 'reward_type', v as 'auto' | 'manual')}
                  >
                    <SelectTrigger className="h-9 text-xs sm:text-sm bg-[var(--admin-surface-section)]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">🎁 ติดต่อรับกับทีมงาน (Manual)</SelectItem>
                      <SelectItem value="auto">⚡ บอทแจกอัตโนมัติ (Auto)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[var(--admin-text-secondary)]">
                    สต็อกคงเหลือ (เว้นว่าง = ไม่จำกัด ∞)
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    value={row.stock}
                    onChange={(e) => updateDraft(row.id, 'stock', e.target.value)}
                    placeholder="ไม่จำกัด (∞)"
                    className="h-9 text-sm font-mono bg-[var(--admin-surface-section)]"
                  />
                </div>
              </div>

              {/* Row 3: Auto-only fields (Full width when Auto is selected) */}
              {row.reward_type === 'auto' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-subtle)]">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[var(--admin-text-secondary)]">
                      ⚡ จำนวนแต้ม (Points)
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      value={row.points_reward}
                      onChange={(e) => updateDraft(row.id, 'points_reward', e.target.value)}
                      placeholder="0"
                      className="h-9 text-sm font-mono bg-[var(--admin-surface-card)]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[var(--admin-text-secondary)]">
                      ⚡ Discord Role ID (ถ้าแจกยศ)
                    </Label>
                    <Input
                      value={row.role_id}
                      onChange={(e) => updateDraft(row.id, 'role_id', e.target.value)}
                      placeholder="เช่น 1144676811838599188"
                      className="h-9 text-sm font-mono bg-[var(--admin-surface-card)]"
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <DialogFooter className="px-5 py-3.5 border-t border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={isSaving}>
            ยกเลิก
          </Button>
          <Button
            size="sm"
            onClick={handleSaveAll}
            disabled={isSaving || dirtyRows.length === 0}
            className="gap-1.5 bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            บันทึกทั้งหมด ({dirtyRows.length} รายการ)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
