import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AdminPageSection,
  AdminStatusBadge,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminSkeletonCards,
} from '@/components/admin/ui';
import {
  DragDropContext,
  Droppable,
  Draggable,
  type DropResult,
} from '@hello-pangea/dnd';
import {
  Plus,
  Trash2,
  Edit,
  Upload,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  Loader2,
  Images,
  Eye,
  EyeOff,
  Megaphone,
  Save,
  Smile,
  GripVertical,
  RefreshCw,
  CheckCircle2,
  ImagePlus,
  X,
} from 'lucide-react';
import { compressImage } from '@/lib/image-compress';
import { cn } from '@/lib/utils';

// ── Types ──────────────────────────────────────────────────────────────────────
type SessionAd = {
  id: string;
  image_url: string;
  link_url: string;
  sort_order: number;
  is_active: boolean;
  has_button: boolean;
  button_label: string | null;
  button_emoji: string | null;
  button_emoji_id: string | null;
  button_emoji_name: string | null;
  button_emoji_animated: boolean;
  created_at: string;
  updated_at: string;
};

type AdFormData = {
  link_url: string;
  is_active: boolean;
  has_button: boolean;
  button_label: string;
  button_emoji: string;
  button_emoji_id: string;
  button_emoji_name: string;
  button_emoji_animated: boolean;
};

const INITIAL_FORM: AdFormData = {
  link_url: '',
  is_active: true,
  has_button: true,
  button_label: 'ดูรายละเอียด',
  button_emoji: '',
  button_emoji_id: '',
  button_emoji_name: '',
  button_emoji_animated: false,
};

const BUCKET = 'campaign-images';
const MAX_IMAGE_WIDTH = 1920;
const MAX_IMAGE_HEIGHT = 1080;

