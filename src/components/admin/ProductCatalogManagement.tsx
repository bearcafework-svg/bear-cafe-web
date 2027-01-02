import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Package, RefreshCw, Plus, Pencil, Trash2, CheckCircle, XCircle, Loader2, ShoppingBag,
  Search, Copy, GripVertical, ArrowUp, ArrowDown, FolderKanban, FolderInput, FolderMinus,
  Check, X,
} from 'lucide-react';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import {
  AdminPageSection,
  AdminFilterBar,
  AdminSearch,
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
  type AdminStatusBadgeVariant,
} from '@/components/admin/ui';

// ─── Types ─────────────────────────────────────────────────────────────────
type ProductType = 'class_role' | 'decoration_role' | 'rental' | 'promo_package' | 'other';
type SelectionMode = 'single' | 'multiple';

export interface ProductCategoryRow {
  id: string;
  slug: string | null;
  name: string;
  icon: string | null;
  selection_mode: SelectionMode;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface ProductCatalogRow {
  id: string;
  role_id: string | null;
  display_name: string;
  product_type: ProductType;
  category_id: string | null;
  current_price: number | null;
  is_purchasable: boolean;
  is_active: boolean;
  created_at: string;
}

const LEGACY_SLUGS = new Set<ProductType>([
  'class_role',
  'decoration_role',
  'rental',
  'promo_package',
  'other',
]);

function slugToLegacyProductType(slug: string | null | undefined): ProductType {
  if (slug && LEGACY_SLUGS.has(slug as ProductType)) {
    return slug as ProductType;
  }
  return 'other';
}

function categoryBadgeVariant(cat: ProductCategoryRow | null | undefined): AdminStatusBadgeVariant {
  if (!cat) return 'neutral';
  if (cat.selection_mode === 'single') return 'warning';
  if (cat.slug === 'promo_package') return 'success';
  if (cat.slug === 'decoration_role' || cat.slug === 'rental') return 'info';
  return 'info';
}

const blankForm = {
  display_name: '',
  role_id: '',
  category_id: '' as string, // '' means uncategorized (null)
  current_price: '',
  is_purchasable: true,
  is_active: true,
};

// ─── Category Manager Dialog ────────────────────────────────────────────────

interface CategoryManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: ProductCategoryRow[];
  productCountByCategory: Map<string, number>;
  onChanged: () => void;
}

