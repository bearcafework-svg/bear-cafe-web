import React, { useCallback, useEffect, useState, useMemo, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RichSelect, type RichSelectItem } from '@/components/ui/rich-select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { UserClickMenu } from '@/components/admin/UserClickMenu';
import { useToast } from '@/hooks/use-toast';
import { useAdminNotification } from '@/components/admin/AdminNotificationToast';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/integrations/supabase/client';
import type { TablesInsert } from '@/integrations/supabase/types';
import {
  RefreshCw, Ban, AlertTriangle, Clock, User, Shield, Hash,
  MessageSquare, Gavel, X, ChevronLeft, ChevronRight,
  EyeOff, Eye, Loader2, Plus, UploadCloud, Trash2,
  Bell, BellOff, Mail, Pencil, Check, ImagePlus, Send, Search,
  History, ImageIcon,
} from 'lucide-react';
import imageCompression from 'browser-image-compression';
import { cn, getOptimizedImageUrl } from '@/lib/utils';
import { DatePicker } from '@/components/ui/date-picker';
import {
  AdminToolbar,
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
  AdminSkeletonCards,
  AdminEmptyState,
} from '@/components/admin/ui';

// ─── Constants ───────────────────────────────────────────────────────────────

const ITEMS_PER_PAGE = 12;
const TAG_WARN_CHANNEL_ID = '1524123469011357705';

