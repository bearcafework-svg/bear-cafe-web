import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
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
import { RichSelect, type RichSelectItem } from '@/components/ui/rich-select';
import {
  Package, RefreshCw, Plus, Pencil, Trash2, CheckCircle, XCircle, Loader2, ShoppingBag,
  Search, Copy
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

interface ProductCatalogRow {
  id: string;
  role_id: string | null;
  display_name: string;
  product_type: ProductType;
  current_price: number | null;
  is_purchasable: boolean;
  is_active: boolean;
  created_at: string;
}

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  class_role: 'ยศคลาส',
  decoration_role: 'ยศตกแต่ง',
  rental: 'เช่าห้อง',
  promo_package: 'แพ็กโปรโมท',
  other: 'อื่นๆ',
};

const PRODUCT_TYPE_BADGE_VARIANT: Record<ProductType, AdminStatusBadgeVariant> = {
  class_role: 'warning',
  decoration_role: 'info',
  rental: 'info',
  promo_package: 'success',
  other: 'neutral',
};

const ALL_PRODUCT_TYPES: ProductType[] = [
  'class_role',
  'decoration_role',
  'rental',
  'promo_package',
  'other',
];

const PRODUCT_TYPE_RICH_OPTIONS: RichSelectItem[] = [
  {
    id: 'pt-class-role',
    label: 'ยศคลาส',
    value: 'class_role',
    description: 'ยศประจำสายอาชีพและระดับสมาชิกในคาเฟ่',
    icon: '🛡️',
    badge: 'สายอาชีพ',
    badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
  },
  {
    id: 'pt-decoration-role',
    label: 'ยศตกแต่ง',
    value: 'decoration_role',
    description: 'ยศเสริมความสวยงาม สีสัน หรือสัญลักษณ์พิเศษบนโปรไฟล์',
    icon: '✨',
    badge: 'ความสวยงาม',
    badgeColor: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25',
  },
  {
    id: 'pt-rental',
    label: 'เช่าห้อง / บ้าน',
    value: 'rental',
    description: 'สัญญาเช่าห้องแชทส่วนตัว บ้านพัก หรือพื้นที่เฉพาะกลุ่ม',
    icon: '🏠',
    badge: 'สัญญาเช่า',
    badgeColor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25',
  },
  {
    id: 'pt-promo-package',
    label: 'แพ็กเกจโปรโมท',
    value: 'promo_package',
    description: 'บริการลงโฆษณา แบนเนอร์ หรือประชาสัมพันธ์ในเซิร์ฟเวอร์',
    icon: '📢',
    badge: 'การตลาด',
    badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  },
  {
    id: 'pt-other',
    label: 'อื่นๆ',
    value: 'other',
    description: 'สินค้าหรือบริการพิเศษอื่นๆ ที่ไม่ได้จัดอยู่ในหมวดข้างต้น',
    icon: '📦',
    badge: 'ทั่วไป',
    badgeColor: 'bg-stone-500/10 text-stone-600 dark:text-stone-400 border-stone-500/25',
  },
];

// ─── Blank form state ───────────────────────────────────────────────────────
const blankForm = {
  display_name: '',
  role_id: '',
  product_type: 'other' as ProductType,
  current_price: '',
  is_purchasable: true,
  is_active: true,
};