function CategoryManagerDialog({
  open,
  onOpenChange,
  categories,
  productCountByCategory,
  onChanged,
}: CategoryManagerDialogProps) {
  const { toast } = useToast();
  const [localList, setLocalList] = useState<ProductCategoryRow[]>([]);
  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<SelectionMode>('multiple');
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductCategoryRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (open) {
      setLocalList(categories);
      setEditingId(null);
      setNewName('');
      setNewMode('multiple');
    }
  }, [open, categories]);

  const persistOrder = async (ordered: ProductCategoryRow[]) => {
    setLocalList(ordered);
    setReordering(true);
    try {
      const updates = ordered.map((cat, idx) =>
        supabase
          .from('product_categories' as any)
          .update({ sort_order: idx })
          .eq('id', cat.id),
      );
      const results = await Promise.all(updates);
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) throw firstErr;
      onChanged();
    } catch (err: any) {
      toast({ title: 'บันทึกลำดับไม่สำเร็จ', description: err.message, variant: 'destructive' });
      setLocalList(categories);
    } finally {
      setReordering(false);
    }
  };

  const handleMove = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= localList.length || fromIdx === toIdx) return;
    const next = [...localList];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    persistOrder(next);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      toast({ title: 'กรุณากรอกชื่อประเภทสินค้า', variant: 'destructive' });
      return;
    }
    setAdding(true);
    try {
      const { error } = await supabase
        .from('product_categories' as any)
        .insert({
          name: trimmed,
          selection_mode: newMode,
          sort_order: localList.length,
        });
      if (error) throw error;
      setNewName('');
      setNewMode('multiple');
      toast({ title: `เพิ่มประเภท "${trimmed}" แล้ว` });
      onChanged();
    } catch (err: any) {
      toast({ title: 'เพิ่มประเภทไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setAdding(false);
    }
  };

  const handleSaveRename = async (cat: ProductCategoryRow) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      toast({ title: 'ชื่อประเภทห้ามว่าง', variant: 'destructive' });
      return;
    }
    setSavingId(cat.id);
    try {
      const { error } = await supabase
        .from('product_categories' as any)
        .update({ name: trimmed })
        .eq('id', cat.id);
      if (error) throw error;
      setEditingId(null);
      toast({ title: 'อัปเดตชื่อประเภทแล้ว' });
      onChanged();
    } catch (err: any) {
      toast({ title: 'แก้ไขชื่อไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleMode = async (cat: ProductCategoryRow) => {
    const nextMode: SelectionMode = cat.selection_mode === 'single' ? 'multiple' : 'single';
    setSavingId(cat.id);
    try {
      const { error } = await supabase
        .from('product_categories' as any)
        .update({ selection_mode: nextMode })
        .eq('id', cat.id);
      if (error) throw error;
      setLocalList((prev) =>
        prev.map((c) => (c.id === cat.id ? { ...c, selection_mode: nextMode } : c)),
      );
      onChanged();
    } catch (err: any) {
      toast({ title: 'เปลี่ยนโหมดการเลือกไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteCategory = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from('product_categories' as any)
        .delete()
        .eq('id', deleteTarget.id);
      if (error) throw error;
      toast({
        title: `ลบประเภท "${deleteTarget.name}" แล้ว`,
        description: 'สินค้าที่เคยอยู่ในหมวดนี้ถูกเปลี่ยนเป็น "ไม่มีหมวดหมู่" อัตโนมัติ',
      });
      setDeleteTarget(null);
      onChanged();
    } catch (err: any) {
      toast({ title: 'ลบประเภทไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[88vh] flex flex-col rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--admin-text-heading)]">
              <FolderKanban className="w-5 h-5 text-[var(--admin-accent-amber)]" />
              จัดการประเภทสินค้า (หมวดหมู่)
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              ลากวางหรือกดลูกศรขึ้น/ลงเพื่อจัดลำดับการแสดงผลในหน้าเลือกสินค้าใส่ตะกร้า พร้อมกำหนดโหมดเลือกได้ 1 รายการ หรือหลายรายการ
            </DialogDescription>
          </DialogHeader>

          {/* Add new category form */}
          <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-2 pt-1">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="ชื่อประเภทใหม่ เช่น แพ็กเกจรายเดือน, ของตกแต่ง..."
              className="h-9 flex-1 text-sm rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border-[var(--admin-border-default)]"
            />
            <Select value={newMode} onValueChange={(v) => setNewMode(v as SelectionMode)}>
              <SelectTrigger className="w-full sm:w-44 h-9 text-xs rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border-[var(--admin-border-default)]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="multiple">เลือกได้หลายรายการ</SelectItem>
                <SelectItem value="single">เลือกได้อันเดียว (1 รายการ)</SelectItem>
              </SelectContent>
            </Select>
            <Button type="submit" size="sm" disabled={adding} className="h-9 px-4 shrink-0 gap-1.5">
              {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              เพิ่มประเภท
            </Button>
          </form>

          {/* Draggable Category List */}
          <div className="flex-1 overflow-y-auto space-y-2 py-2 min-h-[240px]">
            {localList.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--admin-text-muted)] border border-dashed border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)]">
                ยังไม่มีประเภทสินค้า เพิ่มประเภทแรกด้านบนได้เลย
              </div>
            ) : (
              localList.map((cat, idx) => {
                const isEditing = editingId === cat.id;
                const count = productCountByCategory.get(cat.id) ?? 0;
                const isDragging = dragIndex === idx;
                const isDragOver = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;

                return (
                  <div
                    key={cat.id}
                    draggable={!isEditing && !reordering}
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverIndex !== idx) setDragOverIndex(idx);
                    }}
                    onDragLeave={() => {
                      if (dragOverIndex === idx) setDragOverIndex(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragIndex !== null && dragIndex !== idx) {
                        handleMove(dragIndex, idx);
                      }
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={cn(
                      'flex items-center gap-2.5 p-2.5 rounded-[var(--admin-radius-control)] border bg-[var(--admin-surface-card)] transition-all',
                      isDragging && 'opacity-50 border-dashed border-[var(--admin-accent-amber)]',
                      isDragOver && 'border-[var(--admin-accent-amber)] ring-2 ring-[var(--admin-accent-amber)]/30',
                      !isDragging && !isDragOver && 'border-[var(--admin-border-subtle)]',
                    )}
                  >
                    {/* Drag Handle + Up/Down */}
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="cursor-grab active:cursor-grabbing text-[var(--admin-text-muted)] hover:text-[var(--admin-text-body)] p-1"
                        title="ลากเพื่อสลับลำดับ"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                      <div className="flex flex-col">
                        <button
                          type="button"
                          disabled={idx === 0 || reordering}
                          onClick={() => handleMove(idx, idx - 1)}
                          className="p-0.5 text-[var(--admin-text-muted)] hover:text-[var(--admin-text-body)] disabled:opacity-25"
                          title="เลื่อนขึ้น"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === localList.length - 1 || reordering}
                          onClick={() => handleMove(idx, idx + 1)}
                          className="p-0.5 text-[var(--admin-text-muted)] hover:text-[var(--admin-text-body)] disabled:opacity-25"
                          title="เลื่อนลง"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Name / Inline Edit */}
                    <div className="flex-1 min-w-0">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveRename(cat);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="h-8 text-sm bg-[var(--admin-surface-section)]"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-emerald-500"
                            disabled={savingId === cat.id}
                            onClick={() => handleSaveRename(cat)}
                          >
                            {savingId === cat.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-4 h-4" />}
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => setEditingId(null)}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-sm text-[var(--admin-text-body)] truncate">
                            {cat.name}
                          </span>
                          <span className="text-[11px] text-[var(--admin-text-muted)] shrink-0">
                            ({count} สินค้า)
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Selection Mode Toggle Pill */}
                    {!isEditing && (
                      <button
                        type="button"
                        disabled={savingId === cat.id}
                        onClick={() => handleToggleMode(cat)}
                        className={cn(
                          'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors shrink-0',
                          cat.selection_mode === 'single'
                            ? 'bg-amber-500/15 text-amber-500 border-amber-500/30 hover:bg-amber-500/25'
                            : 'bg-sky-500/10 text-sky-500 border-sky-500/25 hover:bg-sky-500/20',
                        )}
                        title="คลิกเพื่อสลับโหมดการเลือกในหน้าตะกร้าสินค้า"
                      >
                        {cat.selection_mode === 'single' ? 'เลือกได้ 1 รายการ' : 'เลือกได้หลายรายการ'}
                      </button>
                    )}

                    {/* Rename & Delete Actions */}
                    {!isEditing && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => {
                            setEditingId(cat.id);
                            setEditingName(cat.name);
                          }}
                          title="แก้ไขชื่อประเภท"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(cat)}
                          title="ลบประเภท"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}
        title="ยืนยันการลบประเภทสินค้า"
        description={
          <>
            ต้องการลบประเภท <span className="font-semibold text-[var(--admin-text-body)]">{deleteTarget?.name}</span> ใช่หรือไม่?
            สินค้าที่อยู่ในประเภทนี้จะไม่ถูกลบ แต่จะเปลี่ยนเป็น <strong>ไม่มีหมวดหมู่</strong>
          </>
        }
        confirmLabel="ลบประเภท"
        onConfirm={handleDeleteCategory}
        loading={deleting}
        variant="destructive"
      />
    </>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────
export function ProductCatalogManagement() {
  const { toast } = useToast();

  const [products, setProducts] = useState<ProductCatalogRow[]>([]);
  const [categories, setCategories] = useState<ProductCategoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterCategory, setFilterCategory] = useState<string>('all'); // 'all' | 'uncategorized' | categoryId
  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'inactive'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSetupNeeded, setFilterSetupNeeded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 15;

  // Category Manager dialog
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);

  // Bulk selection & actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkMoveCategoryId, setBulkMoveCategoryId] = useState<string>('');
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);

  // Add / Edit dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ProductCatalogRow | null>(null);
  const [form, setForm] = useState(blankForm);
  const [saving, setSaving] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<ProductCatalogRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Sync
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<{
    inserted: number; deactivated: number; renamed: number;
  } | null>(null);
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [discordRoles, setDiscordRoles] = useState<{ id: string; name: string; inDb: boolean }[]>([]);
  const [syncSearchQuery, setSyncSearchQuery] = useState('');
  const [selectedRoleIds, setSelectedRoleIds] = useState<Set<string>>(new Set());

  // ── fetch ──
  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, prodRes] = await Promise.all([
        supabase
          .from('product_categories' as any)
          .select('*')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase
          .from('product_catalog' as any)
          .select('*')
          .order('display_name', { ascending: true }),
      ]);
      if (catRes.error) throw catRes.error;
      if (prodRes.error) throw prodRes.error;
      setCategories((catRes.data as unknown as ProductCategoryRow[]) ?? []);
      setProducts((prodRes.data as unknown as ProductCatalogRow[]) ?? []);
    } catch (err: any) {
      toast({ title: 'โหลดข้อมูลคลังสินค้าไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const categoryById = useMemo(() => {
    const map = new Map<string, ProductCategoryRow>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const productCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      if (p.category_id) {
        map.set(p.category_id, (map.get(p.category_id) ?? 0) + 1);
      }
    }
    return map;
  }, [products]);

  // ── filtered & sorted list ──
  const filtered = useMemo(() => {
    const list = products.filter((p) => {
      const catOk =
        filterCategory === 'all' ||
        (filterCategory === 'uncategorized' && !p.category_id) ||
        p.category_id === filterCategory;
      const activeOk =
        filterActive === 'all' ||
        (filterActive === 'active' && p.is_active) ||
        (filterActive === 'inactive' && !p.is_active);
      const searchOk =
        !searchQuery.trim() ||
        p.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.role_id ?? '').toLowerCase().includes(searchQuery.toLowerCase());
      const setupOk =
        !filterSetupNeeded ||
        p.current_price === null ||
        !p.category_id ||
        !p.is_purchasable;
      return catOk && activeOk && searchOk && setupOk;
    });

    return [...list].sort((a, b) => {
      const orderA = a.category_id ? (categoryById.get(a.category_id)?.sort_order ?? 9999) : 99999;
      const orderB = b.category_id ? (categoryById.get(b.category_id)?.sort_order ?? 9999) : 99999;
      if (orderA !== orderB) return orderA - orderB;
      return a.display_name.localeCompare(b.display_name, 'th');
    });
  }, [products, filterCategory, filterActive, searchQuery, filterSetupNeeded, categoryById]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filtered.slice(start, start + ITEMS_PER_PAGE);
  }, [filtered, currentPage]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);

  // ── bulk selection helpers ──
  const allOnPageSelected =
    paginated.length > 0 && paginated.every((p) => selectedIds.has(p.id));

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        paginated.forEach((p) => next.delete(p.id));
      } else {
        paginated.forEach((p) => next.add(p.id));
      }
      return next;
    });
  };

  const handleBulkMoveToCategory = async () => {
    if (selectedIds.size === 0 || !bulkMoveCategoryId) return;
    const cat = categoryById.get(bulkMoveCategoryId);
    if (!cat) return;

    setBulkProcessing(true);
    try {
      const ids = Array.from(selectedIds);
      const { error } = await supabase
        .from('product_catalog' as any)
        .update({
          category_id: cat.id,
          product_type: slugToLegacyProductType(cat.slug),
        })
        .in('id', ids);
      if (error) throw error;
      toast({
        title: `ย้าย ${ids.length} รายการเข้าหมวด "${cat.name}" แล้ว`,
      });
      setSelectedIds(new Set());
      setBulkMoveCategoryId('');
      fetchAll();
    } catch (err: any) {
      toast({ title: 'ย้ายหมวดหมู่ไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkRemoveFromCategory = async () => {
    if (selectedIds.size === 0) return;
    setBulkProcessing(true);
    try {
      const ids = Array.from(selectedIds);
      const { error } = await supabase
        .from('product_catalog' as any)
        .update({ category_id: null })
        .in('id', ids);
      if (error) throw error;
      toast({ title: `นำ ${ids.length} รายการออกจากหมวดหมู่แล้ว (ไม่มีหมวดหมู่)` });
      setSelectedIds(new Set());
      fetchAll();
    } catch (err: any) {
      toast({ title: 'นำออกจากหมวดหมู่ไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    setBulkProcessing(true);
    try {
      const ids = Array.from(selectedIds);

      // Check which products have existing purchase_items so we don't break bill history
      const { data: usedRows, error: checkErr } = await supabase
        .from('purchase_items')
        .select('product_id')
        .in('product_id', ids);
      if (checkErr) throw checkErr;

      const usedSet = new Set<string>((usedRows || []).map((r: any) => r.product_id));
      const toSoftDeactivate = ids.filter((id) => usedSet.has(id));
      const toHardDelete = ids.filter((id) => !usedSet.has(id));

      if (toHardDelete.length > 0) {
        const { error: delErr } = await supabase
          .from('product_catalog' as any)
          .delete()
          .in('id', toHardDelete);
        if (delErr) throw delErr;
      }

      if (toSoftDeactivate.length > 0) {
        const { error: deactErr } = await supabase
          .from('product_catalog' as any)
          .update({ is_active: false, is_purchasable: false })
          .in('id', toSoftDeactivate);
        if (deactErr) throw deactErr;
      }

      const parts: string[] = [];
      if (toHardDelete.length > 0) parts.push(`ลบถาวร ${toHardDelete.length} รายการ`);
      if (toSoftDeactivate.length > 0) parts.push(`ปิดใช้งาน (เคยมีบิลแล้ว) ${toSoftDeactivate.length} รายการ`);

      toast({
        title: 'จัดการลบสินค้าที่เลือกสำเร็จ',
        description: parts.join(' • '),
      });
      setBulkDeleteConfirmOpen(false);
      setSelectedIds(new Set());
      fetchAll();
    } catch (err: any) {
      toast({ title: 'ลบสินค้าที่เลือกไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setBulkProcessing(false);
    }
  };

  // ── open dialogs ──
  function openAdd() {
    setEditTarget(null);
    setForm({
      ...blankForm,
      category_id: filterCategory !== 'all' && filterCategory !== 'uncategorized' ? filterCategory : (categories[0]?.id ?? ''),
    });
    setDialogOpen(true);
  }

  function openEdit(product: ProductCatalogRow) {
    setEditTarget(product);
    setForm({
      display_name: product.display_name,
      role_id: product.role_id ?? '',
      category_id: product.category_id ?? '',
      current_price: product.current_price != null ? String(product.current_price) : '',
      is_purchasable: product.is_purchasable,
      is_active: product.is_active,
    });
    setDialogOpen(true);
  }

  function openDuplicate(product: ProductCatalogRow) {
    setEditTarget(null);
    setForm({
      display_name: `${product.display_name} (สำเนา)`,
      role_id: product.role_id ?? '',
      category_id: product.category_id ?? '',
      current_price: product.current_price != null ? String(product.current_price) : '',
      is_purchasable: product.is_purchasable,
      is_active: product.is_active,
    });
    setDialogOpen(true);
  }

  // ── save (insert / update) ──
  async function handleSave() {
    if (!form.display_name.trim()) {
      toast({ title: 'กรุณากรอกชื่อสินค้า', variant: 'destructive' });
      return;
    }

    const priceNum = form.current_price.trim() === '' ? null : Number(form.current_price);
    if (form.current_price.trim() !== '' && (isNaN(priceNum!) || priceNum! < 0)) {
      toast({ title: 'ราคาต้องเป็นตัวเลขที่ไม่ติดลบ', variant: 'destructive' });
      return;
    }

    const selectedCat = form.category_id ? categoryById.get(form.category_id) : null;

    setSaving(true);
    try {
      const payload = {
        display_name: form.display_name.trim(),
        role_id: form.role_id.trim() || null,
        category_id: selectedCat ? selectedCat.id : null,
        product_type: slugToLegacyProductType(selectedCat?.slug),
        current_price: priceNum,
        is_purchasable: form.is_purchasable,
        is_active: form.is_active,
      };

      if (editTarget) {
        const { error } = await supabase
          .from('product_catalog' as any)
          .update(payload)
          .eq('id', editTarget.id);
        if (error) throw error;
        toast({ title: 'อัปเดตสินค้าแล้ว' });
      } else {
        const { error } = await supabase
          .from('product_catalog' as any)
          .insert(payload);
        if (error) throw error;
        toast({ title: 'เพิ่มสินค้าแล้ว' });
      }

      setDialogOpen(false);
      fetchAll();
    } catch (err: any) {
      toast({ title: 'บันทึกไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  // ── delete single ──
  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { data: usedRows } = await supabase
        .from('purchase_items')
        .select('id')
        .eq('product_id', deleteTarget.id)
        .limit(1);

      if (usedRows && usedRows.length > 0) {
        const { error } = await supabase
          .from('product_catalog' as any)
          .update({ is_active: false, is_purchasable: false })
          .eq('id', deleteTarget.id);
        if (error) throw error;
        toast({
          title: 'ปิดใช้งานสินค้าแทนการลบถาวร',
          description: 'สินค้านี้เคยถูกบันทึกในประวัติบิลแล้ว จึงซ่อนไว้เพื่อป้องกันประวัติบิลเสียหาย',
        });
      } else {
        const { error } = await supabase
          .from('product_catalog' as any)
          .delete()
          .eq('id', deleteTarget.id);
        if (error) throw error;
        toast({ title: 'ลบสินค้าแล้ว' });
      }

      setDeleteTarget(null);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deleteTarget.id);
        return next;
      });
      fetchAll();
    } catch (err: any) {
      toast({ title: 'ลบไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  }

  // ── quick toggle is_active ──
  async function toggleActive(product: ProductCatalogRow) {
    const { error } = await supabase
      .from('product_catalog' as any)
      .update({ is_active: !product.is_active })
      .eq('id', product.id);
    if (error) {
      toast({ title: 'อัปเดตสถานะไม่สำเร็จ', description: error.message, variant: 'destructive' });
    } else {
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, is_active: !product.is_active } : p)),
      );
    }
  }

  // ── sync from Discord ──
  async function handleSync() {
    setSyncing(true);
    setSyncResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('ไม่พบ session กรุณา login ใหม่');

      const supabaseUrl = (supabase as any).supabaseUrl as string;
      const res = await fetch(`${supabaseUrl}/functions/v1/sync-product-catalog`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'fetch' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'เกิดข้อผิดพลาด');

      setDiscordRoles(json.roles || []);
      setSyncSearchQuery('');
      setSelectedRoleIds(new Set());
      setSyncDialogOpen(true);
    } catch (err: any) {
      toast({ title: 'ดึงข้อมูลไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setSyncing(false);
    }
  }

  async function handleConfirmSync() {
    setSyncing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('ไม่พบ session กรุณา login ใหม่');

      const supabaseUrl = (supabase as any).supabaseUrl as string;
      const res = await fetch(`${supabaseUrl}/functions/v1/sync-product-catalog`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'sync',
          selectedRoleIds: Array.from(selectedRoleIds),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'เกิดข้อผิดพลาด');

      const summary = json.summary ?? {};
      setSyncResult({
        inserted: summary.inserted ?? 0,
        deactivated: summary.deactivated ?? 0,
        renamed: summary.renamed ?? 0,
      });
      toast({
        title: 'ซิงค์สำเร็จ',
        description: `เพิ่ม ${summary.inserted} | ปิด ${summary.deactivated} | เปลี่ยนชื่อ ${summary.renamed}`,
      });
      setSyncDialogOpen(false);
      fetchAll();
    } catch (err: any) {
      toast({ title: 'ซิงค์ไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setSyncing(false);
    }
  }

  const filteredDiscordRoles = discordRoles.filter((r) =>
    r.name.toLowerCase().includes(syncSearchQuery.toLowerCase()) ||
    r.id.toLowerCase().includes(syncSearchQuery.toLowerCase()),
  );

  const hasActiveFilters =
    filterCategory !== 'all' ||
    filterActive !== 'active' ||
    searchQuery.trim() !== '' ||
    filterSetupNeeded;

  const resetFilters = () => {
    setFilterCategory('all');
    setFilterActive('active');
    setSearchQuery('');
    setFilterSetupNeeded(false);
    setCurrentPage(1);
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      <div className="space-y-6">
        <AdminPageSection
          icon={Package}
          title="คลังสินค้า"
          description="จัดการหมวดหมู่ ลำดับการแสดงผล และรายการสินค้าในคาเฟ่"
          badge={<AdminStatusBadge variant="neutral">{products.length} รายการ</AdminStatusBadge>}
          actions={
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-9 px-3.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] gap-2 text-sm font-medium"
                onClick={() => setCategoryDialogOpen(true)}
              >
                <FolderKanban className="w-4 h-4 text-[var(--admin-accent-amber)]" />
                จัดการประเภท ({categories.length})
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-9 px-3.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] gap-2 text-sm font-medium"
                onClick={handleSync}
                disabled={syncing}
              >
                {syncing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                ซิงค์จาก Discord
              </Button>
              <Button
                size="sm"
                className="h-9 px-3.5 rounded-[var(--admin-radius-control)] gap-2 text-sm font-medium"
                onClick={openAdd}
              >
                <Plus className="w-4 h-4" />
                เพิ่มสินค้า
              </Button>
            </>
          }
          contentClassName="space-y-4"
        >
          {/* Sync result banner */}
          {syncResult && (
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)]/60 px-4 py-3 text-sm flex flex-wrap gap-4">
              <span className="font-medium text-[var(--admin-status-success)]">
                เพิ่มใหม่ {syncResult.inserted}
              </span>
              <span className="font-medium text-[var(--admin-status-danger)]">
                ปิดใช้งาน {syncResult.deactivated}
              </span>
              <span className="font-medium text-[var(--admin-status-warning)]">
                เปลี่ยนชื่อ {syncResult.renamed}
              </span>
            </div>
          )}

          {/* Filters */}
          <AdminFilterBar
            title="ค้นหาและตัวกรองสินค้า"
            hasActiveFilters={hasActiveFilters}
            onReset={resetFilters}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
                <AdminSearch
                  value={searchQuery}
                  onChange={(v) => { setSearchQuery(v); setCurrentPage(1); }}
                  placeholder="ค้นหาตามชื่อสินค้า หรือ Discord Role ID..."
                  className="min-w-[220px]"
                />

                <Select
                  value={filterCategory}
                  onValueChange={(v) => { setFilterCategory(v); setCurrentPage(1); }}
                >
                  <SelectTrigger className="w-44 h-9 text-sm rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
                    <SelectValue placeholder="ประเภทสินค้า" />
                  </SelectTrigger>
                  <SelectContent className="rounded-[var(--admin-radius-card)]">
                    <SelectItem value="all">ทุกประเภท</SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                    <SelectItem value="uncategorized">ไม่มีหมวดหมู่</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={filterActive}
                  onValueChange={(v) => { setFilterActive(v as typeof filterActive); setCurrentPage(1); }}
                >
                  <SelectTrigger className="w-36 h-9 text-sm rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
                    <SelectValue placeholder="สถานะ" />
                  </SelectTrigger>
                  <SelectContent className="rounded-[var(--admin-radius-card)]">
                    <SelectItem value="all">ทุกสถานะ</SelectItem>
                    <SelectItem value="active">ใช้งาน</SelectItem>
                    <SelectItem value="inactive">ปิดใช้งาน</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2 sm:border-l sm:border-[var(--admin-border-subtle)] sm:pl-3">
                <Switch
                  id="filter-setup-needed"
                  checked={filterSetupNeeded}
                  onCheckedChange={(v) => { setFilterSetupNeeded(v); setCurrentPage(1); }}
                />
                <Label
                  htmlFor="filter-setup-needed"
                  className="text-xs sm:text-sm font-medium cursor-pointer select-none whitespace-nowrap text-[var(--admin-text-muted)] hover:text-[var(--admin-text-body)]"
                >
                  ต้องตั้งค่า (ไม่มีราคา/ไม่มีหมวดหมู่)
                </Label>
              </div>
            </div>
          </AdminFilterBar>

          {/* Bulk Action Bar */}
          {selectedIds.size > 0 && (
            <div className="rounded-[var(--admin-radius-card)] border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-semibold text-[var(--admin-text-heading)]">
                  เลือกอยู่ {selectedIds.size} รายการ
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setSelectedIds(new Set())}
                >
                  ล้างการเลือก
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Move into Category */}
                <div className="flex items-center gap-1.5">
                  <Select value={bulkMoveCategoryId} onValueChange={setBulkMoveCategoryId}>
                    <SelectTrigger className="w-44 h-8 text-xs bg-[var(--admin-surface-card)] border-[var(--admin-border-default)]">
                      <SelectValue placeholder="เลือกหมวดหมู่ปลายทาง..." />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs gap-1.5"
                    disabled={!bulkMoveCategoryId || bulkProcessing}
                    onClick={handleBulkMoveToCategory}
                  >
                    <FolderInput className="w-3.5 h-3.5" />
                    ใส่เข้าหมวดหมู่
                  </Button>
                </div>

                {/* Remove from Category */}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs gap-1.5 bg-[var(--admin-surface-card)]"
                  disabled={bulkProcessing}
                  onClick={handleBulkRemoveFromCategory}
                >
                  <FolderMinus className="w-3.5 h-3.5" />
                  นำออกจากหมวดหมู่
                </Button>

                {/* Bulk Delete */}
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="h-8 text-xs gap-1.5"
                  disabled={bulkProcessing}
                  onClick={() => setBulkDeleteConfirmOpen(true)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบที่เลือก ({selectedIds.size})
                </Button>
              </div>
            </div>
          )}

          {/* Table */}
          <AdminDataTable
            loading={loading}
            skeletonRows={6}
            isEmpty={filtered.length === 0}
            emptyState={
              products.length === 0 ? (
                <AdminEmptyState
                  icon={ShoppingBag}
                  title="ยังไม่มีสินค้า"
                  description="กด 'ซิงค์จาก Discord' เพื่อดึง role หรือเพิ่มสินค้าด้วยตนเอง"
                />
              ) : (
                <AdminEmptyState
                  icon={Search}
                  title="ไม่พบสินค้า"
                  description="ไม่พบสินค้าที่ตรงกับการค้นหาหรือตัวกรองของคุณ"
                />
              )
            }
            pagination={
              <AdminPagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                totalItems={filtered.length}
                itemLabel="รายการ"
              />
            }
          >
            <AdminTable>
              <AdminTableHeader>
                <AdminTableRow>
                  <AdminTableHead className="w-10">
                    <Checkbox
                      checked={allOnPageSelected}
                      onCheckedChange={toggleSelectPage}
                      aria-label="เลือกสินค้าทั้งหมดในหน้านี้"
                    />
                  </AdminTableHead>
                  <AdminTableHead>ชื่อสินค้า</AdminTableHead>
                  <AdminTableHead>ประเภท (หมวดหมู่)</AdminTableHead>
                  <AdminTableHead>ราคา (บาท)</AdminTableHead>
                  <AdminTableHead>ขายได้</AdminTableHead>
                  <AdminTableHead>สถานะ</AdminTableHead>
                  <AdminTableHead className="text-right">จัดการ</AdminTableHead>
                </AdminTableRow>
              </AdminTableHeader>
              <AdminTableBody>
                {paginated.map((product) => {
                  const cat = product.category_id ? categoryById.get(product.category_id) : null;
                  const isChecked = selectedIds.has(product.id);

                  return (
                    <AdminTableRow
                      key={product.id}
                      clickable
                      className={cn(isChecked && 'bg-amber-500/10')}
                    >
                      <AdminTableCell>
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleSelectOne(product.id)}
                          aria-label={`เลือกสินค้า ${product.display_name}`}
                        />
                      </AdminTableCell>
                      <AdminTableCell>
                        <div>
                          <p className="font-medium text-sm text-[var(--admin-text-body)]">{product.display_name}</p>
                          {product.role_id && (
                            <p className="text-xs text-[var(--admin-text-muted)] font-mono mt-0.5">
                              {product.role_id}
                            </p>
                          )}
                        </div>
                      </AdminTableCell>
                      <AdminTableCell>
                        {cat ? (
                          <AdminStatusBadge variant={categoryBadgeVariant(cat)} size="sm">
                            {cat.name}
                          </AdminStatusBadge>
                        ) : (
                          <AdminStatusBadge variant="neutral" size="sm">
                            ไม่มีหมวดหมู่
                          </AdminStatusBadge>
                        )}
                      </AdminTableCell>
                      <AdminTableCell className="text-sm font-medium">
                        {product.current_price != null
                          ? product.current_price.toLocaleString('th-TH')
                          : <span className="text-[var(--admin-text-muted)]">-</span>}
                      </AdminTableCell>
                      <AdminTableCell>
                        {product.is_purchasable ? (
                          <AdminStatusBadge variant="success" icon={<CheckCircle className="w-3.5 h-3.5 shrink-0" />} size="sm">
                            ขายได้
                          </AdminStatusBadge>
                        ) : (
                          <AdminStatusBadge variant="neutral" icon={<XCircle className="w-3.5 h-3.5 shrink-0" />} size="sm">
                            ปิดขาย
                          </AdminStatusBadge>
                        )}
                      </AdminTableCell>
                      <AdminTableCell>
                        <button
                          type="button"
                          onClick={() => toggleActive(product)}
                          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-accent-amber)]/40 rounded-full cursor-pointer transition-transform duration-150 active:scale-95"
                          title="คลิกเพื่อสลับสถานะ"
                          aria-label={`สลับสถานะสินค้า ${product.display_name}`}
                        >
                          {product.is_active ? (
                            <AdminStatusBadge variant="success" icon={<CheckCircle className="w-3.5 h-3.5 shrink-0" />} size="sm" className="hover:opacity-85">
                              ใช้งาน
                            </AdminStatusBadge>
                          ) : (
                            <AdminStatusBadge variant="neutral" icon={<XCircle className="w-3.5 h-3.5 shrink-0" />} size="sm" className="hover:opacity-85">
                              ปิด
                            </AdminStatusBadge>
                          )}
                        </button>
                      </AdminTableCell>
                      <AdminTableCell className="text-right">
                        <div className="flex justify-end">
                          <DropdownMenu
                            options={[
                              {
                                label: 'แก้ไข',
                                onClick: () => openEdit(product),
                                Icon: <Pencil className="h-3.5 w-3.5" />,
                              },
                              {
                                label: 'ทำซ้ำ (Duplicate)',
                                onClick: () => openDuplicate(product),
                                Icon: <Copy className="h-3.5 w-3.5" />,
                              },
                              {
                                label: 'ลบสินค้า',
                                onClick: () => setDeleteTarget(product),
                                Icon: <Trash2 className="h-3.5 w-3.5" />,
                                variant: 'destructive',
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
        </AdminPageSection>
      </div>

      {/* ── Category Manager Dialog ── */}
      <CategoryManagerDialog
        open={categoryDialogOpen}
        onOpenChange={setCategoryDialogOpen}
        categories={categories}
        productCountByCategory={productCountByCategory}
        onChanged={fetchAll}
      />

      {/* ── Add / Edit Product Dialog ── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[var(--admin-text-heading)]">
              {editTarget ? 'แก้ไขสินค้า' : 'เพิ่มสินค้าใหม่'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              {editTarget
                ? 'แก้ไขข้อมูลสินค้าในคลัง'
                : 'เพิ่มสินค้าหรือ role ใหม่เข้าสู่คลังสินค้า'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-1">
            {/* display_name */}
            <div className="space-y-1.5">
              <Label htmlFor="pc-display-name" className="text-xs font-semibold text-[var(--admin-text-body)]">
                ชื่อสินค้า *
              </Label>
              <Input
                id="pc-display-name"
                value={form.display_name}
                onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                placeholder="เช่น ยศ VIP, เช่าห้องเดือนละ..."
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-sm"
              />
            </div>

            {/* category_id */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--admin-text-body)]">ประเภทสินค้า (หมวดหมู่)</Label>
              <Select
                value={form.category_id || '__none__'}
                onValueChange={(v) => setForm({ ...form, category_id: v === '__none__' ? '' : v })}
              >
                <SelectTrigger className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-sm">
                  <SelectValue placeholder="เลือกประเภทสินค้า..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— ไม่มีหมวดหมู่ —</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.name} ({cat.selection_mode === 'single' ? 'เลือกได้ 1 รายการ' : 'เลือกได้หลายรายการ'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* role_id */}
            <div className="space-y-1.5">
              <Label htmlFor="pc-role-id" className="text-xs font-semibold text-[var(--admin-text-body)]">
                Discord Role ID (ถ้ามี)
              </Label>
              <Input
                id="pc-role-id"
                value={form.role_id}
                onChange={(e) => setForm({ ...form, role_id: e.target.value })}
                placeholder="เช่น 1234567890123456789"
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] font-mono text-sm"
              />
            </div>

            {form.role_id && (
              <div className="rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-subtle)]/60 p-2.5 text-xs text-[var(--admin-text-muted)] flex items-center justify-between border border-[var(--admin-border-subtle)] mt-1">
                <span>สินค้านี้เชื่อมโยงกับ Discord Role ID แล้ว</span>
                <AdminStatusBadge variant="info" size="sm">เชื่อมโยงแล้ว</AdminStatusBadge>
              </div>
            )}

            {/* price */}
            <div className="space-y-1.5">
              <Label htmlFor="pc-price" className="text-xs font-semibold text-[var(--admin-text-body)]">
                ราคา (บาท)
              </Label>
              <Input
                id="pc-price"
                type="number"
                min="0"
                step="1"
                value={form.current_price}
                onChange={(e) => setForm({ ...form, current_price: e.target.value })}
                placeholder="ว่างไว้ถ้ายังไม่ตั้งราคา"
                className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-sm"
              />
            </div>

            {/* toggles */}
            <div className="space-y-3 pt-2 border-t border-[var(--admin-border-subtle)]">
              <div className="flex items-center justify-between">
                <Label className="text-sm text-[var(--admin-text-body)]">ขายได้ (is_purchasable)</Label>
                <Switch
                  checked={form.is_purchasable}
                  onCheckedChange={(v) => setForm({ ...form, is_purchasable: v })}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-sm text-[var(--admin-text-body)]">ใช้งาน (is_active)</Label>
                <Switch
                  checked={form.is_active}
                  onCheckedChange={(v) => setForm({ ...form, is_active: v })}
                />
              </div>
            </div>
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
              className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]"
            >
              ยกเลิก
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="h-9 rounded-[var(--admin-radius-control)] gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editTarget ? 'บันทึก' : 'เพิ่ม'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Single Delete Confirm Dialog ── */}
      <AdminConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title="ยืนยันการลบสินค้า"
        description={
          <>
            ลบสินค้า <span className="font-semibold text-[var(--admin-text-body)]">{deleteTarget?.display_name}</span> ออกจากคลัง?
            (หากสินค้านี้อยู่ในประวัติบิลเดิมแล้ว ระบบจะปิดการใช้งานแทนการลบถาวร)
          </>
        }
        confirmLabel="ลบสินค้า"
        onConfirm={handleDelete}
        loading={deleting}
        variant="destructive"
      />

      {/* ── Bulk Delete Confirm Dialog ── */}
      <AdminConfirmDialog
        open={bulkDeleteConfirmOpen}
        onOpenChange={setBulkDeleteConfirmOpen}
        title={`ยืนยันการลบสินค้าที่เลือก (${selectedIds.size} รายการ)`}
        description="สินค้าที่ไม่เคยมีบิลสั่งซื้อจะถูกลบถาวร ส่วนสินค้าที่เคยถูกซื้อในประวัติบิลแล้วจะถูกปิดการใช้งานแทนเพื่อป้องกันข้อมูลบิลเสียหาย"
        confirmLabel={`ลบ ${selectedIds.size} รายการ`}
        onConfirm={handleBulkDelete}
        loading={bulkProcessing}
        variant="destructive"
      />

      {/* ── Sync Discord Dialog ── */}
      <Dialog open={syncDialogOpen} onOpenChange={setSyncDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] flex flex-col rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[var(--admin-text-heading)]">
              ซิงค์ Role จาก Discord
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              เลือก Role ที่ต้องการเพิ่มเข้าคลังสินค้า (Role ที่มีอยู่ในระบบแล้วจะไม่สามารถเลือกได้)
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 flex-1 overflow-hidden py-2">
            <AdminSearch
              value={syncSearchQuery}
              onChange={setSyncSearchQuery}
              placeholder="ค้นหา Role..."
              className="flex-none"
            />

            <div className="flex items-center justify-between text-xs px-1">
              <span className="text-[var(--admin-text-muted)]">
                เลือกแล้ว: <strong className="text-[var(--admin-text-body)]">{selectedRoleIds.size}</strong> / {filteredDiscordRoles.filter((r) => !r.inDb).length}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs rounded-[var(--admin-radius-control)]"
                onClick={() => {
                  const newSet = new Set(selectedRoleIds);
                  const available = filteredDiscordRoles.filter((r) => !r.inDb);
                  if (available.every((r) => selectedRoleIds.has(r.id))) {
                    available.forEach((r) => newSet.delete(r.id));
                  } else {
                    available.forEach((r) => newSet.add(r.id));
                  }
                  setSelectedRoleIds(newSet);
                }}
              >
                เลือกทั้งหมดที่แสดง
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto min-h-[300px] border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)]">
              <div className="p-3 space-y-2">
                {filteredDiscordRoles.length === 0 ? (
                  <AdminEmptyState
                    icon={Search}
                    title="ไม่พบ Role ที่ตรงกับการค้นหา"
                    className="py-8"
                  />
                ) : (
                  filteredDiscordRoles.map((role) => (
                    <div
                      key={role.id}
                      className={`flex items-center space-x-3 p-2.5 rounded-[var(--admin-radius-control)] border transition-colors duration-150 ${
                        role.inDb
                          ? 'bg-[var(--admin-surface-subtle)]/50 border-transparent opacity-60'
                          : 'border-[var(--admin-border-subtle)] hover:bg-[var(--admin-surface-subtle)]/40 cursor-pointer'
                      }`}
                      onClick={() => {
                        if (role.inDb) return;
                        const newSet = new Set(selectedRoleIds);
                        if (newSet.has(role.id)) newSet.delete(role.id);
                        else newSet.add(role.id);
                        setSelectedRoleIds(newSet);
                      }}
                    >
                      <Checkbox
                        id={`role-${role.id}`}
                        checked={role.inDb || selectedRoleIds.has(role.id)}
                        disabled={role.inDb}
                        onCheckedChange={(checked) => {
                          if (role.inDb) return;
                          const newSet = new Set(selectedRoleIds);
                          if (checked) newSet.add(role.id);
                          else newSet.delete(role.id);
                          setSelectedRoleIds(newSet);
                        }}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <div className="flex-1 min-w-0">
                        <Label
                          htmlFor={`role-${role.id}`}
                          className={`text-sm font-medium text-[var(--admin-text-body)] ${role.inDb ? '' : 'cursor-pointer'} truncate block`}
                          onClick={(e) => e.preventDefault()}
                        >
                          {role.name}
                        </Label>
                        <p className="text-xs text-[var(--admin-text-muted)] font-mono truncate">
                          ID: {role.id}
                        </p>
                      </div>
                      {role.inDb && (
                        <AdminStatusBadge variant="neutral" size="sm">มีในระบบแล้ว</AdminStatusBadge>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="mt-2 gap-2">
            <Button
              variant="outline"
              onClick={() => setSyncDialogOpen(false)}
              disabled={syncing}
              className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]"
            >
              ยกเลิก
            </Button>
            <Button
              onClick={handleConfirmSync}
              disabled={syncing || selectedRoleIds.size === 0}
              className="h-9 rounded-[var(--admin-radius-control)] gap-2"
            >
              {syncing && <Loader2 className="w-4 h-4 animate-spin" />}
              ยืนยันการซิงค์ ({selectedRoleIds.size})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
