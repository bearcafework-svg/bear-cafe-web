// ContractsManagement — สัญญาเช่า
//
// SQL:
// CREATE TABLE public.contracts (
//   id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
//   type TEXT NOT NULL CHECK (type IN ('house', 'role', 'personal_role')),
//   member_id TEXT NOT NULL,
//   start_at TIMESTAMPTZ NOT NULL,
//   end_at TIMESTAMPTZ,
//   room_link TEXT,
//   role_name TEXT,
//   discord_role_id TEXT,
//   operator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
//   operator_name TEXT,
//   edit_log JSONB DEFAULT '[]',
//   created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
//   updated_at TIMESTAMPTZ
// );

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { useAuth } from '@/lib/auth-context';
import { PRESET_DISCORD_ROLES } from '@/lib/discord-roles-preset';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { RichSelect, type RichSelectItem } from '@/components/ui/rich-select';
import {
  AdminPageSection,
  AdminToolbar,
  AdminSearch,
  AdminFilterBar,
  AdminStatusBadge,
  AdminPagination,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminSkeletonCards,
} from '@/components/admin/ui';
import {
  Plus, Home, User, Clock, Bell, Edit2, Search, RefreshCw,
  Loader2, CheckCircle2, X, Star, Link, Hash, Users, Calendar,
  AlertTriangle, Copy, History, HelpCircle, ArrowRight, Megaphone, Rocket, Trash2, Shield
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { DateTimePicker } from '@/components/ui/date-time-picker';

type ContractType = 'house' | 'personal_role' | 'boost_role' | 'ad';

interface Contract {
  id: string;
  type: 'house' | 'personal_role' | 'boost_role' | 'ad' | 'role'; // Keep 'role' in interface to filter legacy records
  member_id: string;
  start_at: string;
  end_at: string | null;
  room_link: string | null;
  role_name: string | null;
  discord_role_id: string | null;
  package_name?: string | null;
  channel_id?: string | null;
  channel_deleted_at?: string | null;
  operator_id: string | null;
  operator_name: string | null;
  created_at: string;
  updated_at: string | null;
  edit_log: Array<{ editor: string; avatar: string | null; timestamp: string; action?: string; tag?: string; note?: string }> | null;
}

const CONTRACT_EMOJIS: Record<ContractType, string> = {
  house: '🏡',
  personal_role: '🏅',
  boost_role: '🌸',
  ad: '📢',
};

function formatRemaining(endAt: string) {
  const diff = new Date(endAt).getTime() - Date.now();
  if (diff <= 0) return 'หมดอายุแล้ว';
  const totalMinutes = Math.floor(diff / 60000);
  const totalHours = Math.floor(totalMinutes / 60);
  const totalDays = Math.floor(totalHours / 24);
  const months = Math.floor(totalDays / 30);
  const days = totalDays % 30;
  const hours = totalHours % 24;
  const mins = totalMinutes % 60;

  if (months > 0 && days > 0) return `เหลือ ${months} เดือน ${days} วัน`;
  if (months > 0) return `เหลือ ${months} เดือน`;
  if (days > 0 && hours > 0) return `เหลือ ${days} วัน ${hours} ชม.`;
  if (days > 0) return `เหลือ ${days} วัน`;
  if (hours > 0 && mins > 0) return `เหลือ ${hours} ชม. ${mins} นาที`;
  if (hours > 0) return `เหลือ ${hours} ชม.`;
  return `เหลือ ${mins} นาที`;
}

// Helper to format remaining days purely as a number for internal color boundaries
function daysRemaining(endAt: string) {
  return (new Date(endAt).getTime() - Date.now()) / 86400000;
}

function formatElapsed(startAt: string) {
  const diff = Date.now() - new Date(startAt).getTime();
  const totalHours = Math.floor(diff / 3600000);
  const totalDays = Math.floor(totalHours / 24);
  const months = Math.floor(totalDays / 30);
  const days = totalDays % 30;
  const hours = totalHours % 24;
  if (months > 0 && days > 0) return `สร้างมาแล้ว ${months} เดือน ${days} วัน`;
  if (months > 0) return `สร้างมาแล้ว ${months} เดือน`;
  if (days > 0 && hours > 0) return `สร้างมาแล้ว ${days} วัน ${hours} ชม.`;
  if (days > 0) return `สร้างมาแล้ว ${days} วัน`;
  return `สร้างมาแล้ว ${hours} ชม.`;
}

function toLocalDatetimeValue(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Format date nicely for Thai display
function formatDateThai(isoString: string, includeTime = false) {
  const d = new Date(isoString);
  const formattedDate = d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  if (includeTime) {
    const formattedTime = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
    return `${formattedDate} เวลา ${formattedTime} น.`;
  }
  return formattedDate;
}



// ─── Add Dialog (Single screen visual configuration) ────────────────────────

interface AddDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  operatorId: string;
  operatorName: string;
}

interface DiscordRole { id: string; name: string; color: string | null; }

function AddDialog({ open, onClose, onSaved, operatorId, operatorName }: AddDialogProps) {
  const { toast } = useToast();
  const { user: authUser, session: authSession } = useAuth();
  const [type, setType] = useState<ContractType>('house');
  const [saving, setSaving] = useState(false);

  const [memberId, setMemberId] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [roomLink, setRoomLink] = useState('');
  const [packageName, setPackageName] = useState('');
  const [channelId, setChannelId] = useState('');

  // Promo Packages catalog
  const [promoPackages, setPromoPackages] = useState<string[]>([]);
  const [isCustomPackage, setIsCustomPackage] = useState(false);

  const promoPackageOptions = React.useMemo<RichSelectItem[]>(() => {
    const options: RichSelectItem[] = promoPackages.map((pkg) => ({
      id: `pkg-${pkg}`,
      label: pkg,
      value: pkg,
      description: `แพ็กเกจโฆษณาสำเร็จรูปจากคลังสินค้า (${pkg})`,
      icon: '📢',
      badge: 'แพ็กเกจโฆษณา',
      badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
    }));
    options.push({
      id: 'pkg-custom',
      label: 'กรอกชื่อแพ็กเกจด้วยตัวเอง',
      value: '__custom__',
      description: 'ระบุชื่อแพ็กเกจหรือรายละเอียดแคมเปญแบบกำหนดเอง',
      icon: '✏️',
      badge: 'กำหนดเอง',
      badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
    });
    return options;
  }, [promoPackages]);

  // End Date Dual Mode ('picker' | 'days')
  const [endMode, setEndMode] = useState<'picker' | 'days'>('picker');
  const [daysInput, setDaysInput] = useState('');

  const [discordRoles, setDiscordRoles] = useState<DiscordRole[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [roleSearch, setRoleSearch] = useState('');
  const [selectedDiscordRole, setSelectedDiscordRole] = useState<DiscordRole | null>(null);
  const [isResolvingCustomRole, setIsResolvingCustomRole] = useState(false);

  async function handleResolveDirectRoleId(roleId: string) {
    setIsResolvingCustomRole(true);
    try {
      const { data, error } = await supabase.functions.invoke('get-role-info', {
        body: { role_id: roleId }
      });
      if (!error && data?.id) {
        const resolved: DiscordRole = {
          id: data.id,
          name: data.name || `Role (${data.id})`,
          color: data.color || '#D97706',
        };
        setDiscordRoles(prev => [resolved, ...prev.filter(r => r.id !== resolved.id)]);
        setSelectedDiscordRole(resolved);
        toast({ title: 'ตรวจสอบยศ Discord สำเร็จ', description: `เลือกยศ "${data.name}" เรียบร้อย` });
        return;
      }
    } catch (e) {
      console.warn('Error resolving role via get-role-info:', e);
    } finally {
      setIsResolvingCustomRole(false);
    }

    const directRole: DiscordRole = {
      id: roleId,
      name: `Discord Role (${roleId})`,
      color: '#D97706',
    };
    setDiscordRoles(prev => [directRole, ...prev.filter(r => r.id !== directRole.id)]);
    setSelectedDiscordRole(directRole);
  }

  async function fetchDiscordRoles() {
    setRolesLoading(true);
    try {
      // 1. In local dev with mock session, use dev fallback roles without firing unauthorized network requests
      const isMockDev = import.meta.env.DEV && (
        !authSession ||
        authSession.access_token === 'mock-token' ||
        authUser?.id === 'mock-admin-id'
      );

      if (isMockDev) {
        setDiscordRoles([
          { id: 'dev-role-boost-1', name: '🌸 Server Booster (Dev Mock)', color: '#F47FFF' },
          { id: 'dev-role-boost-2', name: '🌸 Super Booster 2x (Dev Mock)', color: '#FF73FA' },
          { id: 'dev-role-vip-1', name: '🏅 VIP Member (Dev Mock)', color: '#FBBF24' },
          { id: 'dev-role-vip-2', name: '🏅 Elite Sponsor (Dev Mock)', color: '#3B82F6' },
        ]);
        toast({ title: 'โหมดพัฒนา (Local Dev)', description: 'โหลดรายการยศจำลองสำหรับการทดสอบหน้าเว็บ' });
        return;
      }

      // 2. Fetch active session and auto-refresh if token is expired or expiring soon (< 60s)
      let { data: { session } } = await supabase.auth.getSession();
      if (session?.expires_at && session.expires_at * 1000 < Date.now() + 60000) {
        const { data: refreshData } = await supabase.auth.refreshSession();
        if (refreshData?.session) {
          session = refreshData.session;
        }
      }

      const token = session?.access_token || authSession?.access_token;
      let fetchedRoles: DiscordRole[] = [];

      // 3. Try primary Edge Function if authenticated
      if (token && token !== 'mock-token') {
        try {
          const { data, error } = await supabase.functions.invoke('discord-roles', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!error && data?.roles && Array.isArray(data.roles) && data.roles.length > 0) {
            fetchedRoles = data.roles;
            try {
              localStorage.setItem('bear_cafe_discord_roles_cache', JSON.stringify(data.roles));
            } catch {}
          } else if (error) {
            console.warn('[ContractsManagement] discord-roles Edge Function returned error:', error);
          }
        } catch (callErr) {
          console.warn('[ContractsManagement] Failed calling discord-roles function:', callErr);
        }
      }

      // 4. Fallback Strategy 1: Load pre-cached verified Bear Cafe roles (including Server Booster)
      if (fetchedRoles.length === 0 && PRESET_DISCORD_ROLES && PRESET_DISCORD_ROLES.length > 0) {
        fetchedRoles = PRESET_DISCORD_ROLES.map(r => ({
          id: r.id,
          name: r.name,
          color: r.color || '#D97706',
        }));
      }

      // 5. Fallback Strategy 2: Load roles from database non_transferable_roles
      if (fetchedRoles.length === 0) {
        const { data: dbRoles } = await supabase
          .from('non_transferable_roles')
          .select('discord_role_id, role_name')
          .order('role_name', { ascending: true });

        if (dbRoles && dbRoles.length > 0) {
          fetchedRoles = dbRoles.map((r: any) => ({
            id: r.discord_role_id,
            name: r.role_name,
            color: '#D97706',
          }));
        }
      }

      // 5. Fallback Strategy 2: Load roles from localStorage cache
      if (fetchedRoles.length === 0) {
        try {
          const cached = localStorage.getItem('bear_cafe_discord_roles_cache');
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed) && parsed.length > 0) {
              fetchedRoles = parsed;
            }
          }
        } catch {}
      }

      if (fetchedRoles.length > 0) {
        setDiscordRoles(fetchedRoles);
      } else {
        if (import.meta.env.DEV) {
          setDiscordRoles([
            { id: 'dev-role-boost-1', name: '🌸 Server Booster (Dev Fallback)', color: '#F47FFF' },
            { id: 'dev-role-boost-2', name: '🌸 Super Booster 2x (Dev Fallback)', color: '#FF73FA' },
            { id: 'dev-role-vip-1', name: '🏅 VIP Member (Dev Fallback)', color: '#FBBF24' },
            { id: 'dev-role-vip-2', name: '🏅 Elite Sponsor (Dev Fallback)', color: '#3B82F6' },
          ]);
        } else {
          toast({
            title: 'ไม่สามารถดึงยศอัตโนมัติได้',
            description: 'คุณยังสามารถระบุหรือค้นหาด้วย Discord Role ID ได้โดยตรง',
          });
        }
      }
    } catch (e: any) {
      console.warn('[ContractsManagement] Error loading discord roles:', e);
      try {
        const { data: dbRoles } = await supabase
          .from('non_transferable_roles')
          .select('discord_role_id, role_name')
          .limit(100);
        if (dbRoles && dbRoles.length > 0) {
          setDiscordRoles(
            dbRoles.map((r: any) => ({
              id: r.discord_role_id,
              name: r.role_name,
              color: '#D97706',
            }))
          );
        }
      } catch {}
    } finally {
      setRolesLoading(false);
    }
  }

  useEffect(() => {
    if (open && (type === 'personal_role' || type === 'boost_role') && discordRoles.length === 0) {
      fetchDiscordRoles();
    }
  }, [open, type]);

  useEffect(() => {
    if (open) {
      (supabase as any)
        .from('product_catalog')
        .select('display_name')
        .eq('product_type', 'promo_package')
        .eq('is_active', true)
        .order('display_name', { ascending: true })
        .then(({ data, error }: any) => {
          if (!error && data) {
            setPromoPackages(data.map((p: any) => p.display_name));
          }
        });
    }
  }, [open]);

  const handleDaysChange = (val: string) => {
    setDaysInput(val);
    const num = parseFloat(val);
    if (!isNaN(num) && num > 0 && startAt) {
      const startDate = new Date(startAt);
      const endDate = new Date(startDate.getTime() + num * 86400000);
      setEndAt(toLocalDatetimeValue(endDate.toISOString()));
    }
  };

  useEffect(() => {
    if (endMode === 'days' && daysInput && startAt) {
      handleDaysChange(daysInput);
    }
  }, [startAt]);

  const filteredDiscordRoles = discordRoles.filter(r =>
    !roleSearch ||
    r.name.toLowerCase().includes(roleSearch.toLowerCase()) ||
    r.id.includes(roleSearch.trim())
  );

  function reset() {
    setType('house'); setMemberId(''); setStartAt(''); setEndAt('');
    setRoomLink(''); setRoleSearch(''); setPackageName(''); setChannelId('');
    setEndMode('picker'); setDaysInput(''); setIsCustomPackage(false);
    setSelectedDiscordRole(null);
  }

  function handleClose() { reset(); onClose(); }

  async function handleSave() {
    if (!memberId.trim() || !startAt) {
      toast({ title: 'กรุณากรอกข้อมูลให้ครบ', variant: 'destructive' }); return;
    }
    if ((type === 'personal_role' || type === 'boost_role') && !selectedDiscordRole) {
      toast({ title: 'กรุณาเลือกยศ Discord', variant: 'destructive' }); return;
    }
    if (type === 'ad' && !packageName.trim()) {
      toast({ title: 'กรุณากรอก/เลือกชื่อแพ็กเกจโฆษณา', variant: 'destructive' }); return;
    }
    setSaving(true);

    const inputId = memberId.trim();
    let resolvedMemberId = inputId;

    try {
      const { data: profileData } = await supabase
        .from('profiles')
        .select('discord_id')
        .or(`discord_id.eq."${inputId}",username.ilike."${inputId}",discord_username.ilike."${inputId}"`)
        .maybeSingle();

      if (profileData) {
        resolvedMemberId = profileData.discord_id;
      } else {
        const isNumeric = /^\d+$/.test(inputId);
        if (!isNumeric) {
          toast({
            title: 'ไม่พบผู้ใช้',
            description: 'ไม่พบชื่อผู้ใช้หรือข้อมูลที่ระบุในระบบ กรุณาตรวจสอบหรือใช้ Discord ID (ตัวเลข) เท่านั้น',
            variant: 'destructive'
          });
          setSaving(false);
          return;
        }
      }
    } catch (e) {
      console.error('Error resolving member ID:', e);
    }

    const isRoleType = (type === 'personal_role' || type === 'boost_role');

    const payload: Record<string, unknown> = {
      type,
      member_id: resolvedMemberId,
      start_at: new Date(startAt).toISOString(),
      end_at: endAt ? new Date(endAt).toISOString() : null,
      room_link: !isRoleType && roomLink.trim() ? roomLink.trim() : null,
      role_name: isRoleType ? selectedDiscordRole?.name ?? null : null,
      discord_role_id: isRoleType ? selectedDiscordRole?.id ?? null : null,
      package_name: type === 'ad' ? packageName.trim() : null,
      channel_id: type === 'ad' ? (channelId.trim() || null) : null,
      channel_deleted_at: null,
      operator_id: operatorId,
      operator_name: operatorName,
      edit_log: [],
    };
    const { data: insertedContract, error } = await (supabase as any).from('contracts').insert(payload).select().maybeSingle();
    setSaving(false);
    if (error) { toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' }); return; }

    // If role type contract, grant Discord role immediately!
    if (isRoleType && payload.discord_role_id && payload.member_id) {
      try {
        const { data: syncRes, error: syncErr } = await supabase.functions.invoke('sync-contract-roles', {
          body: {
            action: 'grant',
            contract_id: insertedContract?.id,
            member_id: payload.member_id,
            role_id: payload.discord_role_id,
          }
        });
        if (syncErr || !syncRes?.success) {
          const syncErrorMsg =
            syncRes?.message ||
            (syncErr
              ? await getEdgeFunctionErrorMessage(syncErr, 'โปรดตรวจสอบสิทธิ์บอท Discord ในเซิร์ฟเวอร์')
              : 'โปรดตรวจสอบสิทธิ์บอท Discord ในเซิร์ฟเวอร์');
          toast({
            title: 'บันทึกสัญญาสำเร็จ แต่ไม่สามารถมอบยศ Discord ได้',
            description: syncErrorMsg,
            variant: 'destructive',
          });
        } else {
          toast({ title: 'เพิ่มสัญญาและมอบยศ Discord ให้สมาชิกสำเร็จ 🎉' });
        }
      } catch (err) {
        toast({
          title: 'เพิ่มสัญญาสำเร็จ แต่เกิดข้อผิดพลาดขณะเชื่อมต่อ Discord API',
          description: await getEdgeFunctionErrorMessage(err),
          variant: 'destructive',
        });
      }
    } else {
      toast({ title: 'เพิ่มสัญญาสำเร็จ' });
    }
    reset(); onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={v => !v && handleClose()}>
      <DialogContent className="max-w-lg bg-[var(--admin-surface-section)] border border-[var(--admin-border-default)] rounded-[var(--admin-radius-modal)] p-6 shadow-xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold text-[var(--admin-text-heading)] flex items-center gap-2.5">
            <Plus className="w-6 h-6 text-[var(--admin-accent-amber)]" />
            เพิ่มสัญญาเช่าใหม่
          </DialogTitle>
          <DialogDescription className="text-sm text-[var(--admin-text-muted)]">
            ระบุประเภทและรายละเอียดสัญญาเพื่อลงทะเบียนในระบบ
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Card Selector for Contract Type */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setType('house')}
              className={cn(
                'flex flex-col items-center gap-1.5 p-2.5 rounded-[var(--admin-radius-card)] border-2 transition-all text-center justify-center min-h-[80px] cursor-pointer',
                type === 'house'
                  ? 'border-[var(--admin-accent-amber)] bg-[var(--admin-accent-amber-soft)] text-[var(--admin-text-heading)] shadow-sm font-bold'
                  : 'border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-muted)] hover:border-[var(--admin-accent-amber)]/50'
              )}
            >
              <span className="text-2xl shrink-0 select-none">🏡</span>
              <span className="text-xs font-bold">เช่าบ้าน</span>
            </button>

            <button
              type="button"
              onClick={() => setType('personal_role')}
              className={cn(
                'flex flex-col items-center gap-1.5 p-2.5 rounded-[var(--admin-radius-card)] border-2 transition-all text-center justify-center min-h-[80px] cursor-pointer',
                type === 'personal_role'
                  ? 'border-[var(--admin-status-warning)] bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning)] shadow-sm font-bold'
                  : 'border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-muted)] hover:border-[var(--admin-status-warning-border)]'
              )}
            >
              <span className="text-2xl shrink-0 select-none">🏅</span>
              <span className="text-xs font-bold">ยศส่วนตัว</span>
            </button>

            <button
              type="button"
              onClick={() => setType('boost_role')}
              className={cn(
                'flex flex-col items-center gap-1.5 p-2.5 rounded-[var(--admin-radius-card)] border-2 transition-all text-center justify-center min-h-[80px] cursor-pointer',
                type === 'boost_role'
                  ? 'border-purple-500 bg-purple-500/10 text-purple-600 dark:text-purple-300 shadow-sm font-bold'
                  : 'border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-muted)] hover:border-purple-400/50'
              )}
            >
              <span className="text-2xl shrink-0 select-none">🌸</span>
              <span className="text-xs font-bold">ยศบูสต์</span>
            </button>

            <button
              type="button"
              onClick={() => setType('ad')}
              className={cn(
                'flex flex-col items-center gap-1.5 p-2.5 rounded-[var(--admin-radius-card)] border-2 transition-all text-center justify-center min-h-[80px] cursor-pointer',
                type === 'ad'
                  ? 'border-[var(--admin-status-info)] bg-[var(--admin-status-info-bg)] text-[var(--admin-status-info)] shadow-sm font-bold'
                  : 'border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-muted)] hover:border-[var(--admin-status-info-border)]'
              )}
            >
              <span className="text-2xl shrink-0 select-none">📢</span>
              <span className="text-xs font-bold">โฆษณา</span>
            </button>
          </div>

          {/* Form Fields */}
          <div className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label className="text-sm font-bold text-[var(--admin-text-heading)]">Discord Member ID</Label>
              <Input
                value={memberId}
                onChange={e => setMemberId(e.target.value)}
                placeholder="ป้อน Discord User ID (ตัวเลข)"
                className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] h-9 text-sm font-medium"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-bold text-[var(--admin-text-heading)]">วันที่เริ่มต้นสัญญา</Label>
              <DateTimePicker
                value={startAt}
                onChange={setStartAt}
                className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)]"
              />
            </div>

            {/* End Date Dual Input Mode */}
            <div className="space-y-2 pt-2 border-t border-dashed border-[var(--admin-border-subtle)]">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Label className="text-sm font-bold text-[var(--admin-text-heading)]">วันที่สิ้นสุดสัญญา (ถ้ามี)</Label>
                <div className="flex items-center gap-1 bg-[var(--admin-surface-subtle)] p-1 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setEndMode('picker')}
                    className={cn('px-2.5 py-1 rounded-[var(--admin-radius-control)] text-xs font-bold transition-all cursor-pointer', endMode === 'picker' ? 'bg-[var(--admin-surface-card)] shadow-sm text-[var(--admin-text-heading)]' : 'text-[var(--admin-text-muted)]')}
                  >
                    📅 เลือกปฏิทิน
                  </button>
                  <button
                    type="button"
                    onClick={() => setEndMode('days')}
                    className={cn('px-2.5 py-1 rounded-[var(--admin-radius-control)] text-xs font-bold transition-all cursor-pointer', endMode === 'days' ? 'bg-[var(--admin-surface-card)] shadow-sm text-[var(--admin-text-heading)]' : 'text-[var(--admin-text-muted)]')}
                  >
                    ⏱️ ระบุจำนวนวัน
                  </button>
                </div>
              </div>

              {endMode === 'picker' ? (
                <DateTimePicker
                  value={endAt}
                  onChange={setEndAt}
                  className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)]"
                />
              ) : (
                <div className="space-y-2.5 bg-[var(--admin-surface-subtle)] p-3 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-subtle)]">
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min="1"
                      placeholder="เช่น 2 หรือ 7 หรือ 30"
                      value={daysInput}
                      onChange={e => handleDaysChange(e.target.value)}
                      className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] text-sm h-9 w-40 font-bold"
                    />
                    <span className="text-sm font-bold text-[var(--admin-text-heading)]">วัน</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[1, 2, 3, 7, 14, 30, 90, 365].map((d) => (
                      <Button
                        key={d}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleDaysChange(String(d))}
                        className={cn('h-8 px-2.5 text-xs font-bold rounded-[var(--admin-radius-control)] cursor-pointer', daysInput === String(d) ? 'bg-[var(--admin-accent-amber)] text-white border-[var(--admin-accent-amber)]' : 'border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]')}
                      >
                        +{d} วัน
                      </Button>
                    ))}
                  </div>
                  {endAt && (
                    <p className="text-xs text-[var(--admin-status-success)] font-bold pt-0.5">
                      ✓ วันสิ้นสุด: {formatDateThai(endAt, true)}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Fields for House */}
            {type === 'house' && (
              <div className="space-y-1.5">
                <Label className="text-sm font-bold text-[var(--admin-text-heading)]">Room Link (ช่อง Discord)</Label>
                <Input
                  value={roomLink}
                  onChange={e => setRoomLink(e.target.value)}
                  placeholder="https://discord.com/channels/..."
                  className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] text-sm font-medium h-9"
                />
              </div>
            )}

            {/* Fields for Ad */}
            {type === 'ad' && (
              <div className="space-y-3 bg-[var(--admin-status-info-bg)] p-3.5 rounded-[var(--admin-radius-card)] border border-[var(--admin-status-info-border)]">
                <div className="space-y-1.5">
                  <Label className="text-sm font-bold text-[var(--admin-text-heading)]">ชื่อแพ็กเกจโฆษณา</Label>
                  {promoPackages.length > 0 && !isCustomPackage ? (
                    <div className="space-y-1.5">
                      <RichSelect
                        data={promoPackageOptions}
                        value={packageName}
                        onValueChange={(val) => {
                          if (val === '__custom__') {
                            setIsCustomPackage(true);
                            setPackageName('');
                          } else {
                            setPackageName(val);
                          }
                        }}
                        placeholder="เลือกแพ็กเกจจาก Catalog..."
                        triggerClassName="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] text-sm h-9 font-bold"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {promoPackages.length > 0 && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => setIsCustomPackage(false)}
                            className="text-xs text-[var(--admin-status-info)] hover:underline font-bold"
                          >
                            ← เลือกแพ็กเกจจาก Catalog
                          </button>
                        </div>
                      )}
                      <Input
                        value={packageName}
                        onChange={e => setPackageName(e.target.value)}
                        placeholder="เช่น แพ็ก Banner A"
                        className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] h-9 text-sm font-medium"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-bold text-[var(--admin-text-heading)] flex items-center gap-1.5">
                      <Hash className="w-4 h-4 text-[var(--admin-status-info)]" />
                      Discord Channel ID (ห้องโฆษณา)
                    </Label>
                    <span className="text-xs text-[var(--admin-text-muted)] font-medium">ไม่บังคับ</span>
                  </div>
                  <Input
                    value={channelId}
                    onChange={e => setChannelId(e.target.value)}
                    placeholder="เช่น 123456789012345678"
                    className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] text-sm font-mono h-9"
                  />
                  <p className="text-xs text-[var(--admin-text-muted)]">
                    💡 เมื่อถึงเวลาสิ้นสุดสัญญา ระบบจะทำการลบห้อง Discord นี้ทิ้งโดยอัตโนมัติทันที
                  </p>
                </div>
              </div>
            )}

            {/* Fields for Personal Role & Boost Role */}
            {(type === 'personal_role' || type === 'boost_role') && (
              <div className="space-y-3 bg-[var(--admin-surface-subtle)] p-3.5 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-subtle)]">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <Label className="text-sm font-bold text-[var(--admin-text-heading)]">
                    เชื่อมโยงยศ Discord ({type === 'boost_role' ? 'ยศบูสต์' : 'ยศส่วนตัว'})
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={fetchDiscordRoles}
                    disabled={rolesLoading}
                    className="h-8 rounded-[var(--admin-radius-control)] text-xs font-bold gap-1.5 px-2.5 border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-muted)] cursor-pointer"
                  >
                    <RefreshCw className={cn('w-3.5 h-3.5', rolesLoading && 'animate-spin')} />
                    ซิงค์ยศจาก Discord
                  </Button>
                </div>

                <div className="relative">
                  <Search className="absolute left-3 top-2.5 w-4 h-4 text-[var(--admin-text-muted)]" />
                  <Input
                    className="pl-9 h-9 text-xs font-medium bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]"
                    placeholder="ค้นหาชื่อบทบาท/ยศ หรือพิมพ์ Role ID..."
                    value={roleSearch}
                    onChange={e => setRoleSearch(e.target.value)}
                  />
                </div>

                {type === 'boost_role' && !selectedDiscordRole && discordRoles.some(r => r.id === '1144577398583599218') && (
                  <button
                    type="button"
                    onClick={() => {
                      const booster = discordRoles.find(r => r.id === '1144577398583599218');
                      if (booster) setSelectedDiscordRole(booster);
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-[var(--admin-radius-control)] bg-fuchsia-500/10 border border-fuchsia-500/30 text-fuchsia-800 dark:text-fuchsia-300 hover:bg-fuchsia-500/20 text-xs font-bold transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="text-base">🌸</span>
                      ยศบูสต์เซิร์ฟเวอร์หลัก: <span className="font-semibold">① 𝐁𝐎𝐎𝐒𝐓𝐄𝐑 — นายทุนคาเฟ่หมี ✦</span>
                    </span>
                    <span className="text-xs font-bold shrink-0">คลิกเลือกทันที</span>
                  </button>
                )}

                {/^\d{17,20}$/.test(roleSearch.trim()) && !discordRoles.some(r => r.id === roleSearch.trim()) && (
                  <button
                    type="button"
                    disabled={isResolvingCustomRole}
                    onClick={() => handleResolveDirectRoleId(roleSearch.trim())}
                    className="w-full flex items-center justify-between p-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-warning-bg)] border border-[var(--admin-status-warning-border)] text-[var(--admin-status-warning)] hover:opacity-90 text-xs font-bold transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {isResolvingCustomRole ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      ใช้ Role ID นี้โดยตรง: <span className="font-mono">{roleSearch.trim()}</span>
                    </span>
                    <span className="text-xs font-semibold shrink-0">คลิกเพื่อเลือกและดึงข้อมูลยศ</span>
                  </button>
                )}

                {rolesLoading ? (
                  <div className="flex justify-center py-5">
                    <Loader2 className="w-6 h-6 animate-spin text-[var(--admin-accent-amber)]" />
                  </div>
                ) : (
                  <div className="max-h-40 overflow-y-auto rounded-[var(--admin-radius-control)] border bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] divide-y divide-[var(--admin-border-subtle)] text-sm">
                    {filteredDiscordRoles.length === 0 ? (
                      <p className="text-xs text-[var(--admin-text-muted)] text-center py-5">
                        {discordRoles.length === 0 ? 'กดปุ่มซิงค์ด้านบนเพื่อโหลดยศ' : 'ไม่พบยศที่ตรงกัน'}
                      </p>
                    ) : filteredDiscordRoles.map(r => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedDiscordRole(r)}
                        className={cn(
                          'w-full flex items-center gap-2.5 px-3.5 py-2 text-left hover:bg-[var(--admin-surface-subtle)] transition-colors cursor-pointer',
                          selectedDiscordRole?.id === r.id && 'bg-[var(--admin-accent-amber-soft)] font-bold'
                        )}
                      >
                        {r.color ? (
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                        ) : (
                          <span className="w-2.5 h-2.5 rounded-full bg-[var(--admin-border-default)] shrink-0" />
                        )}
                        <span className="truncate flex-1 font-semibold text-sm">{r.name}</span>
                        {selectedDiscordRole?.id === r.id && (
                          <CheckCircle2 className="w-4 h-4 text-[var(--admin-accent-amber)] shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {selectedDiscordRole && (
                  <div className="text-xs font-bold text-[var(--admin-text-muted)] flex items-center gap-2">
                    <span>ยศที่เลือก:</span>
                    <AdminStatusBadge variant="warning" size="sm">
                      {selectedDiscordRole.name}
                    </AdminStatusBadge>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 pt-3">
          <Button variant="outline" onClick={handleClose} className="rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] h-9 px-4 text-sm font-bold cursor-pointer">ยกเลิก</Button>
          <Button
            onClick={handleSave}
            disabled={saving}
            className="rounded-[var(--admin-radius-control)] font-bold h-9 px-5 shadow-sm transition-all cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
            บันทึกสัญญา
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Edit Dialog (House details only) ─────────────────────────────────────────

interface EditDialogProps {
  contract: Contract;
  onClose: () => void;
  onSaved: () => void;
  operatorName: string;
  operatorAvatar: string | null;
}

function EditDialog({ contract, onClose, onSaved, operatorName, operatorAvatar }: EditDialogProps) {
  const { toast } = useToast();
  const [endAt, setEndAt] = useState(contract.end_at ? toLocalDatetimeValue(contract.end_at) : '');
  const [roomLink, setRoomLink] = useState(contract.room_link ?? '');
  const [packageName, setPackageName] = useState(contract.package_name ?? '');
  const [channelId, setChannelId] = useState(contract.channel_id ?? '');
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    const newLog = [
      ...(contract.edit_log ?? []),
      { editor: operatorName, avatar: operatorAvatar, timestamp: new Date().toISOString() },
    ];
    const updatePayload: Record<string, any> = {
      end_at: endAt ? new Date(endAt).toISOString() : null,
      updated_at: new Date().toISOString(),
      edit_log: newLog,
    };
    if (contract.type === 'house') {
      updatePayload.room_link = roomLink.trim() || null;
    } else if (contract.type === 'ad') {
      updatePayload.package_name = packageName.trim() || null;
      updatePayload.channel_id = channelId.trim() || null;
    }

    const { error } = await (supabase as any).from('contracts').update(updatePayload).eq('id', contract.id);
    setSaving(false);
    if (error) { toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'แก้ไขสำเร็จ' });
    onSaved();
  }

  const isAd = contract.type === 'ad';

  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-md bg-[var(--admin-surface-section)] border border-[var(--admin-border-default)] rounded-[var(--admin-radius-modal)] p-6 shadow-xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold text-[var(--admin-text-heading)] flex items-center gap-2.5">
            <span className="text-xl select-none">{CONTRACT_EMOJIS[contract.type as ContractType] || '📜'}</span>
            {contract.type === 'house'
              ? 'แก้ไขสัญญาเช่าบ้าน'
              : contract.type === 'personal_role'
                ? 'แก้ไขสัญญายศส่วนตัว'
                : contract.type === 'boost_role'
                  ? 'แก้ไขสัญญายศบูสต์'
                  : 'แก้ไขสัญญาโฆษณา'}
          </DialogTitle>
          <DialogDescription className="text-sm font-semibold text-[var(--admin-text-muted)]">
            สมาชิก ID: {contract.member_id}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label className="text-sm font-bold text-[var(--admin-text-heading)]">วันที่สิ้นสุดสัญญา</Label>
            <DateTimePicker
              value={endAt}
              onChange={setEndAt}
              className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)]"
            />
          </div>
          
          {!isAd ? (
            <div className="space-y-1.5">
              <Label className="text-sm font-bold text-[var(--admin-text-heading)]">Room Link (ช่อง Discord)</Label>
              <Input
                value={roomLink}
                onChange={e => setRoomLink(e.target.value)}
                placeholder="https://discord.com/channels/..."
                className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] text-sm font-medium h-9"
              />
            </div>
          ) : (
            <div className="space-y-3 bg-[var(--admin-status-info-bg)] p-3.5 rounded-[var(--admin-radius-card)] border border-[var(--admin-status-info-border)]">
              <div className="space-y-1.5">
                <Label className="text-sm font-bold text-[var(--admin-text-heading)]">ชื่อแพ็กเกจโฆษณา</Label>
                <Input
                  value={packageName}
                  onChange={e => setPackageName(e.target.value)}
                  placeholder="เช่น แพ็ก Banner A"
                  className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] text-sm font-medium h-9"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-bold text-[var(--admin-text-heading)] flex items-center gap-1.5">
                    <Hash className="w-4 h-4 text-[var(--admin-status-info)]" />
                    Discord Channel ID (ห้องโฆษณา)
                  </Label>
                  {contract.channel_deleted_at && (
                    <AdminStatusBadge variant="danger" size="sm">
                      ลบห้องแล้ว
                    </AdminStatusBadge>
                  )}
                </div>
                <Input
                  value={channelId}
                  onChange={e => setChannelId(e.target.value)}
                  placeholder="เช่น 123456789012345678"
                  className="bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] text-sm font-mono h-9"
                />
                {contract.channel_deleted_at ? (
                  <p className="text-xs text-[var(--admin-status-danger)] font-medium">
                    🗑️ ห้องนี้ถูกลบเรียบร้อยแล้วเมื่อ {formatDateThai(contract.channel_deleted_at, true)}
                  </p>
                ) : (
                  <p className="text-xs text-[var(--admin-text-muted)]">
                    💡 จะถูกลบอัตโนมัติเมื่อสิ้นสุดสัญญา
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 pt-3">
          <Button variant="outline" onClick={onClose} className="rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] h-9 px-4 text-sm font-bold cursor-pointer">ยกเลิก</Button>
          <Button onClick={handleSave} disabled={saving} className="rounded-[var(--admin-radius-control)] font-bold h-9 px-5 shadow-sm transition-all cursor-pointer">
            {saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}บันทึก
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Edit Log Timeline Dialog ──────────────────────────────────────────────────

interface EditLogDialogProps {
  contract: Contract;
  onClose: () => void;
}

function EditLogDialog({ contract, onClose }: EditLogDialogProps) {
  const logs = contract.edit_log ?? [];

  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-md bg-[var(--admin-surface-section)] border border-[var(--admin-border-default)] rounded-[var(--admin-radius-modal)] p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-[var(--admin-text-heading)] flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--admin-accent-amber)]" />
            ประวัติการแก้ไขสัญญา
          </DialogTitle>
          <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
            บันทึกการปรับปรุงข้อมูลของ สมาชิก ID: {contract.member_id}
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 max-h-60 overflow-y-auto pr-1">
          {logs.length === 0 ? (
            <p className="text-xs text-[var(--admin-text-muted)] text-center py-6">ไม่มีประวัติการแก้ไขข้อมูลสำหรับสัญญานี้</p>
          ) : (
            <div className="relative border-l border-[var(--admin-border-default)] ml-3.5 pl-6 space-y-4">
              {logs.map((log, index) => (
                <div key={index} className="relative">
                  <span className="absolute -left-[32px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--admin-surface-subtle)] border border-[var(--admin-accent-amber)]/40 text-[var(--admin-accent-amber)] text-xs font-bold">
                    {index + 1}
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      {log.avatar ? (
                        <img src={log.avatar} alt={log.editor} className="w-4 h-4 rounded-full object-cover shrink-0" />
                      ) : (
                        <div className="w-4 h-4 rounded-full bg-[var(--admin-accent-amber-soft)] text-[var(--admin-accent-amber)] flex items-center justify-center text-xs font-bold uppercase shrink-0">
                          {log.editor.slice(0, 1)}
                        </div>
                      )}
                      <span className="text-xs font-semibold text-[var(--admin-text-heading)]">{log.editor}</span>
                      <span className="text-xs text-[var(--admin-text-muted)] ml-auto">{formatDateThai(log.timestamp, true)}</span>
                    </div>
                    <p className="text-xs text-[var(--admin-text-body)] bg-[var(--admin-surface-card)] px-2.5 py-1.5 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-subtle)] mt-1 inline-block w-fit">
                      ทำรายการปรับปรุงรายละเอียดและบันทึกข้อมูลสัญญาใหม่
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button onClick={onClose} className="h-9 rounded-[var(--admin-radius-control)] w-full">
            ปิดหน้านี้
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Contract Card ────────────────────────────────────────────────────────────

interface ContractCardProps {
  contract: Contract;
  memberProfiles: Record<string, { username: string; discord_username: string | null }>;
  onEdit: (c: Contract) => void;
  onRefresh: () => void;
  onShowLogs: (c: Contract) => void;
}

function ContractCard({ contract, memberProfiles, onEdit, onRefresh, onShowLogs }: ContractCardProps) {
  const { toast } = useToast();
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sending, setSending] = useState(false);
  const [deletingChannel, setDeletingChannel] = useState(false);

  async function handleDeleteChannelNow() {
    if (!contract.channel_id) return;
    if (!window.confirm(`คุณต้องการลบห้อง Discord (ID: ${contract.channel_id}) ทันทีหรือไม่?`)) return;
    setDeletingChannel(true);
    try {
      const { data, error } = await supabase.functions.invoke('cleanup-expired-ad-channels', {
        body: { contract_id: contract.id },
      });
      if (error) throw error;
      toast({ title: 'ลบห้องโฆษณาสำเร็จ', description: data?.message || 'ห้องถูกลบเรียบร้อยแล้ว' });
      onRefresh();
    } catch (e: unknown) {
      toast({ title: 'ลบห้องไม่สำเร็จ', description: await getEdgeFunctionErrorMessage(e), variant: 'destructive' });
    } finally {
      setDeletingChannel(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    // If contract is a role type, revoke the role in Discord upon deletion
    if ((contract.type === 'personal_role' || contract.type === 'boost_role') && contract.discord_role_id && contract.member_id) {
      await supabase.functions.invoke('sync-contract-roles', {
        body: {
          action: 'revoke',
          contract_id: contract.id,
          member_id: contract.member_id,
          role_id: contract.discord_role_id,
        }
      }).catch(() => {});
    }
    const { error } = await (supabase as any).from('contracts').delete().eq('id', contract.id);
    setDeleting(false);
    if (error) {
      toast({ title: 'ลบไม่สำเร็จ', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'ลบสัญญาเรียบร้อยแล้ว' });
    setDeleteOpen(false);
    onRefresh();
  }

  const [syncingRole, setSyncingRole] = useState(false);

  async function handleSyncRole() {
    if (!contract.discord_role_id || !contract.member_id) return;
    setSyncingRole(true);
    try {
      const { data, error } = await supabase.functions.invoke('sync-contract-roles', {
        body: {
          action: 'sync_single',
          contract_id: contract.id,
        }
      });
      if (error || !data?.success) {
        const errMsg =
          data?.message ||
          (error
            ? await getEdgeFunctionErrorMessage(error, 'ไม่สามารถติดต่อ Discord API ได้')
            : 'ไม่สามารถติดต่อ Discord API ได้');
        toast({
          title: 'ซิงค์ยศไม่สำเร็จ',
          description: errMsg,
          variant: 'destructive',
        });
      } else {
        toast({
          title: data.message || 'ซิงค์ยศ Discord สำเร็จ',
          className: 'bg-emerald-600 text-white',
        });
        onRefresh();
      }
    } catch (err: unknown) {
      toast({ title: 'เกิดข้อผิดพลาดในการเชื่อมต่อ', description: await getEdgeFunctionErrorMessage(err), variant: 'destructive' });
    } finally {
      setSyncingRole(false);
    }
  }

  const [roleTotal, setRoleTotal] = useState<number | null>(null);
  const [channelName, setChannelName] = useState<string | null>(null);
  const [discordRoleName, setDiscordRoleName] = useState<string | null>(contract.role_name);
  const [loadingExtra, setLoadingExtra] = useState(false);

  useEffect(() => {
    if (contract.type !== 'personal_role' && contract.type !== 'boost_role') return;

    async function fetchExtra() {
      setLoadingExtra(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const body: Record<string, string> = {};
        if (contract.discord_role_id) body.role_id = contract.discord_role_id;
        if (contract.room_link) body.channel_url = contract.room_link;

        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/get-role-members`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${session?.access_token}`,
              'Content-Type': 'application/json',
              'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
            },
            body: JSON.stringify(body),
          }
        );
        if (!res.ok) return;
        const data = await res.json();

        if (data.total != null) setRoleTotal(data.total);
        if (data.channel_name) setChannelName(data.channel_name);
        if (data.role_name) {
          setDiscordRoleName(data.role_name);
          if (contract.role_name !== data.role_name) {
            (supabase as any)
              .from('contracts')
              .update({ role_name: data.role_name })
              .eq('id', contract.id)
              .then(() => {
                contract.role_name = data.role_name;
              });
          }
        }
      } catch { /* silent */ } finally {
        setLoadingExtra(false);
      }
    }
    fetchExtra();
  }, [contract.type, contract.discord_role_id, contract.room_link]);

  const [houseChannelName, setHouseChannelName] = useState<string | null>(null);
  const [loadingHouseChannel, setLoadingHouseChannel] = useState(false);

  useEffect(() => {
    if (contract.type !== 'house' || !contract.room_link) return;
    if (houseChannelName !== null) return;

    async function fetchHouseChannel() {
      setLoadingHouseChannel(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/get-role-members`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${session?.access_token}`,
              'Content-Type': 'application/json',
              'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
            },
            body: JSON.stringify({ channel_url: contract.room_link }),
          }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.channel_name) setHouseChannelName(data.channel_name);
      } catch { /* silent */ } finally {
        setLoadingHouseChannel(false);
      }
    }
    fetchHouseChannel();
  }, [contract.type, contract.room_link]);

  const days = contract.end_at ? daysRemaining(contract.end_at) : null;

  const isExpired = days !== null && days <= 0;
  const isUrgent = days !== null && days <= 3 && !isExpired;
  const isWarning = days !== null && days <= 7 && !isExpired && !isUrgent;

  const hasEndAt = Boolean(contract.end_at);

  const cardBorder =
    !hasEndAt ? 'border-[var(--admin-border-default)]' :
      isExpired ? 'border-[var(--admin-status-danger-border)]' :
        isUrgent ? 'border-[var(--admin-status-danger-border)]' :
          isWarning ? 'border-[var(--admin-status-warning-border)]' :
            'border-[var(--admin-border-default)]';

  const cardBackground =
    !hasEndAt ? 'bg-[var(--admin-surface-card)]' :
      isExpired ? 'bg-[var(--admin-status-danger-bg)]/40' :
        isUrgent ? 'bg-[var(--admin-status-danger-bg)]/50' :
          isWarning ? 'bg-[var(--admin-status-warning-bg)]/40' :
            'bg-[var(--admin-surface-card)]';

  const statusVariant: 'success' | 'danger' | 'warning' =
    !hasEndAt ? 'success' :
      isExpired || isUrgent ? 'danger' :
        isWarning ? 'warning' :
          'success';

  const statusText =
    !hasEndAt ? 'ถาวร/ไม่กำหนด' :
      isExpired ? 'หมดอายุแล้ว' :
        isUrgent ? 'ใกล้หมดอายุ (วิกฤต)' :
          isWarning ? 'ใกล้หมดอายุ' :
            'ปกติ';

  const typeLabel = 
    contract.type === 'house' ? 'สัญญาเช่าบ้าน' : 
    contract.type === 'personal_role' ? 'สัญญายศส่วนตัว' : 
    contract.type === 'boost_role' ? 'สัญญายศบูสต์' :
    'สัญญาโฆษณา';

  const typeBadgeVariant: 'neutral' | 'warning' | 'info' =
    contract.type === 'personal_role' ? 'warning' :
    contract.type === 'ad' ? 'info' : 'neutral';


  const profile = memberProfiles[contract.member_id];
  const discordName = profile?.discord_username ?? profile?.username ?? null;

  async function sendNotify() {
    if (!contract.end_at) return;
    setSending(true);
    const end_unix = Math.floor(new Date(contract.end_at).getTime() / 1000);
    try {
      const { error } = await supabase.functions.invoke('send-contract-notify', {
        body: {
          member_id: contract.member_id,
          end_unix,
          room_link: contract.room_link ?? '-',
          type: contract.type,
          role_name: contract.role_name,
          package_name: contract.package_name,
        },
      });
      if (error) throw error;
      toast({ title: 'ส่งการแจ้งเตือนสำเร็จ' });
    } catch (e: unknown) {
      toast({ title: 'ส่งไม่สำเร็จ', description: await getEdgeFunctionErrorMessage(e), variant: 'destructive' });
    } finally {
      setSending(false); setNotifyOpen(false);
    }
  }

  const startMs = new Date(contract.start_at).getTime();
  const endMs = contract.end_at ? new Date(contract.end_at).getTime() : 0;
  const nowMs = Date.now();
  let progressPercent = 0;
  if (contract.end_at && endMs > startMs) {
    progressPercent = Math.min(100, Math.max(0, ((nowMs - startMs) / (endMs - startMs)) * 100));
  }

  const progressBarColor =
    isExpired || isUrgent ? 'bg-[var(--admin-status-danger)]' :
      isWarning ? 'bg-[var(--admin-status-warning)]' :
        'bg-[var(--admin-status-success)]';

  const copyToClipboard = () => {
    navigator.clipboard.writeText(contract.member_id);
    toast({ title: 'คัดลอก Member ID แล้ว', description: contract.member_id });
  };

  return (
    <>
      <div className={cn(
        'group relative rounded-[var(--admin-radius-card)] border p-5 flex flex-col justify-between gap-4 transition-all duration-200 shadow-sm hover:shadow-md h-full',
        cardBorder,
        cardBackground
      )}>
        {/* Top Card Section: Icon, Badges, Member ID */}
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="shrink-0 w-12 h-12 rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] flex items-center justify-center border border-[var(--admin-border-subtle)] text-2xl select-none">
                {CONTRACT_EMOJIS[contract.type as ContractType] || '📜'}
              </div>
              <div className="min-w-0">
                <div className="mb-1">
                  <AdminStatusBadge variant={typeBadgeVariant} size="sm">
                    {typeLabel}
                  </AdminStatusBadge>
                </div>
                {discordName ? (
                  <p className="text-xs font-bold text-[var(--admin-text-heading)] truncate max-w-[150px]">@{discordName}</p>
                ) : (
                  <p className="text-xs font-bold text-[var(--admin-text-muted)] italic">ผู้ใช้ท่านนี้ยังไม่ได้ล็อคอิน</p>
                )}
              </div>
            </div>

            <AdminStatusBadge variant={statusVariant} size="sm" className="shrink-0">
              {statusText}
            </AdminStatusBadge>
          </div>

          <div className="flex items-center justify-between gap-2 bg-[var(--admin-surface-subtle)] px-3 py-1.5 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-subtle)]">
            <span className="font-mono font-bold text-xs text-[var(--admin-text-heading)] truncate">
              ID: {contract.member_id}
            </span>
            <button
              onClick={copyToClipboard}
              title="คัดลอก Member ID"
              className="text-[var(--admin-text-muted)] hover:text-[var(--admin-accent-amber)] transition-colors p-1 cursor-pointer shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Details based on contract type */}
          <div className="space-y-2 text-xs pt-1">
            {contract.type === 'ad' && (
              <div className="space-y-1.5">
                {contract.package_name && (
                  <AdminStatusBadge variant="info" size="sm" icon={<Megaphone className="w-3.5 h-3.5" />}>
                    {contract.package_name}
                  </AdminStatusBadge>
                )}
                {contract.channel_id && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {contract.channel_deleted_at ? (
                      <AdminStatusBadge variant="danger" size="sm" icon={<Trash2 className="w-3 h-3" />}>
                        ลบห้องแล้ว ({contract.channel_id})
                      </AdminStatusBadge>
                    ) : (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 text-xs font-mono font-medium px-2 py-0.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-info-bg)] text-[var(--admin-status-info)] border border-[var(--admin-status-info-border)]">
                          <Hash className="w-3 h-3" />
                          {contract.channel_id}
                        </span>
                        {isExpired && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={handleDeleteChannelNow}
                            disabled={deletingChannel}
                            className="h-8 px-2.5 text-xs font-bold rounded-[var(--admin-radius-control)] border-[var(--admin-status-danger-border)] text-[var(--admin-status-danger)] hover:bg-[var(--admin-status-danger-bg)] cursor-pointer"
                          >
                            {deletingChannel ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Trash2 className="w-3 h-3 mr-1" />}
                            ลบห้องทันที
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {(contract.type === 'personal_role' || contract.type === 'boost_role') && (
              <div className="flex items-center gap-2 flex-wrap">
                {(discordRoleName || contract.role_name) && (
                  <AdminStatusBadge variant="warning" size="sm" icon={<Star className="w-3.5 h-3.5 fill-current" />}>
                    {discordRoleName || contract.role_name}
                  </AdminStatusBadge>
                )}

                {roleTotal !== null && (
                  <AdminStatusBadge variant={roleTotal > 5 ? 'danger' : 'success'} size="sm" icon={<Users className="w-3 h-3" />}>
                    {roleTotal} / 5 คน
                  </AdminStatusBadge>
                )}
              </div>
            )}

            {contract.room_link && (
              <a
                href={contract.room_link}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--admin-radius-control)] text-xs bg-[var(--admin-surface-subtle)] text-[var(--admin-text-heading)] border border-[var(--admin-border-subtle)] hover:bg-[var(--admin-accent-amber-soft)] transition-all font-bold w-fit truncate max-w-full"
              >
                <Link className="w-3.5 h-3.5 shrink-0 text-[var(--admin-accent-amber)]" />
                <span className="truncate">{houseChannelName ?? channelName ?? 'ดูช่อง Discord'}</span>
              </a>
            )}

            {/* Date range display */}
            <div className="space-y-1 text-[var(--admin-text-muted)] text-xs font-medium pt-1.5 border-t border-[var(--admin-border-subtle)]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-[var(--admin-accent-amber)]" /> เริ่มต้น:</span>
                <span className="font-semibold text-[var(--admin-text-heading)]">{formatDateThai(contract.start_at)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-[var(--admin-accent-amber)]" /> สิ้นสุด:</span>
                <span className="font-semibold text-[var(--admin-text-heading)]">{contract.end_at ? formatDateThai(contract.end_at) : 'ถาวร/ไม่กำหนด'}</span>
              </div>
            </div>

            {/* Remaining time countdown & progress bar */}
            {contract.end_at && (
              <div className="space-y-1.5 pt-1.5">
                <div className="flex justify-between items-center text-xs font-semibold">
                  <span className="text-[var(--admin-text-muted)] flex items-center gap-1 text-xs">
                    <Clock className="w-3.5 h-3.5 text-[var(--admin-status-warning)]" /> เวลาคงเหลือ:
                  </span>
                  <span className={cn('font-bold text-xs', isExpired ? 'text-[var(--admin-status-danger)]' : 'text-[var(--admin-text-body)]')}>
                    {formatRemaining(contract.end_at)}
                  </span>
                </div>
                <div className="w-full bg-[var(--admin-surface-subtle)] h-1.5 rounded-full overflow-hidden">
                  <div
                    className={cn('h-full transition-all duration-500 rounded-full', progressBarColor)}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Action Footer */}
        <div className="space-y-2 pt-2 border-t border-[var(--admin-border-subtle)]">
          <div className="flex items-center justify-between text-xs text-[var(--admin-text-muted)]">
            <span>ผู้บันทึก: <strong className="text-[var(--admin-text-heading)]">{contract.operator_name ?? '—'}</strong></span>
            {contract.edit_log && contract.edit_log.length > 0 && (
              <button
                onClick={() => onShowLogs(contract)}
                className="flex items-center gap-1 text-[var(--admin-accent-amber)] hover:underline font-bold"
              >
                <History className="w-3.5 h-3.5" />
                ประวัติ ({contract.edit_log.length})
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(contract.type === 'personal_role' || contract.type === 'boost_role') && contract.discord_role_id && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 gap-1.5 border-purple-300 dark:border-purple-800 hover:bg-purple-500/10 text-purple-700 dark:text-purple-300 text-xs font-bold rounded-[var(--admin-radius-control)] cursor-pointer"
                  disabled={syncingRole}
                  onClick={handleSyncRole}
                  title="ซิงค์ยศกับ Discord ทันที (มอบยศถ้าสัญญาปกติ หรือถอดยศถ้าหมดอายุ)"
                >
                  <Shield className={cn('w-3.5 h-3.5', syncingRole && 'animate-spin')} />
                  {syncingRole ? 'กำลังซิงค์...' : 'ซิงค์ยศ'}
                </Button>
              )}

              {contract.end_at && days !== null && days <= 3 && days > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2.5 gap-1 border-[var(--admin-status-danger-border)] hover:bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger)] text-xs rounded-[var(--admin-radius-control)] cursor-pointer"
                  disabled={sending}
                  onClick={() => setNotifyOpen(true)}
                >
                  <Bell className={cn('w-3.5 h-3.5', sending && 'animate-spin')} />
                  แจ้งเตือน
                </Button>
              )}
            </div>

            <div className="flex items-center gap-1 bg-[var(--admin-surface-subtle)] p-0.5 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-subtle)]">
              <Button size="icon" variant="ghost"
                className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-accent-amber)] hover:bg-[var(--admin-surface-card)] rounded-[var(--admin-radius-control)] cursor-pointer"
                onClick={() => onEdit(contract)}>
                <Edit2 className="w-3.5 h-3.5" />
              </Button>
              <Button size="icon" variant="ghost"
                className="h-8 w-8 text-[var(--admin-text-muted)] hover:text-[var(--admin-status-danger)] hover:bg-[var(--admin-surface-card)] rounded-[var(--admin-radius-control)] cursor-pointer"
                onClick={() => setDeleteOpen(true)}>
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Delete confirm dialog */}
      <AdminConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="ยืนยันการลบสัญญา"
        description={
          <>
            คุณแน่ใจหรือไม่ว่าต้องการลบสัญญาเช่า <strong>{typeLabel}</strong> ของ สมาชิก ID:{' '}
            <span className="font-mono font-semibold">{contract.member_id}</span>? ข้อมูลและประวัติสัญญาจะถูกลบออกจากฐานข้อมูลทันที
          </>
        }
        confirmLabel="ยืนยันการลบ"
        onConfirm={handleDelete}
        loading={deleting}
        variant="destructive"
      />

      {/* Notify confirm dialog */}
      <Dialog open={notifyOpen} onOpenChange={setNotifyOpen}>
        <DialogContent className="max-w-sm bg-[var(--admin-surface-section)] border border-[var(--admin-border-default)] rounded-[var(--admin-radius-modal)] p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[var(--admin-text-heading)] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[var(--admin-status-danger)]" />
              ยืนยันการส่งข้อความแจ้งเตือน
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              ระบบจะส่งข้อความแจ้งเตือนไปยัง Discord ของสมาชิก
            </DialogDescription>
          </DialogHeader>
          <p className="text-xs text-[var(--admin-text-body)] leading-relaxed">
            ระบบจะส่งข้อความแจ้งเตือนสัญญาเช่าบ้านใกล้หมดอายุไปยัง สมาชิก ID: <span className="font-mono font-semibold">{contract.member_id}</span> ผ่านระบบแจ้งเตือนของ Discord
          </p>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="outline" onClick={() => setNotifyOpen(false)} className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]">ยกเลิก</Button>
            <Button variant="destructive" onClick={sendNotify} disabled={sending} className="h-9 rounded-[var(--admin-radius-control)]">
              {sending && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}ส่งข้อความทันที
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

const ITEMS_PER_PAGE = 15;

export function ContractsManagement() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Contract | null>(null);
  const [selectedLogContract, setSelectedLogContract] = useState<Contract | null>(null);
  const [cleaningChannels, setCleaningChannels] = useState(false);
  const [memberProfiles, setMemberProfiles] = useState<Record<string, { username: string; discord_username: string | null }>>({});

  // Filters state
  const [searchMember, setSearchMember] = useState('');
  const [searchOperator, setSearchOperator] = useState('');
  const [filterType, setFilterType] = useState<ContractType | 'all' | 'urgent'>('all');
  const [page, setPage] = useState(1);

  async function fetchMemberProfiles(memberIds: string[]) {
    if (memberIds.length === 0) return;
    const map: Record<string, { username: string; discord_username: string | null }> = {};
    const chunkSize = 150;
    for (let i = 0; i < memberIds.length; i += chunkSize) {
      const chunk = memberIds.slice(i, i + chunkSize);
      const { data, error } = await (supabase as any)
        .from('profiles')
        .select('discord_id, username, discord_username')
        .in('discord_id', chunk);
      if (error || !data) continue;
      for (const p of data) {
        map[p.discord_id] = { username: p.username, discord_username: p.discord_username ?? null };
      }
    }
    setMemberProfiles(map);
  }

  const fetchContracts = useCallback(async () => {
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from('contracts')
      .select('*')
      .order('created_at', { ascending: false });
    setLoading(false);
    if (error) {
      toast({ title: 'โหลดข้อมูลไม่สำเร็จ', description: error.message, variant: 'destructive' });
      return;
    }
    // FILTER OUT LEGACY 'role' TYPE CONTRACTS
    const list: Contract[] = (data ?? []).filter((c: any) => c.type !== 'role');
    setContracts(list);
    const memberIds = [...new Set(list.map(c => c.member_id))];
    fetchMemberProfiles(memberIds);

    // Auto-cleanup expired ad channels in background if any exist
    const hasUncleanedExpiredAd = list.some(
      c => c.type === 'ad' && c.channel_id && !c.channel_deleted_at && c.end_at && new Date(c.end_at).getTime() <= Date.now()
    );
    if (hasUncleanedExpiredAd) {
      supabase.functions.invoke('cleanup-expired-ad-channels', {}).then(({ data: cleanupRes, error: cleanupErr }) => {
        if (!cleanupErr && cleanupRes?.deletedCount > 0) {
          (supabase as any)
            .from('contracts')
            .select('*')
            .order('created_at', { ascending: false })
            .then(({ data: updatedData }: any) => {
              if (updatedData) {
                setContracts(updatedData.filter((c: any) => c.type !== 'role'));
              }
            });
        }
      }).catch(() => {});
    }

    // Auto-cleanup expired role contracts in background if any exist
    const hasUncleanedExpiredRole = list.some(
      c => (c.type === 'personal_role' || c.type === 'boost_role') && c.discord_role_id && c.end_at && new Date(c.end_at).getTime() <= Date.now()
    );
    if (hasUncleanedExpiredRole) {
      supabase.functions.invoke('sync-contract-roles', { body: { action: 'cleanup_expired' } }).then(({ data: cleanupRes }) => {
        if (cleanupRes?.revokedCount > 0) {
          (supabase as any)
            .from('contracts')
            .select('*')
            .order('created_at', { ascending: false })
            .then(({ data: updatedData }: any) => {
              if (updatedData) {
                setContracts(updatedData.filter((c: any) => c.type !== 'role'));
              }
            });
        }
      }).catch(() => {});
    }
  }, [toast]);

  const [cleaningRoles, setCleaningRoles] = useState(false);

  async function handleCleanupExpiredRoles() {
    setCleaningRoles(true);
    try {
      const { data, error } = await supabase.functions.invoke('sync-contract-roles', {
        body: { action: 'cleanup_expired' },
      });
      if (error) throw error;
      toast({
        title: 'ตรวจสอบสัญญายศสำเร็จ',
        description: data?.message || `ถอดยศที่หมดอายุเรียบร้อยแล้ว (${data?.revokedCount ?? 0} รายการ)`,
        className: 'bg-emerald-600 text-white',
      });
      fetchContracts();
    } catch (e: unknown) {
      toast({ title: 'เกิดข้อผิดพลาดในการตรวจสอบยศ', description: await getEdgeFunctionErrorMessage(e), variant: 'destructive' });
    } finally {
      setCleaningRoles(false);
    }
  }

  async function handleCleanupExpiredAdChannels() {
    setCleaningChannels(true);
    try {
      const { data, error } = await supabase.functions.invoke('cleanup-expired-ad-channels', {});
      if (error) throw error;
      toast({
        title: 'ตรวจสอบห้องโฆษณาสำเร็จ',
        description: data?.message || `ลบห้องที่หมดอายุเรียบร้อยแล้ว (${data?.deletedCount ?? 0} ห้อง)`,
      });
      fetchContracts();
    } catch (e: unknown) {
      toast({ title: 'เกิดข้อผิดพลาดในการตรวจสอบห้อง', description: await getEdgeFunctionErrorMessage(e), variant: 'destructive' });
    } finally {
      setCleaningChannels(false);
    }
  }

  useEffect(() => { fetchContracts(); }, [fetchContracts]);

  // Reset page when filters change
  useEffect(() => { setPage(1); }, [searchMember, searchOperator, filterType]);

  const filtered = contracts.filter(c => {
    // Quick filter check
    if (filterType === 'urgent') {
      if (!c.end_at) return false;
      const days = daysRemaining(c.end_at);
      if (days > 3) return false;
    } else if (filterType !== 'all' && c.type !== filterType) {
      return false;
    }

    // Enhanced Search: Member ID, Discord Username, Role Name, Package Name, Room Link
    if (searchMember.trim()) {
      const q = searchMember.trim().toLowerCase();
      const memberIdMatch = c.member_id.toLowerCase().includes(q);
      const profile = memberProfiles[c.member_id];
      const usernameMatch = Boolean(
        profile?.username?.toLowerCase().includes(q) ||
        profile?.discord_username?.toLowerCase().includes(q)
      );
      const roleNameMatch = Boolean((c.role_name ?? '').toLowerCase().includes(q));
      const packageNameMatch = Boolean((c.package_name ?? '').toLowerCase().includes(q));
      const roomLinkMatch = Boolean((c.room_link ?? '').toLowerCase().includes(q));

      if (!memberIdMatch && !usernameMatch && !roleNameMatch && !packageNameMatch && !roomLinkMatch) {
        return false;
      }
    }

    // Search by Operator name
    if (searchOperator && !(c.operator_name ?? '').toLowerCase().includes(searchOperator.toLowerCase())) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paginated = filtered.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const clearFilters = () => {
    setSearchMember(''); setSearchOperator('');
    setFilterType('all');
  };

  const hasFilter = searchMember || searchOperator || filterType !== 'all';

  // Derived stats
  const countByType = {
    house: contracts.filter(c => c.type === 'house').length,
    personal_role: contracts.filter(c => c.type === 'personal_role').length,
    boost_role: contracts.filter(c => c.type === 'boost_role').length,
    ad: contracts.filter(c => c.type === 'ad').length,
  };
  const urgentCount = contracts.filter(c => {
    if (!c.end_at) return false;
    return daysRemaining(c.end_at) <= 3;
  }).length;

  return (
    <div className="space-y-5">
      {/* ── Header Banner ── */}
      <div className="rounded-[var(--admin-radius-section)] bg-[var(--admin-surface-section)] border border-[var(--admin-border-default)] p-5 sm:p-6 shadow-sm">
        <AdminToolbar
          title={
            <span className="flex items-center gap-2 text-lg sm:text-xl font-bold text-[var(--admin-text-heading)]">
              <span>📜</span>
              ระบบจัดการสัญญาเช่า
            </span>
          }
          left={
            <p className="text-xs text-[var(--admin-text-muted)] w-full">
              ลงทะเบียน ดูแล และบันทึกสัญญาเช่าบ้าน สัญญายศส่วนตัว ยศบูสต์ และโฆษณา
            </p>
          }
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={handleCleanupExpiredAdChannels}
                disabled={cleaningChannels}
                className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-status-info-border)] hover:bg-[var(--admin-status-info-bg)] text-[var(--admin-status-info)] font-bold cursor-pointer"
                title="ตรวจและลบห้อง Discord โฆษณาที่ครบกำหนดเวลาแล้ว"
              >
                <Trash2 className={cn('w-3.5 h-3.5', cleaningChannels && 'animate-spin')} />
                ลบห้องโฆษณาหมดอายุ
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCleanupExpiredRoles}
                disabled={cleaningRoles}
                className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] border-purple-400/30 hover:bg-purple-500/10 text-purple-600 dark:text-purple-300 font-bold cursor-pointer"
                title="ตรวจและถอดยศ Discord ของสัญญาเช่ายศส่วนตัวและยศบูสต์ที่หมดอายุแล้ว"
              >
                <Shield className={cn('w-3.5 h-3.5', cleaningRoles && 'animate-spin')} />
                ถอดยศสัญญาหมดอายุ
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchContracts}
                disabled={loading}
                className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-muted)] cursor-pointer"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
                รีเฟรช
              </Button>
              <Button
                size="sm"
                onClick={() => setAddOpen(true)}
                className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] font-medium cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                เพิ่มสัญญาใหม่
              </Button>
            </div>
          }
        />
      </div>

      {/* ── Stats Panel (Interactive Quick Filters) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {([
          { key: 'all', label: 'สัญญาทั้งหมด', count: contracts.length, isDanger: false, emoji: '📜' },
          { key: 'house', label: 'สัญญาเช่าบ้าน', count: countByType.house, isDanger: false, emoji: '🏡' },
          { key: 'personal_role', label: 'สัญญายศส่วนตัว', count: countByType.personal_role, isDanger: false, emoji: '🏅' },
          { key: 'boost_role', label: 'สัญญายศบูสต์', count: countByType.boost_role, isDanger: false, emoji: '🌸' },
          { key: 'ad', label: 'สัญญาโฆษณา', count: countByType.ad, isDanger: false, emoji: '📢' },
          { key: 'urgent', label: 'ใกล้หมดอายุ/หมดอายุ', count: urgentCount, isDanger: true, emoji: '⚠️' },
        ] as const).map(({ key, label, count, isDanger, emoji }) => {
          const isActive = filterType === key;
          return (
            <button
              key={key}
              onClick={() => { setFilterType(key); setPage(1); }}
              className={cn(
                'rounded-[var(--admin-radius-card)] p-3.5 text-left transition-all border flex flex-col gap-2 relative overflow-hidden shadow-sm duration-150 cursor-pointer',
                isActive
                  ? isDanger
                    ? 'border-[var(--admin-status-danger)] bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger)]'
                    : 'border-[var(--admin-accent-amber)] bg-[var(--admin-accent-amber-soft)] text-[var(--admin-text-heading)]'
                  : isDanger
                    ? 'bg-[var(--admin-surface-card)] text-[var(--admin-status-danger)] border-[var(--admin-border-default)] hover:border-[var(--admin-status-danger-border)]'
                    : 'bg-[var(--admin-surface-card)] text-[var(--admin-text-heading)] border-[var(--admin-border-default)] hover:border-[var(--admin-accent-amber)]/50'
              )}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-bold tracking-tight opacity-85">{label}</span>
                <span className="text-base select-none shrink-0">{emoji}</span>
              </div>
              <p className="text-xl font-bold leading-none tracking-tight">{count}</p>
            </button>
          );
        })}
      </div>

      {/* ── Filters Bar ── */}
      <AdminFilterBar
        title="ค้นหาสัญญา"
        hasActiveFilters={Boolean(hasFilter)}
        onReset={clearFilters}
        actions={
          <AdminStatusBadge variant="neutral" size="sm">
            ผลลัพธ์: {filtered.length} รายการ
          </AdminStatusBadge>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <AdminSearch
            value={searchMember}
            onChange={setSearchMember}
            placeholder="ค้นหา ID, ชื่อผู้ใช้, ยศ, แพ็กเกจ..."
          />
          <AdminSearch
            value={searchOperator}
            onChange={setSearchOperator}
            placeholder="ค้นหาผู้ดำเนินการ..."
          />
        </div>
      </AdminFilterBar>

      {/* ── Main List Panel ── */}
      <AdminPageSection
        icon={Home}
        title="รายการสัญญาเช่า"
        badge={<AdminStatusBadge variant="neutral" size="sm">{filtered.length} รายการ</AdminStatusBadge>}
      >
        {loading ? (
          <AdminSkeletonCards count={6} />
        ) : paginated.length === 0 ? (
          <AdminEmptyState
            icon={Home}
            title="ไม่พบข้อมูลสัญญาที่ค้นหา"
            description={hasFilter ? 'ลองปรับคำค้นหาหรือตัวกรองประเภทสัญญา' : 'ยังไม่มีข้อมูลสัญญาเช่าในระบบ'}
            action={
              hasFilter ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                  className="h-8 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]"
                >
                  ล้างตัวกรองทั้งหมด
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {paginated.map(c => (
                <ContractCard
                  key={c.id}
                  contract={c}
                  memberProfiles={memberProfiles}
                  onEdit={setEditTarget}
                  onRefresh={fetchContracts}
                  onShowLogs={setSelectedLogContract}
                />
              ))}
            </div>

            <AdminPagination
              currentPage={page}
              totalPages={totalPages}
              onPageChange={setPage}
              totalItems={filtered.length}
              itemLabel="รายการ"
            />
          </div>
        )}
      </AdminPageSection>

      {/* Add Dialog */}
      <AddDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={() => { setAddOpen(false); fetchContracts(); }}
        operatorId={user?.id ?? ''}
        operatorName={user?.username ?? ''}
      />

      {/* Edit Dialog */}
      {editTarget && (
        <EditDialog
          contract={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={() => { setEditTarget(null); fetchContracts(); }}
          operatorName={user?.username ?? ''}
          operatorAvatar={user?.avatar_url ?? null}
        />
      )}

      {/* Edit History Log Dialog */}
      {selectedLogContract && (
        <EditLogDialog
          contract={selectedLogContract}
          onClose={() => setSelectedLogContract(null)}
        />
      )}
    </div>
  );
}
