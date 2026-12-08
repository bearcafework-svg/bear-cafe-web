import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-error";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { 
  Search, 
  Users, 
  Plus, 
  Minus, 
  Loader2, 
  CheckCircle, 
  AlertTriangle, 
  Cloud, 
  Zap, 
  XCircle, 
  Filter
} from "lucide-react";
import {
  AdminPageSection,
  AdminStatusBadge,
  AdminConfirmDialog,
} from "@/components/admin/ui";

interface DiscordMember {
  id: string;
  username: string;
  avatar: string | null;
  roles: string[];
}

interface GuildRole {
  id: string;
  name: string;
  color: string | null;
  managed: boolean;
}

interface BulkRoleJob {
  id: string;
  status: 'running' | 'completed' | 'cancelled' | 'failed';
  action_type: 'add' | 'remove';
  target_role_id: string;
  target_role_name: string | null;
  total_members: number;
  processed_count: number;
  success_count: number;
  skip_count: number;
  fail_count: number;
  errors?: Array<{ id: string; error: string }>;
  created_at: string;
  completed_at?: string | null;
}

export function BulkRoleManagement() {
  const { toast } = useToast();

  // Step 1: Search
  const [searchRoleId, setSearchRoleId] = useState("");
  const [searching, setSearching] = useState(false);
  const [members, setMembers] = useState<DiscordMember[]>([]);
  const [guildRoles, setGuildRoles] = useState<GuildRole[]>([]);
  const [searchRoleName, setSearchRoleName] = useState<string | null>(null);

  // Step 2 & 3: Configuration
  const [targetRoleId, setTargetRoleId] = useState("");
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [runInBackground, setRunInBackground] = useState(true);

  // Filter tab: 'all' | 'needs_action' | 'already_done'
  const [filterTab, setFilterTab] = useState<'all' | 'needs_action' | 'already_done'>('needs_action');

  // Selected members
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());

  // Execution state
  const [executing, setExecuting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [result, setResult] = useState<{ successCount: number; skipCount?: number; failCount: number; message: string } | null>(null);

  // Background Job tracking
  const [activeJob, setActiveJob] = useState<BulkRoleJob | null>(null);

  // Find target role name from cache
  const targetRoleName = useMemo(() => {
    return guildRoles.find(r => r.id === targetRoleId.trim())?.name || null;
  }, [guildRoles, targetRoleId]);

  // Map member ID to roles
  const memberRolesMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const m of members) {
      map[m.id] = m.roles;
    }
    return map;
  }, [members]);

  // Categorize members based on targetRoleId & mode
  const { needsActionMembers, alreadyDoneMembers } = useMemo(() => {
    const trimmedTarget = targetRoleId.trim();
    if (!trimmedTarget) {
      return { needsActionMembers: members, alreadyDoneMembers: [] };
    }

    const needs: DiscordMember[] = [];
    const done: DiscordMember[] = [];

    for (const m of members) {
      const hasTarget = m.roles.includes(trimmedTarget);
      if (mode === 'add') {
        if (hasTarget) done.push(m);
        else needs.push(m);
      } else {
        if (hasTarget) needs.push(m);
        else done.push(m);
      }
    }

    return { needsActionMembers: needs, alreadyDoneMembers: done };
  }, [members, targetRoleId, mode]);

  // Displayed members based on active tab
  const displayedMembers = useMemo(() => {
    if (!targetRoleId.trim() || filterTab === 'all') return members;
    if (filterTab === 'needs_action') return needsActionMembers;
    return alreadyDoneMembers;
  }, [members, needsActionMembers, alreadyDoneMembers, filterTab, targetRoleId]);

  // 1. Check for running background job on mount
  const checkActiveJob = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('bulk_role_jobs')
        .select('*')
        .eq('status', 'running')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data) {
        setActiveJob(data as BulkRoleJob);
      }
    } catch (e) {
      console.warn("Failed to check active bulk role job:", e);
    }
  }, []);

  useEffect(() => {
    checkActiveJob();
  }, [checkActiveJob]);

  // 2. Poll active job status
  useEffect(() => {
    if (!activeJob || activeJob.status !== 'running') return;

    const interval = setInterval(async () => {
      try {
        const res = await supabase.functions.invoke('bulk-role-manage', {
          body: { action: 'get_job', job_id: activeJob.id },
        });

        if (res.data?.job) {
          const updated: BulkRoleJob = res.data.job;
          setActiveJob(updated);

          if (updated.status === 'completed') {
            toast({
              title: "🎉 งานเบื้องหลังเสร็จสิ้นเรียบร้อยแล้ว!",
              description: `สำเร็จ ${updated.success_count} คน, ข้ามคนเดิม ${updated.skip_count} คน${updated.fail_count > 0 ? `, ล้มเหลว ${updated.fail_count} คน` : ''}`,
            });
          } else if (updated.status === 'cancelled') {
            toast({ title: "ยกเลิกงานเบื้องหลังแล้ว" });
          } else if (updated.status === 'failed') {
            toast({ title: "งานเบื้องหลังล้มเหลว", variant: "destructive" });
          }
        }
      } catch (err) {
        console.error("Polling job status error:", err);
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [activeJob?.id, activeJob?.status, toast]);

  // Search members with source role
  const handleSearch = async () => {
    if (!searchRoleId.trim()) {
      toast({ title: "กรุณากรอก Role ID", variant: "destructive" });
      return;
    }

    setSearching(true);
    setMembers([]);
    setSelectedMemberIds(new Set());
    setResult(null);
    setSearchRoleName(null);

    try {
      const res = await supabase.functions.invoke('bulk-role-manage', {
        body: { action: 'search', searchRoleId: searchRoleId.trim() },
      });

      if (res.error) throw res.error;

      const data = res.data;
      const fetchedMembers: DiscordMember[] = data.members || [];
      setMembers(fetchedMembers);
      setGuildRoles(data.guildRoles || []);

      const foundRole = (data.guildRoles || []).find((r: GuildRole) => r.id === searchRoleId.trim());
      setSearchRoleName(foundRole?.name || null);

      // Select all by default
      setSelectedMemberIds(new Set(fetchedMembers.map(m => m.id)));

      if (fetchedMembers.length === 0) {
        toast({ title: "ไม่พบสมาชิก", description: "ไม่มีสมาชิกที่มียศนี้", variant: "destructive" });
      } else {
        toast({ title: `พบสมาชิก ${fetchedMembers.length} คน` });
      }
    } catch (error: unknown) {
      toast({ title: "ค้นหาล้มเหลว", description: await getEdgeFunctionErrorMessage(error), variant: "destructive" });
    } finally {
      setSearching(false);
    }
  };

  // Member selection helpers
  const toggleMember = (id: string) => {
    setSelectedMemberIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedMemberIds(new Set(members.map(m => m.id)));
  };

  const selectOnlyNeedsAction = () => {
    setSelectedMemberIds(new Set(needsActionMembers.map(m => m.id)));
    toast({ title: `เลือกเฉพาะคนที่ต้องจัดการ (${needsActionMembers.length} คน)` });
  };

  const deselectAll = () => {
    setSelectedMemberIds(new Set());
  };

  const handleRequestExecute = () => {
    if (!targetRoleId.trim()) {
      toast({ title: "กรุณากรอก Role ID ที่ต้องการจัดการ", variant: "destructive" });
      return;
    }
    if (selectedMemberIds.size === 0) {
      toast({ title: "กรุณาเลือกสมาชิกอย่างน้อย 1 คน", variant: "destructive" });
      return;
    }
    setConfirmOpen(true);
  };

  // Execute or Start Job
  const handleExecute = async () => {
    if (!targetRoleId.trim()) {
      toast({ title: "กรุณากรอก Role ID ที่ต้องการจัดการ", variant: "destructive" });
      return;
    }
    if (selectedMemberIds.size === 0) {
      toast({ title: "กรุณาเลือกสมาชิกอย่างน้อย 1 คน", variant: "destructive" });
      return;
    }

    setConfirmOpen(false);
    setExecuting(true);
    setResult(null);

    const memberIds = Array.from(selectedMemberIds);

    try {
      if (runInBackground) {
        // Start Background Job
        const res = await supabase.functions.invoke('bulk-role-manage', {
          body: {
            action: 'start_job',
            targetRoleId: targetRoleId.trim(),
            targetRoleName,
            memberIds,
            memberRolesMap,
            mode,
            searchRoleId: searchRoleId.trim(),
          },
        });

        if (res.error) throw res.error;

        const jobId = res.data.job_id;
        setActiveJob({
          id: jobId,
          status: 'running',
          action_type: mode,
          target_role_id: targetRoleId.trim(),
          target_role_name: targetRoleName,
          total_members: memberIds.length,
          processed_count: 0,
          success_count: 0,
          skip_count: 0,
          fail_count: 0,
          created_at: new Date().toISOString(),
        });

        toast({
          title: "☁️ เริ่มต้นงานเบื้องหลังแล้ว!",
          description: "คุณสามารถปิดหน้าต่างหรือสลับแท็บได้ ระบบจะทำงานต่อเนื่องจนเสร็จสิ้น",
        });
      } else {
        // Immediate Execution
        const res = await supabase.functions.invoke('bulk-role-manage', {
          body: {
            action: 'execute',
            targetRoleId: targetRoleId.trim(),
            memberIds,
            mode,
            memberRolesMap,
          },
        });

        if (res.error) throw res.error;

        setResult(res.data);
        toast({ title: res.data.message });
      }
    } catch (error: unknown) {
      toast({ title: "ดำเนินการล้มเหลว", description: await getEdgeFunctionErrorMessage(error), variant: "destructive" });
    } finally {
      setExecuting(false);
    }
  };

  // Cancel background job
  const handleCancelJob = async () => {
    if (!activeJob) return;
    setCancelling(true);
    try {
      const res = await supabase.functions.invoke('bulk-role-manage', {
        body: { action: 'cancel_job', job_id: activeJob.id },
      });
      if (res.error) throw res.error;
      setActiveJob(prev => prev ? { ...prev, status: 'cancelled' } : null);
      toast({ title: "สั่งยกเลิกงานเบื้องหลังแล้ว" });
    } catch (e: unknown) {
      toast({ title: "ยกเลิกงานไม่สำเร็จ", description: await getEdgeFunctionErrorMessage(e), variant: "destructive" });
    } finally {
      setCancelling(false);
    }
  };

  // Calculate stats for selected members
  const selectedStats = useMemo(() => {
    const trimmedTarget = targetRoleId.trim();
    if (!trimmedTarget) {
      return { willAction: selectedMemberIds.size, willSkip: 0 };
    }

    let willAction = 0;
    let willSkip = 0;

    for (const id of selectedMemberIds) {
      const roles = memberRolesMap[id] || [];
      const hasTarget = roles.includes(trimmedTarget);
      if (mode === 'add') {
        if (hasTarget) willSkip++;
        else willAction++;
      } else {
        if (hasTarget) willAction++;
        else willSkip++;
      }
    }

    return { willAction, willSkip };
  }, [selectedMemberIds, memberRolesMap, targetRoleId, mode]);

  return (
    <div className="space-y-6">
      {/* Active Background Job Card */}
      {activeJob && (
        <div
          className={`rounded-[var(--admin-radius-section)] border p-5 sm:p-6 space-y-4 ${
            activeJob.status === 'running'
              ? 'border-[var(--admin-accent-primary)]/40 bg-[var(--admin-accent-primary)]/5 shadow-sm'
              : activeJob.status === 'completed'
              ? 'border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)]'
              : 'border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)]'
          }`}
        >
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {activeJob.status === 'running' ? (
                  <Loader2 className="w-5 h-5 text-[var(--admin-accent-primary)] animate-spin" />
                ) : activeJob.status === 'completed' ? (
                  <CheckCircle className="w-5 h-5 text-[var(--admin-status-success-text)]" />
                ) : (
                  <XCircle className="w-5 h-5 text-[var(--admin-text-muted)]" />
                )}
                <h3 className="text-base font-semibold text-[var(--admin-text-primary)]">
                  {activeJob.status === 'running' && '☁️ งานเบื้องหลังกำลังทำงาน'}
                  {activeJob.status === 'completed' && '✅ งานเบื้องหลังเสร็จสมบูรณ์'}
                  {activeJob.status === 'cancelled' && '🛑 งานเบื้องหลังถูกยกเลิกแล้ว'}
                  {activeJob.status === 'failed' && '❌ งานเบื้องหลังล้มเหลว'}
                  {activeJob.target_role_name && `: ${activeJob.action_type === 'add' ? 'เพิ่ม' : 'ถอด'}ยศ ${activeJob.target_role_name}`}
                </h3>
              </div>
              <p className="text-xs text-[var(--admin-text-muted)]">
                {activeJob.status === 'running' && 'ระบบกำลังส่งคำขอไปยัง Discord API ในเบื้องหลัง คุณสามารถปิดแท็บนี้ได้ตลอดเวลา'}
                {activeJob.status === 'completed' && `ดำเนินการครบถ้วนแล้ว เมื่อ ${new Date(activeJob.completed_at || activeJob.created_at).toLocaleTimeString('th-TH')}`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {activeJob.status === 'running' && (
                <Button 
                  variant="destructive" 
                  size="sm" 
                  onClick={handleCancelJob} 
                  disabled={cancelling}
                  className="h-8 gap-1.5 text-xs rounded-[var(--admin-radius-control)]"
                >
                  {cancelling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                  ยกเลิกงานนี้
                </Button>
              )}
              {activeJob.status !== 'running' && (
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => setActiveJob(null)}
                  className="h-8 text-xs rounded-[var(--admin-radius-control)]"
                >
                  ปิดการแจ้งเตือน
                </Button>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-[var(--admin-text-muted)]">
              <span>ความคืบหน้า</span>
              <span className="font-semibold text-[var(--admin-text-primary)]">
                {activeJob.total_members > 0 
                  ? Math.round((activeJob.processed_count / activeJob.total_members) * 100) 
                  : 0}% ({activeJob.processed_count}/{activeJob.total_members} คน)
              </span>
            </div>
            <Progress 
              value={activeJob.total_members > 0 ? (activeJob.processed_count / activeJob.total_members) * 100 : 0} 
              className="h-2.5 rounded-full"
            />
          </div>

          {/* Metrics Chips */}
          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
            <div className="p-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)]">
              <p className="text-xs text-[var(--admin-text-muted)]">สำเร็จ</p>
              <p className="text-sm font-semibold text-[var(--admin-status-success-text)]">{activeJob.success_count}</p>
            </div>
            <div className="p-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)]">
              <p className="text-xs text-[var(--admin-text-muted)]">ข้ามอัตโนมัติ</p>
              <p className="text-sm font-semibold text-[var(--admin-text-muted)]">{activeJob.skip_count}</p>
            </div>
            <div className="p-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)]">
              <p className="text-xs text-[var(--admin-text-muted)]">ล้มเหลว</p>
              <p className="text-sm font-semibold text-[var(--admin-status-danger-text)]">{activeJob.fail_count}</p>
            </div>
          </div>
        </div>
      )}

      {/* Step 1: Search by Role ID */}
      <AdminPageSection
        title="ขั้นตอนที่ 1: ค้นหาสมาชิกตามยศต้นทาง"
        description="กรอก Role ID เพื่อค้นหาสมาชิกทุกคนในเซิร์ฟเวอร์ที่มียศดังกล่าว"
        icon={Search}
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <div className="flex-1">
              <Label htmlFor="searchRoleId" className="text-xs text-[var(--admin-text-secondary)]">Role ID ที่ต้องการค้นหา</Label>
              <Input
                id="searchRoleId"
                placeholder="เช่น 123456789012345678"
                value={searchRoleId}
                onChange={(e) => setSearchRoleId(e.target.value)}
                className="mt-1.5 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
              />
            </div>
            <div className="flex items-end">
              <Button onClick={handleSearch} disabled={searching} className="h-9 gap-2 rounded-[var(--admin-radius-control)]">
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                ค้นหา
              </Button>
            </div>
          </div>

          {searchRoleName && (
            <div className="text-sm text-[var(--admin-text-muted)] flex items-center gap-2">
              ยศต้นทาง: <Badge variant="outline" className="font-medium">{searchRoleName}</Badge>
            </div>
          )}
        </div>
      </AdminPageSection>

      {/* Step 2: Member list & Smart Pre-filtering */}
      {members.length > 0 && (
        <AdminPageSection
          title={`ขั้นตอนที่ 2: คัดกรองและเลือกสมาชิก (${selectedMemberIds.size}/${members.length})`}
          description="ระบบคัดกรองคนที่มียศอยู่แล้วให้อัตโนมัติ เพื่อไม่ให้ยิง Discord API ซ้ำซ้อน"
          icon={Users}
          actions={
            <div className="flex items-center gap-1.5 flex-wrap">
              {targetRoleId.trim() && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={selectOnlyNeedsAction}
                  className="h-8 text-xs gap-1.5 border-[var(--admin-status-success-border)] text-[var(--admin-status-success-text)] hover:bg-[var(--admin-status-success-bg)] rounded-[var(--admin-radius-control)]"
                >
                  <Filter className="w-3.5 h-3.5" />
                  เลือกเฉพาะคนที่ต้องจัดการ ({needsActionMembers.length})
                </Button>
              )}
              <Button 
                variant="outline" 
                size="sm" 
                onClick={selectAll} 
                className="h-8 text-xs rounded-[var(--admin-radius-control)]"
              >
                เลือกทั้งหมด
              </Button>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={deselectAll} 
                className="h-8 text-xs rounded-[var(--admin-radius-control)]"
              >
                ยกเลิก
              </Button>
            </div>
          }
        >
          {/* Filter Tabs if Target Role is set */}
          {targetRoleId.trim() && (
            <div className="flex items-center gap-1.5 mb-3 pb-3 border-b border-[var(--admin-border-subtle)] flex-wrap">
              <Button
                variant={filterTab === 'needs_action' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFilterTab('needs_action')}
                className="h-8 text-xs rounded-[var(--admin-radius-control)]"
              >
                🟢 {mode === 'add' ? 'ยังไม่มียศนี้' : 'มียศนี้อยู่'} ({needsActionMembers.length})
              </Button>
              <Button
                variant={filterTab === 'already_done' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFilterTab('already_done')}
                className="h-8 text-xs rounded-[var(--admin-radius-control)]"
              >
                ⚪ {mode === 'add' ? 'มียศนี้แล้ว' : 'ไม่มียศนี้อยู่แล้ว'} ({alreadyDoneMembers.length})
              </Button>
              <Button
                variant={filterTab === 'all' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setFilterTab('all')}
                className="h-8 text-xs rounded-[var(--admin-radius-control)]"
              >
                ทั้งหมด ({members.length})
              </Button>
            </div>
          )}

          <ScrollArea className="h-[320px] rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] p-2 bg-[var(--admin-surface-subtle)]">
            <div className="space-y-1">
              {displayedMembers.map((m) => {
                const hasTargetRole = targetRoleId.trim() ? m.roles.includes(targetRoleId.trim()) : false;
                const isChecked = selectedMemberIds.has(m.id);

                return (
                  <label
                    key={m.id}
                    className={`flex items-center gap-3 p-2.5 rounded-[var(--admin-radius-control)] cursor-pointer transition-colors ${
                      isChecked ? 'bg-[var(--admin-accent-primary)]/10 hover:bg-[var(--admin-accent-primary)]/15' : 'hover:bg-[var(--admin-surface-hover)]'
                    }`}
                  >
                    <Checkbox
                      checked={isChecked}
                      onCheckedChange={() => toggleMember(m.id)}
                    />
                    {m.avatar ? (
                      <img src={m.avatar} alt="" className="w-8 h-8 rounded-full border border-[var(--admin-border-default)] shrink-0" />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[var(--admin-surface-card)] flex items-center justify-center text-xs font-bold shrink-0">
                        {m.username.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate leading-tight text-[var(--admin-text-primary)]">{m.username}</p>
                      <p className="text-xs text-[var(--admin-text-muted)] truncate">{m.id}</p>
                    </div>

                    {/* Status Badges */}
                    {targetRoleId.trim() && (
                      <div className="shrink-0">
                        {mode === 'add' ? (
                          hasTargetRole ? (
                            <AdminStatusBadge variant="neutral">มียศนี้แล้ว (ข้าม)</AdminStatusBadge>
                          ) : (
                            <AdminStatusBadge variant="success">ยังไม่มียศ</AdminStatusBadge>
                          )
                        ) : (
                          hasTargetRole ? (
                            <AdminStatusBadge variant="danger">มียศอยู่ (พร้อมถอด)</AdminStatusBadge>
                          ) : (
                            <AdminStatusBadge variant="neutral">ไม่มียศอยู่แล้ว</AdminStatusBadge>
                          )
                        )}
                      </div>
                    )}
                  </label>
                );
              })}

              {displayedMembers.length === 0 && (
                <div className="py-8 text-center text-sm text-[var(--admin-text-muted)]">
                  ไม่พบสมาชิกในหมวดหมู่นี้
                </div>
              )}
            </div>
          </ScrollArea>
        </AdminPageSection>
      )}

      {/* Step 3: Choose action & Background / Immediate Mode */}
      {members.length > 0 && (
        <AdminPageSection
          title="ขั้นตอนที่ 3: เลือกการดำเนินการและโหมดการประมวลผล"
          description="ระบุ Role ID ปลายทาง และเลือกได้ว่าจะให้ทำงานเบื้องหลังบนคลาวด์ หรือรันทันทีบนหน้าเว็บ"
          icon={mode === 'add' ? Plus : Minus}
        >
          <div className="space-y-5">
            {/* Action Type: Add or Remove */}
            <div className="space-y-1.5">
              <Label className="text-xs text-[var(--admin-text-secondary)]">รูปแบบการดำเนินการ</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={mode === 'add' ? 'default' : 'outline'}
                  onClick={() => setMode('add')}
                  className="h-9 gap-2 flex-1 rounded-[var(--admin-radius-control)]"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มยศ (Add Role)
                </Button>
                <Button
                  type="button"
                  variant={mode === 'remove' ? 'destructive' : 'outline'}
                  onClick={() => setMode('remove')}
                  className="h-9 gap-2 flex-1 rounded-[var(--admin-radius-control)]"
                >
                  <Minus className="w-4 h-4" />
                  ถอดยศ (Remove Role)
                </Button>
              </div>
            </div>

            {/* Target Role ID */}
            <div>
              <Label htmlFor="targetRoleId" className="text-xs text-[var(--admin-text-secondary)]">
                Role ID เป้าหมายที่ต้องการ{mode === 'add' ? 'เพิ่ม' : 'ถอด'}
              </Label>
              <Input
                id="targetRoleId"
                placeholder="เช่น 987654321098765432"
                value={targetRoleId}
                onChange={(e) => setTargetRoleId(e.target.value)}
                className="mt-1.5 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
              />
              {targetRoleName && (
                <div className="text-sm text-[var(--admin-text-muted)] mt-1.5 flex items-center gap-1.5">
                  ยศเป้าหมาย: <Badge variant="outline" className="font-medium">{targetRoleName}</Badge>
                </div>
              )}
            </div>

            {/* Execution Mode Selector */}
            <div className="space-y-2">
              <Label className="text-xs text-[var(--admin-text-secondary)]">วิธีการประมวลผล</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div 
                  onClick={() => setRunInBackground(true)}
                  className={`p-3.5 rounded-[var(--admin-radius-card)] border-2 cursor-pointer transition-all ${
                    runInBackground 
                      ? 'border-[var(--admin-accent-primary)] bg-[var(--admin-accent-primary)]/5 shadow-xs' 
                      : 'border-[var(--admin-border-default)] hover:border-[var(--admin-accent-primary)]/40'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Cloud className={`w-4 h-4 ${runInBackground ? 'text-[var(--admin-accent-primary)]' : 'text-[var(--admin-text-muted)]'}`} />
                    <span className="text-sm font-semibold text-[var(--admin-text-primary)]">รันในเบื้องหลัง (แนะนำ)</span>
                    <AdminStatusBadge variant="info" className="ml-auto">เสถียรสุด</AdminStatusBadge>
                  </div>
                  <p className="text-xs text-[var(--admin-text-muted)] mt-1 leading-relaxed">
                    ทำงานบนคลาวด์ สามารถปิดหน้าเว็บได้ ระบบจะดำเนินการต่อเนื่องจนเสร็จ 100% ไม่ติด Timeout
                  </p>
                </div>

                <div 
                  onClick={() => setRunInBackground(false)}
                  className={`p-3.5 rounded-[var(--admin-radius-card)] border-2 cursor-pointer transition-all ${
                    !runInBackground 
                      ? 'border-[var(--admin-accent-primary)] bg-[var(--admin-accent-primary)]/5 shadow-xs' 
                      : 'border-[var(--admin-border-default)] hover:border-[var(--admin-accent-primary)]/40'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Zap className={`w-4 h-4 ${!runInBackground ? 'text-[var(--admin-accent-primary)]' : 'text-[var(--admin-text-muted)]'}`} />
                    <span className="text-sm font-semibold text-[var(--admin-text-primary)]">รันหน้าเว็บทันที</span>
                  </div>
                  <p className="text-xs text-[var(--admin-text-muted)] mt-1 leading-relaxed">
                    เหมาะสำหรับสมาชิกจำนวนน้อย (1-30 คน) เห็นผลลัพธ์บนหน้าจอทันทีโดยไม่ต้องรอคิว
                  </p>
                </div>
              </div>
            </div>

            {/* Summary Box */}
            <div className="p-4 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] space-y-2">
              <p className="text-sm font-semibold flex items-center gap-2 text-[var(--admin-text-primary)]">
                📋 สรุปการดำเนินการ:
              </p>
              <div className="text-xs text-[var(--admin-text-muted)] space-y-1">
                <p>• สมาชิกที่เลือกทั้งหมด: <span className="font-semibold text-[var(--admin-text-primary)]">{selectedMemberIds.size} คน</span></p>
                {targetRoleId.trim() && (
                  <>
                    <p>• จะส่งคำขอไปยัง Discord: <span className="font-semibold text-[var(--admin-status-success-text)]">{selectedStats.willAction} คน</span></p>
                    <p>• ข้ามอัตโนมัติ (ไม่เสีย API): <span className="font-semibold text-[var(--admin-text-muted)]">{selectedStats.willSkip} คน</span></p>
                  </>
                )}
                <p>• โหมด: <span className="font-medium text-[var(--admin-text-primary)]">{runInBackground ? '☁️ รันเบื้องหลัง (Background Worker)' : '⚡ รันหน้าเว็บทันที'}</span></p>
              </div>
            </div>

            {/* Submit Button */}
            <Button
              onClick={handleRequestExecute}
              disabled={executing || selectedMemberIds.size === 0 || !targetRoleId.trim()}
              variant={mode === 'remove' ? 'destructive' : 'default'}
              className="gap-2 w-full sm:w-auto h-9 rounded-[var(--admin-radius-control)] px-6"
            >
              {executing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : runInBackground ? (
                <Cloud className="w-4 h-4" />
              ) : (
                <Zap className="w-4 h-4" />
              )}
              {executing 
                ? 'กำลังเริ่มต้น...' 
                : `${runInBackground ? 'เริ่มต้นงานเบื้องหลัง' : 'ดำเนินการทันที'} (${selectedMemberIds.size} คน)`}
            </Button>
          </div>
        </AdminPageSection>
      )}

      {/* Immediate Result Card */}
      {result && (
        <div
          className={`rounded-[var(--admin-radius-card)] border p-4 flex items-center gap-3 ${
            result.failCount > 0
              ? 'border-[var(--admin-status-danger-border)] bg-[var(--admin-status-danger-bg)]'
              : 'border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)]'
          }`}
        >
          {result.failCount > 0 ? (
            <AlertTriangle className="w-6 h-6 text-[var(--admin-status-danger-text)] shrink-0" />
          ) : (
            <CheckCircle className="w-6 h-6 text-[var(--admin-status-success-text)] shrink-0" />
          )}
          <div>
            <p className="font-medium text-sm text-[var(--admin-text-primary)]">{result.message}</p>
            {result.skipCount !== undefined && (
              <p className="text-xs text-[var(--admin-text-muted)] mt-0.5">
                สำเร็จ {result.successCount} คน, ข้าม {result.skipCount} คน{result.failCount > 0 ? `, ล้มเหลว ${result.failCount} คน` : ''}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Bulk Action Confirm Dialog */}
      <AdminConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={mode === 'add' ? 'ยืนยันการเพิ่มยศแบบกลุ่ม' : 'ยืนยันการถอดยศแบบกลุ่ม'}
        description={
          <div className="space-y-1.5">
            <p>
              คุณต้องการ<strong>{mode === 'add' ? 'เพิ่มยศ' : 'ถอดยศ'}</strong>{' '}
              <strong>{targetRoleName || targetRoleId.trim()}</strong> ให้สมาชิกที่เลือก{' '}
              <strong>{selectedMemberIds.size} คน</strong> (จะดำเนินการจริง {selectedStats.willAction} คน) ใช่หรือไม่?
            </p>
            <p className="text-xs text-[var(--admin-text-muted)]">
              โหมดการทำงาน: {runInBackground ? 'รันในเบื้องหลัง (Background Worker)' : 'รันหน้าเว็บทันที'}
            </p>
          </div>
        }
        confirmLabel={mode === 'add' ? 'ยืนยันเพิ่มยศ' : 'ยืนยันถอดยศ'}
        cancelLabel="ยกเลิก"
        variant={mode === 'remove' ? 'destructive' : 'warning'}
        loading={executing}
        onConfirm={handleExecute}
      />
    </div>
  );
}