const PUNISH_RICH_OPTIONS: RichSelectItem[] = [
  {
    id: 'punish-general',
    label: 'แท็กบอกทั่วไป',
    value: 'แท็กบอกทั่วไป',
    description: 'แจ้งเตือนหรือบอกกล่าวทั่วไป ไม่มีการลงโทษ และไม่มีปุ่มปลดถ้วยความผิดใน Discord',
    icon: '📢',
    badge: 'แท็กทั่วไป',
    badgeColor: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25',
  },
  {
    id: 'punish-profile',
    label: 'ชื่อ/รูปไม่เหมาะสม',
    value: 'ชื่อ/รูปไม่เหมาะสม',
    description: 'แจ้งเตือนให้สมาชิกปรับเปลี่ยนชื่อ Display Name หรือรูปโปรไฟล์ให้ถูกต้องตามระเบียบ',
    icon: '🏷️',
    badge: 'แก้ไขโปรไฟล์',
    badgeColor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25',
  },
  {
    id: 'punish-greentea',
    label: 'ชาเขียวเตือนใจ',
    value: 'ミ ชาเขียวเตือนใจ 𓂃 🍵',
    description: 'ตักเตือนสำหรับความผิดเล็กน้อยหรือทำผิดกฎกติกาคาเฟ่ครั้งแรก',
    icon: (
      <img
        src="/icons/warn-green-tea.png"
        alt="ชาเขียวเตือนใจ"
        className="h-6 w-6 object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    ),
    badge: 'ยศตักเตือน',
    badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  },
  {
    id: 'punish-coffee',
    label: 'ถ้วยกาแฟ',
    value: 'ミ ถ้วยกาแฟ 𓂃 ☕',
    description: 'ตักเตือนครั้งที่ 1 สำหรับการกระทำผิดซ้ำ ระงับสิทธิ์ร่วมกิจกรรมชั่วคราว',
    icon: (
      <img
        src="/icons/warn-coffee.png"
        alt="ถ้วยกาแฟ"
        className="h-6 w-6 object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    ),
    badge: 'เตือนครั้งที่ 1',
    badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
  },
  {
    id: 'punish-doubleshot',
    label: 'กาแฟดับเบิ้ลช็อต',
    value: 'ミ กาแฟดับเบิ้ลช็อต 𓂃 ☕☕',
    description: 'ตักเตือนครั้งที่ 2 ขั้นร้ายแรง โทษขั้นสูงสุดก่อนพิจารณาเตะหรือแบนถาวร',
    icon: (
      <img
        src="/icons/warn-double-shot.png"
        alt="กาแฟดับเบิ้ลช็อต"
        className="h-6 w-6 object-contain"
        style={{ imageRendering: 'pixelated' }}
      />
    ),
    badge: 'เตือนครั้งที่ 2',
    badgeColor: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/25',
  },
  {
    id: 'punish-kick',
    label: 'เตะออกจากเซิร์ฟเวอร์',
    value: 'เตะ',
    description: 'นำสมาชิกออกจากเซิร์ฟเวอร์ทันที สามารถเข้าร่วมใหม่ได้หากได้รับคำเชิญ',
    icon: '👢',
    badge: 'ลงโทษทันที',
    badgeColor: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25',
  },
  {
    id: 'punish-ban',
    label: 'แบนถาวร',
    value: 'แบนถาวร',
    description: 'ระงับสิทธิ์การเข้าเซิร์ฟเวอร์ถาวร และบันทึกประวัติการกระทำผิดในระบบ',
    icon: '🔨',
    badge: 'ขั้นเด็ดขาด',
    badgeColor: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25',
  },
];

const PUNISH_OPTIONS = PUNISH_RICH_OPTIONS.map((o) => ({ value: o.value, label: o.label }));

// ─── Types ────────────────────────────────────────────────────────────────────

interface WarnRecord {
  id: string;
  log_timestamp: string | null;
  created_at: string;
  sequence: number;
  barista_id: string | null;
  member_id: string | null;
  message: string | null;
  punish: string | null;
  image_url: string | null;
  image_url_2: string | null;
  is_spoiler: boolean;
  is_spoiler_2: boolean;
  _cancelStatus?: 'pending' | 'approved' | 'rejected' | null;
  _cancelledAt?: string | null;
  _requestedBy?: string | null;
  _showBlur?: boolean;
}

interface DiscordProfile {
  discord_id: string;
  username: string;
  discord_username: string | null;
  nickname: string | null;
  avatar_url: string | null;
}

type TagWarnCancelRequestInsert = TablesInsert<'tag_warn_cancel_requests'>;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTimestamp(raw: string | null | undefined): string {
  if (!raw) return '-';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('th-TH', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function formatPunishLabel(punish: string | null): string {
  if (!punish) return '-';
  const clean = punish
    .replace('🍵', '')
    .replace('☕☕', '')
    .replace('☕', '')
    .replace('ミ', '')
    .replace('𓂃', '')
    .trim();
  return clean || punish;
}

function getPunishBadgeStyle(punish: string | null): string {
  if (!punish) return "bg-muted text-muted-foreground border-border/30";
  const clean = punish.toLowerCase();
  if (clean.includes('แท็กบอกทั่วไป')) {
    return "bg-sky-500/10 border-sky-500/25 text-sky-700 dark:text-sky-400";
  }
  if (clean.includes('ชาเขียว')) {
    return "bg-green-500/10 border-green-500/25 text-green-700 dark:text-green-400";
  }
  if (clean.includes('ถ้วยกาแฟ')) {
    return "bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-400";
  }
  if (clean.includes('ดับเบิ้ลช็อต') || clean.includes('ดับเบิ้ล')) {
    return "bg-orange-500/10 border-orange-500/25 text-orange-800 dark:text-orange-400";
  }
  if (clean.includes('เตะ')) {
    return "bg-red-500/10 border-red-500/25 text-red-700 dark:text-red-400";
  }
  if (clean.includes('แบน')) {
    return "bg-destructive/15 border-destructive/25 text-destructive";
  }
  return "bg-muted text-muted-foreground border-border/30";
}

// ─── Component ────────────────────────────────────────────────────────────────

export function TagWarnLogsManagement() {
  const { toast } = useToast();
  const { notify } = useAdminNotification();
  const { user } = useAuth();

  // core data
  const [records, setRecords] = useState<WarnRecord[]>([]);
  const recordsRef = useRef<WarnRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // pagination & filters
  const [currentPage, setCurrentPage] = useState(1);
  const [caseQuery, setCaseQuery] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [baristaQuery, setBaristaQuery] = useState('');
  const [dateQuery, setDateQuery] = useState('');

  // profile resolution
  const [profileMap, setProfileMap] = useState<Map<string, DiscordProfile>>(new Map());

  // image preview
  const [previewImages, setPreviewImages] = useState<string[]>([]);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewError, setPreviewError] = useState(false);

  const openPreview = (images: string[], index: number = 0) => {
    setPreviewError(false);
    setPreviewImages(images);
    setPreviewIndex(index);
  };

  // cancel
  const [cancelTarget, setCancelTarget] = useState<WarnRecord | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // delete
  const [deleteTarget, setDeleteTarget] = useState<WarnRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // add warn
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [addLoading, setAddLoading] = useState(false);
  const [newWarn, setNewWarn] = useState({ memberId: '', message: '', punish: '' });
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [spoilerFlags, setSpoilerFlags] = useState<boolean[]>([false, false]);
  const [spoilerAll, setSpoilerAll] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // add warn tabs & ticket notice
  const [addWarnTab, setAddWarnTab] = useState<'warn' | 'ticket'>('warn');
  const [ticketNotice, setTicketNotice] = useState({ memberId: '', channelId: '' });
  const [isSendingTicketNotice, setIsSendingTicketNotice] = useState(false);

  // send to discord
  const [sendTarget, setSendTarget] = useState<WarnRecord | null>(null);
  const [isSending, setIsSending] = useState(false);

  // edit
  const [editTarget, setEditTarget] = useState<WarnRecord | null>(null);
  const [editForm, setEditForm] = useState({ message: '', punish: '' });
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // webhook toggle
  const [webhookEnabled, setWebhookEnabled] = useState(true);

  // layout settings: card view only
  const layoutView: 'cozy' = 'cozy';

  const [revealedCardImages, setRevealedCardImages] = useState<Set<string>>(new Set());
  const toggleRevealCardImages = (recordId: string) => {
    setRevealedCardImages(prev => {
      const next = new Set(prev);
      if (next.has(recordId)) next.delete(recordId);
      else next.add(recordId);
      return next;
    });
  };

  // template manager
  const [templates, setTemplates] = useState<any[]>([]);
  const [isTemplateManagerOpen, setIsTemplateManagerOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any | null>(null);
  const [templateForm, setTemplateForm] = useState({ title: '', message: '' });
  const [savingTemplate, setSavingTemplate] = useState(false);

  // case change logs
  const [selectedCaseLogs, setSelectedCaseLogs] = useState<any[]>([]);
  const [loadingCaseLogs, setLoadingCaseLogs] = useState(false);
  const [isCaseLogsOpen, setIsCaseLogsOpen] = useState(false);
  const [caseLogsTarget, setCaseLogsTarget] = useState<WarnRecord | null>(null);

  // fetch templates
  const fetchTemplates = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('tag_warn_templates')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setTemplates(data || []);
    } catch (err) {
      console.error('Error fetching templates:', err);
    }
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const templateRichOptions = useMemo<RichSelectItem[]>(() => {
    return templates.map((tpl) => ({
      id: tpl.id,
      label: tpl.title,
      value: tpl.message,
      description: tpl.message,
      icon: '📋',
      badge: 'เทมเพลต',
      badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    }));
  }, [templates]);

  // template select helper
  const handleSelectTemplate = (templateMsg: string, target: 'add' | 'edit') => {
    if (target === 'add') {
      setNewWarn(prev => ({
        ...prev,
        message: prev.message ? `${prev.message}\n${templateMsg}` : templateMsg
      }));
    } else {
      setEditForm(prev => ({
        ...prev,
        message: prev.message ? `${prev.message}\n${templateMsg}` : templateMsg
      }));
    }
  };

  // template save/edit/delete handlers
  const handleSaveTemplate = async () => {
    if (!templateForm.title.trim() || !templateForm.message.trim()) {
      toast({ title: 'กรุณากรอกข้อมูลให้ครบถ้วน', variant: 'destructive' });
      return;
    }
    setSavingTemplate(true);
    try {
      if (editingTemplate) {
        const { error } = await supabase
          .from('tag_warn_templates')
          .update({
            title: templateForm.title.trim(),
            message: templateForm.message.trim(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingTemplate.id);
        if (error) throw error;
        toast({ title: 'แก้ไขข้อความเทมเพลตสำเร็จ' });
      } else {
        const { error } = await supabase
          .from('tag_warn_templates')
          .insert({
            title: templateForm.title.trim(),
            message: templateForm.message.trim(),
            created_by: user?.username || 'Admin',
          });
        if (error) throw error;
        toast({ title: 'เพิ่มข้อความเทมเพลตสำเร็จ' });
      }
      setTemplateForm({ title: '', message: '' });
      setEditingTemplate(null);
      await fetchTemplates();
    } catch (err: any) {
      toast({ title: 'เกิดข้อผิดพลาดในการบันทึกเทมเพลต', description: err.message, variant: 'destructive' });
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleStartEditTemplate = (tpl: any) => {
    setEditingTemplate(tpl);
    setTemplateForm({ title: tpl.title, message: tpl.message });
  };

  const handleCancelEditTemplate = () => {
    setEditingTemplate(null);
    setTemplateForm({ title: '', message: '' });
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm('ยืนยันที่จะลบข้อความเทมเพลตนี้ใช่หรือไม่?')) return;
    try {
      const { error } = await supabase
        .from('tag_warn_templates')
        .delete()
        .eq('id', id);
      if (error) throw error;
      toast({ title: 'ลบเทมเพลตสำเร็จ' });
      await fetchTemplates();
    } catch (err: any) {
      toast({ title: 'เกิดข้อผิดพลาดในการลบเทมเพลต', description: err.message, variant: 'destructive' });
    }
  };

  // case change logs helpers
  const fetchCaseLogs = async (caseId: string) => {
    setLoadingCaseLogs(true);
    try {
      const { data, error } = await supabase
        .from('tag_warn_case_logs')
        .select('*')
        .eq('case_id', caseId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setSelectedCaseLogs(data || []);
    } catch (err) {
      console.error('Error fetching case logs:', err);
    } finally {
      setLoadingCaseLogs(false);
    }
  };

  const handleOpenCaseLogs = (record: WarnRecord) => {
    setCaseLogsTarget(record);
    setSelectedCaseLogs([]);
    setIsCaseLogsOpen(true);
    fetchCaseLogs(record.id);
  };

  // ── Derived: preview URLs (revoke on change) ──────────────────────────────
  const previewUrls = useMemo(
    () => selectedFiles.map((f) => URL.createObjectURL(f)),
    [selectedFiles],
  );
  useEffect(() => {
    return () => { previewUrls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [previewUrls]);

  // ── Derived: filtered + paginated records ─────────────────────────────────
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (caseQuery && !String(r.sequence).includes(caseQuery.trim())) return false;
      if (memberQuery) {
        const q = memberQuery.toLowerCase().trim();
        const member = r.member_id ? profileMap.get(r.member_id) : null;
        const matchesId = (r.member_id ?? '').toLowerCase().includes(q);
        const matchesUsername = member ? member.username.toLowerCase().includes(q) : false;
        const matchesDiscordUsername = member && member.discord_username ? member.discord_username.toLowerCase().includes(q) : false;
        if (!matchesId && !matchesUsername && !matchesDiscordUsername) return false;
      }
      if (baristaQuery) {
        const q = baristaQuery.toLowerCase().trim();
        const barista = r.barista_id ? profileMap.get(r.barista_id) : null;
        const matchesId = (r.barista_id ?? '').toLowerCase().includes(q);
        const matchesUsername = barista ? barista.username.toLowerCase().includes(q) : false;
        const matchesDiscordUsername = barista && barista.discord_username ? barista.discord_username.toLowerCase().includes(q) : false;
        if (!matchesId && !matchesUsername && !matchesDiscordUsername) return false;
      }
      if (dateQuery) {
        const d = new Date(r.log_timestamp || r.created_at);
        const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (ymd !== dateQuery) return false;
      }
      return true;
    });
  }, [records, caseQuery, memberQuery, baristaQuery, dateQuery, profileMap]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / ITEMS_PER_PAGE));
  const paginatedRecords = filteredRecords.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE,
  );

  // ── Helpers ───────────────────────────────────────────────────────────────
  const isCancelled = (r: WarnRecord) => r._cancelStatus === 'approved';

  const updateRecords = useCallback((next: WarnRecord[]) => {
    recordsRef.current = next;
    setRecords(next);
  }, []);

  const resolveDisplayName = useCallback(
    (id: string | null): { name: string; discord_username: string | null; nickname: string | null; avatar: string | null; discord_id: string | null; hasRealProfile: boolean } => {
      if (!id) return { name: '-', discord_username: null, nickname: null, avatar: null, discord_id: null, hasRealProfile: false };
      const p = profileMap.get(id);
      if (p) return { name: p.username, discord_username: p.discord_username ?? null, nickname: p.nickname ?? null, avatar: p.avatar_url ?? null, discord_id: id, hasRealProfile: true };
      if (id.length > 8) return { name: `User-${id.slice(-4)}`, discord_username: null, nickname: null, avatar: null, discord_id: id, hasRealProfile: false };
      return { name: id, discord_username: null, nickname: null, avatar: null, discord_id: id, hasRealProfile: false };
    },
    [profileMap],
  );

  const toggleBlur = useCallback((id: string) => {
    updateRecords(recordsRef.current.map((r) => r.id === id ? { ...r, _showBlur: !r._showBlur } : r));
  }, [updateRecords]);

  const toggleSpoilerFlag = (idx: number) => {
    setSpoilerFlags((prev) => { const n = [...prev]; n[idx] = !n[idx]; return n; });
  };

  const removeFile = (idx: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
    setSpoilerFlags((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleFilesAdded = useCallback((incomingFiles: File[]) => {
    const validImages = incomingFiles.filter((f) => f.type.startsWith('image/'));
    if (validImages.length === 0) return;
    setSelectedFiles((prev) => {
      const remaining = 2 - prev.length;
      if (remaining <= 0) return prev;
      const toAdd = validImages.slice(0, remaining);
      setSpoilerFlags((s) => [...s, ...Array(toAdd.length).fill(false)]);
      return [...prev, ...toAdd];
    });
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    handleFilesAdded(files);
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    handleFilesAdded(files);
  };

  // ── Fetch profiles ────────────────────────────────────────────────────────
  const fetchProfiles = useCallback(async (discordIds: string[]) => {
    const uniqueIds = [...new Set(discordIds.filter(Boolean))];
    if (uniqueIds.length === 0) return;
    const { data } = await supabase
      .from('profiles')
      .select('discord_id, username, discord_username, nickname, avatar_url')
      .in('discord_id', uniqueIds);
    if (data) {
      const map = new Map<string, DiscordProfile>();
      (data as DiscordProfile[]).forEach((p) => map.set(p.discord_id, p));
      setProfileMap(map);
    }
  }, []);

  // ── Fetch data ────────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: logs, error: logsErr } = await supabase
        .from('tag_warn_logs')
        .select('id, log_timestamp, created_at, sequence, barista_id, member_id, message, punish, image_url, image_url_2, is_spoiler, is_spoiler_2')
        .order('sequence', { ascending: false });
      if (logsErr) throw logsErr;

      const { data: cancelReqs } = await supabase
        .from('tag_warn_cancel_requests')
        .select('warn_timestamp, status, requested_by_name, approved_at')
        .in('status', ['pending', 'approved']);

      const cancelMap = new Map<string, { status: 'pending' | 'approved'; requestedBy: string | null; cancelledAt: string | null }>();
      (cancelReqs ?? []).forEach((req: any) => {
        cancelMap.set(req.warn_timestamp, {
          status: req.status,
          requestedBy: req.requested_by_name ?? null,
          cancelledAt: req.approved_at ?? null,
        });
      });

      const enriched: WarnRecord[] = (logs ?? []).map((log: any) => {
        const cancel = cancelMap.get(log.log_timestamp);
        return {
          ...log,
          _cancelStatus: cancel?.status ?? null,
          _cancelledAt: cancel?.cancelledAt ? formatTimestamp(cancel.cancelledAt) : null,
          _requestedBy: cancel?.requestedBy ?? null,
          _showBlur: cancel?.status === 'approved' || cancel?.status === 'pending',
        };
      });

      updateRecords(enriched);
      const ids = enriched.flatMap((r) => [r.barista_id, r.member_id]).filter(Boolean) as string[];
      await fetchProfiles(ids);
    } catch (e: any) {
      setError(e?.message ?? 'เกิดข้อผิดพลาด');
    } finally {
      setLoading(false);
    }
  }, [fetchProfiles, updateRecords]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // auto-refresh every 2m (120s) when active to save egress
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchData();
    }, 120_000);
    return () => clearInterval(id);
  }, [fetchData]);

  // ── Load webhook setting ──────────────────────────────────────────────────
  useEffect(() => {
    supabase.from('site_settings').select('value').eq('key', 'tag_warn_webhook_enabled').single()
      .then(({ data }) => {
        if (data) setWebhookEnabled(data.value === true || data.value === 'true');
      });
  }, []);

  // ── Toggle webhook ────────────────────────────────────────────────────────
  const toggleWebhook = async (enabled: boolean) => {
    if (!user?.is_owner) return;
    setWebhookEnabled(enabled);
    const { error: settingsError } = await supabase
      .from('site_settings')
      .upsert({ key: 'tag_warn_webhook_enabled', value: enabled });
    if (settingsError) {
      toast({ title: 'บันทึกการตั้งค่าไม่สำเร็จ', variant: 'destructive' });
    } else {
      toast({ title: enabled ? 'เปิดการแจ้งเตือน Discord แล้ว' : 'ปิดการแจ้งเตือน Discord แล้ว' });
    }
  };

  // ── Add warn ──────────────────────────────────────────────────────────────
  const handleAddWarn = async () => {
    if (!newWarn.memberId.trim() || !newWarn.message.trim() || !newWarn.punish || selectedFiles.length === 0) {
      toast({ title: 'กรุณากรอกข้อมูลให้ครบถ้วนและอัปโหลดรูปภาพอย่างน้อย 1 รูป', variant: 'destructive' });
      return;
    }
    setAddLoading(true);

    const inputId = newWarn.memberId.trim();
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
          setAddLoading(false);
          return;
        }
      }
    } catch (e) {
      console.error('Error resolving member ID:', e);
    }

    try {
      const uploadUrl = async (file: File, idx: number): Promise<string> => {
        const compressed = await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1920, useWebWorker: true });
        const ext = file.name.split('.').pop() ?? 'jpg';
        const path = `tag-warn/${Date.now()}-${idx}.${ext}`;
        const contentType = compressed.type || (ext.toLowerCase() === 'png' ? 'image/png' : 'image/jpeg');
        const { error: upErr } = await supabase.storage.from('warn-images').upload(path, compressed, {
          contentType,
          upsert: false,
        });
        if (upErr) throw upErr;
        const { data: urlData } = supabase.storage.from('warn-images').getPublicUrl(path);
        return urlData.publicUrl;
      };

      const url1 = await uploadUrl(selectedFiles[0], 0);
      const url2 = selectedFiles[1] ? await uploadUrl(selectedFiles[1], 1) : null;

      const { error: insertErr } = await supabase.from('tag_warn_logs').insert({
        member_id: resolvedMemberId,
        message: newWarn.message.trim(),
        punish: newWarn.punish,
        barista_id: user?.discord_id ?? null,
        image_url: url1,
        image_url_2: url2,
        is_spoiler: spoilerFlags[0] ?? false,
        is_spoiler_2: spoilerFlags[1] ?? false,
        log_timestamp: new Date().toISOString(),
      });
      if (insertErr) throw insertErr;

      toast({ title: 'เพิ่มแท็กเตือนสำเร็จ' });
      setIsAddDialogOpen(false);
      setNewWarn({ memberId: '', message: '', punish: '' });
      setSelectedFiles([]);
      setSpoilerFlags([false, false]);
      setSpoilerAll(false);
      await fetchData();
    } catch (e: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: e?.message, variant: 'destructive' });
    } finally {
      setAddLoading(false);
    }
  };

  // ── Send to Discord ───────────────────────────────────────────────────────
  const handleSendToDiscord = async () => {
    if (!sendTarget) return;
    setIsSending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();

      if (sendTarget.punish === 'แท็กบอกทั่วไป') {
        const nowSeconds = Math.floor(Date.now() / 1000);
        const discordTimestamp = `<t:${nowSeconds}:F> (<t:${nowSeconds}:R>)`;
        const FALLBACK_WARN_IMAGE =
          "https://cdn.discordapp.com/attachments/1565840974737973428/1568275494611189790/90faf4784f1eebbb.png";
        const finalImageUrl = sendTarget.image_url || FALLBACK_WARN_IMAGE;

        type MediaItem = { media: { url: string }; spoiler?: boolean };
        const mediaItems: MediaItem[] = [
          {
            media: { url: finalImageUrl },
            ...(finalImageUrl === FALLBACK_WARN_IMAGE ? { spoiler: false } : (sendTarget.is_spoiler ? { spoiler: true } : {})),
          },
        ];
        if (sendTarget.image_url_2) {
          mediaItems.push({ media: { url: sendTarget.image_url_2 }, ...(sendTarget.is_spoiler_2 ? { spoiler: true } : {}) });
        }

        const payload = {
          flags: 32768,
          components: [
            {
              type: 17,
              components: [
                {
                  type: 12,
                  items: mediaItems,
                },
                {
                  type: 10,
                  content:
                    "## <a:bearg22:1396016006572412998>︲__` 𝖭𝗈𝗍𝗂𝖼𝖾 ₊ จากบาริสต้า 𓂃 `__\n-# แจ้งเตือนนี้เป็นการแจ้งเตือนอย่างเป็นทางการจากระบบ โดยระบบตรวจพบการดำเนินการบางส่วนที่อาจไม่เป็นไปตามเงื่อนไขที่กำหนด กรุณาอ่านรายละเอียดให้ครบถ้วนและปฏิบัติตามคำแนะนำของระบบเพื่อดำเนินการต่อ <:cuteplant:1152834055528783872>",
                },
                { type: 14, spacing: 2 },
                {
                  type: 10,
                  content:
                    `- **\` 📌 เคสอ้างอิง #${sendTarget.sequence ?? '-'} \`** *!*\n` +
                    `  - **สาเหตุ:** ${sendTarget.message}\n` +
                    ` > (👤)︰<@${sendTarget.member_id}> — ${sendTarget.member_id}\n` +
                    ` > (📝)︰${sendTarget.punish}\n` +
                    ` > (<a:7596clock:1160230591892029510>)︰${discordTimestamp}`,
                },
              ],
            },
          ],
        };

        const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-broadcast-test`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session?.access_token ?? ''}`,
          },
          body: JSON.stringify({
            channel_id: TAG_WARN_CHANNEL_ID,
            payload,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.details || json?.error || `HTTP ${res.status}`);
      } else {
        const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-tag-warn-embed`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session?.access_token ?? ''}`,
          },
          body: JSON.stringify({
            channel_id: TAG_WARN_CHANNEL_ID,
            member_id: sendTarget.member_id,
            message: sendTarget.message,
            punish: sendTarget.punish,
            sequence: sendTarget.sequence,
            image_url_1: sendTarget.image_url,
            image_url_2: sendTarget.image_url_2 ?? undefined,
            is_spoiler_1: sendTarget.is_spoiler ?? false,
            is_spoiler_2: sendTarget.is_spoiler_2 ?? false,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error ?? `HTTP ${res.status}`);
      }

      notify.success('ส่งแจ้งเตือน Discord สำเร็จ', `แจ้งเตือนเคสเตือนถูกส่งไปยัง Discord เรียบร้อยแล้ว`);
      toast({ title: 'ส่งแจ้งเตือน Discord สำเร็จ' });
      setSendTarget(null);
    } catch (e: any) {
      notify.error('ส่งแจ้งเตือน Discord ไม่สำเร็จ', e?.message || 'Discord API Error');
      toast({ title: 'ส่งแจ้งเตือนไม่สำเร็จ', description: e?.message, variant: 'destructive' });
    } finally {
      setIsSending(false);
    }
  };

  // ── Send ticket notice (จากบาริสต้า) ──
  const handleSendTicketNotice = async () => {
    if (!ticketNotice.memberId.trim()) {
      toast({ title: 'กรุณากรอก Member ID', variant: 'destructive' });
      return;
    }
    if (!ticketNotice.channelId.trim()) {
      toast({ title: 'กรุณากรอก Channel ID ห้องตั๋ว', variant: 'destructive' });
      return;
    }

    setIsSendingTicketNotice(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const targetMemberId = ticketNotice.memberId.trim();
      const targetChannelId = ticketNotice.channelId.trim();
      const deadlineSeconds = Math.floor(Date.now() / 1000) + 24 * 60 * 60; // นับไปข้างหน้า 24 ชม.

      const TICKET_BANNER_IMAGE =
        "https://cdn.discordapp.com/attachments/1565840974737973428/1568279453040246836/fdf7bf3da4fdfcd2.png?ex=6aef3d8e&is=6aedec0e&hm=581811a45f0d910e52d9b6a60f425c27559c7a927282d2b2dd033c57d30d0803&";

      const rawChannel = targetChannelId.trim();
      const extractedChannelId = rawChannel.match(/\d{17,20}$/)?.[0] || rawChannel.replace(/\D/g, '');
      const ticketUrl = rawChannel.startsWith('http')
        ? rawChannel
        : `https://discord.com/channels/1144251788493602848/${extractedChannelId || rawChannel}`;

      const payload = {
        flags: 32768,
        components: [
          {
            type: 17,
            components: [
              {
                type: 12,
                items: [
                  {
                    media: { url: TICKET_BANNER_IMAGE },
                  },
                ],
              },
              {
                type: 10,
                content: `## <a:bearg11:1396016056035840140>︲__\` 𝖭𝗈𝗍𝗂𝖼𝖾 ₊ จากบาริสต้า 𓂃 \`__\n-# ตอนนี้สมาชิกทำการเปิดห้องตั๋วไว้ รบกวนทำรายการให้เรียบร้อยตามข้อมูลด้านล่างด้วยค่ะ <:cuteplant:1152834055528783872>`,
              },
              {
                type: 14,
                spacing: 2,
              },
              {
                type: 10,
                content:
                  `- **\` 📌 รายละเอียด \`** *!*\n` +
                  `>>> (👤)︰<@${targetMemberId}> — ${targetMemberId}\n` +
                  `(<a:7596clock:1160230591892029510>)︰<t:${deadlineSeconds}:f> (<t:${deadlineSeconds}:R>)`,
              },
              {
                type: 14,
                divider: false,
              },
              {
                type: 1,
                components: [
                  {
                    type: 2,
                    style: 5,
                    url: ticketUrl,
                    label: "︲คลิกไปที่ห้อง",
                    emoji: {
                      id: "1563093703168360479",
                      name: "pingroleicon",
                      animated: false,
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const NOTICE_CHANNEL_ID = "1524123469011357705";

      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-broadcast-test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token ?? ''}`,
        },
        body: JSON.stringify({
          channel_id: NOTICE_CHANNEL_ID,
          payload,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.details || json?.error || `HTTP ${res.status}`);

      notify.success('ส่งแจ้งเตือนตั๋วสำเร็จ', 'ข้อความแจ้งเตือนถูกส่งไปยังห้อง Discord เรียบร้อยแล้ว');
      toast({ title: 'ส่งแจ้งเตือนตั๋วสำเร็จ' });
      setIsAddDialogOpen(false);
      setTicketNotice({ memberId: '', channelId: '' });
      setAddWarnTab('warn');
    } catch (e: any) {
      notify.error('ส่งแจ้งเตือนไม่สำเร็จ', e?.message || 'Discord API Error');
      toast({ title: 'ส่งแจ้งเตือนไม่สำเร็จ', description: e?.message, variant: 'destructive' });
    } finally {
      setIsSendingTicketNotice(false);
    }
  };

  // ── Save edit ─────────────────────────────────────────────────────────────
  const handleSaveEdit = async () => {
    if (!editTarget) return;
    setIsSavingEdit(true);
    try {
      const { error: editErr } = await supabase
        .from('tag_warn_logs')
        .update({ message: editForm.message, punish: editForm.punish })
        .eq('id', editTarget.id);
      if (editErr) throw editErr;

      // Insert case log for tracking edits
      await supabase.from('tag_warn_case_logs').insert({
        case_id: editTarget.id,
        operator_id: user?.discord_id || user?.id || 'unknown',
        operator_name: user?.username || 'Unknown',
        operator_avatar: user?.avatar_url || null,
        before_data: { message: editTarget.message, punish: editTarget.punish },
        after_data: { message: editForm.message, punish: editForm.punish },
        details: `แก้ไขข้อความเตือน หรือบทลงโทษ`,
      });

      toast({ title: 'แก้ไขข้อมูลสำเร็จ' });
      setEditTarget(null);
      await fetchData();
    } catch (e: any) {
      toast({ title: 'แก้ไขข้อมูลไม่สำเร็จ', description: e?.message, variant: 'destructive' });
    } finally {
      setIsSavingEdit(false);
    }
  };

  // ── Cancel case ───────────────────────────────────────────────────────────
  const handleCancel = async () => {
    if (!cancelTarget || !user) return;
    setCancelling(true);
    try {
      const insert: TagWarnCancelRequestInsert = {
        warn_timestamp: cancelTarget.log_timestamp,
        warn_sequence: String(cancelTarget.sequence),
        member_id: cancelTarget.member_id ?? undefined,
        requested_by: user.id,
        requested_by_name: user.username ?? null,
        status: 'pending',
      };
      const { error: reqErr } = await supabase.from('tag_warn_cancel_requests').insert(insert);
      if (reqErr) throw reqErr;
      toast({ title: 'ส่งคำขอยกเลิกเคสเรียบร้อย รอ Owner อนุมัติ' });
      setCancelTarget(null);
      await fetchData();
    } catch (e: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: e?.message, variant: 'destructive' });
    } finally {
      setCancelling(false);
    }
  };

  // ── Delete ────────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deleteTarget || !user?.is_owner) return;
    setIsDeleting(true);
    try {
      for (const url of [deleteTarget.image_url, deleteTarget.image_url_2].filter(Boolean) as string[]) {
        if (url.includes('/warn-images/')) {
          const path = url.split('/warn-images/')[1];
          if (path) await supabase.storage.from('warn-images').remove([path]);
        } else if (url.includes('/evidence/')) {
          const path = url.split('/evidence/')[1];
          if (path) await supabase.storage.from('evidence').remove([path]);
        }
      }
      const { error: delErr } = await supabase.from('tag_warn_logs').delete().eq('id', deleteTarget.id);
      if (delErr) throw delErr;
      toast({ title: 'ลบข้อมูลสำเร็จ' });
      setDeleteTarget(null);
      await fetchData();
    } catch (e: any) {
      toast({ title: 'ลบข้อมูลไม่สำเร็จ', description: e?.message, variant: 'destructive' });
    } finally {
      setIsDeleting(false);
    }
  };

  // ── Early returns ─────────────────────────────────────────────────────────
  if (loading && records.length === 0) {
    return (
      <div className="space-y-4">
        <div className="rounded-[var(--admin-radius-section)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-[var(--admin-text-primary)]">ประวัติแท็กเตือน</h2>
        </div>
        <AdminSkeletonCards count={6} />
      </div>
    );
  }

  if (error && records.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center rounded-[var(--admin-radius-section)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
        <AlertTriangle className="h-12 w-12 text-[var(--admin-status-danger-text)]" />
        <p className="text-lg font-medium text-[var(--admin-text-primary)]">ไม่สามารถโหลดข้อมูลได้</p>
        <p className="text-sm text-[var(--admin-text-muted)]">{error}</p>
        <Button onClick={fetchData} variant="outline" className="h-9 rounded-[var(--admin-radius-control)] gap-2">
          <RefreshCw className="h-4 w-4" /> ลองใหม่
        </Button>
      </div>
    );
  }

  // ── Main render ───────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">

      {/* Header */}
      <div className="rounded-[var(--admin-radius-section)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-5 sm:p-6 shadow-sm">
        <AdminToolbar
          title="ประวัติแท็กเตือน"
          actions={
            <div className="flex items-center flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-9 gap-1.5 border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]"
                onClick={() => { setIsTemplateManagerOpen(true); fetchTemplates(); }}
              >
                <MessageSquare className="h-4 w-4 text-[var(--admin-accent-primary)]" />
                จัดการข้อความ
              </Button>

              {user?.is_owner && (
                <div className="flex items-center gap-2 mr-1 border-r border-[var(--admin-border-subtle)] pr-3">
                  <Switch checked={webhookEnabled} onCheckedChange={toggleWebhook} id="webhook-toggle" />
                  <Label htmlFor="webhook-toggle" className="text-xs flex items-center gap-1 cursor-pointer select-none">
                    {webhookEnabled ? <Bell className="h-3.5 w-3.5 text-[var(--admin-status-success-text)]" /> : <BellOff className="h-3.5 w-3.5 text-[var(--admin-text-muted)]" />}
                    แจ้งเตือน Discord
                  </Label>
                </div>
              )}

              <AdminStatusBadge variant="neutral" icon={<RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />}>
                อัปเดตอัตโนมัติ
              </AdminStatusBadge>

              <Button
                size="sm"
                onClick={() => setIsAddDialogOpen(true)}
                className="h-9 gap-1.5 rounded-[var(--admin-radius-control)]"
              >
                <Plus className="h-4 w-4" /> เพิ่มแท็กเตือน
              </Button>
            </div>
          }
        />
        <p className="text-xs text-[var(--admin-text-muted)] mt-1.5">
          {filteredRecords.length}/{records.length} รายการ • หน้า {currentPage}/{totalPages}
        </p>
      </div>

      {/* Add Warn Dialog */}
      <Dialog
        open={isAddDialogOpen}
        onOpenChange={(o) => {
          setIsAddDialogOpen(o);
          if (!o) {
            setSelectedFiles([]);
            setSpoilerFlags([false, false]);
            setSpoilerAll(false);
            setIsDragging(false);
          }
        }}
      >
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto rounded-[var(--admin-radius-modal)] bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] text-[var(--admin-text-primary)]">
          <DialogHeader>
            <DialogTitle>{addWarnTab === 'warn' ? 'เพิ่มประวัติแท็กเตือน' : 'แท็กแจ้งเตือนตั๋ว (บาริสต้า)'}</DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">กรอกข้อมูลให้ครบถ้วน — กดปุ่ม 📬 บน card เพื่อส่งแจ้งเตือน Discord ภายหลัง</DialogDescription>
          </DialogHeader>
          <Tabs value={addWarnTab} onValueChange={(v: any) => setAddWarnTab(v)} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-3 rounded-[var(--admin-radius-control)]">
              <TabsTrigger value="warn" className="gap-2 text-xs rounded-[var(--admin-radius-control)]">
                <AlertTriangle className="h-3.5 w-3.5 text-[var(--admin-status-warning-text)] shrink-0" /> แท็กเตือนความผิด
              </TabsTrigger>
              <TabsTrigger value="ticket" className="gap-2 text-xs rounded-[var(--admin-radius-control)]">
                <Send className="h-3.5 w-3.5 text-[var(--admin-status-info-text)] shrink-0" /> แท็กแจ้งเตือนตั๋ว
              </TabsTrigger>
            </TabsList>

            <TabsContent value="warn" className="space-y-4 py-1 mt-0">
              <div className="space-y-2">
                <Label htmlFor="memberId" className="text-xs">Member ID</Label>
                <Input id="memberId" className="h-9 rounded-[var(--admin-radius-control)]" value={newWarn.memberId} onChange={(e) => setNewWarn({ ...newWarn, memberId: e.target.value })} placeholder="ไอดีสมาชิกที่ถูกเตือน" />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="warnMsg" className="text-xs">ข้อความเตือน</Label>
                  {templates.length > 0 && (
                    <div className="w-[190px]">
                      <RichSelect
                        data={templateRichOptions}
                        value=""
                        onValueChange={(v) => handleSelectTemplate(v, 'add')}
                        placeholder="เลือกจากเทมเพลต"
                        triggerClassName="h-8 text-xs rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)]/10 border-[var(--admin-accent-primary)]/30 text-[var(--admin-accent-primary)] font-semibold"
                        contentClassName="w-[340px]"
                        align="end"
                      />
                    </div>
                  )}
                </div>
                <Textarea id="warnMsg" value={newWarn.message} onChange={(e) => setNewWarn({ ...newWarn, message: e.target.value })} placeholder="ระบุรายละเอียดการเตือน..." className="min-h-[80px] rounded-[var(--admin-radius-control)]" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs">บทลงโทษ</Label>
                <RichSelect
                  data={PUNISH_RICH_OPTIONS}
                  value={newWarn.punish}
                  onValueChange={(v) => setNewWarn({ ...newWarn, punish: v })}
                  placeholder="เลือกบทลงโทษ..."
                  triggerClassName="h-9 rounded-[var(--admin-radius-control)]"
                />
              </div>

              {/* ── Evidence Images (Dropzone & Cards) ── */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Label className="text-xs font-semibold text-[var(--admin-text-primary)]">
                      รูปภาพหลักฐาน
                    </Label>
                    <AdminStatusBadge variant={selectedFiles.length > 0 ? 'warning' : 'neutral'}>
                      {selectedFiles.length}/2 รูป
                    </AdminStatusBadge>
                  </div>

                  {selectedFiles.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <Checkbox
                        id="spoiler-all"
                        checked={spoilerAll}
                        onCheckedChange={(v) => {
                          const b = !!v;
                          setSpoilerAll(b);
                          setSpoilerFlags(selectedFiles.map(() => b));
                        }}
                        className="h-3.5 w-3.5 rounded"
                      />
                      <Label htmlFor="spoiler-all" className="text-xs cursor-pointer text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)]">
                        ซ่อนภาพทั้งหมด (Spoiler)
                      </Label>
                    </div>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {/* Empty state: Cozy Drag & Drop Zone */}
                {selectedFiles.length === 0 ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={handleDragOver}
                    onDragEnter={handleDragEnter}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={cn(
                      'group relative flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-[var(--admin-radius-card)] border-2 border-dashed p-6 transition-all duration-200',
                      'border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] hover:border-[var(--admin-accent-primary)] hover:bg-[var(--admin-accent-primary)]/5',
                      isDragging && 'border-[var(--admin-accent-primary)] bg-[var(--admin-accent-primary)]/10 scale-[0.99]'
                    )}
                  >
                    <div className="rounded-full bg-[var(--admin-surface-card)] p-3.5 shadow-sm border border-[var(--admin-border-default)] transition-transform duration-200 group-hover:scale-110">
                      <ImagePlus className="h-6 w-6 text-[var(--admin-accent-primary)]" />
                    </div>
                    <div className="text-center space-y-1">
                      <p className="text-xs font-medium text-[var(--admin-text-primary)] group-hover:text-[var(--admin-accent-primary)] transition-colors">
                        คลิกเพื่อเลือกรูปภาพ หรือลากไฟล์ภาพมาวางที่นี่
                      </p>
                      <p className="text-xs text-[var(--admin-text-muted)]">
                        รองรับ JPG, PNG, WEBP (อย่างน้อย 1 รูป, สูงสุด 2 รูป)
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className={cn(
                      'grid gap-3',
                      selectedFiles.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                    )}>
                      {selectedFiles.map((file, i) => (
                        <div
                          key={i}
                          className="group relative flex flex-col rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] p-2 shadow-sm transition-all"
                        >
                          <div className="relative h-36 w-full overflow-hidden rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)]">
                            <img
                              src={previewUrls[i]}
                              alt={file.name}
                              className={cn(
                                'h-full w-full object-cover transition-all duration-300 group-hover:scale-105',
                                spoilerFlags[i] && 'blur-md'
                              )}
                            />

                            {spoilerFlags[i] && (
                              <div className="absolute top-2 left-2 flex items-center gap-1 rounded-md bg-black/70 px-2 py-0.5 text-xs font-medium text-amber-300 backdrop-blur-sm">
                                <EyeOff className="h-3 w-3" />
                                <span>ซ่อนภาพ</span>
                              </div>
                            )}

                            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/60 opacity-0 backdrop-blur-[2px] transition-opacity duration-200 group-hover:opacity-100">
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => toggleSpoilerFlag(i)}
                                className="h-8 gap-1.5 rounded-[var(--admin-radius-control)] bg-white/95 px-3 text-xs font-medium text-stone-900 shadow-md hover:bg-white active:scale-95"
                                title={spoilerFlags[i] ? 'ยกเลิกการซ่อนภาพ' : 'ซ่อนภาพนี้ (Spoiler)'}
                              >
                                {spoilerFlags[i] ? (
                                  <>
                                    <Eye className="h-3.5 w-3.5" />
                                    <span>แสดงภาพ</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="h-3.5 w-3.5" />
                                    <span>ซ่อนภาพ</span>
                                  </>
                                )}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                onClick={() => removeFile(i)}
                                className="h-8 gap-1 rounded-[var(--admin-radius-control)] px-3 text-xs font-medium shadow-md active:scale-95"
                                title="ลบรูปนี้"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>ลบ</span>
                              </Button>
                            </div>
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-2 px-1 text-xs">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium text-[var(--admin-text-primary)]" title={file.name}>
                                {file.name}
                              </p>
                              <p className="text-xs text-[var(--admin-text-muted)]">
                                {formatFileSize(file.size)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Checkbox
                                id={`spoiler-file-${i}`}
                                checked={spoilerFlags[i]}
                                onCheckedChange={() => toggleSpoilerFlag(i)}
                                className="h-3.5 w-3.5 rounded"
                              />
                              <Label
                                htmlFor={`spoiler-file-${i}`}
                                className="text-xs cursor-pointer text-[var(--admin-text-muted)]"
                              >
                                ซ่อนภาพ
                              </Label>
                            </div>
                          </div>
                        </div>
                      ))}

                      {selectedFiles.length === 1 && (
                        <div
                          onClick={() => fileInputRef.current?.click()}
                          onDragOver={handleDragOver}
                          onDragEnter={handleDragEnter}
                          onDragLeave={handleDragLeave}
                          onDrop={handleDrop}
                          className={cn(
                            'group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--admin-radius-card)] border-2 border-dashed p-4 transition-all duration-200',
                            'border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] hover:border-[var(--admin-accent-primary)]',
                            isDragging && 'border-[var(--admin-accent-primary)] bg-[var(--admin-accent-primary)]/10'
                          )}
                        >
                          <div className="rounded-full bg-[var(--admin-surface-card)] p-2.5 shadow-sm border border-[var(--admin-border-default)] group-hover:scale-105 transition-transform">
                            <Plus className="h-4 w-4 text-[var(--admin-accent-primary)]" />
                          </div>
                          <div className="text-center">
                            <p className="text-xs font-medium text-[var(--admin-text-primary)] group-hover:text-[var(--admin-accent-primary)] transition-colors">
                              เพิ่มอีก 1 รูปภาพ
                            </p>
                            <p className="text-xs text-[var(--admin-text-muted)]">หรือลากไฟล์มาวางที่นี่</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="ticket" className="space-y-4 py-1 mt-0">
              <div className="space-y-2">
                <Label htmlFor="ticketMemberId" className="text-xs">Member ID (ไอดีสมาชิก) *</Label>
                <Input
                  id="ticketMemberId"
                  className="h-9 rounded-[var(--admin-radius-control)]"
                  value={ticketNotice.memberId}
                  onChange={(e) => setTicketNotice(prev => ({ ...prev, memberId: e.target.value }))}
                  placeholder="ไอดีสมาชิกที่เปิดตั๋ว (Discord ID)"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ticketChannelId" className="text-xs">Channel ID (ห้องตั๋วสำหรับปุ่มลิงก์) *</Label>
                <Input
                  id="ticketChannelId"
                  className="h-9 rounded-[var(--admin-radius-control)]"
                  value={ticketNotice.channelId}
                  onChange={(e) => setTicketNotice(prev => ({ ...prev, channelId: e.target.value }))}
                  placeholder="ไอดีหรือลิงก์ห้องตั๋ว (Discord Channel ID)"
                />
              </div>
              <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] p-3 space-y-2 text-xs">
                <p className="font-semibold text-[var(--admin-text-primary)] flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-[var(--admin-accent-primary)]" /> ตัวอย่างข้อความที่จะส่ง (จากบาริสต้า):
                </p>
                <div className="bg-[var(--admin-surface-card)] rounded-[var(--admin-radius-control)] p-2.5 font-mono text-xs leading-relaxed text-[var(--admin-text-muted)] border border-[var(--admin-border-subtle)] space-y-1">
                  <p className="text-xs text-[var(--admin-text-muted)]">[🖼️ แบนเนอร์ Ticket Notice]</p>
                  <p className="font-bold text-[var(--admin-text-primary)]">## &lt;a:bearg11:1396016056035840140&gt;︲__` 𝖭𝗈𝗍𝗂𝖼𝖾 ₊ จากบาริสต้า 𓂃 `__</p>
                  <p className="text-xs text-[var(--admin-text-muted)]">-# ตอนนี้สมาชิกทำการเปิดห้องตั๋วไว้ รบกวนทำรายการให้เรียบร้อยตามข้อมูลด้านล่างด้วยค่ะ &lt;:cuteplant:1152834055528783872&gt;</p>
                  <div className="pt-1 text-[var(--admin-text-primary)]">
                    <p>- **` 📌 รายละเอียด `** *!*</p>
                    <p>&gt;&gt;&gt; (👤)︰&lt;@{ticketNotice.memberId || 'memberID'}&gt; — {ticketNotice.memberId || 'memberID'}</p>
                    <p>(&lt;a:7596clock:1160230591892029510&gt;)︰&lt;t:อีก 24 ชม.:f&gt; (&lt;t:อีก 24 ชม.:R&gt;)</p>
                    <p className="text-[var(--admin-accent-primary)] mt-1">🔘 [ ปุ่ม: ︲คลิกไปที่ห้อง ]</p>
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsAddDialogOpen(false)} disabled={addLoading || isSendingTicketNotice} className="h-9 rounded-[var(--admin-radius-control)]">ยกเลิก</Button>
            {addWarnTab === 'warn' ? (
              <Button onClick={handleAddWarn} disabled={addLoading} className="h-9 rounded-[var(--admin-radius-control)] gap-2">
                {addLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                บันทึกข้อมูล
              </Button>
            ) : (
              <Button
                onClick={handleSendTicketNotice}
                disabled={isSendingTicketNotice}
                className="h-9 rounded-[var(--admin-radius-control)] gap-2 font-semibold"
              >
                {isSendingTicketNotice ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                ส่งแจ้งเตือนตั๋ว
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Search filters */}
      <AdminFilterBar className="flex-col items-stretch gap-3 p-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--admin-text-muted)] uppercase tracking-wide">
          <Search className="w-3.5 h-3.5 text-[var(--admin-accent-primary)]" /> ค้นหาและกรองประวัติ
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">เลขเคส</Label>
            <Input
              value={caseQuery}
              onChange={(e) => { setCaseQuery(e.target.value); setCurrentPage(1); }}
              placeholder="ค้นหาเลขเคส..."
              className="h-9 text-xs rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)]"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">Member ID (ผู้ถูกเตือน)</Label>
            <Input
              value={memberQuery}
              onChange={(e) => { setMemberQuery(e.target.value); setCurrentPage(1); }}
              placeholder="ค้นหา Member ID..."
              className="h-9 text-xs rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)]"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">Barista ID (ผู้เตือน)</Label>
            <Input
              value={baristaQuery}
              onChange={(e) => { setBaristaQuery(e.target.value); setCurrentPage(1); }}
              placeholder="ค้นหา Barista ID..."
              className="h-9 text-xs rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)]"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">วันที่ทำรายการ</Label>
            <div className="flex gap-2 items-center">
              <DatePicker
                value={dateQuery}
                onChange={(date) => { setDateQuery(date); setCurrentPage(1); }}
                placeholder="เลือกวันที่"
                className="w-full"
              />
              {dateQuery && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 hover:bg-transparent text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] shrink-0"
                  onClick={() => { setDateQuery(''); setCurrentPage(1); }}
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </AdminFilterBar>

      {/* Records Layout Views */}
      {filteredRecords.length === 0 ? (
        <AdminEmptyState icon={AlertTriangle} title="ไม่พบรายการ" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {paginatedRecords.map((r, idx) => {
              const cancelled = isCancelled(r);
              const pendingApproval = r._cancelStatus === 'pending';
              const showBlur = r._showBlur ?? false;
              const allImages = [r.image_url, r.image_url_2].filter(Boolean) as string[];
              const barista = resolveDisplayName(r.barista_id);
              const member = resolveDisplayName(r.member_id);
              const memberName = /^User-\d+$/i.test(member.name) ? (r.member_id ?? '-') : member.name;

              return (
                <div key={r.id} className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] overflow-hidden transition-all relative">
                  <div>
                    <div className={cn('h-1.5', cancelled ? 'bg-[var(--admin-text-muted)]/30' : pendingApproval ? 'bg-[var(--admin-status-warning-text)]/60' : 'bg-[var(--admin-status-danger-text)]/80')} />

                    {/* overlay — pending */}
                    {pendingApproval && showBlur && (
                      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[var(--admin-surface-card)]/90 backdrop-blur-sm rounded-[var(--admin-radius-card)] p-4">
                        <Loader2 className="h-6 w-6 animate-spin text-[var(--admin-status-warning-text)] mb-2" />
                        <AdminStatusBadge variant="warning" className="mb-2">กำลังรอการอนุมัติ</AdminStatusBadge>
                        <p className="text-xs text-[var(--admin-text-muted)] text-center">คำขอยกเลิกถูกส่งไปหน้า "รายงาน" แล้ว</p>
                        <Button variant="outline" size="sm" className="h-8 rounded-[var(--admin-radius-control)] gap-1 text-xs mt-3" onClick={() => toggleBlur(r.id)}>
                          <Eye className="h-3.5 w-3.5" /> ดูรายละเอียด
                        </Button>
                      </div>
                    )}

                    {/* overlay — cancelled */}
                    {cancelled && showBlur && (
                      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[var(--admin-surface-card)]/95 backdrop-blur-sm rounded-[var(--admin-radius-card)] p-4 text-center">
                        <AdminStatusBadge variant="danger" icon={<X className="h-3.5 w-3.5" />} className="mb-3 text-sm">ยกเลิกเคสแล้ว</AdminStatusBadge>
                        <div className="space-y-1.5 mb-4 text-xs text-[var(--admin-text-muted)]">
                          {r._requestedBy && <p className="flex items-center justify-center gap-1"><User className="h-3.5 w-3.5 text-[var(--admin-status-warning-text)]" />ผู้ขอ: <span className="font-medium text-[var(--admin-text-primary)]">{r._requestedBy}</span></p>}
                          {r._cancelledAt && <p className="flex items-center justify-center gap-1"><Clock className="h-3.5 w-3.5" />เมื่อ: {r._cancelledAt}</p>}
                        </div>
                        <Button variant="outline" size="sm" className="h-8 rounded-[var(--admin-radius-control)] gap-1 text-xs" onClick={() => toggleBlur(r.id)}>
                          <Eye className="h-3.5 w-3.5" /> ดูรายละเอียด
                        </Button>
                      </div>
                    )}

                    <div className={cn('p-4 space-y-3', (cancelled || pendingApproval) && !showBlur && 'opacity-60')}>
                      {/* header row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant={cancelled ? 'outline' : 'secondary'} className="gap-1 text-xs font-mono">
                            <Hash className="h-3 w-3" />{r.sequence ?? idx + 1}
                          </Badge>
                          {cancelled && !showBlur && <AdminStatusBadge variant="danger" icon={<X className="h-3 w-3" />}>ยกเลิกแล้ว</AdminStatusBadge>}
                          {pendingApproval && !showBlur && <AdminStatusBadge variant="warning">รออนุมัติ</AdminStatusBadge>}
                        </div>
                        <div className="flex items-center gap-1">
                          {webhookEnabled && (
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-status-info-text)] hover:bg-[var(--admin-status-info-bg)]" onClick={() => setSendTarget(r)} title="ส่งแจ้งเตือน Discord">
                              <Mail className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <DropdownMenu
                            options={[
                              {
                                label: 'ประวัติการแก้ไข',
                                icon: <History className="h-4 w-4" />,
                                onClick: () => handleOpenCaseLogs(r),
                              },
                              {
                                label: 'แก้ไขข้อมูล',
                                icon: <Pencil className="h-4 w-4" />,
                                onClick: () => {
                                  setEditTarget(r);
                                  setEditForm({ message: r.message ?? '', punish: r.punish ?? '' });
                                },
                              },
                              ...(((cancelled || pendingApproval) && !showBlur) ? [{
                                label: 'ซ่อนการแสดงผล',
                                icon: <EyeOff className="h-4 w-4" />,
                                onClick: () => toggleBlur(r.id),
                              }] : []),
                              ...(!cancelled && !pendingApproval ? [{
                                label: 'ยกเลิกเคส',
                                icon: <Ban className="h-4 w-4" />,
                                onClick: () => setCancelTarget(r),
                                destructive: true,
                              }] : []),
                              ...(user?.is_owner ? [{
                                label: 'ลบข้อมูลถาวร',
                                icon: <Trash2 className="h-4 w-4" />,
                                onClick: () => setDeleteTarget(r),
                                destructive: true,
                              }] : []),
                            ]}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-[var(--admin-text-muted)]">
                        <Clock className="h-3 w-3" />{formatTimestamp(r.log_timestamp || r.created_at)}
                      </div>

                      {/* barista & member */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex items-center gap-2 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-subtle)] p-2">
                          <Avatar className="h-7 w-7 shrink-0">
                            {barista.avatar && <AvatarImage src={barista.avatar} />}
                            <AvatarFallback className="text-xs bg-[var(--admin-accent-primary)]/10 text-[var(--admin-accent-primary)]"><Shield className="h-3.5 w-3.5" /></AvatarFallback>
                          </Avatar>
                          <UserClickMenu
                            user={{
                              discord_id: barista.discord_id || r.barista_id,
                              username: barista.hasRealProfile ? barista.name : null,
                              discord_username: barista.discord_username,
                              nickname: barista.nickname,
                            }}
                            className="min-w-0 flex-1 hover:underline underline-offset-2 decoration-dotted"
                          >
                            <div className="min-w-0 text-left">
                              <p className="text-xs text-[var(--admin-text-muted)] leading-none mb-0.5">Barista</p>
                              {barista.discord_username
                                ? <><p className="text-xs font-semibold truncate">{barista.discord_username}</p><p className="text-xs text-[var(--admin-text-muted)] truncate">{barista.name}</p></>
                                : <p className="text-xs font-medium truncate">{barista.name}</p>}
                            </div>
                          </UserClickMenu>
                        </div>
                        <div className="flex items-center gap-2 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-subtle)] p-2">
                          <Avatar className="h-7 w-7 shrink-0">
                            {member.avatar && <AvatarImage src={member.avatar} />}
                            <AvatarFallback className="text-xs bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger-text)]"><User className="h-3.5 w-3.5" /></AvatarFallback>
                          </Avatar>
                          <UserClickMenu
                            user={{
                              discord_id: member.discord_id || r.member_id,
                              username: member.hasRealProfile ? member.name : null,
                              discord_username: member.discord_username,
                              nickname: member.nickname,
                            }}
                            className="min-w-0 flex-1 hover:underline underline-offset-2 decoration-dotted"
                          >
                            <div className="min-w-0 text-left">
                              <p className="text-xs text-[var(--admin-text-muted)] leading-none mb-0.5">Member</p>
                              {member.discord_username
                                ? <><p className="text-xs font-semibold truncate">{member.discord_username}</p><p className="text-xs text-[var(--admin-text-muted)] truncate">{memberName}</p></>
                                : <p className="text-xs font-medium break-all">{memberName}</p>}
                            </div>
                          </UserClickMenu>
                        </div>
                      </div>

                      {r.message && (
                        <div className="flex gap-2 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-subtle)] p-2.5">
                          <MessageSquare className="h-4 w-4 shrink-0 text-[var(--admin-text-muted)] mt-0.5" />
                          <p className="text-sm leading-snug max-h-24 overflow-y-auto pr-1 break-words">{r.message}</p>
                        </div>
                      )}

                      {r.punish && (
                        <div className="flex items-center gap-2">
                          <Gavel className="h-3.5 w-3.5 text-[var(--admin-text-muted)] shrink-0" />
                          <Badge variant="outline" className={cn("text-xs font-semibold px-2.5 py-0.5 rounded-full border", getPunishBadgeStyle(r.punish))}>
                            {formatPunishLabel(r.punish)}
                          </Badge>
                        </div>
                      )}

                      {allImages.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {revealedCardImages.has(r.id) ? (
                            <>
                              <div className="flex items-center justify-between">
                                <span className="text-xs uppercase tracking-wider text-[var(--admin-text-muted)] font-semibold flex items-center gap-1">
                                  <ImageIcon className="w-3.5 h-3.5 text-[var(--admin-accent-primary)]" /> ภาพหลักฐาน ({allImages.length})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleRevealCardImages(r.id)}
                                  className="text-xs font-semibold text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)] flex items-center gap-1"
                                >
                                  <EyeOff className="w-3.5 h-3.5" /> ซ่อนภาพ
                                </button>
                              </div>
                              <div className={cn('grid gap-2', allImages.length >= 2 ? 'grid-cols-2' : 'grid-cols-1')}>
                                {allImages.map((imgUrl, imgIdx) => (
                                  <div
                                    key={imgIdx}
                                    className="relative cursor-pointer overflow-hidden rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)] hover:ring-2 hover:ring-[var(--admin-accent-primary)]/40 transition-all aspect-video bg-[var(--admin-surface-subtle)] flex items-center justify-center"
                                    onClick={() => openPreview(allImages, imgIdx)}
                                  >
                                    <img
                                      src={getOptimizedImageUrl(imgUrl, { width: 450, quality: 75 })}
                                      alt={`หลักฐาน ${imgIdx + 1}`}
                                      className="w-full h-full object-cover"
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        const target = e.target as HTMLImageElement;
                                        target.style.display = 'none';
                                        const parent = target.parentElement;
                                        if (parent && !parent.querySelector('.img-fallback')) {
                                          const fallback = document.createElement('div');
                                          fallback.className = 'img-fallback flex flex-col items-center justify-center p-2 text-center text-[var(--admin-text-muted)] text-xs gap-1';
                                          fallback.innerHTML = '<span class="font-medium text-amber-600/80">⚠️ ไม่พบไฟล์ภาพ</span><span class="text-xs text-muted-foreground">(เคสเก่าก่อนย้ายระบบ)</span>';
                                          parent.appendChild(fallback);
                                        }
                                      }}
                                    />
                                  </div>
                                ))}
                              </div>
                            </>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="w-full h-8 border-dashed border-[var(--admin-accent-primary)]/40 bg-[var(--admin-accent-primary)]/5 hover:bg-[var(--admin-accent-primary)]/10 text-[var(--admin-accent-primary)] font-medium text-xs flex items-center justify-between px-3 rounded-[var(--admin-radius-control)] transition-all"
                              onClick={() => toggleRevealCardImages(r.id)}
                            >
                              <span className="flex items-center gap-1.5">
                                <Eye className="w-3.5 h-3.5" />
                                <span>กดเพื่อดูหลักฐาน ({allImages.length} ภาพ)</span>
                              </span>
                              <span className="text-xs text-[var(--admin-text-muted)] bg-[var(--admin-surface-card)] px-1.5 py-0.5 rounded border border-[var(--admin-border-subtle)]">
                                Click to view
                              </span>
                            </Button>
                          )}
                        </div>
                      )}

                      {!cancelled && !pendingApproval && (
                        <div className="pt-2 border-t border-[var(--admin-border-subtle)]">
                          <Button variant="destructive" size="sm" className="h-8 rounded-[var(--admin-radius-control)] gap-1.5 text-xs" onClick={() => setCancelTarget(r)}>
                            <Ban className="h-3.5 w-3.5" /> Cancel Case
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {layoutView === 'list' && (
            <div className="space-y-3">
              {paginatedRecords.map((r, idx) => {
                const cancelled = isCancelled(r);
                const pendingApproval = r._cancelStatus === 'pending';
                const showBlur = r._showBlur ?? false;
                const allImages = [r.image_url, r.image_url_2].filter(Boolean) as string[];
                const barista = resolveDisplayName(r.barista_id);
                const member = resolveDisplayName(r.member_id);
                const memberName = /^User-\d+$/i.test(member.name) ? (r.member_id ?? '-') : member.name;

                return (
                  <div key={r.id} className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] overflow-hidden transition-all relative">
                    <div className={cn('h-1', cancelled ? 'bg-[var(--admin-text-muted)]/30' : pendingApproval ? 'bg-[var(--admin-status-warning-text)]/60' : 'bg-[var(--admin-status-danger-text)]/80')} />

                    {/* Blur Overlays */}
                    {pendingApproval && showBlur && (
                      <div className="absolute inset-0 z-10 flex items-center justify-between bg-[var(--admin-surface-card)]/90 backdrop-blur-sm px-6 py-3">
                        <div className="flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin text-[var(--admin-status-warning-text)]" />
                          <AdminStatusBadge variant="warning">กำลังรอการอนุมัติยกเลิก</AdminStatusBadge>
                        </div>
                        <Button variant="outline" size="sm" className="h-8 rounded-[var(--admin-radius-control)] text-xs gap-1" onClick={() => toggleBlur(r.id)}>
                          <Eye className="h-3.5 w-3.5" /> ดูข้อมูล
                        </Button>
                      </div>
                    )}
                    {cancelled && showBlur && (
                      <div className="absolute inset-0 z-10 flex items-center justify-between bg-[var(--admin-surface-card)]/95 backdrop-blur-sm px-6 py-3">
                        <div className="flex items-center gap-2">
                          <AdminStatusBadge variant="danger" icon={<X className="h-3 w-3" />}>ยกเลิกเคสแล้ว</AdminStatusBadge>
                          <span className="text-xs text-[var(--admin-text-muted)]">โดย {r._requestedBy} • {r._cancelledAt}</span>
                        </div>
                        <Button variant="outline" size="sm" className="h-8 rounded-[var(--admin-radius-control)] text-xs gap-1" onClick={() => toggleBlur(r.id)}>
                          <Eye className="h-3.5 w-3.5" /> ดูข้อมูล
                        </Button>
                      </div>
                    )}

                    <div className={cn("p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4", (cancelled || pendingApproval) && !showBlur && 'opacity-60')}>
                      {/* Left: Sequence and User Avatars */}
                      <div className="flex items-center gap-3 shrink-0">
                        <Badge variant={cancelled ? 'outline' : 'secondary'} className="font-mono text-xs h-8 w-12 flex items-center justify-center shrink-0">
                          #{r.sequence ?? idx + 1}
                        </Badge>

                        {/* Barista & Member Stack */}
                        <div className="flex items-center -space-x-2 shrink-0">
                          <Avatar className="h-8 w-8 border-2 border-[var(--admin-surface-card)] ring-1 ring-[var(--admin-accent-primary)]/20 shrink-0" title={`Barista: ${barista.name}`}>
                            {barista.avatar && <AvatarImage src={barista.avatar} />}
                            <AvatarFallback className="text-xs bg-[var(--admin-accent-primary)]/10 text-[var(--admin-accent-primary)]">☕</AvatarFallback>
                          </Avatar>
                          <Avatar className="h-8 w-8 border-2 border-[var(--admin-surface-card)] ring-1 ring-[var(--admin-status-danger-border)] shrink-0" title={`Member: ${memberName}`}>
                            {member.avatar && <AvatarImage src={member.avatar} />}
                            <AvatarFallback className="text-xs bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger-text)]">👤</AvatarFallback>
                          </Avatar>
                        </div>

                        <div className="min-w-0 font-medium">
                          <p className="text-xs font-bold leading-tight truncate">
                            {member.discord_username || memberName}
                          </p>
                          <p className="text-xs text-[var(--admin-text-muted)] leading-tight">
                            เตือนโดย: {barista.discord_username || barista.name}
                          </p>
                        </div>
                      </div>

                      {/* Middle: Warning message & Punishment */}
                      <div className="flex-1 min-w-0 space-y-1">
                        {r.message && (
                          <p className="text-sm font-semibold truncate max-w-xl text-[var(--admin-text-primary)]" title={r.message}>
                            {r.message}
                          </p>
                        )}
                        <div className="flex items-center gap-2 text-xs text-[var(--admin-text-muted)] flex-wrap">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>{formatTimestamp(r.log_timestamp || r.created_at)}</span>
                          {r.punish && (
                            <Badge variant="outline" className={cn("text-xs font-semibold py-0 px-2 rounded-full border shrink-0", getPunishBadgeStyle(r.punish))}>
                              {formatPunishLabel(r.punish)}
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Right: Images and Actions */}
                      <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                        {allImages.length > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 px-2.5 text-xs font-medium gap-1.5 text-[var(--admin-accent-primary)] hover:bg-[var(--admin-surface-hover)] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] shrink-0"
                            onClick={() => openPreview(allImages, 0)}
                            title="คลิกเพื่อดูภาพหลักฐาน"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            ดูหลักฐาน ({allImages.length})
                          </Button>
                        )}

                        <div className="flex items-center gap-1 border-l border-[var(--admin-border-subtle)] pl-3">
                          {webhookEnabled && (
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-status-info-text)] hover:bg-[var(--admin-status-info-bg)]" onClick={() => setSendTarget(r)} title="ส่งแจ้งเตือน Discord">
                              <Mail className="h-4 w-4" />
                            </Button>
                          )}
                          <DropdownMenu
                            options={[
                              {
                                label: 'ประวัติการแก้ไข',
                                icon: <History className="h-4 w-4" />,
                                onClick: () => handleOpenCaseLogs(r),
                              },
                              {
                                label: 'แก้ไขข้อมูล',
                                icon: <Pencil className="h-4 w-4" />,
                                onClick: () => {
                                  setEditTarget(r);
                                  setEditForm({ message: r.message ?? '', punish: r.punish ?? '' });
                                },
                              },
                              ...(!cancelled && !pendingApproval ? [{
                                label: 'ยกเลิกเคส',
                                icon: <Ban className="h-4 w-4" />,
                                onClick: () => setCancelTarget(r),
                                destructive: true,
                              }] : []),
                              ...(user?.is_owner ? [{
                                label: 'ลบเคสถาวร',
                                icon: <Trash2 className="h-4 w-4" />,
                                onClick: () => setDeleteTarget(r),
                                destructive: true,
                              }] : []),
                            ]}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {layoutView === 'compact' && (
            <AdminDataTable>
              <AdminTable>
                <AdminTableHeader>
                  <AdminTableRow>
                    <AdminTableHead className="font-mono w-20">เลขเคส</AdminTableHead>
                    <AdminTableHead>ผู้ถูกเตือน (Member)</AdminTableHead>
                    <AdminTableHead>ผู้เตือน (Barista)</AdminTableHead>
                    <AdminTableHead className="max-w-xs">รายละเอียดการเตือน</AdminTableHead>
                    <AdminTableHead>บทลงโทษ</AdminTableHead>
                    <AdminTableHead>วันที่ทำรายการ</AdminTableHead>
                    <AdminTableHead>หลักฐาน</AdminTableHead>
                    <AdminTableHead className="text-right">จัดการ</AdminTableHead>
                  </AdminTableRow>
                </AdminTableHeader>
                <AdminTableBody>
                  {paginatedRecords.map((r, idx) => {
                    const cancelled = isCancelled(r);
                    const pendingApproval = r._cancelStatus === 'pending';
                    const allImages = [r.image_url, r.image_url_2].filter(Boolean) as string[];
                    const barista = resolveDisplayName(r.barista_id);
                    const member = resolveDisplayName(r.member_id);
                    const memberName = /^User-\d+$/i.test(member.name) ? (r.member_id ?? '-') : member.name;

                    return (
                      <AdminTableRow key={r.id} className={cn((cancelled || pendingApproval) && "opacity-60")}>
                        <AdminTableCell className="font-mono font-bold text-xs">
                          #{r.sequence ?? idx + 1}
                          {cancelled && <span className="ml-1 text-xs text-[var(--admin-status-danger-text)] font-semibold">(ยกเลิก)</span>}
                          {pendingApproval && <span className="ml-1 text-xs text-[var(--admin-status-warning-text)] font-semibold">(รออนุมัติ)</span>}
                        </AdminTableCell>
                        <AdminTableCell className="font-semibold text-xs">{member.discord_username || memberName}</AdminTableCell>
                        <AdminTableCell className="text-xs text-[var(--admin-text-muted)]">{barista.discord_username || barista.name}</AdminTableCell>
                        <AdminTableCell className="truncate max-w-[200px] text-xs" title={r.message ?? ''}>{r.message || '-'}</AdminTableCell>
                        <AdminTableCell>
                          {r.punish ? (
                            <Badge variant="outline" className={cn("text-xs font-bold py-0 px-2 rounded-full border", getPunishBadgeStyle(r.punish))}>
                              {formatPunishLabel(r.punish)}
                            </Badge>
                          ) : '-'}
                        </AdminTableCell>
                        <AdminTableCell className="text-xs text-[var(--admin-text-muted)]">{formatTimestamp(r.log_timestamp || r.created_at)}</AdminTableCell>
                        <AdminTableCell>
                          {allImages.length > 0 ? (
                            <div className="flex gap-1">
                              {allImages.map((imgUrl, imgIdx) => (
                                <button
                                  key={imgIdx}
                                  className="px-2 h-8 border border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-subtle)] text-xs font-mono hover:border-[var(--admin-accent-primary)] transition-all shrink-0"
                                  onClick={() => openPreview(allImages, imgIdx)}
                                >
                                  รูป {imgIdx + 1}
                                </button>
                              ))}
                            </div>
                          ) : '-'}
                        </AdminTableCell>
                        <AdminTableCell className="text-right">
                          <div className="flex items-center justify-end gap-0.5">
                            {webhookEnabled && (
                              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-status-info-text)]" onClick={() => setSendTarget(r)} title="ส่งแจ้งเตือน Discord">
                                <Mail className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-accent-primary)]" onClick={() => handleOpenCaseLogs(r)} title="ประวัติการแก้ไข">
                              <History className="h-3.5 w-3.5" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-accent-primary)]" onClick={() => { setEditTarget(r); setEditForm({ message: r.message ?? '', punish: r.punish ?? '' }); }} title="แก้ไขข้อมูล">
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            {user?.is_owner && (
                              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-status-danger-text)]" onClick={() => setDeleteTarget(r)} title="ลบข้อมูล">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {!cancelled && !pendingApproval && (
                              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-status-danger-text)]" onClick={() => setCancelTarget(r)} title="ยกเลิกเคส">
                                <Ban className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </AdminTableCell>
                      </AdminTableRow>
                    );
                  })}
                </AdminTableBody>
              </AdminTable>
            </AdminDataTable>
          )}

          {/* Pagination */}
          <AdminPagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredRecords.length}
            onPageChange={setCurrentPage}
          />
        </>
      )}

      {/* Image Preview Dialog */}
      <Dialog open={previewImages.length > 0} onOpenChange={(o) => { if (!o) { setPreviewImages([]); setPreviewError(false); } }}>
        <DialogContent className="max-w-3xl p-2 sm:p-4">
          <DialogHeader className="sr-only"><DialogTitle>ภาพหลักฐาน</DialogTitle></DialogHeader>
          {previewImages.length > 0 && (
            <div className="space-y-3">
              <div className="relative flex items-center justify-center min-h-[220px] bg-muted/20 rounded-lg overflow-hidden">
                {!previewError ? (
                  <img
                    src={getOptimizedImageUrl(previewImages[previewIndex], { width: 1200, quality: 85 })}
                    alt={`หลักฐาน ${previewIndex + 1}`}
                    className="max-w-full max-h-[70vh] rounded-lg object-contain"
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewError(true)}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground my-2">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-3">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <h4 className="text-sm font-bold text-foreground mb-1">ไม่พบไฟล์รูปภาพหลักฐาน</h4>
                    <p className="text-xs text-muted-foreground max-w-sm leading-relaxed">
                      เคสนี้เป็นข้อมูลเก่าที่ไม่ได้ย้ายไฟล์รูปภาพมาจากฐานข้อมูลเดิม (Supabase 1) จึงไม่มีไฟล์อยู่ในระบบคลัง (Storage) ของระบบปัจจุบัน
                    </p>
                    <span className="text-xs text-[var(--admin-text-muted)] mt-3 font-mono bg-[var(--admin-surface-subtle)] px-2.5 py-1 rounded-[var(--admin-radius-control)]">
                      ภาพที่ {previewIndex + 1} จาก {previewImages.length}
                    </span>
                  </div>
                )}
                {previewImages.length > 1 && (
                  <>
                    <Button variant="secondary" size="icon" className="absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full opacity-80 hover:opacity-100" onClick={() => { setPreviewError(false); setPreviewIndex((i) => (i - 1 + previewImages.length) % previewImages.length); }}>
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button variant="secondary" size="icon" className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full opacity-80 hover:opacity-100" onClick={() => { setPreviewError(false); setPreviewIndex((i) => (i + 1) % previewImages.length); }}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </div>
              {previewImages.length > 1 && (
                <div className="flex items-center justify-center gap-2">
                  {previewImages.map((url, i) => (
                    <button key={i} type="button" onClick={() => { setPreviewError(false); setPreviewIndex(i); }} className={cn('w-12 h-12 rounded-md overflow-hidden border-2 transition-all', i === previewIndex ? 'border-primary ring-1 ring-primary/30' : 'border-border/40 opacity-60 hover:opacity-100')}>
                      <img src={getOptimizedImageUrl(url, { width: 100, quality: 70 })} alt={`${i + 1}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </button>
                  ))}
                  <span className="text-xs text-muted-foreground ml-2">{previewIndex + 1} / {previewImages.length}</span>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Send to Discord Dialog */}
      <AdminConfirmDialog
        open={Boolean(sendTarget)}
        onOpenChange={(o) => !o && setSendTarget(null)}
        title="ยืนยันส่งแจ้งเตือน Discord"
        description={
          <span>
            ต้องการส่ง Component v2 ไปยัง Discord สำหรับเคส <strong>#{sendTarget?.sequence}</strong> ของสมาชิก <strong>{resolveDisplayName(sendTarget?.member_id ?? null).name}</strong> ใช่หรือไม่?
          </span>
        }
        confirmLabel="ยืนยันส่ง"
        cancelLabel="ยกเลิก"
        loading={isSending}
        onConfirm={handleSendToDiscord}
      />

      {/* Edit Dialog */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="max-w-md rounded-[var(--admin-radius-modal)] bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] text-[var(--admin-text-primary)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Pencil className="h-5 w-5" /> แก้ไขข้อมูลแท็กเตือน</DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">เคส #{editTarget?.sequence} — {resolveDisplayName(editTarget?.member_id ?? null).name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs">ข้อความเตือน</Label>
                {templates.length > 0 && (
                  <div className="w-[190px]">
                    <RichSelect
                      data={templateRichOptions}
                      value=""
                      onValueChange={(v) => handleSelectTemplate(v, 'edit')}
                      placeholder="เลือกจากเทมเพลต"
                      triggerClassName="h-8 text-xs rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-primary)]/10 border-[var(--admin-accent-primary)]/30 text-[var(--admin-accent-primary)] font-semibold"
                      contentClassName="w-[340px]"
                      align="end"
                    />
                  </div>
                )}
              </div>
              <Textarea value={editForm.message} onChange={(e) => setEditForm({ ...editForm, message: e.target.value })} className="min-h-[80px] rounded-[var(--admin-radius-control)]" />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">บทลงโทษ</Label>
              <RichSelect
                data={PUNISH_RICH_OPTIONS}
                value={editForm.punish}
                onValueChange={(v) => setEditForm({ ...editForm, punish: v })}
                placeholder="เลือกบทลงโทษ..."
                triggerClassName="h-9 rounded-[var(--admin-radius-control)]"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditTarget(null)} disabled={isSavingEdit} className="h-9 rounded-[var(--admin-radius-control)]">ยกเลิก</Button>
            <Button onClick={handleSaveEdit} disabled={isSavingEdit} className="h-9 rounded-[var(--admin-radius-control)] gap-2">
              {isSavingEdit ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Confirm Dialog */}
      <AdminConfirmDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(o) => !o && setCancelTarget(null)}
        title="ยืนยันยกเลิกเคส"
        description={
          <span>
            คุณต้องการยกเลิกเคส <strong>#{cancelTarget?.sequence}</strong> ของสมาชิก <strong>{resolveDisplayName(cancelTarget?.member_id ?? null).name}</strong> ใช่หรือไม่?
            <br /><span className="text-[var(--admin-status-danger-text)]">ระบบจะส่งคำขอไปหน้า "รายงาน" เพื่อให้ Owner อนุมัติการยกเลิก</span>
          </span>
        }
        confirmLabel="ยืนยันยกเลิกเคส"
        cancelLabel="ยกเลิก"
        variant="destructive"
        loading={cancelling}
        onConfirm={handleCancel}
      />

      {/* Delete Confirm Dialog */}
      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="ยืนยันการลบข้อมูลถาวร"
        description={
          <span>
            คุณต้องการลบเคส <strong>#{deleteTarget?.sequence}</strong> ของสมาชิก <strong>{resolveDisplayName(deleteTarget?.member_id ?? null).name}</strong> ใช่หรือไม่?
            <br /><span className="text-[var(--admin-status-danger-text)] font-semibold">การกระทำนี้ไม่สามารถย้อนกลับได้ ข้อมูลและรูปภาพจะถูกลบออกจากระบบทันที</span>
          </span>
        }
        confirmLabel="ยืนยันการลบ"
        cancelLabel="ยกเลิก"
        variant="destructive"
        loading={isDeleting}
        onConfirm={handleDelete}
      />

      {/* Template Manager Dialog */}
      <Dialog open={isTemplateManagerOpen} onOpenChange={setIsTemplateManagerOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-primary)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--admin-text-primary)]">
              <MessageSquare className="h-5 w-5 text-[var(--admin-accent-primary)]" /> จัดการข้อความเทมเพลต
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              สร้าง แก้ไข หรือลบข้อความเทมเพลตสำหรับใช้ในการกรอกข้อความเตือน
            </DialogDescription>
          </DialogHeader>

          {/* Form */}
          <div className="p-4 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] space-y-3">
            <h4 className="text-sm font-bold text-[var(--admin-text-primary)]">{editingTemplate ? 'แก้ไขเทมเพลต' : 'เพิ่มเทมเพลตใหม่'}</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">หัวข้อ (Title)</Label>
                <Input
                  value={templateForm.title}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="เช่น เตือนพฤติกรรมไม่เหมาะสม"
                  className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">ข้อความเตือน (Message)</Label>
                <Textarea
                  value={templateForm.message}
                  onChange={(e) => setTemplateForm(prev => ({ ...prev, message: e.target.value }))}
                  placeholder="รายละเอียดข้อความที่จะแทรกลงในช่องข้อความเตือน..."
                  className="min-h-[80px] border-[var(--admin-border-default)] rounded-[var(--admin-radius-control)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              {editingTemplate && (
                <Button variant="ghost" size="sm" onClick={handleCancelEditTemplate} className="h-8 rounded-[var(--admin-radius-control)]">
                  ยกเลิกแก้ไข
                </Button>
              )}
              <Button size="sm" onClick={handleSaveTemplate} disabled={savingTemplate} className="h-8 rounded-[var(--admin-radius-control)] gap-1">
                {savingTemplate ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                {editingTemplate ? 'บันทึกการแก้ไข' : 'เพิ่มเทมเพลต'}
              </Button>
            </div>
          </div>

          {/* Templates list */}
          <div className="space-y-2 mt-4">
            <h4 className="text-sm font-bold text-[var(--admin-text-primary)]">รายการเทมเพลตทั้งหมด ({templates.length})</h4>
            {templates.length === 0 ? (
              <p className="text-xs text-[var(--admin-text-muted)] text-center py-6">ยังไม่มีข้อความเทมเพลตในระบบ</p>
            ) : (
              <div className="space-y-2">
                {templates.map(tpl => (
                  <div key={tpl.id} className="p-3 border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] flex justify-between items-start gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-bold text-[var(--admin-text-primary)]">{tpl.title}</p>
                      <p className="text-xs text-[var(--admin-text-muted)] break-words whitespace-pre-wrap">{tpl.message}</p>
                      <p className="text-xs text-[var(--admin-text-muted)] pt-1">
                        สร้างโดย {tpl.created_by} • {formatTimestamp(tpl.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-primary)]" onClick={() => handleStartEditTemplate(tpl)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-status-danger-text)]" onClick={() => handleDeleteTemplate(tpl.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Case Logs Dialog */}
      <Dialog open={isCaseLogsOpen} onOpenChange={setIsCaseLogsOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-primary)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--admin-text-primary)]">
              <History className="h-5 w-5 text-[var(--admin-accent-primary)]" /> ประวัติการแก้ไขเคส #{caseLogsTarget?.sequence}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              ดูรายละเอียดการแก้ไขข้อมูลของเคสนี้
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {loadingCaseLogs ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--admin-accent-primary)]" />
              </div>
            ) : selectedCaseLogs.length === 0 ? (
              <p className="text-sm text-[var(--admin-text-muted)] text-center py-10">เคสนี้ยังไม่เคยถูกแก้ไขประวัติ</p>
            ) : (
              <div className="space-y-4">
                {selectedCaseLogs.map((log) => (
                  <div key={log.id} className="p-3 border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] shadow-sm space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Avatar className="h-6 w-6">
                          {log.operator_avatar && <AvatarImage src={log.operator_avatar} />}
                          <AvatarFallback className="text-xs bg-[var(--admin-accent-primary)]/10 text-[var(--admin-accent-primary)]">👤</AvatarFallback>
                        </Avatar>
                        <span className="text-xs font-bold">{log.operator_name}</span>
                      </div>
                      <span className="text-xs text-[var(--admin-text-muted)]">{formatTimestamp(log.created_at)}</span>
                    </div>
                    <div className="text-xs text-[var(--admin-text-primary)] bg-[var(--admin-surface-card)] p-2 rounded-[var(--admin-radius-control)] font-semibold">
                      รายละเอียด: {log.details}
                    </div>

                    {log.before_data && log.after_data && (
                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--admin-border-subtle)] text-xs">
                        <div className="space-y-1">
                          <span className="font-bold text-[var(--admin-status-danger-text)]">ก่อนแก้:</span>
                          <div className="p-2 bg-[var(--admin-status-danger-bg)] border border-[var(--admin-status-danger-border)] rounded-[var(--admin-radius-control)] text-xs space-y-1 text-[var(--admin-text-muted)]">
                            <p><strong>ข้อความ:</strong> {log.before_data.message || '-'}</p>
                            <p><strong>บทลงโทษ:</strong> {log.before_data.punish || '-'}</p>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="font-bold text-[var(--admin-status-success-text)]">หลังแก้:</span>
                          <div className="p-2 bg-[var(--admin-status-success-bg)] border border-[var(--admin-status-success-border)] rounded-[var(--admin-radius-control)] text-xs space-y-1">
                            <p><strong>ข้อความ:</strong> {log.after_data.message || '-'}</p>
                            <p><strong>บทลงโทษ:</strong> {log.after_data.punish || '-'}</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
