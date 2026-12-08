import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { readRoleBanPayload } from '@/lib/role-ban';
import { Trash2, Plus, AlertTriangle, Loader2, Search, Pencil, ArrowRight, Shield } from 'lucide-react';
import { useBulkSelection } from '@/hooks/useBulkSelection';
import { BulkDeleteToolbar } from '@/components/admin/BulkDeleteToolbar';
import {
  AdminPageSection,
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
  AdminSkeletonTable,
  AdminEmptyState,
} from '@/components/admin/ui';

interface RoleToDelete {
  id: string;
  discord_role_id: string;
  role_name: string;
  reason: string | null;
  created_at: string;
  created_by: string | null;
}

interface DiscordRole {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  unicode_emoji: string | null;
}

export function RolesToDeleteManagement() {
  const [roles, setRoles] = useState<RoleToDelete[]>([]);
  const [discordRoles, setDiscordRoles] = useState<DiscordRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingDiscordRoles, setLoadingDiscordRoles] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleToDelete | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [deletingRole, setDeletingRole] = useState<RoleToDelete | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  // Add mode: multi-select
  const [selectedDiscordRoles, setSelectedDiscordRoles] = useState<Set<string>>(new Set());
  const [addSearchQuery, setAddSearchQuery] = useState('');
  const [formReason, setFormReason] = useState('');

  // Edit mode
  const [editFormData, setEditFormData] = useState({ role_name: '', reason: '' });

  const filteredRoles = roles.filter(
    (r) =>
      r.role_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.discord_role_id.includes(searchQuery)
  );

  const getRoleId = useCallback((role: RoleToDelete) => role.id, []);
  const {
    selectedCount, selectedItems, isSelected, isAllSelected, isSomeSelected,
    toggleItem, toggleAll, clearSelection,
  } = useBulkSelection({ items: filteredRoles, getItemId: getRoleId });

  useEffect(() => { fetchRoles(); }, []);

  async function fetchRoles() {
    try {
      const { data, error } = await supabase
        .from('roles_to_delete_on_transfer' as any)
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setRoles((data as any) || []);
    } catch (error) {
      console.error('Error fetching roles_to_delete_on_transfer:', error);
      toast({ title: 'เกิดข้อผิดพลาด', description: 'ไม่สามารถโหลดข้อมูลได้', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function fetchDiscordRoles() {
    setLoadingDiscordRoles(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast({ title: 'กรุณาเข้าสู่ระบบ', variant: 'destructive' });
        return;
      }
      const { data, error } = await supabase.functions.invoke('discord-roles', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (error) {
        const roleBanPayload = await readRoleBanPayload(error);
        if (roleBanPayload) { navigate('/banned-role', { replace: true }); return; }
        throw error;
      }
      if (data?.roles) setDiscordRoles(data.roles);
    } catch (error) {
      console.error('Error fetching Discord roles:', error);
      toast({ title: 'เกิดข้อผิดพลาด', description: 'ไม่สามารถดึง Roles จาก Discord ได้', variant: 'destructive' });
    } finally {
      setLoadingDiscordRoles(false);
    }
  }

  function openCreateDialog() {
    setEditingRole(null);
    setSelectedDiscordRoles(new Set());
    setAddSearchQuery('');
    setFormReason('');
    setDialogOpen(true);
    if (discordRoles.length === 0) fetchDiscordRoles();
  }

  function openEditDialog(role: RoleToDelete) {
    setEditingRole(role);
    setEditFormData({ role_name: role.role_name, reason: role.reason || '' });
    setDialogOpen(true);
  }

  function toggleDiscordRole(roleId: string) {
    setSelectedDiscordRoles((prev) => {
      const next = new Set(prev);
      if (next.has(roleId)) next.delete(roleId);
      else next.add(roleId);
      return next;
    });
  }

  async function handleSubmit() {
    if (editingRole) {
      if (!editFormData.role_name.trim()) {
        toast({ title: 'กรุณากรอกชื่อ Role', variant: 'destructive' });
        return;
      }
      setIsSaving(true);
      try {
        const { error } = await supabase
          .from('roles_to_delete_on_transfer' as any)
          .update({ role_name: editFormData.role_name.trim(), reason: editFormData.reason.trim() || null } as any)
          .eq('id', editingRole.id);
        if (error) throw error;
        toast({ title: 'แก้ไขสำเร็จ' });
        setDialogOpen(false);
        fetchRoles();
      } catch (error) {
        console.error('Error updating:', error);
        toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
      } finally {
        setIsSaving(false);
      }
      return;
    }

    // Add mode
    if (selectedDiscordRoles.size === 0) {
      toast({ title: 'กรุณาเลือกอย่างน้อย 1 Role', variant: 'destructive' });
      return;
    }

    setIsSaving(true);
    try {
      const insertData = Array.from(selectedDiscordRoles).map((roleId) => {
        const dr = discordRoles.find((r) => r.id === roleId);
        return {
          discord_role_id: roleId,
          role_name: dr?.name || roleId,
          reason: formReason.trim() || null,
        };
      });

      const { error } = await supabase
        .from('roles_to_delete_on_transfer' as any)
        .insert(insertData as any);

      if (error) {
        if (error.code === '23505') {
          toast({ title: 'บาง Role ถูกเพิ่มไปแล้ว', variant: 'destructive' });
          return;
        }
        throw error;
      }

      toast({ title: 'เพิ่มสำเร็จ', description: `เพิ่ม ${insertData.length} Role ในรายการยศที่ต้องลบแล้ว` });
      setDialogOpen(false);
      fetchRoles();
    } catch (error) {
      console.error('Error inserting:', error);
      toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!deletingRole) return;
    try {
      const { error } = await supabase
        .from('roles_to_delete_on_transfer' as any)
        .delete()
        .eq('id', deletingRole.id);
      if (error) throw error;
      toast({ title: 'ลบสำเร็จ', description: `ลบ "${deletingRole.role_name}" ออกจากรายการแล้ว` });
      setDeleteDialogOpen(false);
      setDeletingRole(null);
      fetchRoles();
    } catch (error) {
      console.error('Error deleting:', error);
      toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
    }
  }

  async function handleBulkDelete() {
    if (selectedCount === 0) return;
    setIsDeleting(true);
    try {
      const ids = selectedItems.map((i) => i.id);
      const { error } = await supabase
        .from('roles_to_delete_on_transfer' as any)
        .delete()
        .in('id', ids);
      if (error) throw error;
      setRoles(roles.filter((r) => !ids.includes(r.id)));
      clearSelection();
      setBulkDeleteDialogOpen(false);
      toast({ title: 'ลบสำเร็จ', description: `ลบ ${ids.length} รายการแล้ว` });
    } catch (error) {
      console.error('Error bulk deleting:', error);
      toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
    } finally {
      setIsDeleting(false);
    }
  }

  // Filter out already-added roles from the Discord dropdown
  const availableRoles = discordRoles.filter(
    (dr) => !roles.some((r) => r.discord_role_id === dr.id)
  );
  const filteredAvailableRoles = availableRoles.filter(
    (r) =>
      !addSearchQuery ||
      r.name.toLowerCase().includes(addSearchQuery.toLowerCase()) ||
      r.id.includes(addSearchQuery)
  );

  return (
    <>
      <AdminPageSection
        title="ยศที่ต้องลบเมื่อย้าย"
        description="ยศในรายการนี้จะถูกลบออกจากผู้ทำเรื่องย้าย (ต้นทาง) โดยอัตโนมัติ"
        icon={Trash2}
        actions={
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <AdminSearch
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="ค้นหา Role..."
              className="w-full sm:w-64"
            />
            <Button onClick={openCreateDialog} className="h-9 rounded-[var(--admin-radius-control)] gap-2 shrink-0">
              <Plus className="w-4 h-4" />
              เพิ่ม Role
            </Button>
          </div>
        }
      >
        <div className="mb-4 p-4 rounded-[var(--admin-radius-card)] bg-[var(--admin-status-warning-bg)] border border-[var(--admin-status-warning-border)] flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[var(--admin-status-warning-text)] shrink-0 mt-0.5" />
          <div className="text-sm flex-1">
            <p className="font-medium text-[var(--admin-status-warning-text)]">
              ยศในรายการนี้จะถูกลบออกจากผู้ทำเรื่องย้าย (ต้นทาง) โดยอัตโนมัติ
            </p>
            <p className="text-xs text-[var(--admin-text-muted)] mt-1">
              ยศเหล่านี้จะ<strong>ไม่ถูกย้าย</strong>ไปให้ผู้รับ (ปลายทาง) — ถูกลบออกจากต้นทางเท่านั้น
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-8 shrink-0 gap-1.5 text-xs rounded-[var(--admin-radius-control)] border-[var(--admin-status-warning-border)] text-[var(--admin-status-warning-text)] hover:bg-[var(--admin-status-warning-bg)]"
            onClick={() => navigate('/admin/role-transfer')}
          >
            ไปหน้าย้ายบทบาท
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        <BulkDeleteToolbar
          selectedCount={selectedCount}
          onDelete={() => setBulkDeleteDialogOpen(true)}
          onClear={clearSelection}
          isDeleting={isDeleting}
          itemLabel="Role"
        />

        {loading ? (
          <AdminSkeletonTable rows={5} cols={6} />
        ) : filteredRoles.length === 0 ? (
          <AdminEmptyState
            icon={Trash2}
            title={searchQuery ? 'ไม่พบ Role ที่ค้นหา' : 'ยังไม่มียศที่ต้องลบ'}
            description={searchQuery ? 'ลองเปลี่ยนคำค้นหา' : 'กด "เพิ่ม Role" เพื่อเพิ่มรายการแรก'}
          />
        ) : (
          <AdminDataTable>
            <AdminTable>
              <AdminTableHeader>
                <AdminTableRow>
                  <AdminTableHead className="w-12">
                    <Checkbox
                      checked={isAllSelected}
                      onCheckedChange={toggleAll}
                      aria-label="เลือกทั้งหมด"
                      className={isSomeSelected ? 'data-[state=checked]:bg-primary/50' : ''}
                      {...(isSomeSelected ? { 'data-state': 'checked' } : {})}
                    />
                  </AdminTableHead>
                  <AdminTableHead>ชื่อ Role</AdminTableHead>
                  <AdminTableHead>Discord Role ID</AdminTableHead>
                  <AdminTableHead>เหตุผล</AdminTableHead>
                  <AdminTableHead>วันที่เพิ่ม</AdminTableHead>
                  <AdminTableHead className="text-right">จัดการ</AdminTableHead>
                </AdminTableRow>
              </AdminTableHeader>
              <AdminTableBody>
                {filteredRoles.map((role) => (
                  <AdminTableRow key={role.id} selected={isSelected(role.id)}>
                    <AdminTableCell>
                      <Checkbox
                        checked={isSelected(role.id)}
                        onCheckedChange={() => toggleItem(role.id)}
                        aria-label={`เลือก ${role.role_name}`}
                      />
                    </AdminTableCell>
                    <AdminTableCell>
                      <AdminStatusBadge variant="danger" icon={<Trash2 className="w-3 h-3" />}>
                        {role.role_name}
                      </AdminStatusBadge>
                    </AdminTableCell>
                    <AdminTableCell className="font-mono text-xs text-[var(--admin-text-muted)]">
                      {role.discord_role_id}
                    </AdminTableCell>
                    <AdminTableCell className="max-w-xs truncate text-sm text-[var(--admin-text-primary)]">
                      {role.reason || '-'}
                    </AdminTableCell>
                    <AdminTableCell className="text-xs text-[var(--admin-text-muted)]">
                      {new Date(role.created_at).toLocaleDateString('th-TH', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </AdminTableCell>
                    <AdminTableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditDialog(role)}
                          className="h-8 w-8 p-0 rounded-[var(--admin-radius-control)]"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => { setDeletingRole(role); setDeleteDialogOpen(true); }}
                          className="h-8 w-8 p-0 rounded-[var(--admin-radius-control)] text-[var(--admin-status-danger-text)] hover:text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)]"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-primary)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--admin-text-primary)]">
              <Trash2 className="w-5 h-5 text-[var(--admin-status-danger-text)]" />
              {editingRole ? 'แก้ไขยศที่ต้องลบ' : 'เพิ่มยศที่ต้องลบเมื่อย้าย'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              {editingRole
                ? 'แก้ไขข้อมูลยศที่ต้องลบออกจากต้นทางเมื่อมีการย้ายบทบาท'
                : 'เลือก Role จาก Discord ที่ต้องการให้ถูกลบออกจากต้นทางเมื่อมีการย้ายบทบาท (เลือกได้หลาย Role)'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {editingRole ? (
              <>
                <div className="space-y-2">
                  <Label className="text-xs text-[var(--admin-text-secondary)]">ชื่อ Role</Label>
                  <Input
                    className="h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
                    value={editFormData.role_name}
                    onChange={(e) => setEditFormData({ ...editFormData, role_name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-[var(--admin-text-secondary)]">เหตุผล (ไม่บังคับ)</Label>
                  <Textarea
                    className="rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
                    placeholder="เหตุผลที่ต้องลบยศนี้..."
                    value={editFormData.reason}
                    onChange={(e) => setEditFormData({ ...editFormData, reason: e.target.value })}
                    rows={3}
                    maxLength={500}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs text-[var(--admin-text-secondary)]">เลือก Role จาก Discord</Label>
                    {selectedDiscordRoles.size > 0 && (
                      <AdminStatusBadge variant="info">{selectedDiscordRoles.size} เลือกแล้ว</AdminStatusBadge>
                    )}
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--admin-text-muted)]" />
                    <Input
                      placeholder="ค้นหา Role..."
                      value={addSearchQuery}
                      onChange={(e) => setAddSearchQuery(e.target.value)}
                      className="h-9 pl-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
                    />
                  </div>
                  <ScrollArea className="h-64 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)]">
                    {loadingDiscordRoles ? (
                      <div className="flex items-center justify-center py-8 text-xs text-[var(--admin-text-muted)]">
                        <Loader2 className="w-4 h-4 animate-spin mr-2" /> กำลังโหลด...
                      </div>
                    ) : filteredAvailableRoles.length === 0 ? (
                      <div className="py-8 text-center text-sm text-[var(--admin-text-muted)]">
                        {addSearchQuery ? 'ไม่พบ Role ที่ค้นหา' : 'ไม่มี Role ให้เลือก'}
                      </div>
                    ) : (
                      <div className="p-2 space-y-1">
                        {filteredAvailableRoles.map((role) => {
                          const checked = selectedDiscordRoles.has(role.id);
                          return (
                            <div
                              key={role.id}
                              onClick={() => toggleDiscordRole(role.id)}
                              className={`flex items-center gap-3 p-2.5 rounded-[var(--admin-radius-control)] cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-[var(--admin-accent-primary)]/10 border border-[var(--admin-accent-primary)]/40'
                                  : 'hover:bg-[var(--admin-surface-hover)] border border-transparent'
                              }`}
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={() => toggleDiscordRole(role.id)}
                                onClick={(e) => e.stopPropagation()}
                              />
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {role.icon ? (
                                  <img src={role.icon} alt="" className="w-4 h-4 rounded-sm object-cover shrink-0" />
                                ) : role.color ? (
                                  <div className="w-3 h-3 rounded-full shrink-0 border border-[var(--admin-border-default)]" style={{ backgroundColor: role.color }} />
                                ) : (
                                  <Shield className="w-3.5 h-3.5 text-[var(--admin-text-muted)] shrink-0" />
                                )}
                                <span
                                  className="text-sm font-medium truncate text-[var(--admin-text-primary)]"
                                  style={{ color: role.color || undefined }}
                                >
                                  {role.name}
                                </span>
                              </div>
                              <span className="text-xs text-[var(--admin-text-muted)] font-mono shrink-0">
                                {role.id}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </ScrollArea>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-[var(--admin-text-secondary)]">เหตุผล (ไม่บังคับ — ใช้กับทุก Role ที่เลือก)</Label>
                  <Textarea
                    className="rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
                    placeholder="เหตุผลที่ต้องลบยศเหล่านี้..."
                    value={formReason}
                    onChange={(e) => setFormReason(e.target.value)}
                    rows={3}
                    maxLength={500}
                  />
                </div>
              </>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)} className="h-9 rounded-[var(--admin-radius-control)]">
              ยกเลิก
            </Button>
            <Button
              variant="destructive"
              onClick={handleSubmit}
              disabled={isSaving || (!editingRole && selectedDiscordRoles.size === 0)}
              className="h-9 rounded-[var(--admin-radius-control)]"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              {editingRole
                ? 'บันทึก'
                : `เพิ่ม${selectedDiscordRoles.size > 0 ? ` ${selectedDiscordRoles.size} Role` : ''}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AdminConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="ยืนยันการลบ"
        description={`ต้องการลบ "${deletingRole?.role_name ?? ''}" ออกจากรายการยศที่ต้องลบหรือไม่?`}
        confirmLabel="ลบ"
        cancelLabel="ยกเลิก"
        variant="destructive"
        onConfirm={handleDelete}
      />

      {/* Bulk Delete Confirmation */}
      <AdminConfirmDialog
        open={bulkDeleteDialogOpen}
        onOpenChange={setBulkDeleteDialogOpen}
        title={`ยืนยันการลบ ${selectedCount} รายการ`}
        description="การดำเนินการนี้ไม่สามารถย้อนกลับได้"
        confirmLabel={`ลบ ${selectedCount} รายการ`}
        cancelLabel="ยกเลิก"
        variant="destructive"
        loading={isDeleting}
        onConfirm={handleBulkDelete}
      />
    </>
  );
}