// ── Main component ────────────────────────────────────────────────────────────
export function SessionAdsManagement() {
  const [ads, setAds] = useState<SessionAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasOrderChanged, setHasOrderChanged] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);

  // dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<SessionAd | null>(null);
  const [formData, setFormData] = useState<AdFormData>(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  // image selection
  const [pendingImageUrl, setPendingImageUrl] = useState<string>(''); // url after upload
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // bucket picker
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerFiles, setPickerFiles] = useState<{ name: string; url: string }[]>([]);
  const [loadingPicker, setLoadingPicker] = useState(false);
  const [selectedPickerFiles, setSelectedPickerFiles] = useState<string[]>([]);
  const [deletingPickerFiles, setDeletingPickerFiles] = useState(false);
  const [pickerDeleteMode, setPickerDeleteMode] = useState(false);

  const { toast } = useToast();

  // ── Fetch ───────────────────────────────────────────────────────────────────
  const fetchAds = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await (supabase as any)
        .from('session_ads')
        .select('*')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      setAds((data as SessionAd[]) || []);
      setHasOrderChanged(false);
    } catch (err: any) {
      toast({ title: 'โหลดไม่สำเร็จ', description: err?.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { fetchAds(); }, [fetchAds]);

  // ── Dialog helpers ──────────────────────────────────────────────────────────
  const openCreate = () => {
    setEditingAd(null);
    setFormData(INITIAL_FORM);
    setPendingImageUrl('');
    setDialogOpen(true);
  };

  const openEdit = (ad: SessionAd) => {
    setEditingAd(ad);
    setFormData({
      link_url: ad.link_url,
      is_active: ad.is_active,
      has_button: ad.has_button ?? true,
      button_label: ad.button_label || 'ดูรายละเอียด',
      button_emoji: ad.button_emoji || '',
      button_emoji_id: ad.button_emoji_id || '',
      button_emoji_name: ad.button_emoji_name || '',
      button_emoji_animated: !!ad.button_emoji_animated,
    });
    setPendingImageUrl(ad.image_url);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setPendingImageUrl('');
    setIsDragging(false);
  };

  // ── File upload & optimize (Free size, maintains aspect ratio) ─────────────
  const uploadImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast({ title: 'ไฟล์ไม่ถูกต้อง', description: 'รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, WebP)', variant: 'destructive' });
      return;
    }

    setUploading(true);
    try {
      // Compress keeping original aspect ratio up to max 1920x1080 and ≤ 1MB
      const compressed = await compressImage(file, {
        maxWidth: MAX_IMAGE_WIDTH,
        maxHeight: MAX_IMAGE_HEIGHT,
        maxSizeBytes: 1024 * 1024,
        initialQuality: 0.90,
        outputType: file.type === 'image/png' ? 'image/png' : 'image/jpeg',
      });

      const ext = file.type === 'image/png' ? 'png' : 'jpg';
      const fileName = `${Date.now()}-session-ad.${ext}`;
      const { data, error } = await supabase.storage
        .from(BUCKET)
        .upload(fileName, compressed, { cacheControl: '86400', upsert: false });

      if (error) throw error;
      const { data: { publicUrl } } = supabase.storage.from(BUCKET).getPublicUrl(data.path);
      setPendingImageUrl(publicUrl);
      setPickerFiles([]);
      toast({ title: 'อัปโหลดสำเร็จ 🎉', description: 'อัปโหลดภาพโฆษณาเรียบร้อยแล้ว' });
    } catch (err: any) {
      toast({ title: 'อัปโหลดไม่สำเร็จ', description: err?.message, variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    uploadImageFile(file);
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
    const file = e.dataTransfer.files?.[0];
    if (file) {
      uploadImageFile(file);
    }
  };

  // ── Bucket picker ───────────────────────────────────────────────────────────
  const openPicker = async () => {
    setPickerOpen(true);
    setPickerDeleteMode(false);
    setSelectedPickerFiles([]);
    if (pickerFiles.length > 0) return;
    setLoadingPicker(true);
    try {
      const { data, error } = await supabase.storage.from(BUCKET).list('', {
        limit: 200,
        sortBy: { column: 'created_at', order: 'desc' },
      });
      if (error) throw error;
      setPickerFiles(
        (data || [])
          .filter(f => f.name && !f.name.endsWith('/'))
          .map(f => ({
            name: f.name,
            url: supabase.storage.from(BUCKET).getPublicUrl(f.name).data.publicUrl,
          })),
      );
    } catch (err: any) {
      toast({ title: 'โหลดรูปไม่สำเร็จ', description: err?.message, variant: 'destructive' });
    } finally {
      setLoadingPicker(false);
    }
  };

  const toggleSelectPickerFile = (fileName: string) => {
    setSelectedPickerFiles(prev =>
      prev.includes(fileName) ? prev.filter(name => name !== fileName) : [...prev, fileName]
    );
  };

  const selectAllPickerFiles = () => {
    if (selectedPickerFiles.length === pickerFiles.length) {
      setSelectedPickerFiles([]);
    } else {
      setSelectedPickerFiles(pickerFiles.map(f => f.name));
    }
  };

  const handleBulkDeletePickerFiles = async () => {
    if (selectedPickerFiles.length === 0) return;
    if (!window.confirm(`คุณแน่ใจหรือไม่ว่าต้องการลบรูปภาพที่เลือกจำนวน ${selectedPickerFiles.length} รายการ?`)) return;

    try {
      setDeletingPickerFiles(true);
      const { error } = await supabase.storage.from(BUCKET).remove(selectedPickerFiles);
      if (error) throw error;

      setPickerFiles(prev => prev.filter(f => !selectedPickerFiles.includes(f.name)));
      toast({
        title: 'ลบรูปภาพสำเร็จ',
        description: `ลบรูปภาพจำนวน ${selectedPickerFiles.length} รายการเรียบร้อยแล้ว`,
      });
      setSelectedPickerFiles([]);
    } catch (err: any) {
      toast({ title: 'ลบรูปภาพไม่สำเร็จ', description: err?.message, variant: 'destructive' });
    } finally {
      setDeletingPickerFiles(false);
    }
  };

  const deleteBucketFile = async (url: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const fileName = url.split('/').pop();
    if (!fileName) return;
    if (!window.confirm('คุณแน่ใจหรือไม่ว่าต้องการลบรูปภาพนี้?')) return;
    try {
      const { error } = await supabase.storage.from(BUCKET).remove([fileName]);
      if (error) throw error;
      setPickerFiles(prev => prev.filter(f => f.url !== url));
      setSelectedPickerFiles(prev => prev.filter(name => name !== fileName));
      if (pendingImageUrl === url) setPendingImageUrl('');
      toast({ title: 'ลบภาพสำเร็จ' });
    } catch (err: any) {
      toast({ title: 'ลบภาพไม่สำเร็จ', description: err?.message, variant: 'destructive' });
    }
  };

  // ── Save Ad Details ───────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!pendingImageUrl) {
      toast({ title: 'กรุณาเลือกหรืออัปโหลดภาพ', variant: 'destructive' }); return;
    }
    if (!formData.link_url.trim() || !formData.link_url.match(/^https?:\/\//)) {
      toast({ title: 'ลิงก์ไม่ถูกต้อง', description: 'ต้องขึ้นต้นด้วย https://', variant: 'destructive' }); return;
    }
    setSaving(true);
    try {
      const payload = {
        image_url: pendingImageUrl,
        link_url: formData.link_url.trim(),
        is_active: formData.is_active,
        has_button: formData.has_button,
        button_label: formData.has_button ? (formData.button_label.trim() || 'ดูรายละเอียด') : null,
        button_emoji: formData.has_button && formData.button_emoji.trim() ? formData.button_emoji.trim() : null,
        button_emoji_id: formData.has_button && formData.button_emoji_id.trim() ? formData.button_emoji_id.trim() : null,
        button_emoji_name: formData.has_button && formData.button_emoji_name.trim() ? formData.button_emoji_name.trim() : null,
        button_emoji_animated: formData.has_button ? formData.button_emoji_animated : false,
      };

      if (editingAd) {
        const { error } = await (supabase as any)
          .from('session_ads')
          .update(payload)
          .eq('id', editingAd.id);
        if (error) throw error;
        toast({ title: 'แก้ไขสำเร็จ' });
      } else {
        const maxSort = ads.length === 0 ? -1 : Math.max(...ads.map(a => Number(a.sort_order) || 0));
        const { error } = await (supabase as any)
          .from('session_ads')
          .insert({ ...payload, sort_order: maxSort + 1 });
        if (error) throw error;
        toast({ title: 'เพิ่มโฆษณาสำเร็จ' });
      }
      closeDialog();
      fetchAds();
    } catch (err: any) {
      toast({ title: 'บันทึกไม่สำเร็จ', description: err?.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const [deleteTargetAd, setDeleteTargetAd] = useState<SessionAd | null>(null);
  const [deletingAd, setDeletingAd] = useState(false);

  // ── Delete ──────────────────────────────────────────────────────────────────
  const handleDelete = async (ad: SessionAd) => {
    setDeletingAd(true);
    try {
      const { error } = await (supabase as any).from('session_ads').delete().eq('id', ad.id);
      if (error) throw error;

      // Re-index remaining items cleanly
      const remaining = ads.filter(a => a.id !== ad.id);
      if (remaining.length > 0) {
        const reindexPromises = remaining.map((item, idx) =>
          (supabase as any).from('session_ads').update({ sort_order: idx }).eq('id', item.id)
        );
        await Promise.all(reindexPromises);
      }

      toast({ title: 'ลบสำเร็จ' });
      setDeleteTargetAd(null);
      fetchAds();
    } catch (err: any) {
      toast({ title: 'ลบไม่สำเร็จ', description: err?.message, variant: 'destructive' });
    } finally {
      setDeletingAd(false);
    }
  };

  // ── Toggle active ───────────────────────────────────────────────────────────
  const toggleActive = async (ad: SessionAd) => {
    try {
      const { error } = await (supabase as any)
        .from('session_ads')
        .update({ is_active: !ad.is_active })
        .eq('id', ad.id);
      if (error) throw error;
      setAds(prev => prev.map(a => a.id === ad.id ? { ...a, is_active: !ad.is_active } : a));
    } catch (err: any) {
      toast({ title: 'อัปเดตไม่สำเร็จ', variant: 'destructive' });
    }
  };

  // ── Move up / down locally (Step 3: Save order separately) ────────────────────
  const handleDragEnd = useCallback((result: DropResult) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    const reordered = Array.from(ads);
    const [moved] = reordered.splice(result.source.index, 1);
    reordered.splice(result.destination.index, 0, moved);
    const updated = reordered.map((a, i) => ({ ...a, sort_order: i }));
    setAds(updated);
    setHasOrderChanged(true);
  }, [ads]);

  const moveAd = (ad: SessionAd, dir: 'up' | 'down') => {
    const idx = ads.findIndex(a => a.id === ad.id);
    const newIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (newIdx < 0 || newIdx >= ads.length) return;

    const updated = [...ads];
    const [moved] = updated.splice(idx, 1);
    updated.splice(newIdx, 0, moved);

    const reordered = updated.map((item, index) => ({ ...item, sort_order: index }));
    setAds(reordered);
    setHasOrderChanged(true);
  };

  // ── Batch save order to DB ──────────────────────────────────────────────────
  const handleSaveOrder = async () => {
    try {
      setSavingOrder(true);
      const updates = ads.map((ad, index) =>
        (supabase as any).from('session_ads').update({ sort_order: index }).eq('id', ad.id)
      );
      await Promise.all(updates);
      setHasOrderChanged(false);
      toast({ title: 'สำเร็จ', description: 'บันทึกลำดับโฆษณาเรียบร้อยแล้ว' });
    } catch (err: any) {
      toast({ title: 'บันทึกลำดับไม่สำเร็จ', description: err?.message, variant: 'destructive' });
      fetchAds(); // revert
    } finally {
      setSavingOrder(false);
    }
  };

  // Helper to render button emoji in card / preview
  const renderEmoji = (ad: { button_emoji?: string | null; button_emoji_id?: string | null; button_emoji_animated?: boolean }) => {
    if (ad.button_emoji_id) {
      const ext = ad.button_emoji_animated ? 'gif' : 'png';
      return (
        <img
          src={`https://cdn.discordapp.com/emojis/${ad.button_emoji_id}.${ext}`}
          alt="emoji"
          className="w-4 h-4 inline-block shrink-0 object-contain"
        />
      );
    }
    if (ad.button_emoji) {
      return <span>{ad.button_emoji}</span>;
    }
    return null;
  };

  return (
    <>
      {/* hidden file input */}
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileSelect} />

      {/* Main section */}
      <AdminPageSection
        icon={Megaphone}
        title="โฆษณาผ่านระบบ"
        description='ภาพและลิงก์จะถูกส่งแสดงผลในระบบบอทหาเพื่อน ตามลำดับด้านล่าง (จัดลำดับก่อนแล้วกด "บันทึกลำดับ")'
        badge={<AdminStatusBadge variant="neutral" size="sm">{ads.length} รายการ</AdminStatusBadge>}
        actions={
          <div className="flex items-center gap-2">
            {hasOrderChanged && (
              <Button
                size="sm"
                variant="default"
                onClick={handleSaveOrder}
                disabled={savingOrder}
                className="gap-2 rounded-[var(--admin-radius-control)] text-xs h-9 bg-[var(--admin-status-success)] hover:opacity-90 text-white"
              >
                {savingOrder ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                บันทึกลำดับ
              </Button>
            )}
            <Button size="sm" className="gap-2 rounded-[var(--admin-radius-control)] text-xs h-9" onClick={openCreate}>
              <Plus className="w-4 h-4" />เพิ่มโฆษณา
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {ads.length > 1 && !loading && (
            <p className="text-xs text-[var(--admin-text-muted)] flex items-center gap-1">
              <GripVertical className="w-3.5 h-3.5" />
              ลากแถวหรือใช้ปุ่มเลื่อนขึ้น/ลงเพื่อเรียงลำดับ แล้วกด "บันทึกลำดับ"
            </p>
          )}
          {loading ? (
            <AdminSkeletonCards count={4} />
          ) : ads.length === 0 ? (
            <AdminEmptyState
              icon={Megaphone}
              title="ยังไม่มีโฆษณา"
              description="เพิ่มโฆษณาเพื่อแสดงในระบบหาเพื่อน"
              action={
                <Button variant="outline" size="sm" className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]" onClick={openCreate}>
                  <Plus className="w-4 h-4 mr-2" />เพิ่มโฆษณาแรก
                </Button>
              }
            />
          ) : (
            <DragDropContext onDragEnd={handleDragEnd}>
              <Droppable droppableId="session-ads">
                {(provided) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className="grid grid-cols-1 md:grid-cols-2 gap-4"
                  >
                    {ads.map((ad, index) => (
                      <Draggable key={ad.id} draggableId={ad.id} index={index}>
                        {(drag, snapshot) => (
                          <div
                            ref={drag.innerRef}
                            {...drag.draggableProps}
                            className={cn(
                              "flex flex-col sm:flex-row gap-4 p-4 rounded-[var(--admin-radius-card)] border bg-[var(--admin-surface-card)] transition-all hover:shadow-sm",
                              snapshot.isDragging
                                ? "border-[var(--admin-accent-amber)] bg-[var(--admin-accent-amber-soft)]/30 ring-1 ring-[var(--admin-accent-amber)]/30 shadow-md"
                                : "border-[var(--admin-border-default)]"
                            )}
                          >
                            {/* Drag handle & Up/Down buttons */}
                            <div className="flex items-center gap-1 shrink-0 self-center">
                              <button
                                type="button"
                                {...drag.dragHandleProps}
                                className="flex items-center justify-center p-1.5 rounded-[var(--admin-radius-control)] hover:bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-heading)] cursor-grab active:cursor-grabbing shrink-0"
                                title="ลากเพื่อเรียงลำดับ"
                              >
                                <GripVertical className="w-4 h-4" />
                              </button>
                              <div className="flex flex-col gap-0.5">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-[var(--admin-radius-control)] hover:bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-heading)]"
                                  onClick={() => moveAd(ad, 'up')}
                                  disabled={index === 0}
                                  title="เลื่อนขึ้น"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-[var(--admin-radius-control)] hover:bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-heading)]"
                                  onClick={() => moveAd(ad, 'down')}
                                  disabled={index === ads.length - 1}
                                  title="เลื่อนลง"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </div>

                            {/* Left: Thumbnail (supports free aspect ratio) */}
                            <div className="flex sm:flex-col items-center gap-2 shrink-0">
                              <div className="relative w-44 sm:w-40 min-h-[72px] max-h-32 rounded-[var(--admin-radius-control)] overflow-hidden border border-[var(--admin-border-subtle)] bg-black/40 flex items-center justify-center">
                                <img
                                  src={ad.image_url}
                                  alt={`ad-${index + 1}`}
                                  className="w-full h-full max-h-32 object-contain"
                                />
                                <div className="absolute top-1.5 left-1.5 bg-black/75 text-white text-xs font-mono font-bold px-2 py-0.5 rounded-full select-none shadow-sm">
                                  ลำดับที่ {index + 1}
                                </div>
                              </div>
                            </div>

                            {/* Right: Content details & Actions */}
                            <div className="flex-1 flex flex-col justify-between min-w-0 space-y-3">
                              <div className="space-y-2 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <AdminStatusBadge variant={ad.is_active ? 'success' : 'neutral'} size="sm">
                                    {ad.is_active ? 'แสดงผลอยู่' : 'ปิดการแสดงผล'}
                                  </AdminStatusBadge>
                                </div>
                                
                                {/* URL link */}
                                <a
                                  href={ad.link_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-1.5 text-xs text-[var(--admin-accent-amber)] hover:underline font-medium truncate max-w-full block"
                                >
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{ad.link_url}</span>
                                </a>

                                {/* Button Details Badge */}
                                {ad.has_button !== false ? (
                                  <div className="flex items-center gap-1.5 text-xs bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-subtle)] rounded-[var(--admin-radius-control)] px-2.5 py-1.5 w-fit">
                                    {renderEmoji(ad)}
                                    <span className="font-semibold text-[var(--admin-text-heading)]">{ad.button_label || 'ดูรายละเอียด'}</span>
                                    {ad.button_emoji_animated && (
                                      <AdminStatusBadge variant="info" size="sm">GIF</AdminStatusBadge>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs text-[var(--admin-text-muted)] italic">ไม่มีปุ่มกด</span>
                                )}
                              </div>

                              {/* Actions block */}
                              <div className="flex items-center justify-end gap-1.5 border-t border-[var(--admin-border-subtle)] pt-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => toggleActive(ad)}
                                  title={ad.is_active ? 'ปิดการใช้งาน' : 'เปิดการใช้งาน'}
                                  className="h-8 px-2 hover:bg-[var(--admin-surface-subtle)] rounded-[var(--admin-radius-control)] text-xs gap-1.5 text-[var(--admin-text-muted)] hover:text-[var(--admin-text-heading)]"
                                >
                                  {ad.is_active ? (
                                    <>
                                      <EyeOff className="w-4 h-4" />
                                      <span>ซ่อน</span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-4 h-4 text-[var(--admin-accent-amber)]" />
                                      <span>แสดง</span>
                                    </>
                                  )}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => openEdit(ad)}
                                  title="แก้ไข"
                                  className="h-8 w-8 hover:bg-[var(--admin-surface-subtle)] rounded-[var(--admin-radius-control)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-heading)]"
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setDeleteTargetAd(ad)}
                                  title="ลบ"
                                  className="h-8 w-8 text-[var(--admin-status-danger)] hover:bg-[var(--admin-status-danger-bg)] rounded-[var(--admin-radius-control)]"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          )}
        </div>
      </AdminPageSection>

      {/* ── Create / Edit dialog ── */}
      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <DialogContent className="max-w-lg rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-[var(--admin-text-heading)]">{editingAd ? 'แก้ไขโฆษณา' : 'เพิ่มโฆษณาใหม่'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">

            {/* Image upload area */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <Label className="font-semibold text-[var(--admin-text-heading)]">ภาพโฆษณา *</Label>
                <span className="text-xs text-[var(--admin-status-success)] font-medium">✨ ใช้งานขนาดและสัดส่วนภาพได้อิสระ</span>
              </div>
              {pendingImageUrl ? (
                <div className="space-y-2">
                  <div className="group relative w-full min-h-[160px] max-h-[380px] overflow-hidden rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-black/50 shadow-sm flex items-center justify-center p-2">
                    <img
                      src={pendingImageUrl}
                      alt="preview"
                      className="max-w-full max-h-[360px] object-contain rounded-[var(--admin-radius-control)]"
                    />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 backdrop-blur-[2px] transition-opacity duration-200 flex items-center justify-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-8 gap-1.5 rounded-[var(--admin-radius-control)] bg-white/95 px-3 text-xs font-medium text-stone-900 shadow-md hover:bg-white"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        เปลี่ยนรูป
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-8 gap-1.5 rounded-[var(--admin-radius-control)] bg-white/95 px-3 text-xs font-medium text-stone-900 shadow-md hover:bg-white"
                        onClick={openPicker}
                      >
                        <Images className="w-3.5 h-3.5" />
                        เลือกจาก Bucket
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="h-8 gap-1 rounded-[var(--admin-radius-control)] px-3 text-xs font-medium text-white shadow-md"
                        onClick={() => setPendingImageUrl('')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        ลบ
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={handleDragOver}
                    onDragEnter={handleDragEnter}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={cn(
                      'group relative flex w-full min-h-[160px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-[var(--admin-radius-card)] border-2 border-dashed p-6 transition-all duration-200',
                      'border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)]/40 hover:border-[var(--admin-accent-amber)]/60 hover:bg-[var(--admin-accent-amber-soft)]/30',
                      isDragging && 'border-[var(--admin-accent-amber)] bg-[var(--admin-accent-amber-soft)]'
                    )}
                  >
                    <div className="rounded-full bg-[var(--admin-surface-card)] p-3.5 shadow-sm border border-[var(--admin-border-default)]">
                      {uploading ? (
                        <Loader2 className="h-6 w-6 animate-spin text-[var(--admin-accent-amber)]" />
                      ) : (
                        <ImagePlus className="h-6 w-6 text-[var(--admin-accent-amber)]" />
                      )}
                    </div>
                    <div className="text-center space-y-1">
                      <p className="text-xs font-medium text-[var(--admin-text-heading)]">
                        {uploading ? 'กำลังอัปโหลดและประมวลผลภาพ...' : 'คลิกเพื่ออัปโหลดภาพ หรือลากไฟล์ภาพมาวางที่นี่'}
                      </p>
                      <p className="text-xs text-[var(--admin-text-muted)]">
                        รองรับทุกขนาดและสัดส่วนภาพอย่างอิสระ · รองรับ JPG, PNG, WebP
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] text-xs h-8"
                      onClick={openPicker}
                    >
                      <Images className="w-3.5 h-3.5 text-[var(--admin-accent-amber)]" />
                      เลือกจาก Bucket ที่มีอยู่
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Link */}
            <div className="space-y-2">
              <Label htmlFor="ad-link" className="text-xs font-semibold text-[var(--admin-text-muted)]">ลิงก์ปุ่มกด *</Label>
              <Input
                id="ad-link"
                type="url"
                placeholder="https://example.com"
                value={formData.link_url}
                onChange={e => setFormData(p => ({ ...p, link_url: e.target.value }))}
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
              />
            </div>

            {/* Button Details Section */}
            <div className="space-y-3 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] p-4 bg-[var(--admin-surface-subtle)]/40">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="has_button" className="font-semibold text-sm text-[var(--admin-text-heading)]">แสดงปุ่มกดฝั่งบอท</Label>
                  <p className="text-xs text-[var(--admin-text-muted)]">แสดงปุ่มกดนำทางไปยังลิงก์ด้านล่าง</p>
                </div>
                <Switch
                  id="has_button"
                  checked={formData.has_button}
                  onCheckedChange={v => setFormData(p => ({ ...p, has_button: v }))}
                />
              </div>

              {formData.has_button && (
                <div className="space-y-3 pt-2 border-t border-[var(--admin-border-subtle)]">
                  <div>
                    <Label htmlFor="button_label" className="text-xs font-semibold text-[var(--admin-text-muted)]">ชื่อปุ่มกด *</Label>
                    <Input
                      id="button_label"
                      value={formData.button_label}
                      onChange={e => setFormData(p => ({ ...p, button_label: e.target.value }))}
                      placeholder="เช่น: ดูรายละเอียด"
                      maxLength={80}
                      className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] mt-1"
                    />
                  </div>

                  <div>
                    <Label htmlFor="button_emoji" className="text-xs font-semibold text-[var(--admin-text-muted)]">อีโมจิปกติ (Unicode Emoji)</Label>
                    <Input
                      id="button_emoji"
                      value={formData.button_emoji}
                      onChange={e => setFormData(p => ({ ...p, button_emoji: e.target.value }))}
                      placeholder="เช่น: 🔥, 🔎, ✨"
                      className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] mt-1"
                    />
                    <p className="text-xs text-[var(--admin-text-muted)] mt-1">ใช้เมื่อไม่มี Discord Custom Emoji</p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[var(--admin-border-subtle)]">
                    <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">Discord Custom Emoji (ID & Name)</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label htmlFor="button_emoji_id" className="text-xs">Emoji ID</Label>
                        <Input
                          id="button_emoji_id"
                          value={formData.button_emoji_id}
                          onChange={e => setFormData(p => ({ ...p, button_emoji_id: e.target.value }))}
                          placeholder="เช่น: 1234567890"
                          className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] mt-1"
                        />
                      </div>
                      <div>
                        <Label htmlFor="button_emoji_name" className="text-xs">Emoji Name</Label>
                        <Input
                          id="button_emoji_name"
                          value={formData.button_emoji_name}
                          onChange={e => setFormData(p => ({ ...p, button_emoji_name: e.target.value }))}
                          placeholder="เช่น: pepe_dance"
                          className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] mt-1"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <Label htmlFor="button_emoji_animated" className="text-xs cursor-pointer">เป็นอีโมจิภาพเคลื่อนไหว (Animated .gif)</Label>
                      <Switch
                        id="button_emoji_animated"
                        checked={formData.button_emoji_animated}
                        onCheckedChange={v => setFormData(p => ({ ...p, button_emoji_animated: v }))}
                      />
                    </div>
                  </div>

                  {/* Button Live Preview */}
                  <div className="pt-2">
                    <Label className="text-xs text-[var(--admin-text-muted)]">ตัวอย่างปุ่มกดฝั่งบอท:</Label>
                    <div className="mt-1 flex items-center justify-center gap-2 px-4 py-2 bg-[#2b2d31] rounded-[var(--admin-radius-control)] text-white font-medium text-xs border border-white/10 w-fit">
                      {renderEmoji(formData)}
                      <span>{formData.button_label || 'ดูรายละเอียด'}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Active */}
            <div className="flex items-center justify-between rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-3">
              <div>
                <Label className="text-sm font-semibold text-[var(--admin-text-heading)]">เปิดใช้งาน</Label>
                <p className="text-xs text-[var(--admin-text-muted)] mt-0.5">โฆษณาจะแสดงเมื่อเปิดอยู่เท่านั้น</p>
              </div>
              <Switch checked={formData.is_active}
                onCheckedChange={v => setFormData(p => ({ ...p, is_active: v }))} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={closeDialog} disabled={saving} className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]">ยกเลิก</Button>
            <Button onClick={handleSave} disabled={saving || uploading} className="h-9 rounded-[var(--admin-radius-control)]">
              {saving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />กำลังบันทึก...</> : 'บันทึก'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Bucket Picker dialog ── */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader className="pb-2 border-b border-[var(--admin-border-subtle)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--admin-text-heading)]">
                <Images className="w-5 h-5 text-[var(--admin-accent-amber)]" />
                เลือกภาพจาก Bucket
              </DialogTitle>
              {pickerFiles.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    type="button"
                    variant={pickerDeleteMode ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => {
                      const next = !pickerDeleteMode;
                      setPickerDeleteMode(next);
                      if (!next) setSelectedPickerFiles([]);
                    }}
                    className={cn(
                      "h-8 text-xs rounded-[var(--admin-radius-control)] gap-1.5 font-medium",
                      pickerDeleteMode && "bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger)] border-[var(--admin-status-danger-border)]"
                    )}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[var(--admin-status-danger)]" />
                    {pickerDeleteMode ? 'ออกจากโหมดลบรูป' : 'โหมดลบหลายรูป'}
                  </Button>

                  {(pickerDeleteMode || selectedPickerFiles.length > 0) && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={selectAllPickerFiles}
                        className="h-8 text-xs rounded-[var(--admin-radius-control)] gap-1.5"
                      >
                        <Checkbox
                          checked={selectedPickerFiles.length === pickerFiles.length && pickerFiles.length > 0}
                          className="w-3.5 h-3.5"
                        />
                        {selectedPickerFiles.length === pickerFiles.length ? 'ยกเลิกการเลือก' : 'เลือกทั้งหมด'}
                      </Button>
                      {selectedPickerFiles.length > 0 && (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={handleBulkDeletePickerFiles}
                          disabled={deletingPickerFiles}
                          className="h-8 text-xs rounded-[var(--admin-radius-control)] gap-1.5 shadow-md"
                        >
                          {deletingPickerFiles ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          ลบที่เลือก ({selectedPickerFiles.length})
                        </Button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
            <p className="text-xs font-medium text-[var(--admin-text-muted)] mt-1">
              {pickerDeleteMode ? (
                <span className="text-[var(--admin-status-danger)] font-semibold">
                  ⚠️ อยู่ในโหมดลบภาพ: คลิกที่การ์ดรูปใดก็ได้เพื่อเลือก/ยกเลิกรูปที่ต้องการลบ แล้วกด "ลบที่เลือก"
                </span>
              ) : (
                <span>
                  คลิกที่รูปเพื่อเลือกใช้งานใส่โฆษณา หรือกดปุ่ม "โหมดลบหลายรูป" เพื่อจัดการลบภาพ
                </span>
              )}
            </p>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto min-h-0 py-3">
            {loadingPicker ? (
              <AdminSkeletonCards count={6} />
            ) : pickerFiles.length === 0 ? (
              <AdminEmptyState icon={Images} title="ไม่มีภาพใน bucket" />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {pickerFiles.map((f) => {
                  const isCheckedForDelete = selectedPickerFiles.includes(f.name);
                  const isChosen = pendingImageUrl === f.url;

                  return (
                    <div
                      key={f.url}
                      onClick={() => {
                        if (pickerDeleteMode || selectedPickerFiles.length > 0) {
                          toggleSelectPickerFile(f.name);
                        } else {
                          setPendingImageUrl(f.url);
                          setPickerOpen(false);
                        }
                      }}
                      className={cn(
                        "relative group rounded-[var(--admin-radius-card)] overflow-hidden border-2 transition-all aspect-video bg-black/40 flex items-center justify-center cursor-pointer select-none",
                        isCheckedForDelete
                          ? 'border-[var(--admin-status-danger)] ring-2 ring-[var(--admin-status-danger)]/30 bg-[var(--admin-status-danger-bg)]'
                          : isChosen
                          ? 'border-[var(--admin-accent-amber)] ring-2 ring-[var(--admin-accent-amber)]/30'
                          : 'border-[var(--admin-border-default)] hover:border-[var(--admin-accent-amber)]/60 hover:shadow-md'
                      )}
                    >
                      <img src={f.url} alt={f.name} className="w-full h-full object-contain p-1" />

                      {/* Large Checkbox Overlay top-left */}
                      <div
                        className="absolute top-2 left-2 z-10 p-2 rounded-[var(--admin-radius-control)] bg-black/70 backdrop-blur-sm hover:bg-black/90 transition-colors cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectPickerFile(f.name);
                        }}
                        title="ติ๊กเพื่อเลือก/ยกเลิกรูปนี้"
                      >
                        <Checkbox
                          checked={isCheckedForDelete}
                          onCheckedChange={() => toggleSelectPickerFile(f.name)}
                          className="w-4 h-4 data-[state=checked]:bg-destructive data-[state=checked]:border-destructive"
                        />
                      </div>

                      {/* Delete Icon top-right */}
                      <button
                        type="button"
                        onClick={(e) => deleteBucketFile(f.url, e)}
                        className="absolute top-2 right-2 z-10 p-2 rounded-[var(--admin-radius-control)] bg-black/70 text-white hover:bg-destructive transition-colors opacity-80 hover:opacity-100"
                        title="ลบรูปภาพนี้"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Delete mode checked badge overlay */}
                      {isCheckedForDelete && (
                        <div className="absolute inset-0 bg-destructive/20 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
                          <AdminStatusBadge variant="danger" size="md">
                            <Trash2 className="w-3.5 h-3.5" />
                            เลือกเพื่อลบ
                          </AdminStatusBadge>
                        </div>
                      )}

                      {/* Selection badge for active form choice */}
                      {isChosen && !isCheckedForDelete && (
                        <div className="absolute inset-0 bg-primary/20 flex items-center justify-center pointer-events-none">
                          <AdminStatusBadge variant="warning" size="md">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            เลือกใช้อยู่
                          </AdminStatusBadge>
                        </div>
                      )}

                      <div className="absolute bottom-0 left-0 right-0 bg-black/75 text-white text-xs px-2 py-1 truncate opacity-90">
                        {f.name}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--admin-border-subtle)]">
            <div className="text-xs text-[var(--admin-text-muted)]">
              ทั้งหมด <span className="font-bold text-[var(--admin-text-heading)]">{pickerFiles.length}</span> รูป
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-[var(--admin-radius-control)] gap-2 border-[var(--admin-border-default)]"
                onClick={async () => {
                  setPickerFiles([]);
                  setSelectedPickerFiles([]);
                  await openPicker();
                }}
              >
                <RefreshCw className="w-4 h-4" />
                รีเฟรช
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPickerOpen(false)} className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]">
                ปิด
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminConfirmDialog
        open={Boolean(deleteTargetAd)}
        onOpenChange={(open) => { if (!open) setDeleteTargetAd(null); }}
        title="ยืนยันการลบโฆษณา"
        description="คุณแน่ใจหรือไม่ว่าต้องการลบโฆษณานี้? การลบไม่สามารถย้อนกลับได้"
        confirmLabel="ยืนยันการลบ"
        onConfirm={() => deleteTargetAd && handleDelete(deleteTargetAd)}
        loading={deletingAd}
        variant="destructive"
      />
    </>
  );
}
