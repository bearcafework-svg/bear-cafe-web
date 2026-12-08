import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DragDropContext, Droppable, Draggable, type DropResult } from '@hello-pangea/dnd';
import {
  AdminPageSection,
  AdminToolbar,
  AdminSearch,
  AdminDataTable,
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
  type AdminStatusBadgeVariant,
} from '@/components/admin/ui';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import {
  Coins,
  Gift,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  Sparkles,
  Layers,
  Flame,
  Award,
  Crown,
  SlidersHorizontal,
  PackageCheck,
  FlaskConical,
  Clock,
  GripVertical,
  ListPlus,
  ArrowUp,
  ArrowDown,
  Save,
  X,
} from 'lucide-react';
import { cn, formatNumber } from '@/lib/utils';
import { BulkAddRewardsModal, BulkEditRewardsModal } from './CoinGachaBulkModals';

export interface CapPotionTemplate {
  id: number;
  name: string;
  description: string;
  emoji_id: string | null;
  emoji_name: string | null;
  emoji_animated: boolean;
  buff_type: 'daily_cap' | 'max_cap' | 'both';
  daily_bonus: number;
  max_bonus: number;
  duration_days: number;
  item_expire_days: number | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CoinReward {
  id: number;
  name: string;
  history_name: string;
  tier: 'god' | 'epic' | 'rare' | 'common';
  reward_type: 'auto' | 'manual';
  role_id: string | null;
  points_reward: number;
  coins_reward?: number;
  potion_id?: number | null;
  duplicate_compensation_points?: number;
  is_unlimited: boolean;
  stock: number;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

function parseDiscordEmojiInput(raw: string): { emoji_id: string | null; emoji_name: string | null; emoji_animated: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { emoji_id: null, emoji_name: null, emoji_animated: false };
  const fullMatch = trimmed.match(/^<(a?):([a-zA-Z0-9_]+):(\d+)>$/);
  if (fullMatch) {
    return {
      emoji_animated: fullMatch[1] === 'a',
      emoji_name: fullMatch[2],
      emoji_id: fullMatch[3]
    };
  }
  const idOnly = trimmed.match(/^(\d{15,22})$/);
  if (idOnly) {
    return { emoji_id: idOnly[1], emoji_name: null, emoji_animated: false };
  }
  return { emoji_id: trimmed, emoji_name: null, emoji_animated: false };
}

const BUFF_TYPE_LABELS: Record<'daily_cap' | 'max_cap' | 'both', string> = {
  daily_cap: 'แต้มรับวันนี้ (Daily Cap)',
  max_cap: 'แต้มปัจจุบัน (Max Cap)',
  both: 'ทั้งสองอย่าง (Daily + Max Cap)'
};

// การตั้งค่าและข้อมูลของทั้ง 4 ระดับรางวัลตรงตามเอกสาร แผนระบบหมีโยนเหรียญ.md
const TIERS_DATA: {
  key: 'god' | 'epic' | 'rare' | 'common';
  name: string;
  rate: string;
  description: string;
  gif?: string;
  badgeVariant: AdminStatusBadgeVariant;
  accentBorderClass: string;
  iconComponent: React.ElementType;
  icon: React.ReactNode;
}[] = [
  {
    key: 'god',
    name: 'God 🌟',
    rate: '0.07%',
    description: 'ระดับสูงสุด ของรางวัลพรีเมียม / เงินรางวัล / คูปอง',
    badgeVariant: 'warning',
    accentBorderClass: 'border-amber-500/40',
    iconComponent: Crown,
    icon: <Crown className="h-3.5 w-3.5 shrink-0" />
  },
  {
    key: 'epic',
    name: 'Epic 🔮',
    rate: '1.00%',
    description: 'ระดับยอดนิยม ของรางวัลสุดพิเศษ / ยศพรีเมียม',
    badgeVariant: 'info',
    accentBorderClass: 'border-purple-500/40',
    iconComponent: Award,
    icon: <Award className="h-3.5 w-3.5 shrink-0" />
  },
  {
    key: 'rare',
    name: 'Rare 💎',
    rate: '45.00%',
    description: 'ระดับหายากปานกลาง แต้มโบนัส / ยศตกแต่ง',
    badgeVariant: 'info',
    accentBorderClass: 'border-sky-500/40',
    iconComponent: Sparkles,
    icon: <Sparkles className="h-3.5 w-3.5 shrink-0" />
  },
  {
    key: 'common',
    name: 'Common 🍃',
    rate: '53.93%',
    description: 'ระดับทั่วไป รางวัลปลอบใจ / แต้มเริ่มต้น (คำนวณจากส่วนที่เหลืออัตโนมัติ)',
    badgeVariant: 'success',
    accentBorderClass: 'border-emerald-500/40',
    iconComponent: Flame,
    icon: <Flame className="h-3.5 w-3.5 shrink-0" />
  }
];

export function CoinGachaManagement() {
  const { toast } = useToast();

  // Active Main Tab
  const [activeTab, setActiveTab] = useState<'rewards' | 'potions'>('rewards');

  // Rewards State
  const [rewards, setRewards] = useState<CoinReward[]>([]);
  const [isLoadingRewards, setIsLoadingRewards] = useState(true);

  // Potions State
  const [potions, setPotions] = useState<CapPotionTemplate[]>([]);
  const [isLoadingPotions, setIsLoadingPotions] = useState(true);
  const [isPotionDialogOpen, setIsPotionDialogOpen] = useState(false);
  const [editingPotion, setEditingPotion] = useState<CapPotionTemplate | null>(null);
  const [deletingPotion, setDeletingPotion] = useState<CapPotionTemplate | null>(null);
  const [isDeletingPotion, setIsDeletingPotion] = useState(false);
  const [potionForm, setPotionForm] = useState({
    name: '',
    description: '',
    emoji_id: '',
    emoji_name: '',
    emoji_animated: false,
    buff_type: 'daily_cap' as 'daily_cap' | 'max_cap' | 'both',
    daily_bonus: 300,
    max_bonus: 0,
    duration_days: 3,
    item_expire_days: '' as string | number,
    is_active: true
  });

  // Dialog State (Add/Edit)
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingReward, setEditingReward] = useState<CoinReward | null>(null);
  const [rewardForm, setRewardForm] = useState({
    name: '',
    history_name: '',
    tier: 'common' as 'god' | 'epic' | 'rare' | 'common',
    reward_type: 'manual' as 'auto' | 'manual',
    role_id: '',
    points_reward: 0,
    coins_reward: 0,
    potion_id: '' as string,
    duplicate_compensation_points: 300,
    is_unlimited: true,
    stock: -1,
    is_active: true,
    sort_order: 0
  });

  // Delete State
  const [deletingReward, setDeletingReward] = useState<CoinReward | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Tier Rates State
  const [tierRates, setTierRates] = useState<Record<'god' | 'epic' | 'rare' | 'common', number>>({
    god: 0.07,
    epic: 1.0,
    rare: 45.0,
    common: 53.93
  });
  const [isLoadingRates, setIsLoadingRates] = useState(false);
  const [isRateDialogOpen, setIsRateDialogOpen] = useState(false);
  const [rateForm, setRateForm] = useState({
    god: 0.07,
    epic: 1.0,
    rare: 45.0
  });
  const [isSavingRates, setIsSavingRates] = useState(false);

  // ── Fetch Tier Rates ───────────────────────────────────────────────────────
  const fetchTierRates = useCallback(async () => {
    setIsLoadingRates(true);
    try {
      const { data, error } = await supabase
        .from('gacha_coin_tier_rates')
        .select('tier, rate_percent');

      if (error) throw error;
      if (data && data.length > 0) {
        const map: Record<'god' | 'epic' | 'rare' | 'common', number> = {
          god: 0.07,
          epic: 1.0,
          rare: 45.0,
          common: 53.93
        };
        data.forEach((r: { tier: string; rate_percent: number }) => {
          if (r.tier && typeof r.rate_percent === 'number') {
            map[r.tier as 'god' | 'epic' | 'rare' | 'common'] = Number(r.rate_percent);
          }
        });
        setTierRates(map);
      }
    } catch (err) {
      console.error('Error fetching tier rates:', err);
    } finally {
      setIsLoadingRates(false);
    }
  }, []);

  // ── Fetch Rewards ──────────────────────────────────────────────────────────
  const fetchRewards = useCallback(async () => {
    setIsLoadingRewards(true);
    try {
      const { data, error } = await supabase
        .from('gacha_coin_rewards')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true });

      if (error) throw error;
      setRewards((data as unknown as CoinReward[]) || []);
    } catch (err: unknown) {
      const e = err as Error;
      console.error('Error fetching coin rewards:', e);
      toast({
        variant: 'destructive',
        title: 'โหลดข้อมูลของรางวัลไม่สำเร็จ',
        description: e.message
      });
    } finally {
      setIsLoadingRewards(false);
    }
  }, [toast]);

  // ── Fetch Potions ──────────────────────────────────────────────────────────
  const [potionsSupported, setPotionsSupported] = useState(false);

  const fetchPotions = useCallback(async () => {
    setIsLoadingPotions(true);
    try {
      const { data, error } = await (supabase as any)
        .from('cap_potion_templates')
        .select('*')
        .order('id', { ascending: true });

      if (error) {
        // Table not yet created on this Supabase project — disable potion column silently
        setPotionsSupported(false);
        setPotions([]);
        return;
      }
      setPotionsSupported(true);
      setPotions((data as CapPotionTemplate[]) || []);
    } catch {
      setPotionsSupported(false);
      setPotions([]);
    } finally {
      setIsLoadingPotions(false);
    }
  }, []);

  useEffect(() => {
    fetchRewards();
    fetchTierRates();
    fetchPotions();
  }, [fetchRewards, fetchTierRates, fetchPotions]);

  // ── Potions CRUD ───────────────────────────────────────────────────────────
  const handleOpenPotionDialog = (potion?: CapPotionTemplate) => {
    if (potion) {
      setEditingPotion(potion);
      setPotionForm({
        name: potion.name,
        description: potion.description || '',
        emoji_id: potion.emoji_id || '',
        emoji_name: potion.emoji_name || '',
        emoji_animated: Boolean(potion.emoji_animated),
        buff_type: potion.buff_type,
        daily_bonus: potion.daily_bonus || 0,
        max_bonus: potion.max_bonus || 0,
        duration_days: potion.duration_days || 3,
        item_expire_days: potion.item_expire_days ?? '',
        is_active: potion.is_active
      });
    } else {
      setEditingPotion(null);
      setPotionForm({
        name: '',
        description: '',
        emoji_id: '',
        emoji_name: '',
        emoji_animated: false,
        buff_type: 'daily_cap',
        daily_bonus: 300,
        max_bonus: 0,
        duration_days: 3,
        item_expire_days: 14,
        is_active: true
      });
    }
    setIsPotionDialogOpen(true);
  };

  const handleSavePotion = async () => {
    if (!potionForm.name.trim()) {
      toast({ variant: 'destructive', title: 'กรุณาระบุชื่อขวดยา' });
      return;
    }
    const dailyBonus = potionForm.buff_type === 'max_cap' ? 0 : Math.max(0, Number(potionForm.daily_bonus) || 0);
    const maxBonus = potionForm.buff_type === 'daily_cap' ? 0 : Math.max(0, Number(potionForm.max_bonus) || 0);
    if (dailyBonus <= 0 && maxBonus <= 0) {
      toast({ variant: 'destructive', title: 'กรุณาระบุจำนวนแต้มที่เพิ่มมากกว่า 0' });
      return;
    }
    const durationDays = Math.max(1, Number(potionForm.duration_days) || 1);
    const rawExpire = String(potionForm.item_expire_days).trim();
    const itemExpireDays = rawExpire === '' ? null : Math.max(1, Number(rawExpire) || 1);

    const parsedEmoji = parseDiscordEmojiInput(potionForm.emoji_id);
    const finalEmojiId = parsedEmoji.emoji_id;
    const finalEmojiName = parsedEmoji.emoji_name || (potionForm.emoji_name.trim() || null);
    const finalEmojiAnimated = parsedEmoji.emoji_animated || potionForm.emoji_animated;

    const payload = {
      name: potionForm.name.trim(),
      description: potionForm.description.trim(),
      emoji_id: finalEmojiId,
      emoji_name: finalEmojiName,
      emoji_animated: finalEmojiAnimated,
      buff_type: potionForm.buff_type,
      daily_bonus: dailyBonus,
      max_bonus: maxBonus,
      duration_days: durationDays,
      item_expire_days: itemExpireDays,
      is_active: potionForm.is_active,
      updated_at: new Date().toISOString()
    };

    try {
      if (editingPotion) {
        const { data: updatedRows, error } = await (supabase as any)
          .from('cap_potion_templates')
          .update(payload)
          .eq('id', editingPotion.id)
          .select('id');
        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('ไม่สามารถแก้ไขขวดยาได้ (0 rows updated)');
        }
        toast({ title: 'บันทึกขวดยาเรียบร้อยแล้ว 🧪' });
      } else {
        const { data: insertedRows, error } = await (supabase as any)
          .from('cap_potion_templates')
          .insert(payload)
          .select('id');
        if (error) throw error;
        if (!insertedRows || insertedRows.length === 0) {
          throw new Error('ไม่สามารถสร้างขวดยาได้');
        }
        toast({ title: 'สร้างขวดยาเพิ่มเพดานสำเร็จ 🧪' });
      }
      setIsPotionDialogOpen(false);
      fetchPotions();
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'บันทึกขวดยาไม่สำเร็จ', description: e.message });
    }
  };

  const handleTogglePotionActive = async (potion: CapPotionTemplate, currentStatus: boolean) => {
    try {
      const { error } = await (supabase as any)
        .from('cap_potion_templates')
        .update({ is_active: !currentStatus, updated_at: new Date().toISOString() })
        .eq('id', potion.id);
      if (error) throw error;
      setPotions((prev) => prev.map((p) => (p.id === potion.id ? { ...p, is_active: !currentStatus } : p)));
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'อัปเดตสถานะขวดยาไม่สำเร็จ', description: e.message });
    }
  };

  const handleDeletePotion = async () => {
    if (!deletingPotion) return;
    setIsDeletingPotion(true);
    try {
      const { error } = await (supabase as any)
        .from('cap_potion_templates')
        .delete()
        .eq('id', deletingPotion.id);
      if (error) throw error;
      toast({ title: 'ลบขวดยาเรียบร้อยแล้ว' });
      setDeletingPotion(null);
      fetchPotions();
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'ลบขวดยาไม่สำเร็จ', description: e.message });
    } finally {
      setIsDeletingPotion(false);
    }
  };

  // ── Open Rate Dialog & Save Tier Rates ─────────────────────────────────────
  const handleOpenRateDialog = () => {
    setRateForm({
      god: tierRates.god,
      epic: tierRates.epic,
      rare: tierRates.rare
    });
    setIsRateDialogOpen(true);
  };

  const handleSaveTierRates = async () => {
    const god = parseFloat(String(rateForm.god)) || 0;
    const epic = parseFloat(String(rateForm.epic)) || 0;
    const rare = parseFloat(String(rateForm.rare)) || 0;

    if (god < 0 || epic < 0 || rare < 0) {
      toast({ variant: 'destructive', title: 'อัตราสุ่มต้องไม่ติดลบ' });
      return;
    }

    const sum = god + epic + rare;
    if (sum > 100) {
      toast({
        variant: 'destructive',
        title: 'ผลรวมอัตราสุ่มเกิน 100%',
        description: `ผลรวมปัจจุบัน: ${sum.toFixed(4)}% (God + Epic + Rare ต้องไม่เกิน 100%)`
      });
      return;
    }

    const common = parseFloat((100 - sum).toFixed(4));
    setIsSavingRates(true);

    try {
      const upserts = [
        { tier: 'god', rate_percent: god, updated_at: new Date().toISOString() },
        { tier: 'epic', rate_percent: epic, updated_at: new Date().toISOString() },
        { tier: 'rare', rate_percent: rare, updated_at: new Date().toISOString() },
        { tier: 'common', rate_percent: common, updated_at: new Date().toISOString() }
      ];

      const { data: savedRates, error } = await supabase
        .from('gacha_coin_tier_rates')
        .upsert(upserts, { onConflict: 'tier' })
        .select('tier');

      if (error) throw error;
      if (!savedRates || savedRates.length === 0) {
        throw new Error('ไม่สามารถบันทึกอัตราการสุ่มได้ (อาจติดสิทธิ์ RLS หรือเข้าสู่ระบบแบบ Dev)');
      }

      toast({
        title: 'บันทึกอัตราการสุ่มสำเร็จ ✨',
        description: `God: ${god}% | Epic: ${epic}% | Rare: ${rare}% | Common: ${common}%`
      });

      setTierRates({ god, epic, rare, common });
      setIsRateDialogOpen(false);
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'บันทึกอัตราการสุ่มไม่สำเร็จ', description: e.message });
    } finally {
      setIsSavingRates(false);
    }
  };

  // ── Save Reward (Create / Update) ──────────────────────────────────────────
  const handleOpenDialog = (tierDefault: 'god' | 'epic' | 'rare' | 'common' = 'common', reward?: CoinReward) => {
    if (reward) {
      setEditingReward(reward);
      setRewardForm({
        name: reward.name,
        history_name: reward.history_name,
        tier: reward.tier,
        reward_type: reward.reward_type,
        role_id: reward.role_id || '',
        points_reward: reward.points_reward || 0,
        coins_reward: reward.coins_reward || 0,
        potion_id: reward.potion_id ? String(reward.potion_id) : '',
        duplicate_compensation_points: reward.duplicate_compensation_points ?? 300,
        is_unlimited: reward.is_unlimited,
        stock: reward.stock,
        is_active: reward.is_active,
        sort_order: reward.sort_order || 0
      });
    } else {
      setEditingReward(null);
      setRewardForm({
        name: '',
        history_name: '',
        tier: tierDefault,
        reward_type: 'manual',
        role_id: '',
        points_reward: 0,
        coins_reward: 0,
        potion_id: '',
        duplicate_compensation_points: 300,
        is_unlimited: true,
        stock: -1,
        is_active: true,
        sort_order: rewards.filter((r) => r.tier === tierDefault).length
      });
    }
    setIsDialogOpen(true);
  };

  const handleSaveReward = async () => {
    if (!rewardForm.name.trim()) {
      toast({ variant: 'destructive', title: 'กรุณาระบุชื่อของรางวัล' });
      return;
    }
    if (!rewardForm.history_name.trim()) {
      toast({ variant: 'destructive', title: 'กรุณาระบุชื่อของรางวัลในประวัติ' });
      return;
    }

    try {
      const payload: Record<string, unknown> = {
        name: rewardForm.name.trim(),
        history_name: rewardForm.history_name.trim(),
        tier: rewardForm.tier,
        reward_type: rewardForm.reward_type,
        role_id: rewardForm.reward_type === 'auto' && rewardForm.role_id.trim() ? rewardForm.role_id.trim() : null,
        points_reward: rewardForm.reward_type === 'auto' ? Number(rewardForm.points_reward) || 0 : 0,
        coins_reward: rewardForm.reward_type === 'auto' ? Math.max(0, Number(rewardForm.coins_reward) || 0) : 0,
        duplicate_compensation_points: rewardForm.reward_type === 'auto' && rewardForm.role_id.trim() ? Number(rewardForm.duplicate_compensation_points) || 300 : 300,
        is_unlimited: rewardForm.is_unlimited,
        stock: rewardForm.is_unlimited ? -1 : Math.max(0, Number(rewardForm.stock) || 0),
        is_active: rewardForm.is_active,
        sort_order: Number(rewardForm.sort_order) || 0,
        updated_at: new Date().toISOString()
      };

      if (potionsSupported) {
        payload.potion_id =
          rewardForm.reward_type === 'auto' && rewardForm.potion_id ? Number(rewardForm.potion_id) : null;
      }

      // Helper: strip any optional column missing from remote DB schema and retry cleanly
      const executeWithSchemaFallback = async (
        run: (body: Record<string, unknown>) => Promise<{ data: unknown[] | null; error: { message?: string; code?: string } | null }>
      ) => {
        const body = { ...payload };
        const optionalCols = ['potion_id', 'coins_reward', 'duplicate_compensation_points'];
        for (let attempt = 0; attempt <= optionalCols.length; attempt++) {
          const res = await run(body);
          if (!res.error) return res;
          const msg = res.error.message || '';
          const missingCol = optionalCols.find(
            (col) => col in body && (msg.includes(`'${col}'`) || msg.includes(`"${col}"`) || msg.includes(`.${col}`))
          );
          if (missingCol) {
            delete body[missingCol];
            continue;
          }
          return res;
        }
        return run(body);
      };

      if (editingReward) {
        const { data: updatedRows, error } = await executeWithSchemaFallback((body) =>
          (supabase as any)
            .from('gacha_coin_rewards')
            .update(body)
            .eq('id', editingReward.id)
            .select('id')
        );

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('ไม่สามารถแก้ไขของรางวัลได้ (0 rows updated — อาจติดสิทธิ์ RLS หรือเข้าสู่ระบบแบบ Dev)');
        }
        toast({ title: 'บันทึกของรางวัลเรียบร้อยแล้ว' });
      } else {
        const { data: insertedRows, error } = await executeWithSchemaFallback((body) =>
          (supabase as any)
            .from('gacha_coin_rewards')
            .insert(body)
            .select('id')
        );

        if (error) throw error;
        if (!insertedRows || insertedRows.length === 0) {
          throw new Error('ไม่สามารถเพิ่มของรางวัลได้ (อาจติดสิทธิ์ RLS หรือเข้าสู่ระบบแบบ Dev)');
        }
        toast({ title: 'เพิ่มของรางวัลใหม่สำเร็จ' });
      }

      setIsDialogOpen(false);
      fetchRewards();
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'เกิดข้อผิดพลาดในการบันทึก', description: e.message });
    }
  };

  // ── Toggle Reward Active ───────────────────────────────────────────────────
  const handleToggleActive = async (reward: CoinReward, currentStatus: boolean) => {
    try {
      const { data: updatedRows, error } = await supabase
        .from('gacha_coin_rewards')
        .update({ is_active: !currentStatus, updated_at: new Date().toISOString() })
        .eq('id', reward.id)
        .select('id');

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('ไม่สามารถอัปเดตสถานะได้ (0 rows updated — อาจติดสิทธิ์ RLS หรือเข้าสู่ระบบแบบ Dev)');
      }
      setRewards((prev) =>
        prev.map((r) => (r.id === reward.id ? { ...r, is_active: !currentStatus } : r))
      );
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'อัปเดตสถานะไม่สำเร็จ', description: e.message });
    }
  };

  // ── Delete Reward ──────────────────────────────────────────────────────────
  const handleDeleteReward = async () => {
    if (!deletingReward) return;
    setIsDeleting(true);
    try {
      const { data: deletedRows, error } = await supabase
        .from('gacha_coin_rewards')
        .delete()
        .eq('id', deletingReward.id)
        .select('id');

      if (error) throw error;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error('ไม่สามารถลบของรางวัลได้ (0 rows deleted — อาจติดสิทธิ์ RLS หรือเข้าสู่ระบบแบบ Dev)');
      }
      toast({ title: 'ลบของรางวัลเรียบร้อยแล้ว' });
      setDeletingReward(null);
      fetchRewards();
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'ลบของรางวัลไม่สำเร็จ', description: e.message });
    } finally {
      setIsDeleting(false);
    }
  };

  // ── Summary Stats ──────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const totalRewards = rewards.length;
    const activeRewards = rewards.filter((r) => r.is_active).length;
    const unlimitedCount = rewards.filter((r) => r.is_unlimited).length;
    const limitedCount = rewards.filter((r) => !r.is_unlimited).length;

    return { totalRewards, activeRewards, unlimitedCount, limitedCount };
  }, [rewards]);

  // ── Tier Tabs, Search, Bulk Select, Inline Stock & Drag-Drop Reorder ───────
  const [selectedTierTab, setSelectedTierTab] = useState<'god' | 'epic' | 'rare' | 'common' | 'all'>('god');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'limited'>('all');

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isBulkAddOpen, setIsBulkAddOpen] = useState(false);
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isBulkUpdatingActive, setIsBulkUpdatingActive] = useState(false);

  // Inline Stock Quick Edit
  const [inlineStockId, setInlineStockId] = useState<number | null>(null);
  const [inlineStockValue, setInlineStockValue] = useState<string>('');

  // Pending Drag-and-Drop Reorder (saved in 1 batch)
  const [pendingOrderIds, setPendingOrderIds] = useState<number[] | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  const isFiltered = searchQuery.trim().length > 0 || statusFilter !== 'all';
  const canReorder = selectedTierTab !== 'all' && !isFiltered;

  // Reset pending reorder & selection when switching tier tab
  useEffect(() => {
    setPendingOrderIds(null);
    setSelectedIds(new Set());
  }, [selectedTierTab]);

  const tierCounts = useMemo(() => {
    const counts: Record<'god' | 'epic' | 'rare' | 'common', number> = {
      god: 0,
      epic: 0,
      rare: 0,
      common: 0,
    };
    rewards.forEach((r) => {
      if (r.tier in counts) counts[r.tier] += 1;
    });
    return counts;
  }, [rewards]);

  const displayedRewards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = rewards.filter((r) => {
      if (selectedTierTab !== 'all' && r.tier !== selectedTierTab) return false;
      if (statusFilter === 'active' && !r.is_active) return false;
      if (statusFilter === 'inactive' && r.is_active) return false;
      if (statusFilter === 'limited' && r.is_unlimited) return false;
      if (q) {
        const matchName = r.name.toLowerCase().includes(q);
        const matchHistory = (r.history_name || '').toLowerCase().includes(q);
        if (!matchName && !matchHistory) return false;
      }
      return true;
    });

    if (canReorder && pendingOrderIds && pendingOrderIds.length > 0) {
      const orderMap = new Map<number, number>();
      pendingOrderIds.forEach((id, idx) => orderMap.set(id, idx));
      list = [...list].sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));
    }
    return list;
  }, [rewards, selectedTierTab, searchQuery, statusFilter, canReorder, pendingOrderIds]);

  const selectedRewardsList = useMemo(
    () => rewards.filter((r) => selectedIds.has(r.id)),
    [rewards, selectedIds]
  );

  const allVisibleSelected =
    displayedRewards.length > 0 && displayedRewards.every((r) => selectedIds.has(r.id));

  const toggleSelectId = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(displayedRewards.map((r) => r.id)));
    }
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const { error } = await (supabase as any)
        .from('gacha_coin_rewards')
        .delete()
        .in('id', ids);
      if (error) throw error;
      toast({ title: `ลบของรางวัลสำเร็จ ${ids.length} รายการ` });
      setSelectedIds(new Set());
      setIsBulkDeleteOpen(false);
      await fetchRewards();
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'ลบหลายรายการไม่สำเร็จ', description: e.message });
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleBulkToggleActive = async (nextActive: boolean) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setIsBulkUpdatingActive(true);
    try {
      const { error } = await (supabase as any)
        .from('gacha_coin_rewards')
        .update({ is_active: nextActive, updated_at: new Date().toISOString() })
        .in('id', ids);
      if (error) throw error;
      toast({
        title: `${nextActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}แล้ว ${ids.length} รายการ`,
      });
      setSelectedIds(new Set());
      await fetchRewards();
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'อัปเดตสถานะไม่สำเร็จ', description: e.message });
    } finally {
      setIsBulkUpdatingActive(false);
    }
  };

  const handleSaveInlineStock = async (reward: CoinReward) => {
    const trimmed = inlineStockValue.trim();
    const nextUnlimited = trimmed === '';
    const nextStock = nextUnlimited ? -1 : Math.max(0, Number(trimmed) || 0);
    setInlineStockId(null);

    if (reward.is_unlimited === nextUnlimited && reward.stock === nextStock) return;

    try {
      const { error } = await (supabase as any)
        .from('gacha_coin_rewards')
        .update({
          is_unlimited: nextUnlimited,
          stock: nextStock,
          updated_at: new Date().toISOString(),
        })
        .eq('id', reward.id);
      if (error) throw error;
      setRewards((prev) =>
        prev.map((r) => (r.id === reward.id ? { ...r, is_unlimited: nextUnlimited, stock: nextStock } : r))
      );
      toast({ title: 'อัปเดตสต็อกแล้ว' });
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'อัปเดตสต็อกไม่สำเร็จ', description: e.message });
    }
  };

  const handleDragEnd = (result: DropResult) => {
    if (!canReorder || !result.destination) return;
    if (result.source.index === result.destination.index) return;

    const currentIds = displayedRewards.map((r) => r.id);
    const [moved] = currentIds.splice(result.source.index, 1);
    currentIds.splice(result.destination.index, 0, moved);
    setPendingOrderIds(currentIds);
  };

  const handleMoveRow = (index: number, direction: -1 | 1) => {
    if (!canReorder) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= displayedRewards.length) return;
    const currentIds = displayedRewards.map((r) => r.id);
    const [moved] = currentIds.splice(index, 1);
    currentIds.splice(targetIdx, 0, moved);
    setPendingOrderIds(currentIds);
  };

  const handleSaveOrder = async () => {
    if (!pendingOrderIds || pendingOrderIds.length === 0) return;
    setIsSavingOrder(true);
    try {
      const nowIso = new Date().toISOString();
      await Promise.all(
        pendingOrderIds.map((id, idx) =>
          (supabase as any)
            .from('gacha_coin_rewards')
            .update({ sort_order: idx, updated_at: nowIso })
            .eq('id', id)
        )
      );
      toast({
        title: 'บันทึกลำดับใหม่เรียบร้อยแล้ว',
        description: `จัดเรียงใหม่ทั้งหมด ${pendingOrderIds.length} รายการ`,
      });
      setPendingOrderIds(null);
      await fetchRewards();
    } catch (err: unknown) {
      const e = err as Error;
      toast({ variant: 'destructive', title: 'บันทึกลำดับไม่สำเร็จ', description: e.message });
    } finally {
      setIsSavingOrder(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="rounded-[var(--admin-radius-section)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-5 shadow-sm">
        <AdminToolbar
          title={
            <span className="flex items-center gap-2 text-lg sm:text-xl font-bold text-[var(--admin-text-heading)]">
              <Coins className="h-6 w-6 text-[var(--admin-accent-amber)] shrink-0" />
              ของรางวัลโยนเหรียญ (Coin Gacha Rewards)
            </span>
          }
          left={
            <p className="text-xs sm:text-sm text-[var(--admin-text-muted)] w-full">
              จัดการรายการของรางวัลแยก 4 ระดับ (God, Epic, Rare, Common) อัตราออกของตู้สุ่ม และระบบควบคุมสต็อกคงเหลือ
            </p>
          }
          actions={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleOpenRateDialog}
                className="h-9 rounded-[var(--admin-radius-control)] gap-2 border-[var(--admin-status-warning-border)] bg-[var(--admin-status-warning-bg)] text-[var(--admin-accent-amber)] hover:opacity-90 font-medium"
              >
                <SlidersHorizontal className="h-4 w-4" />
                ปรับอัตราการสุ่ม (Drop Rates)
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  fetchRewards();
                  fetchTierRates();
                  fetchPotions();
                }}
                disabled={isLoadingRewards || isLoadingRates || isLoadingPotions}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] gap-2"
              >
                <RefreshCw className={cn('h-4 w-4', (isLoadingRewards || isLoadingRates || isLoadingPotions) && 'animate-spin')} />
                รีเฟรชข้อมูล
              </Button>
            </>
          }
        />
      </div>

      {/* ── Overview Summary Cards ─────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="rounded-[var(--admin-radius-card)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[var(--admin-text-muted)] font-medium">ของรางวัลทั้งหมด (4 ระดับ)</p>
              <p className="text-2xl font-bold mt-1 text-[var(--admin-text-heading)]">{stats.totalRewards} ชิ้น</p>
            </div>
            <Gift className="h-8 w-8 text-[var(--admin-text-muted)] opacity-35" />
          </CardContent>
        </Card>

        <Card className="rounded-[var(--admin-radius-card)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[var(--admin-text-muted)] font-medium">เปิดใช้งานในตู้ (Active)</p>
              <p className="text-2xl font-bold mt-1 text-[var(--admin-status-success)]">{stats.activeRewards} ชิ้น</p>
            </div>
            <Sparkles className="h-8 w-8 text-[var(--admin-status-success)] opacity-35" />
          </CardContent>
        </Card>

        <Card className="rounded-[var(--admin-radius-card)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[var(--admin-text-muted)] font-medium">ของรางวัลไม่จำกัดสต็อก</p>
              <p className="text-2xl font-bold mt-1 text-[var(--admin-status-info)]">{stats.unlimitedCount} ชิ้น</p>
            </div>
            <PackageCheck className="h-8 w-8 text-[var(--admin-status-info)] opacity-35" />
          </CardContent>
        </Card>

        <Card className="rounded-[var(--admin-radius-card)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[var(--admin-text-muted)] font-medium">ของรางวัลจำกัดสต็อก</p>
              <p className="text-2xl font-bold mt-1 text-[var(--admin-accent-amber)]">{stats.limitedCount} ชิ้น</p>
            </div>
            <Layers className="h-8 w-8 text-[var(--admin-accent-amber)] opacity-35" />
          </CardContent>
        </Card>
      </div>

      {/* ── Main Tabs: Rewards vs Cap Potions ─────────────────────────────── */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'rewards' | 'potions')} className="space-y-6">
        <TabsList className="bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] p-1 h-auto">
          <TabsTrigger value="rewards" className="gap-2 px-4 py-2 text-xs sm:text-sm">
            <Gift className="h-4 w-4" />
            ของรางวัลในตู้สุ่ม ({rewards.length})
          </TabsTrigger>
          <TabsTrigger value="potions" className="gap-2 px-4 py-2 text-xs sm:text-sm">
            <FlaskConical className="h-4 w-4 text-purple-400" />
            ขวดยาเพิ่มเพดาน ({potions.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rewards" className="space-y-4 mt-0">
          {/* ── Tier Switcher Tabs + Bulk Add Actions ─────────────────────────── */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {TIERS_DATA.map((tInfo) => {
                const isActiveTab = selectedTierTab === tInfo.key;
                const rateDisplay =
                  tierRates[tInfo.key] !== undefined ? `${tierRates[tInfo.key]}%` : tInfo.rate;
                return (
                  <button
                    key={tInfo.key}
                    type="button"
                    onClick={() => setSelectedTierTab(tInfo.key)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer',
                      isActiveTab
                        ? 'bg-[var(--admin-accent-primary)] text-white border-[var(--admin-accent-primary)] shadow-xs'
                        : 'bg-[var(--admin-surface-card)] text-[var(--admin-text-secondary)] border-[var(--admin-border-default)] hover:bg-[var(--admin-surface-hover)]'
                    )}
                  >
                    <span>{tInfo.name}</span>
                    <span
                      className={cn(
                        'font-mono text-[11px] px-1.5 rounded-full',
                        isActiveTab
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)]'
                      )}
                    >
                      {tierCounts[tInfo.key]} · {rateDisplay}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setSelectedTierTab('all')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer',
                  selectedTierTab === 'all'
                    ? 'bg-[var(--admin-accent-primary)] text-white border-[var(--admin-accent-primary)] shadow-xs'
                    : 'bg-[var(--admin-surface-card)] text-[var(--admin-text-secondary)] border-[var(--admin-border-default)] hover:bg-[var(--admin-surface-hover)]'
                )}
              >
                <span>ทั้งหมด</span>
                <span
                  className={cn(
                    'font-mono text-[11px] px-1.5 rounded-full',
                    selectedTierTab === 'all'
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)]'
                  )}
                >
                  {rewards.length}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsBulkAddOpen(true)}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] gap-1.5 text-xs"
              >
                <ListPlus className="h-4 w-4 text-[var(--admin-accent-amber)]" />
                เพิ่มหลายรายการ
              </Button>
              <Button
                size="sm"
                onClick={() => handleOpenDialog(selectedTierTab === 'all' ? 'common' : selectedTierTab)}
                className="h-9 rounded-[var(--admin-radius-control)] gap-1.5 text-xs bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white shadow-sm"
              >
                <Plus className="h-4 w-4" />
                เพิ่มของรางวัล
              </Button>
            </div>
          </div>

          {/* ── Search & Status Filter Toolbar ────────────────────────────────── */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <div className="flex-1 w-full">
              <AdminSearch
                placeholder="ค้นหาชื่อของรางวัล หรือชื่อในประวัติ..."
                value={searchQuery}
                onChange={setSearchQuery}
              />
            </div>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
              <SelectTrigger className="w-full sm:w-[175px] h-9 text-xs bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]">
                <SelectValue placeholder="กรองสถานะ" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">สถานะทั้งหมด</SelectItem>
                <SelectItem value="active">เปิดใช้งาน (Active)</SelectItem>
                <SelectItem value="inactive">ปิดใช้งาน (Inactive)</SelectItem>
                <SelectItem value="limited">เฉพาะสต็อกจำกัด</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* ── Pending Reorder Save Bar ──────────────────────────────────────── */}
          {pendingOrderIds && (
            <div className="sticky top-16 z-30 rounded-[var(--admin-radius-card)] border border-[var(--admin-status-warning-border)] bg-[var(--admin-status-warning-bg)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-md">
              <div className="text-xs font-semibold text-[var(--admin-status-warning-text)] flex items-center gap-2">
                <GripVertical className="w-4 h-4" />
                <span>มีการเปลี่ยนลำดับของรางวัล ({pendingOrderIds.length} รายการ) — กดบันทึกเพื่ออัปเดตทีเดียว</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPendingOrderIds(null)}
                  disabled={isSavingOrder}
                  className="h-8 text-xs rounded-[var(--admin-radius-control)]"
                >
                  ยกเลิก
                </Button>
                <Button
                  size="sm"
                  onClick={handleSaveOrder}
                  disabled={isSavingOrder}
                  className="h-8 text-xs gap-1.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSavingOrder ? 'กำลังบันทึก...' : 'บันทึกลำดับใหม่'}
                </Button>
              </div>
            </div>
          )}

          {/* ── Rewards Table (Single focused view + Drag & Drop + Inline Stock) ─ */}
          <AdminPageSection
            icon={Coins}
            title={
              selectedTierTab === 'all'
                ? `ของรางวัลทั้งหมด (${displayedRewards.length} รายการ)`
                : `${TIERS_DATA.find((t) => t.key === selectedTierTab)?.name ?? ''} (${displayedRewards.length} รายการ)`
            }
            description={
              canReorder
                ? 'ลากไอคอน ⋮⋮ เพื่อจัดลำดับหลายรายการในทีเดียว หรือคลิกที่ตัวเลขสต็อกเพื่อแก้ไขด่วน'
                : selectedTierTab === 'all'
                ? 'เลือกแท็บระดับ (God / Epic / Rare / Common) เพื่อลากจัดลำดับของรางวัล'
                : 'ล้างช่องค้นหา/ตัวกรองเพื่อเปิดใช้งานการลากจัดลำดับ'
            }
          >
            {isLoadingRewards ? (
              <AdminSkeletonTable rows={5} columns={7} />
            ) : displayedRewards.length === 0 ? (
              <AdminEmptyState
                icon={Gift}
                title="ไม่พบรายการของรางวัล"
                description={isFiltered ? 'ลองเปลี่ยนคำค้นหาหรือตัวกรองสถานะ' : 'เพิ่มของรางวัลชิ้นแรกในระดับนี้ได้เลย'}
                action={
                  !isFiltered ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenDialog(selectedTierTab === 'all' ? 'common' : selectedTierTab)}
                      className="h-9 rounded-[var(--admin-radius-control)] gap-1.5"
                    >
                      <Plus className="h-4 w-4" />
                      เพิ่มของรางวัล
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <DragDropContext onDragEnd={handleDragEnd}>
                <AdminDataTable>
                  <AdminTable>
                    <AdminTableHeader>
                      <AdminTableRow>
                        <AdminTableHead className="w-[42px]">
                          <Checkbox
                            checked={allVisibleSelected}
                            onCheckedChange={toggleSelectAllVisible}
                            aria-label="เลือกทั้งหมด"
                          />
                        </AdminTableHead>
                        <AdminTableHead className="w-[96px]">ลำดับ</AdminTableHead>
                        <AdminTableHead>ชื่อของรางวัล</AdminTableHead>
                        <AdminTableHead className="hidden md:table-cell">ชื่อในประวัติ</AdminTableHead>
                        <AdminTableHead className="w-[140px]">สต็อก (คลิกแก้ได้)</AdminTableHead>
                        <AdminTableHead className="w-[84px] text-center">สถานะ</AdminTableHead>
                        <AdminTableHead className="w-[96px] text-right">จัดการ</AdminTableHead>
                      </AdminTableRow>
                    </AdminTableHeader>
                    <Droppable droppableId="gacha-rewards-list" isDropDisabled={!canReorder}>
                      {(provided) => (
                        <AdminTableBody ref={provided.innerRef} {...provided.droppableProps}>
                          {displayedRewards.map((reward, index) => {
                            const isSelected = selectedIds.has(reward.id);
                            const tierMeta = TIERS_DATA.find((t) => t.key === reward.tier);

                            return (
                              <Draggable
                                key={String(reward.id)}
                                draggableId={String(reward.id)}
                                index={index}
                                isDragDisabled={!canReorder}
                              >
                                {(dragProvided, snapshot) => (
                                  <AdminTableRow
                                    ref={dragProvided.innerRef}
                                    {...dragProvided.draggableProps}
                                    className={cn(
                                      !reward.is_active && 'opacity-60',
                                      isSelected && 'bg-[var(--admin-accent-soft)]',
                                      snapshot.isDragging && 'shadow-lg bg-[var(--admin-surface-card)]'
                                    )}
                                  >
                                    {/* Checkbox */}
                                    <AdminTableCell>
                                      <Checkbox
                                        checked={isSelected}
                                        onCheckedChange={() => toggleSelectId(reward.id)}
                                        aria-label={`เลือก ${reward.name}`}
                                      />
                                    </AdminTableCell>

                                    {/* Drag Handle + Order */}
                                    <AdminTableCell>
                                      <div className="flex items-center gap-1">
                                        {canReorder ? (
                                          <>
                                            <span
                                              {...dragProvided.dragHandleProps}
                                              className="p-1 rounded cursor-grab active:cursor-grabbing text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] hover:bg-[var(--admin-surface-subtle)]"
                                              title="ลากเพื่อจัดลำดับ"
                                            >
                                              <GripVertical className="w-4 h-4" />
                                            </span>
                                            <div className="flex flex-col">
                                              <button
                                                type="button"
                                                onClick={() => handleMoveRow(index, -1)}
                                                disabled={index === 0}
                                                className="text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] disabled:opacity-25 cursor-pointer"
                                                title="เลื่อนขึ้น"
                                              >
                                                <ArrowUp className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handleMoveRow(index, 1)}
                                                disabled={index === displayedRewards.length - 1}
                                                className="text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] disabled:opacity-25 cursor-pointer"
                                                title="เลื่อนลง"
                                              >
                                                <ArrowDown className="w-3 h-3" />
                                              </button>
                                            </div>
                                          </>
                                        ) : null}
                                        <span className="font-mono text-xs text-[var(--admin-text-muted)]">
                                          #{index + 1}
                                        </span>
                                      </div>
                                    </AdminTableCell>

                                    {/* Name & Metadata */}
                                    <AdminTableCell>
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        {selectedTierTab === 'all' && tierMeta && (
                                          <AdminStatusBadge variant={tierMeta.badgeVariant} size="sm">
                                            {tierMeta.key.toUpperCase()}
                                          </AdminStatusBadge>
                                        )}
                                        <span className="font-medium text-sm text-[var(--admin-text-heading)]">
                                          {reward.name}
                                        </span>
                                        <AdminStatusBadge
                                          variant={reward.reward_type === 'auto' ? 'success' : 'info'}
                                          size="sm"
                                        >
                                          {reward.reward_type === 'auto' ? '⚡ Auto' : '🎁 Manual'}
                                        </AdminStatusBadge>
                                      </div>
                                      {reward.reward_type === 'auto' && reward.role_id && (
                                        <div className="text-xs text-[var(--admin-text-muted)] mt-0.5">
                                          ยศ: <code className="bg-[var(--admin-surface-subtle)] px-1 py-0.5 rounded">{reward.role_id}</code>
                                        </div>
                                      )}
                                      {reward.reward_type === 'auto' && reward.points_reward > 0 && (
                                        <div className="text-xs text-[var(--admin-status-success)] font-semibold mt-0.5">
                                          + {formatNumber(reward.points_reward)} แต้ม
                                        </div>
                                      )}
                                    </AdminTableCell>

                                    {/* History Name */}
                                    <AdminTableCell className="hidden md:table-cell text-xs text-[var(--admin-text-muted)] font-mono">
                                      {reward.history_name}
                                    </AdminTableCell>

                                    {/* Inline Quick Stock Edit */}
                                    <AdminTableCell>
                                      {inlineStockId === reward.id ? (
                                        <Input
                                          autoFocus
                                          type="number"
                                          min={0}
                                          placeholder="ว่าง = ∞"
                                          value={inlineStockValue}
                                          onChange={(e) => setInlineStockValue(e.target.value)}
                                          onBlur={() => handleSaveInlineStock(reward)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') handleSaveInlineStock(reward);
                                            if (e.key === 'Escape') setInlineStockId(null);
                                          }}
                                          className="h-8 w-24 text-xs font-mono"
                                        />
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setInlineStockId(reward.id);
                                            setInlineStockValue(reward.is_unlimited ? '' : String(reward.stock));
                                          }}
                                          className="text-left cursor-pointer hover:opacity-80 transition-opacity"
                                          title="คลิกเพื่อแก้ไขสต็อกด่วน"
                                        >
                                          {reward.is_unlimited ? (
                                            <AdminStatusBadge variant="neutral" size="sm" className="font-mono">
                                              ไม่จำกัด (∞)
                                            </AdminStatusBadge>
                                          ) : (
                                            <span
                                              className={cn(
                                                'text-xs font-mono font-bold underline decoration-dashed underline-offset-4',
                                                reward.stock <= 0
                                                  ? 'text-[var(--admin-status-danger)]'
                                                  : 'text-[var(--admin-text-body)]'
                                              )}
                                            >
                                              {reward.stock <= 0 ? '⚠️ หมด (0)' : `${reward.stock} ชิ้น`}
                                            </span>
                                          )}
                                        </button>
                                      )}
                                    </AdminTableCell>

                                    {/* Active Switch */}
                                    <AdminTableCell className="text-center">
                                      <Switch
                                        checked={reward.is_active}
                                        onCheckedChange={() => handleToggleActive(reward, reward.is_active)}
                                      />
                                    </AdminTableCell>

                                    {/* Row Actions */}
                                    <AdminTableCell className="text-right">
                                      <div className="flex items-center justify-end gap-1">
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-heading)]"
                                          onClick={() => handleOpenDialog(reward.tier, reward)}
                                          title="แก้ไขละเอียด"
                                        >
                                          <Edit2 className="h-4 w-4" />
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-status-danger)] hover:bg-[var(--admin-status-danger-bg)]"
                                          onClick={() => setDeletingReward(reward)}
                                          title="ลบ"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </Button>
                                      </div>
                                    </AdminTableCell>
                                  </AdminTableRow>
                                )}
                              </Draggable>
                            );
                          })}
                          {provided.placeholder}
                        </AdminTableBody>
                      )}
                    </Droppable>
                  </AdminTable>
                </AdminDataTable>
              </DragDropContext>
            )}
          </AdminPageSection>

          {/* ── Floating Bulk Action Bar ──────────────────────────────────────── */}
          {selectedIds.size > 0 && (
            <div className="sticky bottom-4 z-40 mx-auto max-w-3xl rounded-2xl border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--admin-text-primary)]">
                <span className="px-2 py-0.5 rounded-full bg-[var(--admin-accent-primary)] text-white font-mono">
                  {selectedIds.size}
                </span>
                <span>รายการที่เลือก</span>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] ml-1 cursor-pointer"
                  title="ล้างการเลือก"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsBulkEditOpen(true)}
                  className="h-8 text-xs gap-1.5 rounded-[var(--admin-radius-control)]"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  แก้ไขที่เลือก
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isBulkUpdatingActive}
                  onClick={() => handleBulkToggleActive(true)}
                  className="h-8 text-xs rounded-[var(--admin-radius-control)] text-[var(--admin-status-success-text)]"
                >
                  เปิดทั้งหมด
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isBulkUpdatingActive}
                  onClick={() => handleBulkToggleActive(false)}
                  className="h-8 text-xs rounded-[var(--admin-radius-control)]"
                >
                  ปิดทั้งหมด
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setIsBulkDeleteOpen(true)}
                  className="h-8 text-xs gap-1.5 rounded-[var(--admin-radius-control)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบที่เลือก ({selectedIds.size})
                </Button>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="potions" className="space-y-6 mt-0">
          <AdminPageSection
            icon={FlaskConical}
            title="คลังแม่แบบขวดยาเพิ่มเพดาน (Cap Potion Templates)"
            description="สร้างขวดยาบัฟเพิ่มแต้มรับวันนี้ / แต้มปัจจุบัน (กำหนด Emoji ID และวันหมดอายุได้) เพื่อนำไปเลือกผูกเป็นรางวัลในตู้สุ่ม"
            actions={
              <Button
                size="sm"
                onClick={() => handleOpenPotionDialog()}
                className="h-9 rounded-[var(--admin-radius-control)] gap-1.5 shadow-sm"
              >
                <Plus className="h-4 w-4" />
                สร้างขวดยาใหม่
              </Button>
            }
          >
            {isLoadingPotions ? (
              <AdminSkeletonTable rows={4} columns={6} />
            ) : potions.length === 0 ? (
              <AdminEmptyState
                icon={FlaskConical}
                title="ยังไม่มีแม่แบบขวดยาเพิ่มเพดาน"
                description="สร้างขวดยาชิ้นแรก (กำหนดประเภทบัฟ จำนวนที่เพิ่ม ระยะเวลา และ Emoji ID) จากนั้นนำไปผูกในแท็บของรางวัลตู้สุ่มได้เลย"
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleOpenPotionDialog()}
                    className="h-9 rounded-[var(--admin-radius-control)] gap-1.5"
                  >
                    <Plus className="h-4 w-4" />
                    สร้างขวดยาชิ้นแรก
                  </Button>
                }
              />
            ) : (
              <AdminDataTable>
                <AdminTable>
                  <AdminTableHeader>
                    <AdminTableRow>
                      <AdminTableHead className="w-[70px]">Emoji</AdminTableHead>
                      <AdminTableHead>ชื่อขวดยา / คำอธิบาย</AdminTableHead>
                      <AdminTableHead>ประเภทบัฟ & จำนวนที่เพิ่ม</AdminTableHead>
                      <AdminTableHead className="w-[140px]">ระยะเวลาบัฟ</AdminTableHead>
                      <AdminTableHead className="w-[150px]">หมดอายุหากไม่ใช้</AdminTableHead>
                      <AdminTableHead className="w-[90px] text-center">สถานะ</AdminTableHead>
                      <AdminTableHead className="w-[110px] text-right">จัดการ</AdminTableHead>
                    </AdminTableRow>
                  </AdminTableHeader>
                  <AdminTableBody>
                    {potions.map((potion) => (
                      <AdminTableRow key={potion.id} className={cn(!potion.is_active && 'opacity-60')}>
                        <AdminTableCell>
                          {potion.emoji_id && /^\d+$/.test(potion.emoji_id) ? (
                            <img
                              src={`https://cdn.discordapp.com/emojis/${potion.emoji_id}.${potion.emoji_animated ? 'gif' : 'webp'}?size=48`}
                              alt={potion.name}
                              className="h-7 w-7 object-contain"
                            />
                          ) : (
                            <span className="text-lg">🧪</span>
                          )}
                        </AdminTableCell>
                        <AdminTableCell>
                          <div className="font-medium text-sm text-[var(--admin-text-heading)]">{potion.name}</div>
                          {potion.description && (
                            <div className="text-xs text-[var(--admin-text-muted)] mt-0.5">{potion.description}</div>
                          )}
                          {potion.emoji_id && (
                            <div className="text-[11px] font-mono text-[var(--admin-text-muted)] mt-0.5">
                              Emoji ID: {potion.emoji_id}
                            </div>
                          )}
                        </AdminTableCell>
                        <AdminTableCell>
                          <AdminStatusBadge variant="info" size="sm">
                            {BUFF_TYPE_LABELS[potion.buff_type]}
                          </AdminStatusBadge>
                          <div className="text-xs mt-1 space-x-2">
                            {potion.daily_bonus > 0 && (
                              <span className="text-[var(--admin-status-success)] font-semibold">
                                +{formatNumber(potion.daily_bonus)} แต้ม/วัน
                              </span>
                            )}
                            {potion.max_bonus > 0 && (
                              <span className="text-[var(--admin-accent-amber)] font-semibold">
                                +{formatNumber(potion.max_bonus)} พื้นที่กระเป๋า
                              </span>
                            )}
                          </div>
                        </AdminTableCell>
                        <AdminTableCell className="text-xs font-mono text-[var(--admin-text-body)]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-purple-400" />
                            {potion.duration_days} วัน
                          </span>
                        </AdminTableCell>
                        <AdminTableCell className="text-xs font-mono text-[var(--admin-text-muted)]">
                          {potion.item_expire_days ? `ภายใน ${potion.item_expire_days} วัน` : 'ไม่หมดอายุ (∞)'}
                        </AdminTableCell>
                        <AdminTableCell className="text-center">
                          <Switch
                            checked={potion.is_active}
                            onCheckedChange={() => handleTogglePotionActive(potion, potion.is_active)}
                          />
                        </AdminTableCell>
                        <AdminTableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleOpenPotionDialog(potion)}
                              className="h-8 w-8"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeletingPotion(potion)}
                              className="h-8 w-8 text-[var(--admin-status-danger)] hover:text-[var(--admin-status-danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </AdminTableCell>
                      </AdminTableRow>
                    ))}
                  </AdminTableBody>
                </AdminTable>
              </AdminDataTable>
            )}
          </AdminPageSection>
        </TabsContent>
      </Tabs>

      {/* ── Dialog: ปรับอัตราการสุ่ม (Drop Rates) ─────────────────────────── */}
      <Dialog open={isRateDialogOpen} onOpenChange={setIsRateDialogOpen}>
        <DialogContent className="sm:max-w-[500px] rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--admin-accent-amber)]">
              <SlidersHorizontal className="h-5 w-5" />
              ปรับอัตราการสุ่มของขวัญ (Tier Drop Rates)
            </DialogTitle>
            <DialogDescription className="text-[var(--admin-text-muted)]">
              กำหนดโอกาสออกของรางวัลแต่ละระดับในตู้โยนเหรียญ โดยระบบจะคำนวณระดับ Common ให้อัตโนมัติจากส่วนที่เหลือ
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* God Tier */}
            <div className="p-3.5 rounded-[var(--admin-radius-card)] border border-[var(--admin-status-warning-border)] bg-[var(--admin-status-warning-bg)] space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="rate-god" className="font-bold text-[var(--admin-accent-amber)] flex items-center gap-1.5">
                  <Crown className="h-4 w-4" /> ระดับ God (สีทอง)
                </Label>
                <span className="text-xs font-mono text-[var(--admin-text-muted)]">เปอร์เซ็นต์ %</span>
              </div>
              <Input
                id="rate-god"
                type="number"
                step="0.0001"
                min="0"
                max="100"
                value={rateForm.god}
                onChange={(e) => setRateForm({ ...rateForm, god: parseFloat(e.target.value) || 0 })}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] font-mono"
              />
              <p className="text-xs text-[var(--admin-text-muted)]">ค่าเริ่มต้นตามเอกสาร: 0.07%</p>
            </div>

            {/* Epic Tier */}
            <div className="p-3.5 rounded-[var(--admin-radius-card)] border border-purple-500/30 bg-purple-500/5 space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="rate-epic" className="font-bold text-purple-500 dark:text-purple-400 flex items-center gap-1.5">
                  <Award className="h-4 w-4" /> ระดับ Epic (สีม่วง)
                </Label>
                <span className="text-xs font-mono text-[var(--admin-text-muted)]">เปอร์เซ็นต์ %</span>
              </div>
              <Input
                id="rate-epic"
                type="number"
                step="0.0001"
                min="0"
                max="100"
                value={rateForm.epic}
                onChange={(e) => setRateForm({ ...rateForm, epic: parseFloat(e.target.value) || 0 })}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] font-mono"
              />
              <p className="text-xs text-[var(--admin-text-muted)]">ค่าเริ่มต้นตามเอกสาร: 1.00%</p>
            </div>

            {/* Rare Tier */}
            <div className="p-3.5 rounded-[var(--admin-radius-card)] border border-[var(--admin-status-info-border)] bg-[var(--admin-status-info-bg)] space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="rate-rare" className="font-bold text-[var(--admin-status-info)] flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4" /> ระดับ Rare (สีฟ้า)
                </Label>
                <span className="text-xs font-mono text-[var(--admin-text-muted)]">เปอร์เซ็นต์ %</span>
              </div>
              <Input
                id="rate-rare"
                type="number"
                step="0.0001"
                min="0"
                max="100"
                value={rateForm.rare}
                onChange={(e) => setRateForm({ ...rateForm, rare: parseFloat(e.target.value) || 0 })}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] font-mono"
              />
              <p className="text-xs text-[var(--admin-text-muted)]">ค่าเริ่มต้นตามเอกสาร: 45.00%</p>
            </div>

            {/* Common Tier (Auto Calculated Remainder) */}
            {(() => {
              const sum = (Number(rateForm.god) || 0) + (Number(rateForm.epic) || 0) + (Number(rateForm.rare) || 0);
              const common = Math.max(0, parseFloat((100 - sum).toFixed(4)));
              const isOver = sum > 100;

              return (
                <div className={cn(
                  'p-3.5 rounded-[var(--admin-radius-card)] border space-y-1.5 transition-colors',
                  isOver
                    ? 'border-[var(--admin-status-danger-border)] bg-[var(--admin-status-danger-bg)]'
                    : 'border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)]'
                )}>
                  <div className="flex items-center justify-between">
                    <Label className={cn('font-bold flex items-center gap-1.5', isOver ? 'text-[var(--admin-status-danger)]' : 'text-[var(--admin-status-success)]')}>
                      <Flame className="h-4 w-4" /> ระดับ Common (สีเขียว) — ปลอบใจอัตโนมัติ
                    </Label>
                    <span className="text-xs font-mono font-bold text-[var(--admin-text-heading)]">
                      {isOver ? '⚠️ ผลรวมเกิน 100%' : `${common.toFixed(4)}%`}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--admin-text-muted)]">
                    {isOver
                      ? `ผลรวมปัจจุบัน ${sum.toFixed(4)}% เกิน 100%! กรุณาลดอัตราสุ่มของระดับอื่นลง`
                      : `คำนวณจากส่วนที่เหลือ (100% - ${(sum).toFixed(4)}%) = ${common.toFixed(4)}%`
                    }
                  </p>
                </div>
              );
            })()}
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setIsRateDialogOpen(false)}
              disabled={isSavingRates}
              className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
            >
              ยกเลิก
            </Button>
            <Button
              onClick={handleSaveTierRates}
              disabled={isSavingRates || ((Number(rateForm.god) || 0) + (Number(rateForm.epic) || 0) + (Number(rateForm.rare) || 0) > 100)}
              className="h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-amber)] hover:opacity-90 text-white font-semibold"
            >
              {isSavingRates ? 'กำลังบันทึก...' : 'บันทึกอัตราการสุ่ม'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Dialog: Add / Edit Reward (Redesigned Admin Design System) ─────── */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[560px] w-[95vw] max-h-[90vh] p-0 overflow-hidden flex flex-col rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          {/* Sticky Header */}
          <DialogHeader className="px-5 py-4 border-b border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] shrink-0">
            <div className="flex items-center justify-between gap-3 pr-6">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-warning-bg)] border border-[var(--admin-status-warning-border)] text-[var(--admin-status-warning-text)] flex items-center justify-center shrink-0">
                  <Gift className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <DialogTitle className="text-base font-bold text-[var(--admin-text-heading)] truncate">
                    {editingReward ? 'แก้ไขของรางวัล' : 'เพิ่มของรางวัลใหม่'}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[var(--admin-text-muted)] mt-0.5">
                    ตู้สุ่มโยนเหรียญ • ระดับ {rewardForm.tier.toUpperCase()}
                  </DialogDescription>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-medium text-[var(--admin-text-muted)]">
                  {rewardForm.is_active ? 'เปิดใช้งาน' : 'ปิดอยู่'}
                </span>
                <Switch
                  checked={rewardForm.is_active}
                  onCheckedChange={(checked) => setRewardForm({ ...rewardForm, is_active: checked })}
                />
              </div>
            </div>
          </DialogHeader>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Section 1: Tier & Type Quick Pills */}
            <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] p-4 space-y-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--admin-text-heading)]">ระดับของรางวัล (Tier)</Label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { key: 'god', label: '🌟 God' },
                      { key: 'epic', label: '🔮 Epic' },
                      { key: 'rare', label: '💎 Rare' },
                      { key: 'common', label: '🍃 Common' },
                    ] as const
                  ).map((item) => {
                    const active = rewardForm.tier === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setRewardForm({ ...rewardForm, tier: item.key })}
                        className={cn(
                          'h-9 rounded-[var(--admin-radius-control)] text-xs font-semibold border transition-colors cursor-pointer',
                          active
                            ? 'bg-[var(--admin-accent-primary)] text-white border-[var(--admin-accent-primary)] shadow-xs'
                            : 'bg-[var(--admin-surface-section)] text-[var(--admin-text-secondary)] border-[var(--admin-border-default)] hover:bg-[var(--admin-surface-hover)]'
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--admin-text-heading)]">รูปแบบการแจกรางวัล</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRewardForm({ ...rewardForm, reward_type: 'manual' })}
                    className={cn(
                      'p-2.5 rounded-[var(--admin-radius-control)] border text-left transition-colors cursor-pointer',
                      rewardForm.reward_type === 'manual'
                        ? 'bg-[var(--admin-status-info-bg)] border-[var(--admin-status-info-border)] text-[var(--admin-text-primary)]'
                        : 'bg-[var(--admin-surface-section)] border-[var(--admin-border-default)] text-[var(--admin-text-muted)] hover:bg-[var(--admin-surface-hover)]'
                    )}
                  >
                    <div className="text-xs font-bold">🎁 ติดต่อรับกับทีมงาน</div>
                    <div className="text-[11px] opacity-80 mt-0.5">Manual • อนุมัติส่งมอบเอง</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRewardForm({ ...rewardForm, reward_type: 'auto' })}
                    className={cn(
                      'p-2.5 rounded-[var(--admin-radius-control)] border text-left transition-colors cursor-pointer',
                      rewardForm.reward_type === 'auto'
                        ? 'bg-[var(--admin-status-success-bg)] border-[var(--admin-status-success-border)] text-[var(--admin-text-primary)]'
                        : 'bg-[var(--admin-surface-section)] border-[var(--admin-border-default)] text-[var(--admin-text-muted)] hover:bg-[var(--admin-surface-hover)]'
                    )}
                  >
                    <div className="text-xs font-bold">⚡ บอทแจกอัตโนมัติ</div>
                    <div className="text-[11px] opacity-80 mt-0.5">Auto • มอบแต้ม/ยศทันที</div>
                  </button>
                </div>
              </div>
            </div>

            {/* Section 2: Names */}
            <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] p-4 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="reward-name" className="text-xs font-semibold text-[var(--admin-text-heading)]">
                  ชื่อของรางวัล (แสดงในการ์ดตอนสุ่มได้) *
                </Label>
                <Input
                  id="reward-name"
                  placeholder="เช่น คูปองเกม RoV 110 คูปอง หรือ เงินรางวัล 20 บาท"
                  value={rewardForm.name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setRewardForm((prev) => ({
                      ...prev,
                      name: nextName,
                      history_name:
                        !editingReward && (!prev.history_name || prev.history_name === prev.name)
                          ? nextName
                          : prev.history_name,
                    }));
                  }}
                  className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] text-xs sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reward-history-name" className="text-xs font-semibold text-[var(--admin-text-heading)]">
                  ชื่อในประวัติ (สั้น กระชับ) *
                </Label>
                <Input
                  id="reward-history-name"
                  placeholder="เช่น RoV 110 หรือ เงินรางวัล 20 บาท"
                  value={rewardForm.history_name}
                  onChange={(e) => setRewardForm({ ...rewardForm, history_name: e.target.value })}
                  className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] text-xs sm:text-sm"
                />
              </div>
            </div>

            {/* Section 3: Auto Reward Options */}
            {rewardForm.reward_type === 'auto' && (
              <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-status-success-border)] p-4 space-y-3">
                <p className="text-xs font-bold text-[var(--admin-status-success-text)]">
                  ⚡ ตั้งค่าการแจกอัตโนมัติ
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="points-reward" className="text-xs text-[var(--admin-text-body)]">จำนวนแต้ม (Points)</Label>
                    <Input
                      id="points-reward"
                      type="number"
                      min={0}
                      placeholder="0"
                      value={rewardForm.points_reward}
                      onChange={(e) => setRewardForm({ ...rewardForm, points_reward: parseInt(e.target.value, 10) || 0 })}
                      className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="coins-reward" className="text-xs text-[var(--admin-text-body)]">เหรียญกาชา (Coins)</Label>
                    <Input
                      id="coins-reward"
                      type="number"
                      min={0}
                      placeholder="0"
                      value={rewardForm.coins_reward}
                      onChange={(e) => setRewardForm({ ...rewardForm, coins_reward: parseInt(e.target.value, 10) || 0 })}
                      className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="role-id" className="text-xs text-[var(--admin-text-body)]">Discord Role ID (กรณียกยศให้)</Label>
                  <Input
                    id="role-id"
                    placeholder="เช่น 1144676811838599188"
                    value={rewardForm.role_id}
                    onChange={(e) => setRewardForm({ ...rewardForm, role_id: e.target.value })}
                    className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] font-mono text-xs"
                  />
                  {rewardForm.role_id.trim() && (
                    <div className="mt-2 pt-2 border-t border-[var(--admin-border-subtle)] space-y-1">
                      <Label htmlFor="comp-points" className="text-xs text-[var(--admin-accent-amber)] font-medium">
                        แต้มชดเชยกรณียศซ้ำ
                      </Label>
                      <Input
                        id="comp-points"
                        type="number"
                        min={0}
                        placeholder="300"
                        value={rewardForm.duplicate_compensation_points}
                        onChange={(e) =>
                          setRewardForm({
                            ...rewardForm,
                            duplicate_compensation_points: parseInt(e.target.value, 10) || 0,
                          })
                        }
                        className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] font-mono text-xs"
                      />
                    </div>
                  )}
                </div>

                {potionsSupported && (
                  <div className="space-y-1.5">
                    <Label htmlFor="potion-reward" className="text-xs text-[var(--admin-text-body)]">
                      มอบขวดยาเพิ่มเพดาน (Cap Potion)
                    </Label>
                    <Select
                      value={rewardForm.potion_id || '__none__'}
                      onValueChange={(v) => setRewardForm({ ...rewardForm, potion_id: v === '__none__' ? '' : v })}
                    >
                      <SelectTrigger
                        id="potion-reward"
                        className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] text-xs"
                      >
                        <SelectValue placeholder="ไม่มอบขวดยา" />
                      </SelectTrigger>
                      <SelectContent className="rounded-[var(--admin-radius-card)]">
                        <SelectItem value="__none__">— ไม่มอบขวดยา —</SelectItem>
                        {potions
                          .filter((p) => p.is_active)
                          .map((p) => (
                            <SelectItem key={p.id} value={String(p.id)}>
                              🧪 {p.name} ({p.duration_days} วัน)
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}

            {/* Section 4: Stock */}
            <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label className="cursor-pointer text-xs font-semibold text-[var(--admin-text-heading)]">
                    ไม่จำกัดสต็อก (Unlimited Stock)
                  </Label>
                  <p className="text-xs text-[var(--admin-text-muted)]">
                    ปิดสวิตช์หากต้องการจำกัดจำนวนรางวัลที่ออกได้
                  </p>
                </div>
                <Switch
                  checked={rewardForm.is_unlimited}
                  onCheckedChange={(checked) =>
                    setRewardForm({ ...rewardForm, is_unlimited: checked, stock: checked ? -1 : 10 })
                  }
                />
              </div>

              {!rewardForm.is_unlimited && (
                <div className="space-y-2 pt-2.5 border-t border-[var(--admin-border-subtle)]">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="stock-count" className="text-xs text-[var(--admin-text-body)]">
                      จำนวนสต็อกคงเหลือ
                    </Label>
                    <div className="flex items-center gap-1">
                      {[1, 5, 10, 50].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setRewardForm({ ...rewardForm, stock: preset })}
                          className="px-2 py-0.5 rounded text-[11px] font-mono border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] hover:bg-[var(--admin-surface-hover)] cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Input
                    id="stock-count"
                    type="number"
                    min={0}
                    value={rewardForm.stock}
                    onChange={(e) => setRewardForm({ ...rewardForm, stock: parseInt(e.target.value, 10) || 0 })}
                    className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] font-mono text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Sticky Footer */}
          <DialogFooter className="px-5 py-3.5 border-t border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsDialogOpen(false)}
              className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]"
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleSaveReward}
              className="h-9 px-5 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary-hover)] text-white font-semibold"
            >
              {editingReward ? 'บันทึกการแก้ไข' : 'เพิ่มของรางวัล'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Dialog: Add / Edit Cap Potion ──────────────────────────────────── */}
      <Dialog open={isPotionDialogOpen} onOpenChange={setIsPotionDialogOpen}>
        <DialogContent className="sm:max-w-[540px] rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--admin-text-heading)]">
              <FlaskConical className="h-5 w-5 text-purple-400" />
              {editingPotion ? 'แก้ไขขวดยาเพิ่มเพดาน' : 'สร้างขวดยาเพิ่มเพดานใหม่'}
            </DialogTitle>
            <DialogDescription className="text-[var(--admin-text-muted)]">
              กำหนดคุณสมบัติบัฟ, Emoji ID สำหรับแสดงผลบน Discord และวันหมดอายุของขวดยา
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="potion-name" className="text-xs font-semibold text-[var(--admin-text-heading)]">ชื่อขวดยา</Label>
              <Input
                id="potion-name"
                placeholder="เช่น น้ำยาเร่งแต้มรายวัน +300 (3 วัน)"
                value={potionForm.name}
                onChange={(e) => setPotionForm({ ...potionForm, name: e.target.value })}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="potion-desc" className="text-xs font-semibold text-[var(--admin-text-heading)]">คำอธิบาย (ไม่บังคับ)</Label>
              <Input
                id="potion-desc"
                placeholder="เช่น เพิ่มโควต้าแต้มรับต่อวัน +300 แต้ม เป็นเวลา 3 วัน"
                value={potionForm.description}
                onChange={(e) => setPotionForm({ ...potionForm, description: e.target.value })}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
              />
            </div>

            {/* Emoji ID */}
            <div className="p-3.5 bg-[var(--admin-surface-subtle)] rounded-[var(--admin-radius-card)] space-y-2.5 border border-[var(--admin-border-default)]">
              <div className="flex items-center justify-between">
                <Label htmlFor="potion-emoji-id" className="text-xs font-semibold text-[var(--admin-text-heading)]">
                  Discord Emoji ID (สำหรับตกแต่งในบอท)
                </Label>
                {(() => {
                  const parsed = parseDiscordEmojiInput(potionForm.emoji_id);
                  if (parsed.emoji_id && /^\d+$/.test(parsed.emoji_id)) {
                    const isAnim = parsed.emoji_animated || potionForm.emoji_animated;
                    return (
                      <img
                        src={`https://cdn.discordapp.com/emojis/${parsed.emoji_id}.${isAnim ? 'gif' : 'webp'}?size=48`}
                        alt="preview"
                        className="h-6 w-6 object-contain"
                      />
                    );
                  }
                  return null;
                })()}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  id="potion-emoji-id"
                  placeholder="เช่น 1520439075100688614 หรือ <:name:id>"
                  value={potionForm.emoji_id}
                  onChange={(e) => setPotionForm({ ...potionForm, emoji_id: e.target.value })}
                  className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] font-mono text-xs"
                />
                <Input
                  id="potion-emoji-name"
                  placeholder="ชื่อ Emoji (เช่น potion_red)"
                  value={potionForm.emoji_name}
                  onChange={(e) => setPotionForm({ ...potionForm, emoji_name: e.target.value })}
                  className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] font-mono text-xs"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[var(--admin-text-muted)]">เป็นอิโมจิขยับได้ (Animated GIF)</span>
                <Switch
                  checked={potionForm.emoji_animated}
                  onCheckedChange={(checked) => setPotionForm({ ...potionForm, emoji_animated: checked })}
                />
              </div>
            </div>

            {/* Buff Type & Bonuses */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="potion-buff-type" className="text-xs font-semibold text-[var(--admin-text-heading)]">ประเภทการเพิ่มเพดาน</Label>
                <Select
                  value={potionForm.buff_type}
                  onValueChange={(v) => setPotionForm({ ...potionForm, buff_type: v as 'daily_cap' | 'max_cap' | 'both' })}
                >
                  <SelectTrigger id="potion-buff-type" className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-[var(--admin-radius-card)]">
                    <SelectItem value="daily_cap">📈 เพิ่มแต้มรับวันนี้ (Daily Cap)</SelectItem>
                    <SelectItem value="max_cap">🎒 เพิ่มแต้มปัจจุบัน / พื้นที่กระเป๋า (Max Cap)</SelectItem>
                    <SelectItem value="both">✨ เพิ่มทั้งสองอย่าง (Daily + Max Cap)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(potionForm.buff_type === 'daily_cap' || potionForm.buff_type === 'both') && (
                  <div className="space-y-1.5">
                    <Label htmlFor="potion-daily-bonus" className="text-xs text-[var(--admin-text-body)]">เพิ่มแต้มรับวันนี้ (+แต้ม/วัน)</Label>
                    <Input
                      id="potion-daily-bonus"
                      type="number"
                      min={0}
                      value={potionForm.daily_bonus}
                      onChange={(e) => setPotionForm({ ...potionForm, daily_bonus: parseInt(e.target.value, 10) || 0 })}
                      className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                    />
                  </div>
                )}

                {(potionForm.buff_type === 'max_cap' || potionForm.buff_type === 'both') && (
                  <div className="space-y-1.5">
                    <Label htmlFor="potion-max-bonus" className="text-xs text-[var(--admin-text-body)]">เพิ่มพื้นที่กระเป๋า (+แต้มสูงสุด)</Label>
                    <Input
                      id="potion-max-bonus"
                      type="number"
                      min={0}
                      value={potionForm.max_bonus}
                      onChange={(e) => setPotionForm({ ...potionForm, max_bonus: parseInt(e.target.value, 10) || 0 })}
                      className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Duration & Expiry */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="potion-duration" className="text-xs font-semibold text-[var(--admin-text-heading)]">ระยะเวลาบัฟเมื่อกดใช้ (วัน)</Label>
                <Input
                  id="potion-duration"
                  type="number"
                  min={1}
                  value={potionForm.duration_days}
                  onChange={(e) => setPotionForm({ ...potionForm, duration_days: parseInt(e.target.value, 10) || 1 })}
                  className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="potion-expire" className="text-xs font-semibold text-[var(--admin-text-heading)]">หมดอายุหากไม่กดใช้ (วัน)</Label>
                <Input
                  id="potion-expire"
                  type="number"
                  min={1}
                  placeholder="เว้นว่าง = ไม่หมดอายุ"
                  value={potionForm.item_expire_days}
                  onChange={(e) => setPotionForm({ ...potionForm, item_expire_days: e.target.value })}
                  className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <Label className="cursor-pointer text-xs font-semibold text-[var(--admin-text-heading)]">เปิดใช้งานแม่แบบขวดยานี้</Label>
              <Switch
                checked={potionForm.is_active}
                onCheckedChange={(checked) => setPotionForm({ ...potionForm, is_active: checked })}
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setIsPotionDialogOpen(false)}
              className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
            >
              ยกเลิก
            </Button>
            <Button
              onClick={handleSavePotion}
              className="h-9 rounded-[var(--admin-radius-control)]"
            >
              {editingPotion ? 'บันทึกการแก้ไข' : 'สร้างขวดยา'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Dialog: Confirm Delete Potion ──────────────────────────────────── */}
      <AdminConfirmDialog
        open={!!deletingPotion}
        onOpenChange={(open) => !open && setDeletingPotion(null)}
        title="ยืนยันการลบขวดยา"
        description={`คุณแน่ใจหรือไม่ว่าต้องการลบขวดยา "${deletingPotion?.name ?? ''}"? ของรางวัลในตู้ที่ผูกอยู่จะถูกยกเลิกการผูกอัตโนมัติ`}
        confirmLabel={isDeletingPotion ? 'กำลังลบ...' : 'ลบขวดยา'}
        cancelLabel="ยกเลิก"
        variant="destructive"
        onConfirm={handleDeletePotion}
        loading={isDeletingPotion}
      />

      {/* ── Bulk Modals (Bulk Add / Bulk Edit / Bulk Delete) ────────────────── */}
      <BulkAddRewardsModal
        open={isBulkAddOpen}
        onOpenChange={setIsBulkAddOpen}
        defaultTier={selectedTierTab === 'all' ? 'common' : selectedTierTab}
        existingTierCounts={tierCounts}
        onSaved={fetchRewards}
      />

      <BulkEditRewardsModal
        open={isBulkEditOpen}
        onOpenChange={setIsBulkEditOpen}
        selectedRewards={selectedRewardsList}
        onSaved={() => {
          setSelectedIds(new Set());
          fetchRewards();
        }}
      />

      <AdminConfirmDialog
        open={isBulkDeleteOpen}
        onOpenChange={setIsBulkDeleteOpen}
        title={`ยืนยันการลบ ${selectedIds.size} รายการ`}
        description={`คุณแน่ใจหรือไม่ว่าต้องการลบของรางวัลที่เลือกทั้งหมด ${selectedIds.size} รายการ? การกระทำนี้ไม่สามารถย้อนกลับได้`}
        confirmLabel={isBulkDeleting ? 'กำลังลบ...' : `ลบทั้งหมด (${selectedIds.size})`}
        cancelLabel="ยกเลิก"
        variant="destructive"
        onConfirm={handleBulkDelete}
        loading={isBulkDeleting}
      />

      {/* ── Dialog: Confirm Delete ─────────────────────────────────────────── */}
      <AdminConfirmDialog
        open={!!deletingReward}
        onOpenChange={(open) => !open && setDeletingReward(null)}
        title="ยืนยันการลบของรางวัล"
        description={`คุณแน่ใจหรือไม่ว่าต้องการลบ "${deletingReward?.name ?? ''}" ออกจากระดับ ${deletingReward?.tier?.toUpperCase() ?? ''}? การกระทำนี้ไม่สามารถย้อนกลับได้`}
        confirmLabel={isDeleting ? 'กำลังลบ...' : 'ลบของรางวัล'}
        cancelLabel="ยกเลิก"
        variant="destructive"
        onConfirm={handleDeleteReward}
        loading={isDeleting}
      />
    </div>
  );
}

export default CoinGachaManagement;
