import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import {
  AdminToolbar,
  AdminSearch,
  AdminStatusBadge,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminSkeletonCards,
} from '@/components/admin/ui';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { RichSelect, type RichSelectItem } from '@/components/ui/rich-select';
import {
  Loader2, Check, X, ExternalLink, Users, Trash2, Pencil, Plus,
  MousePointerClick, FolderOpen, Star, ShieldCheck, Handshake,
  GripVertical, LayoutList, Clock, CheckCircle2, XCircle, RefreshCw,
  Flame, Trophy, Zap, AlertTriangle, Info, Sparkles, SlidersHorizontal, Search,
} from 'lucide-react';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { refreshServerFromDiscord } from '@/lib/discord-server-refresh';
import { batchScanDiscordServers, validateAndUpdateServerInvite } from '@/lib/discord-invite-checker';
import { DiscoveryAnalyticsSection } from './DiscoveryAnalyticsSection';
import {
  calculateWeeklyActiveScore,
  getTimeSince,
  getRemainingTime,
  isRainbow,
  getHighlightCardStyle,
  getNameHighlightClass,
  getNameHighlightStyle,
} from '@/lib/discord-server-helpers';

// ─── Types ────────────────────────────────────────────────────────────────────
interface DiscordServer {
  id: string;
  discord_id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  icon_url: string | null;
  banner_url: string | null;
  invite_url: string;
  status: string | null;
  owner_id: string;
  category_id: string | null;
  qc_comment: string | null;
  click_count: number | null;
  bumped_at: string | null;
  bump_count?: number | null;
  is_featured: boolean | null;
  is_verified: boolean;
  is_partner: boolean;
  highlight_color: string | null;
  carousel_order: number | null;
  invite_status?: "valid" | "expired" | "unknown";
}

interface Category {
  id: string;
  name: string;
  icon: string;
  sort_order: number;
}

interface EditForm {
  description: string;
  category_id: string;
  qc_comment: string;
  is_featured: boolean;
  is_verified: boolean;
  is_partner: boolean;
  highlight_color: string;
  carousel_order: string;
}

// ─── Color presets ────────────────────────────────────────────────────────────
const COLOR_PRESETS = [
  { label: 'ไม่มี', value: '' },
  { label: 'Gold', value: '#FFD700' },
  { label: 'Silver', value: '#C0C0C0' },
  { label: 'Rose', value: '#FF6B9D' },
  { label: 'Sky', value: '#38BDF8' },
  { label: 'Emerald', value: '#34D399' },
  { label: 'Violet', value: '#A78BFA' },
  { label: 'Rainbow', value: 'rainbow' },
];

// ─── Smart Image Fallback for Admin ───────────────────────────────────────────
function SafeAdminServerIcon({
  url,
  name,
  className = "w-full h-full object-cover",
}: {
  url?: string | null;
  name: string;
  className?: string;
}) {
  const [error, setError] = useState(false);
  useEffect(() => { setError(false); }, [url]);
  if (!url || error) {
    return (
      <div className="w-full h-full bg-peach flex items-center justify-center text-xs font-bold text-white select-none">
        {(name || '?')[0]?.toUpperCase() || '?'}
      </div>
    );
  }
  return <img src={url} alt={name} className={className} onError={() => setError(true)} />;
}