// ─── Component ──────────────────────────────────────────────────────────────
export function ProductCatalogManagement() {
  const { toast } = useToast();

  const [products, setProducts] = useState<ProductCatalogRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterType, setFilterType] = useState<'all' | ProductType>('all');
  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'inactive'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSetupNeeded, setFilterSetupNeeded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 15;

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
  
  // Sync Dialog
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [discordRoles, setDiscordRoles] = useState<{id: string, name: string, inDb: boolean}[]>([]);
  const [syncSearchQuery, setSyncSearchQuery] = useState('');
  const [selectedRoleIds, setSelectedRoleIds] = useState<Set<string>>(new Set());

  // ── fetch ──
  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('product_catalog' as any)
        .select('*')
        .order('product_type', { ascending: true })
        .order('display_name', { ascending: true });
      if (error) throw error;
      setProducts((data as unknown as ProductCatalogRow[]) ?? []);
    } catch (err: any) {
      toast({ title: 'โหลดสินค้าไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  // ── filtered list ──
  const filtered = products.filter((p) => {
    const typeOk = filterType === 'all' || p.product_type === filterType;
    const activeOk =
      filterActive === 'all' ||
      (filterActive === 'active' && p.is_active) ||
      (filterActive === 'inactive' && !p.is_active);
    const searchOk = !searchQuery.trim() ||
      p.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.role_id ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const setupOk = !filterSetupNeeded || (p.current_price === null || p.product_type === 'other' || !p.is_purchasable);
    return typeOk && activeOk && searchOk && setupOk;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filtered.slice(start, start + ITEMS_PER_PAGE);
  }, [filtered, currentPage]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);


  // ── open dialogs ──
  function openAdd() {
    setEditTarget(null);
    setForm({ ...blankForm });
    setDialogOpen(true);
  }

  function openEdit(product: ProductCatalogRow) {
    setEditTarget(product);
    setForm({
      display_name: product.display_name,
      role_id: product.role_id ?? '',
      product_type: product.product_type,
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
      product_type: product.product_type,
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

    setSaving(true);
    try {
      const payload = {
        display_name: form.display_name.trim(),
        role_id: form.role_id.trim() || null,
        product_type: form.product_type,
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
      fetchProducts();
    } catch (err: any) {
      toast({ title: 'บันทึกไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  // ── delete ──
  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from('product_catalog' as any)
        .delete()
        .eq('id', deleteTarget.id);
      if (error) throw error;
      toast({ title: 'ลบสินค้าแล้ว' });
      setDeleteTarget(null);
      fetchProducts();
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
        prev.map((p) => p.id === product.id ? { ...p, is_active: !product.is_active } : p)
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
      fetchProducts();
    } catch (err: any) {
      toast({ title: 'ซิงค์ไม่สำเร็จ', description: err.message, variant: 'destructive' });
    } finally {
      setSyncing(false);
    }
  }

  const filteredDiscordRoles = discordRoles.filter(r => 
    r.name.toLowerCase().includes(syncSearchQuery.toLowerCase()) || 
    r.id.toLowerCase().includes(syncSearchQuery.toLowerCase())
  );

  const hasActiveFilters =
    filterType !== 'all' ||
    filterActive !== 'active' ||
    searchQuery.trim() !== '' ||
    filterSetupNeeded;

  const resetFilters = () => {
    setFilterType('all');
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
          description="จัดการแพ็กเกจ ยศตกแต่ง และรายการสินค้าในคาเฟ่"
          badge={<AdminStatusBadge variant="neutral">{products.length} รายการ</AdminStatusBadge>}
          actions={
            <>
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
                  value={filterType}
                  onValueChange={(v) => { setFilterType(v as typeof filterType); setCurrentPage(1); }}
                >
                  <SelectTrigger className="w-40 h-9 text-sm rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
                    <SelectValue placeholder="ประเภทสินค้า" />
                  </SelectTrigger>
                  <SelectContent className="rounded-[var(--admin-radius-card)]">
                    <SelectItem value="all">ทุกประเภท</SelectItem>
                    {ALL_PRODUCT_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>{PRODUCT_TYPE_LABELS[t]}</SelectItem>
                    ))}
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
                  ต้องตั้งค่า (ไม่มีราคา/อื่นๆ)
                </Label>
              </div>
            </div>
          </AdminFilterBar>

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
                  <AdminTableHead>ชื่อสินค้า</AdminTableHead>
                  <AdminTableHead>ประเภท</AdminTableHead>
                  <AdminTableHead>ราคา (บาท)</AdminTableHead>
                  <AdminTableHead>ขายได้</AdminTableHead>
                  <AdminTableHead>สถานะ</AdminTableHead>
                  <AdminTableHead className="text-right">จัดการ</AdminTableHead>
                </AdminTableRow>
              </AdminTableHeader>
              <AdminTableBody>
                {paginated.map((product) => (
                  <AdminTableRow key={product.id} clickable>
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
                      <AdminStatusBadge variant={PRODUCT_TYPE_BADGE_VARIANT[product.product_type]} size="sm">
                        {PRODUCT_TYPE_LABELS[product.product_type]}
                      </AdminStatusBadge>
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
                              label: "แก้ไข",
                              onClick: () => openEdit(product),
                              Icon: <Pencil className="h-3.5 w-3.5" />,
                            },
                            {
                              label: "ทำซ้ำ (Duplicate)",
                              onClick: () => openDuplicate(product),
                              Icon: <Copy className="h-3.5 w-3.5" />,
                            },
                            {
                              label: "ลบสินค้า",
                              onClick: () => setDeleteTarget(product),
                              Icon: <Trash2 className="h-3.5 w-3.5" />,
                              variant: "destructive",
                            },
                          ]}
                        />
                      </div>
                    </AdminTableCell>
                  </AdminTableRow>
                ))}
              </AdminTableBody>
            </AdminTable>
          </AdminDataTable>
        </AdminPageSection>
      </div>

      {/* ── Add / Edit Dialog ── */}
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

            {/* product_type */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--admin-text-body)]">ประเภทสินค้า</Label>
              <RichSelect
                data={PRODUCT_TYPE_RICH_OPTIONS}
                value={form.product_type}
                onValueChange={(v) => setForm({ ...form, product_type: v as ProductType })}
                placeholder="เลือกประเภทสินค้า..."
                triggerClassName="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-sm"
              />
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

      {/* ── Delete Confirm Dialog ── */}
      <AdminConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title="ยืนยันการลบสินค้า"
        description={
          <>
            ลบสินค้า <span className="font-semibold text-[var(--admin-text-body)]">{deleteTarget?.display_name}</span> ออกจากคลัง?
            การลบจะล้มเหลวถ้ามีบิลที่อ้างอิงสินค้านี้อยู่
          </>
        }
        confirmLabel="ลบสินค้า"
        onConfirm={handleDelete}
        loading={deleting}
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
                เลือกแล้ว: <strong className="text-[var(--admin-text-body)]">{selectedRoleIds.size}</strong> / {filteredDiscordRoles.filter(r => !r.inDb).length}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs rounded-[var(--admin-radius-control)]"
                onClick={() => {
                  const newSet = new Set(selectedRoleIds);
                  const available = filteredDiscordRoles.filter(r => !r.inDb);
                  if (available.every(r => selectedRoleIds.has(r.id))) {
                    available.forEach(r => newSet.delete(r.id));
                  } else {
                    available.forEach(r => newSet.add(r.id));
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
                  filteredDiscordRoles.map(role => (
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
