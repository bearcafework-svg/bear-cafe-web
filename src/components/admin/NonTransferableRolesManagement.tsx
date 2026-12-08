import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { useToast } from '@/hooks/use-toast';
import { readRoleBanPayload } from '@/lib/role-ban';
import { ShieldBan, Shield, Plus, Trash2, Search, AlertTriangle, Loader2, Pencil, Check, RefreshCw, CheckCircle2, ShieldCheck } from 'lucide-react';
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

interface NonTransferableRole {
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

export function NonTransferableRolesManagement() {
  const [roles, setRoles] = useState<NonTransferableRole[]>([]);
  const [discordRoles, setDiscordRoles] = useState<DiscordRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingDiscordRoles, setLoadingDiscordRoles] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<NonTransferableRole | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [deletingRole, setDeletingRole] = useState<NonTransferableRole | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  // Multi-select for adding
  const [selectedDiscordRoles, setSelectedDiscordRoles] = useState<Set<string>>(new Set());
  const [addSearchQuery, setAddSearchQuery] = useState('');
  const [formReason, setFormReason] = useState('');
  // Edit form
  const [editFormData, setEditFormData] = useState({ role_name: '', reason: '' });

  // Discord Server Role Verification State & Rate Limit Cooldown
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyCooldown, setVerifyCooldown] = useState(0);
  const [missingRoles, setMissingRoles] = useState<NonTransferableRole[]>([]);
  const [missingRolesDialogOpen, setMissingRolesDialogOpen] = useState(false);
  const [isCleaningMissing, setIsCleaningMissing] = useState(false);

  // Initialize and tick cooldown timer
  useEffect(() => {
    const savedExpiry = localStorage.getItem('bear_cafe_verify_roles_cooldown');
    if (savedExpiry) {
      const remaining = Math.ceil((Number(savedExpiry) - Date.now()) / 1000);
      if (remaining > 0) setVerifyCooldown(remaining);
      else localStorage.removeItem('bear_cafe_verify_roles_cooldown');
    }
  }, []);

  useEffect(() => {
    if (verifyCooldown <= 0) return;
    const timer = setInterval(() => {
      setVerifyCooldown((prev) => {
        if (prev <= 1) {
          localStorage.removeItem('bear_cafe_verify_roles_cooldown');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [verifyCooldown]);

  const startCooldown = (seconds = 30) => {
    const expiry = Date.now() + seconds * 1000;
    localStorage.setItem('bear_cafe_verify_roles_cooldown', expiry.toString());
    setVerifyCooldown(seconds);
  };

  const filteredRoles = roles.filter(
    r => r.role_name.toLowerCase().includes(searchQuery.toLowerCase()) || r.discord_role_id.includes(searchQuery)
  );

  const getRoleId = useCallback((role: NonTransferableRole) => role.id, []);
  const { selectedCount, selectedItems, isSelected, isAllSelected, isSomeSelected, toggleItem, toggleAll, clearSelection } =
    useBulkSelection({ items: filteredRoles, getItemId: getRoleId });

  useEffect(() => { fetchRoles(); }, []);

  async function fetchRoles() {
    try {
      const { data, error } = await supabase
        .from('non_transferable_roles' as any)
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setRoles((data as any) || []);
    } catch (error) {
      console.error('Error fetching non-transferable roles:', error);
      toast({ title: 'เกิดข้อผิดพลาด', description: 'ไม่สามารถโหลดข้อมูลได้', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function fetchDiscordRoles() {
    setLoadingDiscordRoles(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { toast({ title: 'กรุณาเข้าสู่ระบบ', variant: 'destructive' }); return; }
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
      toast({
        title: 'เกิดข้อผิดพลาด',
        description: await getEdgeFunctionErrorMessage(error, 'ไม่สามารถดึง Roles จาก Discord ได้'),
        variant: 'destructive',
      });
    } finally {
      setLoadingDiscordRoles(false);
    }
  }

  // ── Verify Roles In Discord & Rate Limit Guard ────────────────────────────
  async function handleVerifyRolesInDiscord() {
    if (isVerifying || verifyCooldown > 0) return;
    if (roles.length === 0) {
      toast({
        title: 'ไม่มีข้อมูล Role ให้ตรวจสอบ',
        description: 'ยังไม่มี Role ใดถูกบันทึกในตารางบทบาทห้ามย้ายค่ะ',
      });
      return;
    }

    setIsVerifying(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast({ title: 'กรุณาเข้าสู่ระบบ', variant: 'destructive' });
        return;
      }

      // Single API request to get all guild roles from Discord (protects against per-role rate limit)
      const { data, error } = await supabase.functions.invoke('discord-roles', {
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: { refresh: true },
      });

      if (error) {
        const roleBanPayload = await readRoleBanPayload(error);
        if (roleBanPayload) { navigate('/banned-role', { replace: true }); return; }

        const msg = error.message || '';
        const status = (error as { context?: { status?: number } })?.context?.status;
        if (status === 429 || msg.includes('429') || msg.toLowerCase().includes('rate')) {
          toast({
            title: 'ติด Rate Limit ของ Discord',
            description: 'ระบบ Discord กำลังจำกัดอัตราการเรียก API กรุณารอสักครู่แล้วลองใหม่นะคะ',
            variant: 'destructive',
          });
          startCooldown(60);
          return;
        }
        throw error;
      }

      const allServerRoleIds: string[] = data?.all_role_ids || (data?.roles ? data.roles.map((r: any) => r.id) : []);
      const serverRoleIdSet = new Set<string>(allServerRoleIds);

      // Identify roles in non_transferable_roles that do NOT exist in the Discord server
      const missing = roles.filter((r) => !serverRoleIdSet.has(r.discord_role_id));

      startCooldown(30);

      if (missing.length === 0) {
        toast({
          title: '✅ ตรวจสอบเรียบร้อยแล้ว',
          description: `ตรวจสอบ ${roles.length} Role พบว่าทุก Role ยังคงอยู่ใน Discord Server ครบถ้วนค่ะ`,
          className: 'bg-emerald-600 text-white',
        });
      } else {
        setMissingRoles(missing);
        setMissingRolesDialogOpen(true);
      }
    } catch (error: unknown) {
      console.error('Error verifying roles in Discord:', error);
      toast({
        title: 'เกิดข้อผิดพลาดในการตรวจสอบ',
        description: await getEdgeFunctionErrorMessage(error, 'ไม่สามารถเชื่อมต่อกับ Discord API ได้'),
        variant: 'destructive',
      });
      startCooldown(15);
    } finally {
      setIsVerifying(false);
    }
  }

  // ── Delete Missing Roles In Batch ──────────────────────────────────────────
  async function handleCleanMissingRoles() {
    if (missingRoles.length === 0) return;
    setIsCleaningMissing(true);
    try {
      const missingIds = missingRoles.map((r) => r.id);
      const { error } = await supabase
        .from('non_transferable_roles' as any)
        .delete()
        .in('id', missingIds);

      if (error) throw error;

      setRoles((prev) => prev.filter((r) => !missingIds.includes(r.id)));
      setMissingRolesDialogOpen(false);
      setMissingRoles([]);

      toast({
        title: '✨ ลบ Role ที่ไม่มีในเซิร์ฟเวอร์สำเร็จ',
        description: `นำ Role ที่ถูกลบออกจาก Discord ออกจากตารางแล้ว ${missingIds.length} รายการค่ะ`,
        className: 'bg-emerald-600 text-white',
      });
    } catch (error: any) {
      console.error('Error cleaning missing roles:', error);
      toast({
        title: 'เกิดข้อผิดพลาดในการลบ',
        description: error.message || 'ไม่สามารถลบข้อมูลออกจากตารางได้',
        variant: 'destructive',
      });
    } finally {
      setIsCleaningMissing(false);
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

  function openEditDialog(role: NonTransferableRole) {
    setEditingRole(role);
    setEditFormData({ role_name: role.role_name, reason: role.reason || '' });
    setDialogOpen(true);
  }

  function toggleDiscordRole(roleId: string) {
    setSelectedDiscordRoles(prev => {
      const next = new Set(prev);
      if (next.has(roleId)) next.delete(roleId);
      else next.add(roleId);
      return next;
    });
  }

  async function handleSubmit() {
    if (editingRole) {
      // Edit mode
      setIsSaving(true);
      try {
        const { error } = await supabase.from('non_transferable_roles' as any)
          .update({ role_name: editFormData.role_name.trim(), reason: editFormData.reason.trim() || null } as any)
          .eq('id', editingRole.id);
        if (error) throw error;
        toast({ title: 'แก้ไขสำเร็จ' });
        setDialogOpen(false);
        fetchRoles();
      } catch (error) {
        console.error('Error saving:', error);
        toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
      } finally {
        setIsSaving(false);
      }
      return;
    }

    // Add mode - multi insert
    if (selectedDiscordRoles.size === 0) {
      toast({ title: 'กรุณาเลือกอย่างน้อย 1 Role', variant: 'destructive' });
      return;
    }

    setIsSaving(true);
    try {
      const insertData = Array.from(selectedDiscordRoles).map(roleId => {
        const dr = discordRoles.find(r => r.id === roleId);
        return {
          discord_role_id: roleId,
          role_name: dr?.name || roleId,
          reason: formReason.trim() || null,
        };
      });

      const { error } = await supabase.from('non_transferable_roles' as any).insert(insertData as any);
      if (error) {
        if (error.code === '23505') {
          toast({ title: 'บาง Role ถูกเพิ่มไปแล้ว', variant: 'destructive' });
          return;
        }
        throw error;
      }
      toast({ title: 'เพิ่มสำเร็จ', description: `เพิ่ม ${insertData.length} Role ในรายการห้ามย้ายแล้ว` });
      setDialogOpen(false);
      fetchRoles();
    } catch (error) {
      console.error('Error saving:', error);
      toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!deletingRole) return;
    try {
      const { error } = await supabase.from('non_transferable_roles' as any).delete().eq('id', deletingRole.id);
      if (error) throw error;
      toast({ title: 'ลบสำเร็จ' });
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
      const ids = selectedItems.map(i => i.id);
      const { error } = await supabase.from('non_transferable_roles' as any).delete().in('id', ids);
      if (error) throw error;
      setRoles(roles.filter(r => !ids.includes(r.id)));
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

  const availableRoles = discordRoles.filter(dr => !roles.some(r => r.discord_role_id === dr.id));
  const filteredAvailableRoles = availableRoles.filter(r =>
    !addSearchQuery || r.name.toLowerCase().includes(addSearchQuery.toLowerCase()) || r.id.includes(addSearchQuery)
  );

  return (
    <>
      <AdminPageSection
        title="บทบาทห้ามย้าย"
        description="ใช้สำหรับป้องกัน Role สำคัญไม่ให้ถูกย้ายในระบบย้ายบทบาท"
        icon={ShieldBan}
        actions={
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <AdminSearch value={searchQuery} onChange={setSearchQuery} placeholder="ค้นหา Role..." className="w-full sm:w-64" />
            <Button
              variant="outline"
              onClick={handleVerifyRolesInDiscord}
              disabled={isVerifying || verifyCooldown > 0 || roles.length === 0}
              className="h-9 rounded-[var(--admin-radius-control)] gap-2 border-[var(--admin-status-warning-border)] bg-[var(--admin-status-warning-bg)] hover:opacity-90 text-[var(--admin-status-warning-text)] font-medium transition-all"
              title={
                verifyCooldown > 0
                  ? `กรุณารออีก ${verifyCooldown} วินาทีก่อนตรวจสอบซ้ำ (ป้องกัน Rate Limit)`
                  : 'ยิง API ตรวจสอบว่า RoleID ทั้งหมดยังคงมีอยู่ใน Discord Server หรือไม่'
              }
            >
              {isVerifying ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className={`w-4 h-4 ${verifyCooldown > 0 ? 'opacity-50' : ''}`} />
              )}
              {isVerifying
                ? 'กำลังตรวจสอบ...'
                : verifyCooldown > 0
                ? `รอ ${verifyCooldown}s`
                : 'ตรวจสอบ Role ในเซิร์ฟเวอร์'}
            </Button>
            <Button onClick={openCreateDialog} className="h-9 rounded-[var(--admin-radius-control)] gap-2 shrink-0">
              <Plus className="w-4 h-4" />
              เพิ่ม Role
            </Button>
          </div>
        }
      >
        <div className="mb-4 p-4 rounded-[var(--admin-radius-card)] bg-[var(--admin-status-warning-bg)] border border-[var(--admin-status-warning-border)] flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[var(--admin-status-warning-text)] shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-medium text-[var(--admin-status-warning-text)]">Role ที่อยู่ในรายการนี้จะไม่สามารถถูกย้ายได้</p>
            <p className="text-xs text-[var(--admin-text-muted)] mt-1">ใช้สำหรับป้องกัน Role สำคัญไม่ให้ถูกย้ายในระบบ "ย้ายบทบาท"</p>
          </div>
        </div>

        <BulkDeleteToolbar selectedCount={selectedCount} onDelete={() => setBulkDeleteDialogOpen(true)} onClear={clearSelection} isDeleting={isDeleting} itemLabel="Role" />

        {loading ? (
          <AdminSkeletonTable rows={5} cols={6} />
        ) : filteredRoles.length === 0 ? (
          <AdminEmptyState
            icon={ShieldBan}
            title={searchQuery ? 'ไม่พบ Role ที่ค้นหา' : 'ยังไม่มี Role ที่ห้ามย้าย'}
            description={searchQuery ? 'ลองเปลี่ยนคำค้นหา' : 'กด "เพิ่ม Role" เพื่อเพิ่มรายการแรก'}
          />
        ) : (
          <AdminDataTable>
            <AdminTable>
              <AdminTableHeader>
                <AdminTableRow>
                  <AdminTableHead className="w-12">
                    <Checkbox checked={isAllSelected} onCheckedChange={toggleAll} aria-label="เลือกทั้งหมด"
                      className={isSomeSelected ? 'data-[state=checked]:bg-primary/50' : ''}
                      {...(isSomeSelected ? { 'data-state': 'checked' } : {})} />
                  </AdminTableHead>
                  <AdminTableHead>ชื่อ Role</AdminTableHead>
                  <AdminTableHead>Discord Role ID</AdminTableHead>
                  <AdminTableHead>เหตุผล</AdminTableHead>
                  <AdminTableHead>วันที่เพิ่ม</AdminTableHead>
                  <AdminTableHead className="text-right">จัดการ</AdminTableHead>
                </AdminTableRow>
              </AdminTableHeader>
              <AdminTableBody>
                {filteredRoles.map(role => (
                  <AdminTableRow key={role.id} selected={isSelected(role.id)}>
                    <AdminTableCell>
                      <Checkbox checked={isSelected(role.id)} onCheckedChange={() => toggleItem(role.id)} />
                    </AdminTableCell>
                    <AdminTableCell>
                      <AdminStatusBadge variant="warning" icon={<ShieldBan className="w-3 h-3" />}>
                        {role.role_name}
                      </AdminStatusBadge>
                    </AdminTableCell>
                    <AdminTableCell className="font-mono text-xs text-[var(--admin-text-muted)]">{role.discord_role_id}</AdminTableCell>
                    <AdminTableCell className="max-w-xs truncate text-sm text-[var(--admin-text-primary)]">{role.reason || '-'}</AdminTableCell>
                    <AdminTableCell className="text-xs text-[var(--admin-text-muted)]">
                      {new Date(role.created_at).toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' })}
                    </AdminTableCell>
                    <AdminTableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openEditDialog(role)} className="h-8 w-8 p-0 rounded-[var(--admin-radius-control)]">
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => { setDeletingRole(role); setDeleteDialogOpen(true); }}
                          className="h-8 w-8 p-0 rounded-[var(--admin-radius-control)] text-[var(--admin-status-danger-text)] hover:text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)]">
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

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-primary)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--admin-text-primary)]">
              <ShieldBan className="w-5 h-5 text-[var(--admin-accent-primary)]" />
              {editingRole ? 'แก้ไข Role ห้ามย้าย' : 'เพิ่ม Role ห้ามย้าย'}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              {editingRole
                ? 'แก้ไขข้อมูล Role ห้ามย้าย'
                : 'เลือก Role จาก Discord ที่ต้องการเพิ่มเข้ารายการห้ามย้าย (เลือกได้หลาย Role)'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {editingRole ? (
              /* Edit mode */
              <>
                <div className="space-y-2">
                  <Label className="text-xs text-[var(--admin-text-secondary)]">ชื่อ Role</Label>
                  <Input className="h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]" value={editFormData.role_name} onChange={e => setEditFormData({ ...editFormData, role_name: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-[var(--admin-text-secondary)]">เหตุผล (ไม่บังคับ)</Label>
                  <Textarea className="rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]" placeholder="เหตุผลที่ห้ามย้าย..." value={editFormData.reason}
                    onChange={e => setEditFormData({ ...editFormData, reason: e.target.value })} rows={3} maxLength={500} />
                </div>
              </>
            ) : (
              /* Add mode - multi select */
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
                    <Input placeholder="ค้นหา Role..." value={addSearchQuery}
                      onChange={e => setAddSearchQuery(e.target.value)} className="h-9 pl-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]" />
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
                        {filteredAvailableRoles.map(role => {
                          const checked = selectedDiscordRoles.has(role.id);
                          return (
                            <div
                              key={role.id}
                              onClick={() => toggleDiscordRole(role.id)}
                              className={`flex items-center gap-3 p-2.5 rounded-[var(--admin-radius-control)] cursor-pointer transition-colors ${
                                checked ? 'bg-[var(--admin-accent-primary)]/10 border border-[var(--admin-accent-primary)]/40' : 'hover:bg-[var(--admin-surface-hover)] border border-transparent'
                              }`}
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={() => toggleDiscordRole(role.id)}
                                onClick={e => e.stopPropagation()}
                              />
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                {role.icon ? (
                                  <img src={role.icon} alt="" className="w-4 h-4 rounded-sm object-cover shrink-0" />
                                ) : role.color ? (
                                  <div className="w-3 h-3 rounded-full shrink-0 border border-[var(--admin-border-default)]" style={{ backgroundColor: role.color }} />
                                ) : (
                                  <Shield className="w-3.5 h-3.5 text-[var(--admin-text-muted)] shrink-0" />
                                )}
                                <span className="text-sm font-medium truncate text-[var(--admin-text-primary)]" style={{ color: role.color || undefined }}>
                                  {role.name}
                                </span>
                              </div>
                              <span className="text-xs text-[var(--admin-text-muted)] font-mono shrink-0">{role.id}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </ScrollArea>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-[var(--admin-text-secondary)]">เหตุผล (ไม่บังคับ - ใช้กับทุก Role ที่เลือก)</Label>
                  <Textarea className="rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]" placeholder="เหตุผลที่ห้ามย้าย..." value={formReason}
                    onChange={e => setFormReason(e.target.value)} rows={3} maxLength={500} />
                </div>
              </>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)} className="h-9 rounded-[var(--admin-radius-control)]">ยกเลิก</Button>
            <Button onClick={handleSubmit} disabled={isSaving || (!editingRole && selectedDiscordRoles.size === 0)} className="h-9 rounded-[var(--admin-radius-control)]">
              {isSaving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              {editingRole ? 'บันทึก' : `เพิ่ม ${selectedDiscordRoles.size > 0 ? selectedDiscordRoles.size + ' Role' : ''}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AdminConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="ยืนยันการลบ"
        description={`ต้องการลบ "${deletingRole?.role_name ?? ''}" ออกจากรายการห้ามย้ายหรือไม่?`}
        confirmLabel="ลบ"
        cancelLabel="ยกเลิก"
        variant="destructive"
        onConfirm={handleDelete}
      />

      {/* Bulk Delete Dialog */}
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

      {/* Missing Roles from Discord Confirmation Dialog */}
      <Dialog open={missingRolesDialogOpen} onOpenChange={setMissingRolesDialogOpen}>
        <DialogContent className="sm:max-w-lg rounded-[var(--admin-radius-modal)] bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] text-[var(--admin-text-primary)] shadow-2xl p-6">
          <DialogHeader className="pb-3 border-b border-[var(--admin-border-default)]">
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--admin-status-danger-text)]">
              <AlertTriangle className="w-5 h-5 text-[var(--admin-status-danger-text)] shrink-0" />
              พบ Role ที่ไม่มีอยู่ใน Discord Server ({missingRoles.length} รายการ)
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              Role เหล่านี้ถูกลบออกจากเซิร์ฟเวอร์ Discord ไปแล้ว ต้องการลบออกจากตารางบทบาทห้ามย้ายโดยอัตโนมัติหรือไม่?
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3">
            <div className="text-xs text-[var(--admin-status-danger-text)] bg-[var(--admin-status-danger-bg)] border border-[var(--admin-status-danger-border)] rounded-[var(--admin-radius-card)] p-3 flex items-start gap-2.5">
              <ShieldBan className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                รายการด้านล่างไม่พบ ID ในเซิร์ฟเวอร์ Discord ปัจจุบัน การลบออกจะช่วยให้ตารางข้อมูลสะอาดและไม่ค้าง ID ที่ไม่มีอยู่จริงค่ะ
              </span>
            </div>

            <ScrollArea className="max-h-64 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] p-2">
              <div className="space-y-1.5">
                {missingRoles.map((role) => (
                  <div
                    key={role.id}
                    className="flex items-center justify-between p-2.5 rounded-[var(--admin-radius-control)] border border-[var(--admin-status-danger-border)] bg-[var(--admin-status-danger-bg)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <AdminStatusBadge variant="danger" icon={<ShieldBan className="w-3 h-3" />}>
                          {role.role_name}
                        </AdminStatusBadge>
                        <span className="font-mono text-xs text-[var(--admin-text-muted)]">{role.discord_role_id}</span>
                      </div>
                      {role.reason && (
                        <p className="text-xs text-[var(--admin-text-muted)] truncate mt-1">เหตุผล: {role.reason}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>

          <DialogFooter className="pt-3 border-t border-[var(--admin-border-default)] flex items-center justify-between gap-2">
            <Button
              variant="outline"
              onClick={() => setMissingRolesDialogOpen(false)}
              disabled={isCleaningMissing}
              className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] text-[var(--admin-text-secondary)]"
            >
              ยกเลิก / ละเว้นไว้ก่อน
            </Button>
            <Button
              variant="destructive"
              onClick={handleCleanMissingRoles}
              disabled={isCleaningMissing}
              className="h-9 rounded-[var(--admin-radius-control)] font-semibold gap-1.5"
            >
              {isCleaningMissing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              ลบออกจากตาราง ({missingRoles.length} รายการ)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