function SafeAdminServerBanner({
  url,
  alt = "",
  className = "h-28 w-full object-cover",
}: {
  url?: string | null;
  alt?: string;
  className?: string;
}) {
  const [error, setError] = useState(false);
  useEffect(() => { setError(false); }, [url]);
  if (!url || error) {
    return <div className="h-28 w-full bg-gradient-to-br from-peach/30 to-blush/30" />;
  }
  return <img src={url} alt={alt} className={className} onError={() => setError(true)} />;
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function DiscordServersManagement() {
  const [servers, setServers] = useState<DiscordServer[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  // Edit
  const [editServer, setEditServer] = useState<DiscordServer | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({
    description: '', category_id: '', qc_comment: '',
    is_featured: false, is_verified: false, is_partner: false,
    highlight_color: '', carousel_order: '',
  });
  const [editLoading, setEditLoading] = useState(false);

  const categoryFilterOptions = React.useMemo<RichSelectItem[]>(() => [
    { id: 'all', label: 'หมวดหมู่ทั้งหมด', value: 'all', icon: '📁', description: 'แสดงเซิร์ฟเวอร์ทุกหมวดหมู่' },
    ...categories.map(c => ({
      id: c.id,
      label: c.name,
      value: c.id,
      icon: c.icon || '📁',
      description: `เซิร์ฟเวอร์ในหมวดหมู่ ${c.name}`,
      badge: 'หมวดหมู่',
      badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    }))
  ], [categories]);

  const categoryFormOptions = React.useMemo<RichSelectItem[]>(() => [
    ...categories.map(c => ({
      id: c.id,
      label: c.name,
      value: c.id,
      icon: c.icon || '📁',
      description: `จัดอยู่ในหมวดหมู่ ${c.name}`,
      badge: 'หมวดหมู่',
      badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    }))
  ], [categories]);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<DiscordServer | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Category management
  const [isCatDialogOpen, setIsCatDialogOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('🎮');
  const [catLoading, setCatLoading] = useState(false);
  const [editCat, setEditCat] = useState<Category | null>(null);

  // Carousel manager
  const [isCarouselOpen, setIsCarouselOpen] = useState(false);
  const [carouselSaving, setCarouselSaving] = useState(false);
  const [carouselOrder, setCarouselOrder] = useState<DiscordServer[]>([]);
  const [carouselTab, setCarouselTab] = useState<'auto' | 'manual'>('auto');
  const [carouselSettings, setCarouselSettings] = useState<{
    mode: 'manual' | 'auto_top7';
    window_days: number;
    limit: number;
    prioritize_partners: boolean;
  }>({
    mode: 'auto_top7',
    window_days: 7,
    limit: 7,
    prioritize_partners: false,
  });

  // Profile map
  const [profileMap, setProfileMap] = useState<Map<string, { username: string; avatar_url: string | null }>>(new Map());

  // Per-card refresh state
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

  // Scan invites state
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanSummary, setScanSummary] = useState<{
    total: number;
    current: number;
    currentName: string;
    validCount: number;
    expiredCount: number;
    errorCount: number;
    expiredList: Array<{ id: string; name: string; invite_url: string; reason?: string }>;
  } | null>(null);

  // Tab state
  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'rejected' | 'analytics'>('pending');

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Confirm status dialog
  const [confirmTarget, setConfirmTarget] = useState<{ server: DiscordServer; status: 'approved' | 'rejected' } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [rejectReason, setRejectReason] = useState('');


  // ── Fetch ──────────────────────────────────────────────────────────────────
  const fetchData = async () => {
    try {
      setLoading(true);
      const [serverRes, catRes] = await Promise.all([
        (supabase.from('discord_servers' as any).select('*').order('created_at', { ascending: false })) as any,
        (supabase.from('discord_server_categories' as any).select('*').order('sort_order', { ascending: true })) as any,
      ]);

      const serverData = (serverRes.data || []) as DiscordServer[];
      setServers(serverData);
      setCategories((catRes.data || []) as Category[]);

      const ownerIds = [...new Set(serverData.map((s) => s.owner_id).filter(Boolean))];
      if (ownerIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('discord_id, username, avatar_url')
          .in('discord_id', ownerIds);
        if (profiles) {
          const map = new Map<string, { username: string; avatar_url: string | null }>();
          profiles.forEach((p) => map.set(p.discord_id, { username: p.username, avatar_url: p.avatar_url }));
          setProfileMap(map);
        }
      }
    } catch (error: any) {
      toast({ title: 'Error fetching servers', description: error.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // ── Batch scan all invites ────────────────────────────────────────────────
  const handleStartScan = async () => {
    setIsScanning(true);
    // ตรวจสอบเฉพาะเซิร์ฟเวอร์ที่อนุมัติแล้ว (ไม่ตรวจสอบรายการที่ปฏิเสธ)
    const approvedTargets = servers.filter((s) => s.status === 'approved');
    const targets = approvedTargets.map((s) => ({ id: s.id, invite_url: s.invite_url, name: s.name }));
    setScanSummary({
      total: targets.length,
      current: 0,
      currentName: 'กำลังเริ่มต้นตรวจสอบ...',
      validCount: 0,
      expiredCount: 0,
      errorCount: 0,
      expiredList: [],
    });

    const res = await batchScanDiscordServers(
      targets,
      (current, total, s, result) => {
        setScanSummary((prev) => {
          if (!prev) return prev;
          const isExp = result.status === 'expired';
          const isVal = result.status === 'valid';
          return {
            ...prev,
            current,
            currentName: s.name,
            validCount: isVal ? prev.validCount + 1 : prev.validCount,
            expiredCount: isExp ? prev.expiredCount + 1 : prev.expiredCount,
            errorCount: !isVal && !isExp ? prev.errorCount + 1 : prev.errorCount,
            expiredList: isExp
              ? [...prev.expiredList, { id: s.id, name: s.name, invite_url: s.name, reason: result.error }]
              : prev.expiredList,
          };
        });

        // Optimistically update local servers array
        setServers((prev) =>
          prev.map((item) =>
            item.id === s.id
              ? {
                  ...item,
                  invite_status:
                    result.status === 'valid'
                      ? 'valid'
                      : result.status === 'expired'
                      ? 'expired'
                      : item.invite_status,
                }
              : item
          )
        );
      },
      500
    );

    setIsScanning(false);
    toast({
      title: '🔍 ตรวจสอบลิงก์เสร็จสิ้น',
      description: `พบลิงก์ปกติ ${res.validCount} | ลิงก์พัง ${res.expiredCount} | ข้อผิดพลาด ${res.errorCount}`,
      className: res.expiredCount > 0 ? 'bg-amber-500 text-white' : 'bg-green-500 text-white',
    });
  };

  // ── Status update ──────────────────────────────────────────────────────────
  const handleUpdateStatus = async (id: string, status: 'approved' | 'rejected') => {
    // Optimistic update — update UI immediately, don't wait for refetch
    setServers((prev) => prev.map((s) => s.id === id ? { ...s, status } : s));
    try {
      const { error } = await (supabase.from('discord_servers' as any).update({ status }).eq('id', id)) as any;
      if (error) throw error;
      toast({
        title: status === 'approved' ? 'อนุมัติเรียบร้อย' : 'ปฏิเสธเรียบร้อย',
        className: status === 'approved' ? 'bg-success text-success-foreground' : 'bg-destructive text-destructive-foreground',
      });
    } catch (error: any) {
      // Revert on failure
      setServers((prev) => prev.map((s) => s.id === id ? { ...s, status: 'pending' } : s));
      toast({ title: 'Update failed', description: error.message, variant: 'destructive' });
    }
  };

  // ── Confirm status change ──────────────────────────────────────────────────
  const handleConfirmStatus = async () => {
    if (!confirmTarget) return;
    const { server, status } = confirmTarget;

    if (status === 'rejected' && !rejectReason.trim()) {
      toast({ title: 'กรุณากรอกข้อความเหตุผลที่จะแจ้งเตือน', variant: 'destructive' });
      return;
    }

    setConfirmLoading(true);
    // Optimistic update
    setServers((prev) => prev.map((s) => s.id === server.id ? { ...s, status, qc_comment: status === 'rejected' ? rejectReason.trim() : s.qc_comment } : s));
    try {
      const updateData: any = { status };
      if (status === 'rejected') {
        updateData.qc_comment = rejectReason.trim();
      }

      const { error } = await (supabase.from('discord_servers' as any).update(updateData).eq('id', server.id)) as any;
      if (error) throw error;

      // ส่ง Notification เข้า web_notifications ไปยังเจ้าของเซิร์ฟเวอร์
      if (server.owner_id) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('discord_id', server.owner_id)
          .maybeSingle();

        if (profile?.id) {
          if (status === 'approved') {
            await supabase.from('web_notifications').insert({
              user_id: profile.id,
              title: `เซิร์ฟเวอร์ "${server.name}" ได้รับการอนุมัติแล้ว! 🎉`,
              message:
                'เซิร์ฟเวอร์ของคุณแสดงบนหน้า Bear Café Discovery แล้ว เปิดหน้าเว็บใหม่เพื่อดูคำแนะนำการใช้งานและกดดันเซิร์ฟเวอร์ทุก 7 วัน',
              type: 'success',
            });
          } else if (status === 'rejected') {
            await supabase.from('web_notifications').insert({
              user_id: profile.id,
              title: `เซิร์ฟเวอร์ "${server.name}" ไม่ผ่านการอนุมัติ ✖`,
              message: `คำขอโปรโมทเซิร์ฟเวอร์ Discord ไม่ผ่านการอนุมัติ\nเหตุผล: ${rejectReason.trim()}`,
              type: 'error'
            });
          }
        }
      }

      // Queue Kuma Bot DM notification when server is approved
      if (status === 'approved' && server.owner_id) {
        try {
          await (supabase.from('kuma_discovery_events' as any).insert({
            event_type: 'server_approved',
            server_id: server.id,
            guild_id: server.discord_id || null,
            target_discord_id: server.owner_id,
            payload: {
              server_name: server.name,
              custom_slug: (server as any).custom_slug || null,
            },
          } as any)) as any;
        } catch (evtErr) {
          console.warn('Failed to queue server_approved event for Kuma:', evtErr);
        }
      }

      toast({
        title: status === 'approved' ? 'อนุมัติเรียบร้อย' : 'ปฏิเสธเรียบร้อย',
        className: status === 'approved' ? 'bg-success text-success-foreground' : 'bg-destructive text-destructive-foreground',
      });
      setConfirmTarget(null);
      setRejectReason('');
      // Switch to the tab matching the new status
      setActiveTab(status);
    } catch (error: any) {
      setServers((prev) => prev.map((s) => s.id === server.id ? { ...s, status: 'pending' } : s));
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    } finally {
      setConfirmLoading(false);
    }
  };

  // ── Refresh server data from Discord ──────────────────────────────────────
  const handleRefreshServer = async (server: DiscordServer) => {
    setRefreshingId(server.id);
    const result = await refreshServerFromDiscord(server.id, server.invite_url);
    setRefreshingId(null);
    if (result.success && result.updated) {
      // Optimistic update
      setServers((prev) => prev.map((s) =>
        s.id === server.id ? { ...s, ...result.updated, invite_status: 'valid' } : s
      ));
      toast({
        title: 'อัปเดตข้อมูลสำเร็จ',
        description: `${result.updated.name} — ${(result.updated.member_count ?? 0).toLocaleString()} สมาชิก (ลิงก์ปกติ)`,
        className: 'bg-success text-success-foreground',
      });
    } else {
      toast({ title: 'อัปเดตไม่สำเร็จ', description: result.error, variant: 'destructive' });
    }
  };

  // ── Edit ───────────────────────────────────────────────────────────────────
  const handleEdit = (server: DiscordServer) => {
    setEditServer(server);
    setEditForm({
      description: server.description || '',
      category_id: server.category_id || '',
      qc_comment: server.qc_comment || '',
      is_featured: server.is_featured ?? false,
      is_verified: server.is_verified ?? false,
      is_partner: server.is_partner ?? false,
      highlight_color: server.highlight_color || '',
      carousel_order: server.carousel_order != null ? String(server.carousel_order) : '',
    });
  };

  const handleSaveEdit = async () => {
    if (!editServer) return;
    setEditLoading(true);
    try {
      const { error } = await (supabase
        .from('discord_servers' as any)
        .update({
          description: editForm.description || null,
          category_id: editForm.category_id || null,
          qc_comment: editForm.qc_comment || null,
          is_featured: editForm.is_featured,
          is_verified: editForm.is_verified,
          is_partner: editForm.is_partner,
          highlight_color: editForm.highlight_color || null,
          carousel_order: editForm.carousel_order !== '' ? Number(editForm.carousel_order) : null,
        } as any)
        .eq('id', editServer.id)) as any;
      if (error) throw error;
      toast({ title: 'บันทึกเรียบร้อย', className: 'bg-success text-success-foreground' });
      setEditServer(null);
      fetchData();
    } catch (error: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    } finally {
      setEditLoading(false);
    }
  };

  // ── Delete ─────────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const { error } = await (supabase.from('discord_servers' as any).delete().eq('id', deleteTarget.id)) as any;
      if (error) throw error;
      toast({ title: 'ลบเซิร์ฟเวอร์เรียบร้อย', className: 'bg-success text-success-foreground' });
      setDeleteTarget(null);
      fetchData();
    } catch (error: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    } finally {
      setIsDeleting(false);
    }
  };

  // ── Category CRUD ──────────────────────────────────────────────────────────
  const handleAddCategory = async () => {
    if (!newCatName.trim()) return;
    setCatLoading(true);
    try {
      const { error } = await (supabase
        .from('discord_server_categories' as any)
        .insert({ name: newCatName, icon: newCatIcon, sort_order: categories.length } as any)) as any;
      if (error) throw error;
      toast({ title: 'เพิ่มหมวดหมู่สำเร็จ', className: 'bg-success text-success-foreground' });
      setNewCatName('');
      setNewCatIcon('🎮');
      fetchData();
    } catch (error: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    } finally {
      setCatLoading(false);
    }
  };

  const handleUpdateCategory = async () => {
    if (!editCat) return;
    setCatLoading(true);
    try {
      const { error } = await (supabase
        .from('discord_server_categories' as any)
        .update({ name: editCat.name, icon: editCat.icon } as any)
        .eq('id', editCat.id)) as any;
      if (error) throw error;
      toast({ title: 'แก้ไขหมวดหมู่สำเร็จ', className: 'bg-success text-success-foreground' });
      setEditCat(null);
      fetchData();
    } catch (error: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    } finally {
      setCatLoading(false);
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    try {
      const { error } = await (supabase.from('discord_server_categories' as any).delete().eq('id', catId)) as any;
      if (error) throw error;
      toast({ title: 'ลบหมวดหมู่สำเร็จ', className: 'bg-success text-success-foreground' });
      fetchData();
    } catch (error: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    }
  };

  // ── Carousel manager ───────────────────────────────────────────────────────
  const openCarousel = async () => {
    try {
      const { data } = await (supabase
        .from('site_settings' as any)
        .select('value')
        .eq('key', 'discord_carousel_settings')
        .maybeSingle()) as any;

      if (data?.value) {
        const val = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
        const currentMode = val.mode === 'manual' ? 'manual' : 'auto_top7';
        setCarouselSettings({
          mode: currentMode,
          window_days: val.window_days || 7,
          limit: val.limit || 7,
          prioritize_partners: !!val.prioritize_partners,
        });
        setCarouselTab(currentMode === 'manual' ? 'manual' : 'auto');
      }
    } catch (err) {
      console.error('Failed to load carousel settings', err);
    }

    const featured = servers
      .filter((s) => s.is_featured)
      .sort((a, b) => (a.carousel_order ?? 999) - (b.carousel_order ?? 999));
    setCarouselOrder(featured);
    setIsCarouselOpen(true);
  };

  const moveCarouselItem = (index: number, dir: -1 | 1) => {
    const next = [...carouselOrder];
    const swap = index + dir;
    if (swap < 0 || swap >= next.length) return;
    [next[index], next[swap]] = [next[swap], next[index]];
    setCarouselOrder(next);
  };

  const removeFromCarousel = (id: string) => {
    setCarouselOrder((prev) => prev.filter((s) => s.id !== id));
  };

  const addToCarousel = (server: DiscordServer) => {
    if (carouselOrder.find((s) => s.id === server.id)) return;
    setCarouselOrder((prev) => [...prev, server]);
  };

  const saveCarouselOrder = async () => {
    setCarouselSaving(true);
    try {
      const activeMode = carouselTab === 'manual' ? 'manual' : 'auto_top7';

      // Save settings to site_settings
      const { error: settingsError } = await (supabase
        .from('site_settings' as any)
        .upsert({
          key: 'discord_carousel_settings',
          value: {
            ...carouselSettings,
            mode: activeMode,
          },
          updated_at: new Date().toISOString(),
        } as any)) as any;

      if (settingsError) throw settingsError;

      // In manual mode, update discord_servers is_featured + carousel_order
      if (activeMode === 'manual') {
        const inCarousel = new Set(carouselOrder.map((s) => s.id));
        const updates = servers.map((s) => {
          const idx = carouselOrder.findIndex((c) => c.id === s.id);
          return supabase
            .from('discord_servers' as any)
            .update({
              is_featured: inCarousel.has(s.id),
              carousel_order: idx >= 0 ? idx : null,
            } as any)
            .eq('id', s.id) as any;
        });
        await Promise.all(updates);
      }

      toast({
        title: 'บันทึกการตั้งค่า Carousel สำเร็จ',
        description: activeMode === 'auto_top7'
          ? `เปิดใช้งานโหมด อัตโนมัติ Top ${carouselSettings.limit || 7} ชุมชนมาแรง (Trending & Active)`
          : 'เปิดใช้งานโหมด กำหนดเอง (Manual)',
        className: 'bg-success text-success-foreground',
      });
      setIsCarouselOpen(false);
      fetchData();
    } catch (error: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    } finally {
      setCarouselSaving(false);
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────────
  const getCategoryName = (catId: string | null) => {
    if (!catId) return '-';
    const cat = categories.find((c) => c.id === catId);
    return cat ? `${cat.icon} ${cat.name}` : '-';
  };

  const getOwnerName = (ownerId: string) => profileMap.get(ownerId)?.username || ownerId;

  const highlightStyle = (color: string | null): React.CSSProperties => {
    return getHighlightCardStyle(color);
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  const pendingServers = servers.filter((s) => s.status === 'pending');
  const approvedServers = servers.filter((s) => s.status === 'approved');
  const rejectedServers = servers.filter((s) => s.status === 'rejected');
  const tabServers = activeTab === 'pending' ? pendingServers : activeTab === 'approved' ? approvedServers : rejectedServers;

  const filteredServers = tabServers.filter((server) => {
    const q = searchQuery.trim().toLowerCase();
    const serverName = (server.name || '').toLowerCase();
    const guildId = (server.discord_id || '').toLowerCase();
    const ownerId = (server.owner_id || '').toLowerCase();
    const ownerName = (profileMap.get(server.owner_id)?.username || '').toLowerCase();

    const matchesSearch =
      !q ||
      serverName.includes(q) ||
      guildId.includes(q) ||
      ownerName.includes(q) ||
      ownerId.includes(q);

    const matchesCategory =
      selectedCategory === 'all' || server.category_id === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-[var(--admin-radius-section)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-5 sm:p-6 shadow-sm">
        <AdminToolbar
          left={
            <div>
              <h2 className="text-lg font-bold text-[var(--admin-text-primary)]">จัดการเซิร์ฟเวอร์</h2>
              <p className="text-xs text-[var(--admin-text-muted)]">ตรวจสอบ อนุมัติ จัดการ Carousel และสแกนลิงก์เชิญ Discord</p>
            </div>
          }
          actions={
            <div className="flex gap-2 flex-wrap">
              <Button size="sm" variant="outline" onClick={() => setIsScanOpen(true)} className="h-9 gap-1.5 rounded-[var(--admin-radius-control)] text-[var(--admin-accent-primary)] border-[var(--admin-border-default)] hover:bg-[var(--admin-accent-soft)]">
                <Search className="h-4 w-4" /> ตรวจเช็กลิงก์ทั้งหมด
              </Button>
              <Button size="sm" variant="outline" onClick={fetchData} disabled={loading} className="h-9 gap-1.5 rounded-[var(--admin-radius-control)]">
                <Loader2 className={cn('h-4 w-4', loading && 'animate-spin')} /> รีเฟรช
              </Button>
              <Button size="sm" variant="outline" onClick={openCarousel} className="h-9 gap-1.5 rounded-[var(--admin-radius-control)]">
                <LayoutList className="h-4 w-4" /> จัดการ Carousel
              </Button>
              <Button size="sm" variant="outline" onClick={() => setIsCatDialogOpen(true)} className="h-9 gap-1.5 rounded-[var(--admin-radius-control)]">
                <FolderOpen className="h-4 w-4" /> หมวดหมู่
              </Button>
            </div>
          }
        />
      </div>

      {/* ── Status Tabs & Search Filters ── */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] w-fit flex-wrap">
          {([
            { key: 'pending', label: 'รอตรวจสอบ', count: pendingServers.length, icon: Clock, color: 'text-[var(--admin-status-warning-text)]' },
            { key: 'approved', label: 'อนุมัติแล้ว', count: approvedServers.length, icon: CheckCircle2, color: 'text-[var(--admin-status-success-text)]' },
            { key: 'rejected', label: 'ปฏิเสธ', count: rejectedServers.length, icon: XCircle, color: 'text-[var(--admin-status-danger-text)]' },
            { key: 'analytics', label: '📊 สถิติ Discovery', count: undefined, icon: Flame, color: 'text-[var(--admin-accent-primary)]' },
          ] as const).map(({ key, label, count, icon: Icon, color }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key as any)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-[calc(var(--admin-radius-control)-4px)] text-sm font-medium transition-all cursor-pointer',
                activeTab === key
                  ? 'bg-[var(--admin-surface-card)] shadow-sm text-[var(--admin-text-primary)] font-semibold'
                  : 'text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)]'
              )}
            >
              <Icon className={cn('h-3.5 w-3.5', activeTab === key ? color : '')} />
              {label}
              {count !== undefined && (
                <span className={cn(
                  'text-xs px-1.5 py-0.5 rounded-full font-semibold',
                  activeTab === key
                    ? key === 'pending' ? 'bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)]'
                      : key === 'approved' ? 'bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success-text)]'
                      : 'bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger-text)]'
                    : 'bg-[var(--admin-surface-card)] text-[var(--admin-text-muted)]'
                )}>
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Search & Category Filter Controls (Hide on Analytics tab) */}
        {activeTab !== 'analytics' && (
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="flex-1 min-w-[240px]">
              <AdminSearch
                placeholder="ค้นหาชื่อ, Guild ID, Owner, Owner ID..."
                value={searchQuery}
                onChange={setSearchQuery}
              />
            </div>

            <div className="w-full sm:w-52">
              <RichSelect
                value={selectedCategory}
                onValueChange={setSelectedCategory}
                data={categoryFilterOptions}
                placeholder="หมวดหมู่ทั้งหมด"
              />
            </div>

            {(searchQuery || selectedCategory !== 'all') && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="h-9 px-2.5 text-xs text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] shrink-0 rounded-[var(--admin-radius-control)]"
              >
                ล้างตัวกรอง
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Main View: Analytics vs Server Grid */}
      {activeTab === 'analytics' ? (
        <DiscoveryAnalyticsSection />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading ? (
          <div className="col-span-full">
            <AdminSkeletonCards count={6} />
          </div>
        ) : filteredServers.length === 0 ? (
          <div className="col-span-full">
            <AdminEmptyState
              icon={LayoutList}
              title={
                searchQuery || selectedCategory !== 'all'
                  ? 'ไม่พบเซิร์ฟเวอร์ที่ตรงกับคำค้นหาหรือตัวกรอง'
                  : activeTab === 'pending' ? 'ไม่มีเซิร์ฟเวอร์รอตรวจสอบ' : activeTab === 'approved' ? 'ยังไม่มีเซิร์ฟเวอร์ที่อนุมัติ' : 'ไม่มีเซิร์ฟเวอร์ที่ถูกปฏิเสธ'
              }
              action={(searchQuery || selectedCategory !== 'all') ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => { setSearchQuery(''); setSelectedCategory('all'); }}
                  className="h-9 rounded-[var(--admin-radius-control)]"
                >
                  ล้างคำค้นหา
                </Button>
              ) : undefined}
            />
          </div>
        ) : (
          filteredServers.map((server) => (
            <div
              key={server.id}
              className={cn(
                'overflow-hidden rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] shadow-xs',
                server.invite_status === 'expired' && 'border-[var(--admin-status-danger-border)]',
                isRainbow(server.highlight_color) && 'rainbow-border-glow'
              )}
              style={highlightStyle(server.highlight_color)}
            >
              <SafeAdminServerBanner url={server.banner_url} alt={server.name} />

              <div className="p-4 -mt-10">
                <div className="flex justify-between items-end mb-3">
                  <div className="w-16 h-16 rounded-[var(--admin-radius-card)] overflow-hidden border-4 border-[var(--admin-surface-card)] shadow-lg bg-[var(--admin-surface-card)]">
                    <SafeAdminServerIcon url={server.icon_url} name={server.name} />
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end">
                    {server.invite_status === 'expired' && (
                      <AdminStatusBadge variant="danger" icon={<AlertTriangle className="w-3.5 h-3.5" />}>
                        ลิงก์พัง
                      </AdminStatusBadge>
                    )}
                    {server.invite_status === 'valid' && (
                      <AdminStatusBadge variant="success" icon={<Check className="w-3.5 h-3.5" />}>
                        ลิงก์ปกติ
                      </AdminStatusBadge>
                    )}
                    {server.is_featured && <Badge className="bg-yellow-400 text-yellow-900 text-xs rounded-[var(--admin-radius-badge)]"><Star className="h-3 w-3 mr-0.5" />Featured</Badge>}
                    {server.is_verified && <Badge className="bg-blue-500 text-white text-xs rounded-[var(--admin-radius-badge)]"><ShieldCheck className="h-3 w-3 mr-0.5" />Verified</Badge>}
                    {server.is_partner && <Badge className="bg-purple-500 text-white text-xs rounded-[var(--admin-radius-badge)]"><Handshake className="h-3 w-3 mr-0.5" />Partner</Badge>}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3
                    className={cn(
                      "font-bold text-base truncate text-[var(--admin-text-primary)]",
                      getNameHighlightClass(server.highlight_color)
                    )}
                    style={getNameHighlightStyle(server.highlight_color)}
                  >
                    {server.name}
                  </h3>
                  <p className="text-xs text-[var(--admin-text-muted)] line-clamp-2 min-h-[2rem]">
                    {server.description || 'ไม่มีคำอธิบาย'}
                  </p>
                  {server.category_id && (
                    <Badge variant="outline" className="text-xs rounded-[var(--admin-radius-badge)]">{getCategoryName(server.category_id)}</Badge>
                  )}

                  {/* Server & Owner Details */}
                  <div className="text-xs text-[var(--admin-text-muted)] space-y-0.5 pt-1">
                    <div>
                      เจ้าของ: <span className="font-medium text-[var(--admin-text-primary)]">{getOwnerName(server.owner_id)}</span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 text-xs font-mono text-[var(--admin-text-muted)]">
                      <span>Guild ID: <span className="text-[var(--admin-text-primary)]">{server.discord_id || '-'}</span></span>
                      <span>Owner ID: <span className="text-[var(--admin-text-primary)]">{server.owner_id || '-'}</span></span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[var(--admin-text-muted)] py-1.5 border-y border-[var(--admin-border-subtle)]">
                    <span className="flex items-center gap-1"><Users className="w-3 h-3" />{(server.member_count || 0).toLocaleString()}</span>
                    <span className="flex items-center gap-1"><MousePointerClick className="w-3 h-3" />{(server.click_count || 0).toLocaleString()}</span>
                    {server.highlight_color && (
                      <span className="flex items-center gap-1">
                        <span className="w-3 h-3 rounded-full border" style={{ background: server.highlight_color === 'rainbow' ? 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f)' : server.highlight_color }} />
                        {server.highlight_color === 'rainbow' ? 'Rainbow' : server.highlight_color}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1.5 pt-1 flex-wrap">
                    {/* Pending: show approve/reject with confirm dialog */}
                    {server.status === 'pending' && (
                      <>
                        <Button
                          size="sm"
                          className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 rounded-[var(--admin-radius-control)]"
                          onClick={() => setConfirmTarget({ server, status: 'approved' })}
                        >
                          <Check className="w-3.5 h-3.5 mr-1" />อนุมัติ
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="flex-1 text-xs h-8 rounded-[var(--admin-radius-control)]"
                          onClick={() => { setRejectReason(''); setConfirmTarget({ server, status: 'rejected' }); }}
                        >
                          <X className="w-3.5 h-3.5 mr-1" />ปฏิเสธ
                        </Button>
                      </>
                    )}
                    {/* Approved: allow reverting to pending */}
                    {server.status === 'approved' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 text-xs h-8 rounded-[var(--admin-radius-control)] text-[var(--admin-status-warning-text)] border-[var(--admin-status-warning-border)] hover:bg-[var(--admin-status-warning-bg)]"
                        onClick={() => { setRejectReason(''); setConfirmTarget({ server, status: 'rejected' }); }}
                      >
                        <XCircle className="w-3.5 h-3.5 mr-1" />ถอนการอนุมัติ
                      </Button>
                    )}
                    {/* Rejected: allow re-approving */}
                    {server.status === 'rejected' && (
                      <Button
                        size="sm"
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 rounded-[var(--admin-radius-control)]"
                        onClick={() => setConfirmTarget({ server, status: 'approved' })}
                      >
                        <Check className="w-3.5 h-3.5 mr-1" />อนุมัติใหม่
                      </Button>
                    )}
                    <DropdownMenu
                      options={[
                        {
                          label: "ซิงค์ข้อมูล Discord",
                          onClick: () => handleRefreshServer(server),
                          Icon: <RefreshCw className={cn('h-3.5 w-3.5', refreshingId === server.id && 'animate-spin')} />,
                          disabled: refreshingId === server.id,
                        },
                        {
                          label: "แก้ไขข้อมูล",
                          onClick: () => handleEdit(server),
                          Icon: <Pencil className="h-3.5 w-3.5" />,
                        },
                        {
                          label: "เปิดลิงก์เชิญ",
                          onClick: () => window.open(server.invite_url, '_blank', 'noopener,noreferrer'),
                          Icon: <ExternalLink className="h-3.5 w-3.5" />,
                        },
                        {
                          label: "ลบเซิร์ฟเวอร์",
                          onClick: () => setDeleteTarget(server),
                          Icon: <Trash2 className="h-3.5 w-3.5" />,
                          variant: "destructive",
                        },
                      ]}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      )}

      {/* ── Edit Dialog ── */}
      <Dialog open={!!editServer} onOpenChange={(o) => !o && setEditServer(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>แก้ไขเซิร์ฟเวอร์: {editServer?.name}</DialogTitle>
            <DialogDescription>แก้ไขข้อมูล สถานะพิเศษ และสีไฮไลต์</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Description */}
            <div className="space-y-1.5">
              <Label>คำอธิบาย</Label>
              <Textarea
                value={editForm.description}
                onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="คำอธิบายเซิร์ฟเวอร์"
                className="min-h-[70px]"
              />
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <RichSelect
                label="หมวดหมู่"
                value={editForm.category_id}
                onValueChange={(v) => setEditForm((p) => ({ ...p, category_id: v }))}
                data={categoryFormOptions}
                placeholder="เลือกหมวดหมู่..."
              />
            </div>

            {/* Highlight color */}
            <div className="space-y-1.5">
              <Label>Highlight Color (ขอบการ์ด)</Label>
              <div className="flex gap-2 flex-wrap">
                {COLOR_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setEditForm((f) => ({ ...f, highlight_color: p.value }))}
                    className={[
                      'px-2.5 py-1 rounded-lg border text-xs font-medium transition-all',
                      editForm.highlight_color === p.value
                        ? 'ring-2 ring-primary border-primary'
                        : 'border-border hover:border-primary/50',
                    ].join(' ')}
                    style={p.value && p.value !== 'rainbow' ? { borderColor: p.value, color: p.value } : {}}
                  >
                    {p.value === 'rainbow' ? '🌈 ' : p.value ? <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: p.value }} /> : null}
                    {p.label}
                  </button>
                ))}
              </div>
              <Input
                value={editForm.highlight_color}
                onChange={(e) => setEditForm((p) => ({ ...p, highlight_color: e.target.value }))}
                placeholder="#HEX หรือ rainbow"
                className="font-mono text-sm"
              />
            </div>

            {/* Toggles */}
            <div className="rounded-xl border p-3 space-y-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">สถานะพิเศษ</p>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4 text-yellow-500" />
                  <div>
                    <p className="text-sm font-medium">Featured (Carousel)</p>
                    <p className="text-xs text-muted-foreground">แสดงใน Carousel หน้าหลัก</p>
                  </div>
                </div>
                <Switch
                  checked={editForm.is_featured}
                  onCheckedChange={(v) => setEditForm((p) => ({ ...p, is_featured: v }))}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-blue-500" />
                  <div>
                    <p className="text-sm font-medium">Verified</p>
                    <p className="text-xs text-muted-foreground">Badge ติ๊กถูกสีฟ้า</p>
                  </div>
                </div>
                <Switch
                  checked={editForm.is_verified}
                  onCheckedChange={(v) => setEditForm((p) => ({ ...p, is_verified: v }))}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Handshake className="h-4 w-4 text-purple-500" />
                  <div>
                    <p className="text-sm font-medium">Partner</p>
                    <p className="text-xs text-muted-foreground">สถานะพาร์ทเนอร์</p>
                  </div>
                </div>
                <Switch
                  checked={editForm.is_partner}
                  onCheckedChange={(v) => setEditForm((p) => ({ ...p, is_partner: v }))}
                />
              </div>
            </div>

            {/* Carousel order */}
            {editForm.is_featured && (
              <div className="space-y-1.5">
                <Label>ลำดับใน Carousel</Label>
                <Input
                  type="number"
                  min={0}
                  value={editForm.carousel_order}
                  onChange={(e) => setEditForm((p) => ({ ...p, carousel_order: e.target.value }))}
                  placeholder="0, 1, 2, ..."
                  className="w-32"
                />
              </div>
            )}

            {/* QC comment */}
            <div className="space-y-1.5">
              <Label>หมายเหตุ QC (ภายใน)</Label>
              <Input
                value={editForm.qc_comment}
                onChange={(e) => setEditForm((p) => ({ ...p, qc_comment: e.target.value }))}
                placeholder="หมายเหตุสำหรับทีมงาน..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditServer(null)}>ยกเลิก</Button>
            <Button onClick={handleSaveEdit} disabled={editLoading}>
              {editLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="ยืนยันการลบ"
        description={`คุณต้องการลบเซิร์ฟเวอร์ "${deleteTarget?.name ?? ''}" ใช่หรือไม่? การลบไม่สามารถย้อนกลับได้`}
        confirmLabel="ยืนยันการลบ"
        cancelLabel="ยกเลิก"
        variant="destructive"
        loading={isDeleting}
        onConfirm={handleDelete}
      />

      {/* ── Carousel Manager Dialog ── */}
      <Dialog open={isCarouselOpen} onOpenChange={(o) => !o && setIsCarouselOpen(false)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <LayoutList className="h-5 w-5 text-primary" /> จัดการระบบ Discord Carousel
            </DialogTitle>
            <DialogDescription>
              เลือกรูปแบบการแสดงผล Carousel ระหว่างระบบอัตโนมัติ ชุมชนมาแรง (Trending & Active) หรือกำหนดเอง
            </DialogDescription>
          </DialogHeader>

          <Tabs value={carouselTab} onValueChange={(v: any) => setCarouselTab(v)} className="w-full pt-2">
            <TabsList className="grid grid-cols-2 w-full mb-4">
              <TabsTrigger value="auto" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <Flame className="w-4 h-4 text-orange-400" />
                <span>อัตโนมัติ Top {carouselSettings.limit || 7} (ชุมชนมาแรง)</span>
              </TabsTrigger>
              <TabsTrigger value="manual" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <LayoutList className="w-4 h-4" />
                <span>กำหนดเอง (Manual)</span>
              </TabsTrigger>
            </TabsList>

            {/* ── Tab 1: Auto Mode (Top 7 Trending & Active) ── */}
            <TabsContent value="auto" className="space-y-4 m-0">
              <div className="p-3.5 rounded-xl bg-orange-500/10 border border-orange-500/20 text-xs text-foreground space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-orange-600 dark:text-orange-400 text-sm">
                  <Flame className="w-4 h-4" /> เงื่อนไขระบบอัตโนมัติ (Top {carouselSettings.limit || 7} ชุมชนมาแรง & คึกคัก)
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  • เฉพาะเซิร์ฟเวอร์ที่ Active ในรอบ <strong>{carouselSettings.window_days || 7} วันล่าสุด</strong> หรือกำลังมีสมาชิกคุยไมค์สด (`live_voice_count &gt; 0`) เท่านั้นที่จะมีสิทธิ์แสดงผล<br />
                  • จัดอันดับด้วย <strong>คะแนนผสมผสาน (Trending & Active Score)</strong>: คนคุยไมค์สด, ยอดคลิกเข้าชม, คะแนนรีวิว, และกิจกรรมในรอบสัปดาห์ คัดเฉพาะ <strong>Top {carouselSettings.limit || 7}</strong> ขึ้นแสดง
                </p>
              </div>

              {/* Settings Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border bg-muted/20">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">จำนวนเซิร์ฟเวอร์สูงสุด (Top N)</Label>
                  <Select
                    value={String(carouselSettings.limit || 7)}
                    onValueChange={(val) => setCarouselSettings((prev) => ({ ...prev, limit: Number(val) }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5">Top 5 รายการ</SelectItem>
                      <SelectItem value="7">Top 7 รายการ (แนะนำ)</SelectItem>
                      <SelectItem value="10">Top 10 รายการ</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">ช่วงเวลา Active ตรวจสอบ</Label>
                  <Select
                    value={String(carouselSettings.window_days || 7)}
                    onValueChange={(val) => setCarouselSettings((prev) => ({ ...prev, window_days: Number(val) }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="3">3 วันล่าสุด</SelectItem>
                      <SelectItem value="7">7 วันล่าสุด (แนะนำตามรอบ Cooldown)</SelectItem>
                      <SelectItem value="14">14 วันล่าสุด</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Live Preview List */}
              {(() => {
                const windowDays = carouselSettings.window_days || 7;
                const cutoffTime = Date.now() - windowDays * 24 * 60 * 60 * 1000;
                const limitCount = carouselSettings.limit || 7;
                const approved = servers.filter((s) => s.status === 'approved');

                const scoredServers = approved
                  .filter((s) => s.bumped_at && new Date(s.bumped_at).getTime() >= cutoffTime)
                  .map((s) => {
                    const computed = calculateWeeklyActiveScore(s);
                    return {
                      ...s,
                      weekly_score: computed.score,
                      trending_badge: computed.badge,
                    };
                  })
                  .sort((a, b) => {
                    if (carouselSettings.prioritize_partners && a.is_partner !== b.is_partner) {
                      return a.is_partner ? -1 : 1;
                    }
                    return b.weekly_score - a.weekly_score;
                  });

                const topList = scoredServers.slice(0, limitCount);
                const waitList = scoredServers.slice(limitCount);
                const inactiveList = approved.filter(
                  (s) => !s.bumped_at || new Date(s.bumped_at).getTime() < cutoffTime
                );

                return (
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <Trophy className="w-3.5 h-3.5 text-yellow-500" />
                          <span>อันดับที่จะได้ขึ้น Carousel ({topList.length}/{limitCount} เซิร์ฟเวอร์)</span>
                        </p>
                        <Badge variant="outline" className="text-xs bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/30">
                          Active ใน {windowDays} วัน
                        </Badge>
                      </div>

                      {topList.length === 0 ? (
                        <div className="p-6 text-center border rounded-xl border-dashed bg-muted/10 space-y-1">
                          <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto" />
                          <p className="text-sm font-medium text-foreground">ยังไม่มีเซิร์ฟเวอร์ที่ดันในรอบ {windowDays} วัน</p>
                          <p className="text-xs text-muted-foreground">เมื่อเจ้าของเซิร์ฟเวอร์กดปุ่มดัน จะขึ้นแสดงที่นี่ทันที</p>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {topList.map((s, idx) => (
                            <div
                              key={s.id}
                              className={cn(
                                "flex items-center gap-2.5 p-2.5 rounded-xl border bg-card/60 hover:bg-muted/30 transition-colors",
                                isRainbow(s.highlight_color) && "rainbow-border-glow"
                              )}
                              style={getHighlightCardStyle(s.highlight_color)}
                            >
                              <span className={cn(
                                'w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0',
                                idx === 0 ? 'bg-yellow-500 text-black shadow-sm' :
                                idx === 1 ? 'bg-slate-300 text-black' :
                                idx === 2 ? 'bg-amber-600 text-white' :
                                'bg-muted text-muted-foreground font-mono'
                              )}>
                                {idx + 1}
                              </span>

                              <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0 border bg-background">
                                <SafeAdminServerIcon url={s.icon_url} name={s.name} />
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={cn(
                                      "text-sm font-semibold text-foreground truncate",
                                      getNameHighlightClass(s.highlight_color)
                                    )}
                                    style={getNameHighlightStyle(s.highlight_color)}
                                  >
                                    {s.name}
                                  </span>
                                  {s.is_verified && <ShieldCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
                                  {s.is_partner && <Handshake className="w-3.5 h-3.5 text-purple-500 shrink-0" />}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-[var(--admin-text-muted)] mt-0.5 flex-wrap">
                                  <span className={cn('px-1.5 py-0.5 rounded text-xs font-semibold border shadow-xs', s.trending_badge?.color)}>
                                    {s.trending_badge?.text || `🔥 ดัน ${s.bump_count || 1} ครั้ง`}
                                  </span>
                                  <span>•</span>
                                  <span>ดัน {getTimeSince(s.bumped_at)}</span>
                                  <span>•</span>
                                  <span className="text-[var(--admin-status-success-text)]">เหลือ {getRemainingTime(s.bumped_at, windowDays)}</span>
                                </div>
                              </div>

                              <Badge className="bg-emerald-600 text-white text-xs shrink-0 rounded-[var(--admin-radius-badge)]">
                                แสดงบน Carousel
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Waiting List (Rank 8+) */}
                    {waitList.length > 0 && (
                      <div className="pt-2 border-t">
                        <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> รายการรออันดับถัดไป ({waitList.length} เซิร์ฟเวอร์)
                        </p>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto">
                          {waitList.map((s, idx) => (
                            <div key={s.id} className="flex items-center gap-2 p-2 rounded-lg border bg-muted/20 text-xs">
                              <span className="font-mono text-muted-foreground w-6 text-center shrink-0">#{limitCount + idx + 1}</span>
                              <span className="flex-1 font-medium truncate">{s.name}</span>
                              <span className="text-muted-foreground shrink-0">ดัน {s.bump_count || 1} ครั้ง</span>
                              <Badge variant="outline" className="text-xs text-muted-foreground shrink-0">รออันดับ</Badge>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Inactive Servers */}
                    {inactiveList.length > 0 && (
                      <div className="pt-2 border-t">
                        <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1 text-red-500/80">
                          <XCircle className="w-3.5 h-3.5" /> เซิร์ฟเวอร์ที่หลุดจาก Carousel (ไม่ได้ดันเกิน {windowDays} วัน) ({inactiveList.length} เซิร์ฟเวอร์)
                        </p>
                        <div className="space-y-1 max-h-28 overflow-y-auto">
                          {inactiveList.slice(0, 10).map((s) => (
                            <div key={s.id} className="flex items-center justify-between p-1.5 rounded-md text-xs text-muted-foreground hover:bg-muted/20">
                              <span className="truncate flex-1">{s.name}</span>
                              <span className="text-xs shrink-0 text-red-500/70">
                                {s.bumped_at ? `ดันล่าสุด ${getTimeSince(s.bumped_at)}` : 'ยังไม่เคยดัน'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </TabsContent>

            {/* ── Tab 2: Manual Mode ── */}
            <TabsContent value="manual" className="space-y-4 m-0">
              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-foreground flex items-start gap-2">
                <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                <p className="text-muted-foreground leading-relaxed">
                  ในโหมดกำหนดเอง แอดมินสามารถเลือกและสลับลำดับเซิร์ฟเวอร์ใน Carousel ได้ด้วยตนเองอย่างอิสระ
                </p>
              </div>

              {/* Current carousel list */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                  ลำดับปัจจุบัน ({carouselOrder.length} เซิร์ฟเวอร์)
                </p>
                {carouselOrder.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4 border rounded-xl border-dashed">
                    ยังไม่มีเซิร์ฟเวอร์ใน Carousel (เลือกเพิ่มจากรายการด้านล่าง)
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {carouselOrder.map((s, i) => (
                      <div key={s.id} className="flex items-center gap-2 p-2 border rounded-xl bg-card">
                        <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span className="text-xs font-mono text-muted-foreground w-5 shrink-0">{i + 1}</span>
                        {s.icon_url ? (
                          <img src={s.icon_url} alt={s.name} className="w-7 h-7 rounded-lg object-cover shrink-0" />
                        ) : (
                          <div className="w-7 h-7 rounded-lg bg-primary/20 text-primary flex items-center justify-center text-xs font-bold shrink-0">{s.name[0]}</div>
                        )}
                        <span className="flex-1 text-sm font-medium truncate">{s.name}</span>
                        <div className="flex gap-1 shrink-0">
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0 rounded-[var(--admin-radius-control)]" onClick={() => moveCarouselItem(i, -1)} disabled={i === 0}>▲</Button>
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0 rounded-[var(--admin-radius-control)]" onClick={() => moveCarouselItem(i, 1)} disabled={i === carouselOrder.length - 1}>▼</Button>
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0 rounded-[var(--admin-radius-control)] text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)]" onClick={() => removeFromCarousel(s.id)}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Add from approved servers */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                  เพิ่มเซิร์ฟเวอร์ที่อนุมัติแล้ว
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {servers
                    .filter((s) => s.status === 'approved' && !carouselOrder.find((c) => c.id === s.id))
                    .map((s) => (
                      <div key={s.id} className="flex items-center gap-2 p-2 border rounded-xl hover:bg-muted/30 cursor-pointer transition-colors" onClick={() => addToCarousel(s)}>
                        {s.icon_url ? (
                          <img src={s.icon_url} alt={s.name} className="w-6 h-6 rounded-md object-cover shrink-0" />
                        ) : (
                          <div className="w-6 h-6 rounded-md bg-primary/20 text-primary flex items-center justify-center text-xs font-bold shrink-0">{s.name[0]}</div>
                        )}
                        <span className="flex-1 text-sm truncate">{s.name}</span>
                        <Plus className="h-3.5 w-3.5 text-muted-foreground" />
                      </div>
                    ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="pt-2 border-t mt-4 gap-2">
            <Button variant="outline" onClick={() => setIsCarouselOpen(false)}>ยกเลิก</Button>
            <Button onClick={saveCarouselOrder} disabled={carouselSaving} className="gap-1.5">
              {carouselSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>บันทึกการตั้งค่า</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Category Management Dialog ── */}
      <Dialog open={isCatDialogOpen} onOpenChange={setIsCatDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>จัดการหมวดหมู่เซิร์ฟเวอร์</DialogTitle>
            <DialogDescription>เพิ่ม แก้ไข หรือลบหมวดหมู่</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex gap-2 items-end">
              <div className="space-y-1 flex-shrink-0">
                <Label className="text-xs">ไอคอน</Label>
                <Input value={newCatIcon} onChange={(e) => setNewCatIcon(e.target.value)} className="w-16 text-center" />
              </div>
              <div className="space-y-1 flex-1">
                <Label className="text-xs">ชื่อหมวดหมู่</Label>
                <Input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="เช่น Community, Gaming" />
              </div>
              <Button size="sm" onClick={handleAddCategory} disabled={catLoading || !newCatName.trim()}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {categories.map((cat) => (
                <div key={cat.id} className="flex items-center gap-2 p-2 border rounded-lg">
                  {editCat?.id === cat.id ? (
                    <>
                      <Input value={editCat.icon} onChange={(e) => setEditCat({ ...editCat, icon: e.target.value })} className="w-12 text-center text-sm" />
                      <Input value={editCat.name} onChange={(e) => setEditCat({ ...editCat, name: e.target.value })} className="flex-1 text-sm" />
                      <Button size="sm" variant="ghost" onClick={handleUpdateCategory} disabled={catLoading}><Check className="h-3.5 w-3.5 text-green-600" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditCat(null)}><X className="h-3.5 w-3.5" /></Button>
                    </>
                  ) : (
                    <>
                      <span className="text-lg">{cat.icon}</span>
                      <span className="flex-1 text-sm font-medium">{cat.name}</span>
                      <Button size="sm" variant="ghost" onClick={() => setEditCat(cat)}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => handleDeleteCategory(cat.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </>
                  )}
                </div>
              ))}
              {categories.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">ยังไม่มีหมวดหมู่</p>}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Batch Scan Invites Dialog ── */}
      <Dialog open={isScanOpen} onOpenChange={(open) => { if (!isScanning) setIsScanOpen(open); }}>
        <DialogContent className="max-w-lg rounded-[var(--admin-radius-modal)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Search className="h-5 w-5 text-primary" />
              ตรวจสอบลิงก์เชิญ (เฉพาะที่อนุมัติแล้ว)
            </DialogTitle>
            <DialogDescription>
              ระบบจะยิงตรวจสอบลิงก์เชิญ Discord เฉพาะเซิร์ฟเวอร์ที่อนุมัติแล้ว และอัปเดตสถานะ (ลิงก์ปกติ / ลิงก์พัง) ให้อัตโนมัติ (ไม่ตรวจสอบรายการที่ปฏิเสธ)
            </DialogDescription>
          </DialogHeader>

          <div className="py-3 space-y-4">
            {/* Action explanation */}
            {!scanSummary && (
              <div className="bg-primary/5 dark:bg-primary/10 rounded-xl p-4 border border-primary/20 space-y-2">
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-primary" /> ตรวจสอบทั้งหมด {approvedServers.length} เซิร์ฟเวอร์ (เฉพาะที่อนุมัติแล้ว)
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  ระบบจะตรวจสอบเฉพาะเซิร์ฟเวอร์ที่ได้รับการอนุมัติแล้ว และเว้นระยะเวลา 500ms ต่อลิงก์เพื่อป้องกัน Discord API Rate limit (429) โดยจะอัปเดตข้อมูลสมาชิกและรูปภาพล่าสุดให้อัตโนมัติด้วย
                </p>
              </div>
            )}

            {/* Scanning progress */}
            {scanSummary && (
              <div className="space-y-3">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground truncate max-w-[280px]">
                    {isScanning ? `กำลังตรวจสอบ: ${scanSummary.currentName}` : '✅ ตรวจสอบเสร็จสิ้นแล้ว'}
                  </span>
                  <span className="font-semibold">{scanSummary.current} / {scanSummary.total}</span>
                </div>
                <Progress value={scanSummary.total > 0 ? (scanSummary.current / scanSummary.total) * 100 : 0} className="h-2 rounded-full" />

                {/* Counter boxes */}
                <div className="grid grid-cols-3 gap-2 pt-2 text-center">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">ลิงก์ปกติ</p>
                    <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{scanSummary.validCount}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-destructive/10 border border-destructive/30">
                    <p className="text-xs text-destructive font-medium">ลิงก์พัง</p>
                    <p className="text-lg font-bold text-destructive">{scanSummary.expiredCount}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-muted border">
                    <p className="text-xs text-muted-foreground font-medium">ข้อผิดพลาด</p>
                    <p className="text-lg font-bold text-foreground">{scanSummary.errorCount}</p>
                  </div>
                </div>

                {/* List of broken servers if any */}
                {scanSummary.expiredList.length > 0 && (
                  <div className="space-y-1.5 pt-2">
                    <Label className="text-xs font-semibold text-destructive flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> พบบริการที่ลิงก์พัง/หมดอายุ:
                    </Label>
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                      {scanSummary.expiredList.map((exp) => (
                        <div key={exp.id} className="flex items-center justify-between text-xs p-2 rounded-lg bg-destructive/5 border border-destructive/20">
                          <span className="font-medium truncate max-w-[200px]">{exp.name}</span>
                          <Badge variant="destructive" className="text-xs shrink-0">ลิงก์หมดอายุ</Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              disabled={isScanning}
              onClick={() => { setIsScanOpen(false); setScanSummary(null); }}
              className="rounded-xl"
            >
              {isScanning ? 'กำลังสแกน...' : 'ปิด'}
            </Button>
            <Button
              onClick={handleStartScan}
              disabled={isScanning || approvedServers.length === 0}
              className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
            >
              {isScanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>กำลังตรวจสอบ...</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  <span>เริ่มตรวจสอบ ({approvedServers.length} รายการที่อนุมัติแล้ว)</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Confirm Status Dialog (Approve / Reject with Reason) ── */}
      <Dialog open={!!confirmTarget} onOpenChange={(open) => { if (!open && !confirmLoading) { setConfirmTarget(null); setRejectReason(''); } }}>
        <DialogContent className="max-w-md rounded-[var(--admin-radius-modal)] bg-[var(--admin-surface-section)] border-[var(--admin-border-default)]">
          <DialogHeader>
            <DialogTitle className={cn(
              "flex items-center gap-2 text-base font-bold",
              confirmTarget?.status === 'rejected' ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'
            )}>
              {confirmTarget?.status === 'rejected' ? (
                <>
                  <XCircle className="w-5 h-5" />
                  <span>ปฏิเสธการโปรโมทเซิร์ฟเวอร์</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  <span>อนุมัติการโปรโมทเซิร์ฟเวอร์</span>
                </>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {confirmTarget?.status === 'rejected'
                ? `ระบุข้อความเหตุผลการปฏิเสธเซิร์ฟเวอร์ "${confirmTarget?.server.name}" (จะแสดงในการแจ้งเตือน Notice หน้าเว็บของผู้ใช้)`
                : `ยืนยันการอนุมัติเซิร์ฟเวอร์ "${confirmTarget?.server.name}" ให้โปรโมทบนเว็บไซต์?`}
            </DialogDescription>
          </DialogHeader>

          {confirmTarget?.status === 'rejected' && (
            <div className="space-y-2 py-2">
              <Label className="text-xs font-semibold">ข้อความเหตุผลที่จะแจ้งผู้ใช้ <span className="text-destructive">*</span></Label>
              <Textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="ระบุข้อความเหตุผล เช่น ลิงก์เชิญหมดอายุ หรือ ข้อมูลเซิร์ฟเวอร์ไม่ครบถ้วน เพื่อให้ผู้ใช้ทราบ..."
                className="min-h-[100px] rounded-xl text-xs resize-none"
              />
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              variant="outline"
              disabled={confirmLoading}
              onClick={() => { setConfirmTarget(null); setRejectReason(''); }}
              className="rounded-xl"
            >
              ยกเลิก
            </Button>
            <Button
              disabled={confirmLoading || (confirmTarget?.status === 'rejected' && !rejectReason.trim())}
              onClick={handleConfirmStatus}
              className={cn(
                "rounded-xl gap-1.5",
                confirmTarget?.status === 'rejected'
                  ? "bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              )}
            >
              {confirmLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{confirmTarget?.status === 'rejected' ? 'ยืนยันปฏิเสธ' : 'ยืนยันอนุมัติ'}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
