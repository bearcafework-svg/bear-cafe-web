import { useState, useEffect, useMemo, useCallback, useRef } from "react";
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
  Filter,
  ChevronDown,
  ChevronUp,
  UserPlus,
  UserMinus,
  Clock,
  RefreshCw,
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

interface BulkRoleJobError {
  id: string;
  error: string;
}

interface BulkRoleJob {
  id: string;
  status: "running" | "completed" | "cancelled" | "failed";
  action_type: "add" | "remove";
  target_role_id: string;
  target_role_name: string | null;
  total_members: number;
  processed_count: number;
  success_count: number;
  skip_count: number;
  fail_count: number;
  errors?: BulkRoleJobError[];
  member_ids?: string[];
  created_at: string;
  completed_at?: string | null;
  execution_mode?: "background" | "immediate";
}

const IMMEDIATE_CHUNK_SIZE = 10;

/** Clean Discord Role ID or <@&123456789> role mention */
function cleanRoleId(raw: string): string {
  const trimmed = raw.trim();
  const mentionMatch = trimmed.match(/^<@&(\d+)>$/);
  if (mentionMatch) return mentionMatch[1];
  return trimmed;
}

export function BulkRoleManagement() {
  const { toast } = useToast();
  const progressCardRef = useRef<HTMLDivElement | null>(null);

  // Step 1: Search
  const [searchRoleId, setSearchRoleId] = useState("");
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchedRoleId, setSearchedRoleId] = useState<string | null>(null);
  const [members, setMembers] = useState<DiscordMember[]>([]);
  const [guildRoles, setGuildRoles] = useState<GuildRole[]>([]);

  // Step 2: Action & Target Role Configuration
  const [targetRoleId, setTargetRoleId] = useState("");
  const [mode, setMode] = useState<"add" | "remove">("add");
  const [runInBackground, setRunInBackground] = useState(true);

  // Step 3: Member list filtering & selection
  const [filterTab, setFilterTab] = useState<"all" | "needs_action" | "already_done">("needs_action");
  const [memberQuery, setMemberQuery] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());

  // Execution & Unified Job Progress state
  const [executing, setExecuting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [isJobStalled, setIsJobStalled] = useState(false);
  const [activeJob, setActiveJob] = useState<BulkRoleJob | null>(null);
  const [errorsOpen, setErrorsOpen] = useState(false);

  // Refs for immediate cancellation, stall detection, & preventing duplicate local role sync
  const immediateCancelRef = useRef(false);
  const lastProgressRef = useRef<{ jobId: string; count: number; updatedAt: number } | null>(null);
  const syncedJobIdsRef = useRef<Set<string>>(new Set());
  const membersRef = useRef<DiscordMember[]>([]);

  useEffect(() => {
    membersRef.current = members;
  }, [members]);

  const cleanedSearchId = useMemo(() => cleanRoleId(searchRoleId), [searchRoleId]);
  const cleanedTargetId = useMemo(() => cleanRoleId(targetRoleId), [targetRoleId]);

  // Matched role metadata from guildRoles cache
  const searchedRoleMeta = useMemo(() => {
    if (!searchedRoleId) return null;
    return guildRoles.find((r) => r.id === searchedRoleId) || null;
  }, [guildRoles, searchedRoleId]);

  const targetRoleMeta = useMemo(() => {
    if (!cleanedTargetId) return null;
    return guildRoles.find((r) => r.id === cleanedTargetId) || null;
  }, [guildRoles, cleanedTargetId]);

  const targetRoleName = targetRoleMeta?.name || null;

  // Map member ID to roles & username
  const memberRolesMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const m of members) {
      map[m.id] = m.roles;
    }
    return map;
  }, [members]);

  const memberNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) {
      map[m.id] = m.username;
    }
    return map;
  }, [members]);

  // Categorize members based on cleanedTargetId & mode
  const { needsActionMembers, alreadyDoneMembers } = useMemo(() => {
    if (!cleanedTargetId) {
      return { needsActionMembers: members, alreadyDoneMembers: [] as DiscordMember[] };
    }

    const needs: DiscordMember[] = [];
    const done: DiscordMember[] = [];

    for (const m of members) {
      const hasTarget = m.roles.includes(cleanedTargetId);
      if (mode === "add") {
        if (hasTarget) done.push(m);
        else needs.push(m);
      } else {
        if (hasTarget) needs.push(m);
        else done.push(m);
      }
    }

    return { needsActionMembers: needs, alreadyDoneMembers: done };
  }, [members, cleanedTargetId, mode]);

  // Auto-select ONLY members who actually need action whenever targetRoleId or mode changes
  useEffect(() => {
    const currentMembers = membersRef.current;
    if (currentMembers.length === 0) return;

    if (!cleanedTargetId) {
      setSelectedMemberIds(new Set(currentMembers.map((m) => m.id)));
      return;
    }

    const autoSelected = currentMembers
      .filter((m) => {
        const hasTarget = m.roles.includes(cleanedTargetId);
        return mode === "add" ? !hasTarget : hasTarget;
      })
      .map((m) => m.id);

    setSelectedMemberIds(new Set(autoSelected));
    setFilterTab("needs_action");
  }, [cleanedTargetId, mode]);

  // Displayed members based on active tab + search text
  const displayedMembers = useMemo(() => {
    const baseList =
      !cleanedTargetId || filterTab === "all"
        ? members
        : filterTab === "needs_action"
        ? needsActionMembers
        : alreadyDoneMembers;

    const q = memberQuery.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(
      (m) => m.username.toLowerCase().includes(q) || m.id.includes(q),
    );
  }, [members, needsActionMembers, alreadyDoneMembers, filterTab, cleanedTargetId, memberQuery]);

  // Helper: Apply completed role changes back into local members list & refresh auto-selection
  const syncLocalMembersAfterRun = useCallback(
    (
      processedIds: string[],
      failedIdSet: Set<string>,
      roleId: string,
      actionType: "add" | "remove",
      reselectRemaining: boolean,
    ) => {
      if (!roleId || processedIds.length === 0) return;
      const processedSet = new Set(processedIds);

      setMembers((prev) => {
        const updatedList = prev.map((m) => {
          if (!processedSet.has(m.id) || failedIdSet.has(m.id)) return m;
          const hasRole = m.roles.includes(roleId);
          if (actionType === "add" && !hasRole) {
            return { ...m, roles: [...m.roles, roleId] };
          }
          if (actionType === "remove" && hasRole) {
            return { ...m, roles: m.roles.filter((r) => r !== roleId) };
          }
          return m;
        });

        if (reselectRemaining) {
          const remainingNeeds = updatedList
            .filter((m) => {
              const hasTarget = m.roles.includes(roleId);
              return actionType === "add" ? !hasTarget : hasTarget;
            })
            .map((m) => m.id);
          setSelectedMemberIds(new Set(remainingNeeds));
        }

        return updatedList;
      });
    },
    [],
  );

  // 1. Check for running background job on mount (only currently running jobs, per spec)
  const checkActiveJob = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("bulk_role_jobs")
        .select("*")
        .eq("status", "running")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data) {
        setActiveJob({ ...(data as unknown as BulkRoleJob), execution_mode: "background" });
      }
    } catch (e) {
      console.warn("Failed to check active bulk role job:", e);
    }
  }, []);

  useEffect(() => {
    checkActiveJob();
  }, [checkActiveJob]);

  // 2. Poll active BACKGROUND job status
  useEffect(() => {
    if (
      !activeJob ||
      activeJob.status !== "running" ||
      activeJob.execution_mode === "immediate"
    ) {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const res = await supabase.functions.invoke("bulk-role-manage", {
          body: { action: "get_job", job_id: activeJob.id },
        });

        if (res.data?.job) {
          const updated: BulkRoleJob = {
            ...res.data.job,
            execution_mode: "background",
          };
          setActiveJob(updated);

          // Track stall detection (if processed_count hasn't moved for >= 25s while still running)
          const now = Date.now();
          const prevTrack = lastProgressRef.current;
          if (
            !prevTrack ||
            prevTrack.jobId !== updated.id ||
            prevTrack.count !== updated.processed_count
          ) {
            lastProgressRef.current = {
              jobId: updated.id,
              count: updated.processed_count,
              updatedAt: now,
            };
            setIsJobStalled(false);
          } else if (updated.status === "running" && now - prevTrack.updatedAt >= 25000) {
            setIsJobStalled(true);
          }

          if (
            (updated.status === "completed" || updated.status === "cancelled") &&
            !syncedJobIdsRef.current.has(updated.id)
          ) {
            syncedJobIdsRef.current.add(updated.id);
            const allJobMemberIds = Array.isArray(updated.member_ids)
              ? updated.member_ids.slice(0, updated.processed_count)
              : [];
            const failedIds = new Set(
              (updated.errors || []).map((errItem) => errItem.id),
            );
            syncLocalMembersAfterRun(
              allJobMemberIds,
              failedIds,
              updated.target_role_id,
              updated.action_type,
              true,
            );
          }

          if (updated.status === "completed") {
            const actionWord = updated.action_type === "add" ? "เพิ่มยศ" : "ถอดยศ";
            toast({
              title: `${actionWord}เบื้องหลังเสร็จสิ้น!`,
              description: `${actionWord}สำเร็จ ${updated.success_count.toLocaleString()} คน • ข้าม ${updated.skip_count.toLocaleString()} คน${
                updated.fail_count > 0 ? ` • ล้มเหลว ${updated.fail_count.toLocaleString()} คน` : ""
              }`,
            });
          } else if (updated.status === "cancelled") {
            toast({ title: "ยกเลิกงานเบื้องหลังแล้ว" });
          } else if (updated.status === "failed") {
            toast({ title: "งานเบื้องหลังล้มเหลว", variant: "destructive" });
          }
        }
      } catch (err) {
        console.error("Polling job status error:", err);
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [activeJob?.id, activeJob?.status, activeJob?.execution_mode, syncLocalMembersAfterRun, toast]);

  // Search members with source role
  const handleSearch = async () => {
    if (!cleanedSearchId) {
      toast({ title: "กรุณากรอก Role ID ต้นทาง", variant: "destructive" });
      return;
    }

    setSearching(true);
    setHasSearched(false);
    setMembers([]);
    setSelectedMemberIds(new Set());
    setMemberQuery("");

    try {
      const res = await supabase.functions.invoke("bulk-role-manage", {
        body: { action: "search", searchRoleId: cleanedSearchId },
      });

      if (res.error) throw res.error;

      const data = res.data;
      const fetchedMembers: DiscordMember[] = data.members || [];
      const fetchedRoles: GuildRole[] = data.guildRoles || [];

      setMembers(fetchedMembers);
      setGuildRoles(fetchedRoles);
      setSearchedRoleId(cleanedSearchId);
      setHasSearched(true);

      // Auto-select needsAction if targetRoleId is already provided, else select all
      if (cleanedTargetId) {
        const autoIds = fetchedMembers
          .filter((m) => {
            const hasTarget = m.roles.includes(cleanedTargetId);
            return mode === "add" ? !hasTarget : hasTarget;
          })
          .map((m) => m.id);
        setSelectedMemberIds(new Set(autoIds));
        setFilterTab("needs_action");
      } else {
        setSelectedMemberIds(new Set(fetchedMembers.map((m) => m.id)));
      }

      if (fetchedMembers.length === 0) {
        toast({
          title: "พบสมาชิก 0 คน",
          description: "ไม่มีสมาชิกในเซิร์ฟเวอร์ที่มียศต้นทางนี้",
          variant: "destructive",
        });
      } else {
        toast({ title: `ค้นหาสำเร็จ: พบสมาชิก ${fetchedMembers.length.toLocaleString()} คน` });
      }
    } catch (error: unknown) {
      toast({
        title: "ค้นหาล้มเหลว",
        description: await getEdgeFunctionErrorMessage(error),
        variant: "destructive",
      });
    } finally {
      setSearching(false);
    }
  };

  // Member selection helpers
  const toggleMember = (id: string) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedMemberIds(new Set(members.map((m) => m.id)));
  };

  const selectOnlyNeedsAction = () => {
    setSelectedMemberIds(new Set(needsActionMembers.map((m) => m.id)));
    setFilterTab("needs_action");
    toast({
      title: `เลือกเฉพาะคนที่ต้อง${mode === "add" ? "เพิ่มยศ" : "ถอดยศ"} (${needsActionMembers.length.toLocaleString()} คน)`,
    });
  };

  const deselectAll = () => {
    setSelectedMemberIds(new Set());
  };

  // Calculate stats for currently selected members
  const selectedStats = useMemo(() => {
    if (!cleanedTargetId) {
      return { willAction: selectedMemberIds.size, willSkip: 0 };
    }

    let willAction = 0;
    let willSkip = 0;

    for (const id of selectedMemberIds) {
      const roles = memberRolesMap[id] || [];
      const hasTarget = roles.includes(cleanedTargetId);
      if (mode === "add") {
        if (hasTarget) willSkip++;
        else willAction++;
      } else {
        if (hasTarget) willAction++;
        else willSkip++;
      }
    }

    return { willAction, willSkip };
  }, [selectedMemberIds, memberRolesMap, cleanedTargetId, mode]);

  const handleRequestExecute = () => {
    if (!cleanedTargetId) {
      toast({ title: "กรุณากรอก Role ID เป้าหมายที่ต้องการจัดการ", variant: "destructive" });
      return;
    }
    if (selectedMemberIds.size === 0) {
      toast({ title: "กรุณาเลือกสมาชิกอย่างน้อย 1 คน", variant: "destructive" });
      return;
    }
    if (selectedStats.willAction === 0) {
      toast({
        title: `ไม่มีสมาชิกที่ต้อง${mode === "add" ? "เพิ่มยศ" : "ถอดยศ"}`,
        description: "สมาชิกที่เลือกอยู่ทั้งหมดมีสถานะยศตรงตามเป้าหมายแล้ว",
        variant: "destructive",
      });
      return;
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setConfirmOpen(true);
  };

  // Execute (Immediate chunked live progress OR Background worker)
  const handleExecute = async () => {
    if (!cleanedTargetId || selectedMemberIds.size === 0) return;

    setConfirmOpen(false);
    setExecuting(true);
    setErrorsOpen(false);

    const memberIds = Array.from(selectedMemberIds);
    const snapshotRolesMap = { ...memberRolesMap };
    const actionLabel = mode === "add" ? "เพิ่มยศ" : "ถอดยศ";

    setTimeout(() => {
      progressCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 80);

    try {
      if (runInBackground) {
        const res = await supabase.functions.invoke("bulk-role-manage", {
          body: {
            action: "start_job",
            targetRoleId: cleanedTargetId,
            targetRoleName,
            memberIds,
            memberRolesMap: snapshotRolesMap,
            mode,
            searchRoleId: searchedRoleId || cleanedSearchId,
          },
        });

        if (res.error) throw res.error;

        const jobId = res.data.job_id;
        setActiveJob({
          id: jobId,
          status: "running",
          action_type: mode,
          target_role_id: cleanedTargetId,
          target_role_name: targetRoleName,
          total_members: memberIds.length,
          processed_count: 0,
          success_count: 0,
          skip_count: 0,
          fail_count: 0,
          errors: [],
          member_ids: memberIds,
          created_at: new Date().toISOString(),
          execution_mode: "background",
        });

        toast({
          title: `เริ่มงานเบื้องหลัง (${actionLabel} ${selectedStats.willAction.toLocaleString()} คน)`,
          description: "ระบบกำลังทยอยอัปเดตยศและรายงานจำนวนสดด้านบนของหน้า",
        });
      } else {
        // Immediate Mode: process in chunks of IMMEDIATE_CHUNK_SIZE so numbers tick live!
        const localJobId = `immediate-${Date.now()}`;
        immediateCancelRef.current = false;

        let processedCount = 0;
        let successCount = 0;
        let skipCount = 0;
        let failCount = 0;
        const collectedErrors: BulkRoleJobError[] = [];

        setActiveJob({
          id: localJobId,
          status: "running",
          action_type: mode,
          target_role_id: cleanedTargetId,
          target_role_name: targetRoleName,
          total_members: memberIds.length,
          processed_count: 0,
          success_count: 0,
          skip_count: 0,
          fail_count: 0,
          errors: [],
          member_ids: memberIds,
          created_at: new Date().toISOString(),
          execution_mode: "immediate",
        });

        for (let offset = 0; offset < memberIds.length; offset += IMMEDIATE_CHUNK_SIZE) {
          if (immediateCancelRef.current) {
            setActiveJob((prev) =>
              prev
                ? {
                    ...prev,
                    status: "cancelled",
                    completed_at: new Date().toISOString(),
                  }
                : null,
            );
            toast({ title: "หยุดการดำเนินการหน้าเว็บแล้ว" });
            break;
          }

          const chunk = memberIds.slice(offset, offset + IMMEDIATE_CHUNK_SIZE);
          const chunkRolesMap: Record<string, string[]> = {};
          for (const id of chunk) {
            if (snapshotRolesMap[id]) chunkRolesMap[id] = snapshotRolesMap[id];
          }

          const res = await supabase.functions.invoke("bulk-role-manage", {
            body: {
              action: "execute",
              targetRoleId: cleanedTargetId,
              memberIds: chunk,
              mode,
              memberRolesMap: chunkRolesMap,
            },
          });

          if (res.error) throw res.error;

          const chunkData = res.data || {};
          const cSuccess = Number(chunkData.successCount || 0);
          const cSkip = Number(chunkData.skipCount || 0);
          const cFail = Number(chunkData.failCount || 0);
          const rawErrors: string[] = Array.isArray(chunkData.errors) ? chunkData.errors : [];

          const chunkFailedIds = new Set<string>();
          for (const rawErr of rawErrors) {
            const sepIdx = rawErr.indexOf(":");
            const errId = sepIdx > 0 ? rawErr.slice(0, sepIdx).trim() : "unknown";
            const errMsg = sepIdx > 0 ? rawErr.slice(sepIdx + 1).trim() : rawErr;
            if (errId !== "unknown") chunkFailedIds.add(errId);
            if (collectedErrors.length < 50) {
              collectedErrors.push({ id: errId, error: errMsg });
            }
          }

          processedCount += chunk.length;
          successCount += cSuccess;
          skipCount += cSkip;
          failCount += cFail;

          const isDone = processedCount >= memberIds.length;

          // Live sync local member roles for this chunk!
          syncLocalMembersAfterRun(chunk, chunkFailedIds, cleanedTargetId, mode, isDone);

          setActiveJob((prev) =>
            prev
              ? {
                  ...prev,
                  processed_count: processedCount,
                  success_count: successCount,
                  skip_count: skipCount,
                  fail_count: failCount,
                  errors: [...collectedErrors],
                  status: isDone ? "completed" : "running",
                  completed_at: isDone ? new Date().toISOString() : null,
                }
              : null,
          );

          if (isDone) {
            toast({
              title: `${actionLabel}เสร็จสิ้น!`,
              description: `${actionLabel}สำเร็จ ${successCount.toLocaleString()} คน • ข้าม ${skipCount.toLocaleString()} คน${
                failCount > 0 ? ` • ล้มเหลว ${failCount.toLocaleString()} คน` : ""
              }`,
            });
          }
        }
      }
    } catch (error: unknown) {
      const errMsg = await getEdgeFunctionErrorMessage(error);
      setActiveJob((prev) =>
        prev && prev.execution_mode === "immediate" && prev.status === "running"
          ? { ...prev, status: "failed", completed_at: new Date().toISOString() }
          : prev,
      );
      toast({
        title: "ดำเนินการล้มเหลว",
        description: errMsg,
        variant: "destructive",
      });
    } finally {
      setExecuting(false);
    }
  };

  // Resume a stalled background job from its current processed_count
  const handleResumeJob = async () => {
    if (!activeJob || resuming) return;
    setResuming(true);
    try {
      const res = await supabase.functions.invoke("bulk-role-manage", {
        body: { action: "resume_job", job_id: activeJob.id },
      });
      if (res.error) throw res.error;
      lastProgressRef.current = {
        jobId: activeJob.id,
        count: activeJob.processed_count,
        updatedAt: Date.now(),
      };
      setIsJobStalled(false);
      toast({
        title: "สั่งรันต่อจากจุดที่ค้างแล้ว",
        description: `ดำเนินการต่อจากคนที่ ${(activeJob.processed_count + 1).toLocaleString()} ถึง ${activeJob.total_members.toLocaleString()}`,
      });
    } catch (e: unknown) {
      toast({
        title: "สั่งรันต่อไม่สำเร็จ",
        description: await getEdgeFunctionErrorMessage(e),
        variant: "destructive",
      });
    } finally {
      setResuming(false);
    }
  };

  // Cancel background or immediate job
  const handleCancelJob = async () => {
    if (!activeJob) return;

    if (activeJob.execution_mode === "immediate") {
      immediateCancelRef.current = true;
      setCancelling(true);
      setTimeout(() => setCancelling(false), 400);
      return;
    }

    setCancelling(true);
    try {
      const res = await supabase.functions.invoke("bulk-role-manage", {
        body: { action: "cancel_job", job_id: activeJob.id },
      });
      if (res.error) throw res.error;
      setActiveJob((prev) => (prev ? { ...prev, status: "cancelled" } : null));
      toast({ title: "สั่งยกเลิกงานเบื้องหลังแล้ว" });
    } catch (e: unknown) {
      toast({
        title: "ยกเลิกงานไม่สำเร็จ",
        description: await getEdgeFunctionErrorMessage(e),
        variant: "destructive",
      });
    } finally {
      setCancelling(false);
    }
  };

  const isAddMode = mode === "add";
  const jobIsAdd = activeJob?.action_type === "add";
  const jobRemaining = activeJob
    ? Math.max(0, activeJob.total_members - activeJob.processed_count)
    : 0;
  const jobPercent =
    activeJob && activeJob.total_members > 0
      ? Math.round((activeJob.processed_count / activeJob.total_members) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Unified Live Progress & Result Summary Card (Both Background & Immediate) */}
      {activeJob && (
        <div
          ref={progressCardRef}
          className={`rounded-[var(--admin-radius-section)] border-2 p-5 sm:p-6 space-y-4 transition-colors ${
            activeJob.status === "running"
              ? "border-[var(--admin-accent-primary)] bg-[var(--admin-surface-section)] shadow-sm"
              : activeJob.status === "completed"
              ? "border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)]"
              : activeJob.status === "failed"
              ? "border-[var(--admin-status-danger-border)] bg-[var(--admin-status-danger-bg)]"
              : "border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)]"
          }`}
        >
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                {activeJob.status === "running" ? (
                  <Loader2 className="w-5 h-5 text-[var(--admin-accent-primary)] animate-spin shrink-0" />
                ) : activeJob.status === "completed" ? (
                  <CheckCircle className="w-5 h-5 text-[var(--admin-status-success-text)] shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-[var(--admin-status-danger-text)] shrink-0" />
                )}

                <AdminStatusBadge variant={jobIsAdd ? "success" : "danger"}>
                  {jobIsAdd ? "โหมดเพิ่มยศ" : "โหมดถอดยศ"}
                </AdminStatusBadge>

                <AdminStatusBadge variant="info">
                  {activeJob.execution_mode === "immediate" ? "⚡ รันหน้าเว็บทันที" : "☁️ งานเบื้องหลัง"}
                </AdminStatusBadge>

                <h3 className="text-base font-bold text-[var(--admin-text-primary)]">
                  {activeJob.status === "running" && `กำลัง${jobIsAdd ? "เพิ่มยศ" : "ถอดยศ"}...`}
                  {activeJob.status === "completed" && `${jobIsAdd ? "เพิ่มยศ" : "ถอดยศ"}เสร็จสมบูรณ์`}
                  {activeJob.status === "cancelled" && "งานถูกยกเลิกแล้ว"}
                  {activeJob.status === "failed" && "งานล้มเหลว"}
                  {" — "}
                  <span className="underline decoration-dotted underline-offset-4">
                    {activeJob.target_role_name || activeJob.target_role_id}
                  </span>
                </h3>
              </div>

              <p className="text-xs text-[var(--admin-text-muted)]">
                {activeJob.status === "running" &&
                  (activeJob.execution_mode === "immediate"
                    ? "กำลังประมวลผลทีละชุดแบบสด กรุณาอย่าเพิ่งปิดหน้านี้จนกว่าจะครบ 100%"
                    : "ระบบกำลังทยอยส่งคำขอไปยัง Discord API ในเบื้องหลัง สามารถปิดแท็บนี้ได้ตลอดเวลา")}
                {activeJob.status === "completed" &&
                  `ดำเนินการครบถ้วนเมื่อ ${new Date(
                    activeJob.completed_at || activeJob.created_at,
                  ).toLocaleTimeString("th-TH")} • ซิงก์ยอดในรายชื่อด้านล่างให้แล้ว`}
                {activeJob.status === "cancelled" &&
                  `หยุดการทำงานที่ ${activeJob.processed_count.toLocaleString()} จาก ${activeJob.total_members.toLocaleString()} คน`}
                {activeJob.status === "failed" &&
                  "เกิดข้อผิดพลาดระหว่างประมวลผล กรุณาตรวจสอบรายการที่ล้มเหลวด้านล่าง"}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {activeJob.status === "running" &&
                activeJob.execution_mode === "background" &&
                isJobStalled && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleResumeJob}
                    disabled={resuming}
                    className="h-8 gap-1.5 text-xs rounded-[var(--admin-radius-control)] border-[var(--admin-status-warning-border)] bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)]"
                  >
                    {resuming ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    ทำต่อจากจุดที่ค้าง
                  </Button>
                )}
              {activeJob.status === "running" && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleCancelJob}
                  disabled={cancelling}
                  className="h-8 gap-1.5 text-xs rounded-[var(--admin-radius-control)]"
                >
                  {cancelling ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  หยุดงานนี้
                </Button>
              )}
              {activeJob.status !== "running" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveJob(null)}
                  className="h-8 text-xs rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)]"
                >
                  ซ่อนการ์ดสรุปผล
                </Button>
              )}
            </div>
          </div>

          {/* Progress Bar with Large Fraction */}
          <div className="space-y-2 rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] p-3.5">
            <div className="flex items-baseline justify-between gap-2 flex-wrap">
              <span className="text-xs font-medium text-[var(--admin-text-muted)]">
                ความคืบหน้าทั้งหมด
              </span>
              <div className="flex items-baseline gap-2 tabular-nums">
                <span className="text-xl sm:text-2xl font-bold text-[var(--admin-text-primary)]">
                  {activeJob.processed_count.toLocaleString()}
                  <span className="text-sm font-normal text-[var(--admin-text-muted)]">
                    {" "}
                    / {activeJob.total_members.toLocaleString()} คน
                  </span>
                </span>
                <Badge variant="secondary" className="font-bold tabular-nums">
                  {jobPercent}%
                </Badge>
              </div>
            </div>
            <Progress value={jobPercent} className="h-3 rounded-full" />
          </div>

          {/* 4 Large Live Counter Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3.5 rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)]">
              <div className="flex items-center justify-between text-xs text-[var(--admin-text-muted)]">
                <span>คงเหลือในคิว</span>
                <Clock className="w-3.5 h-3.5" />
              </div>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--admin-text-primary)]">
                {jobRemaining.toLocaleString()}
                <span className="text-xs font-normal text-[var(--admin-text-muted)] ml-1">คน</span>
              </p>
            </div>

            <div className="p-3.5 rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-status-success-border)]">
              <div className="flex items-center justify-between text-xs font-medium text-[var(--admin-status-success-text)]">
                <span>{jobIsAdd ? "เพิ่มยศสำเร็จ" : "ถอดยศสำเร็จ"}</span>
                {jobIsAdd ? <UserPlus className="w-3.5 h-3.5" /> : <UserMinus className="w-3.5 h-3.5" />}
              </div>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--admin-status-success-text)]">
                {activeJob.success_count.toLocaleString()}
                <span className="text-xs font-normal ml-1">คน</span>
              </p>
            </div>

            <div className="p-3.5 rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)]">
              <div className="flex items-center justify-between text-xs text-[var(--admin-text-muted)]">
                <span>ข้ามอัตโนมัติ</span>
                <Filter className="w-3.5 h-3.5" />
              </div>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--admin-text-secondary)]">
                {activeJob.skip_count.toLocaleString()}
                <span className="text-xs font-normal text-[var(--admin-text-muted)] ml-1">คน</span>
              </p>
            </div>

            <div
              className={`p-3.5 rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border ${
                activeJob.fail_count > 0
                  ? "border-[var(--admin-status-danger-border)]"
                  : "border-[var(--admin-border-default)]"
              }`}
            >
              <div
                className={`flex items-center justify-between text-xs ${
                  activeJob.fail_count > 0
                    ? "font-medium text-[var(--admin-status-danger-text)]"
                    : "text-[var(--admin-text-muted)]"
                }`}
              >
                <span>ล้มเหลว</span>
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
              <p
                className={`mt-1 text-2xl font-bold tabular-nums ${
                  activeJob.fail_count > 0
                    ? "text-[var(--admin-status-danger-text)]"
                    : "text-[var(--admin-text-muted)]"
                }`}
              >
                {activeJob.fail_count.toLocaleString()}
                <span className="text-xs font-normal ml-1">คน</span>
              </p>
            </div>
          </div>

          {/* Expandable Failed IDs list when fail_count > 0 */}
          {activeJob.errors && activeJob.errors.length > 0 && (
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-status-danger-border)] bg-[var(--admin-surface-card)] overflow-hidden">
              <button
                type="button"
                onClick={() => setErrorsOpen((prev) => !prev)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-left text-xs font-semibold text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)] transition-colors"
              >
                <span>
                  ดูรายการที่ล้มเหลว ({activeJob.errors.length.toLocaleString()} รายการ)
                </span>
                {errorsOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
              {errorsOpen && (
                <div className="px-3.5 py-2.5 border-t border-[var(--admin-status-danger-border)] max-h-44 overflow-y-auto space-y-1.5 text-xs">
                  {activeJob.errors.map((errItem, idx) => (
                    <div
                      key={`${errItem.id}-${idx}`}
                      className="flex items-start justify-between gap-3 py-1 border-b last:border-b-0 border-[var(--admin-border-subtle)]"
                    >
                      <span className="font-mono font-medium text-[var(--admin-text-primary)] shrink-0">
                        {memberNameMap[errItem.id]
                          ? `${memberNameMap[errItem.id]} (${errItem.id})`
                          : errItem.id}
                      </span>
                      <span className="text-[var(--admin-status-danger-text)] text-right break-all">
                        {errItem.error}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Step 1: Search by Source Role ID + Big Search Count Banner */}
      <AdminPageSection
        title="ขั้นตอนที่ 1: ค้นหาสมาชิกตามยศต้นทาง"
        description="กรอก Role ID (หรือวาง <@&RoleID>) เพื่อดึงรายชื่อและนับจำนวนสมาชิกที่มียศนี้"
        icon={Search}
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <div className="flex-1">
              <Label htmlFor="searchRoleId" className="text-xs text-[var(--admin-text-secondary)]">
                Role ID ต้นทางที่ต้องการค้นหา
              </Label>
              <Input
                id="searchRoleId"
                placeholder="เช่น 1520598680690884644"
                value={searchRoleId}
                onChange={(e) => setSearchRoleId(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !searching) handleSearch();
                }}
                className="mt-1.5 h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)] font-mono text-sm"
              />
            </div>
            <div className="flex items-end">
              <Button
                onClick={handleSearch}
                disabled={searching}
                className="h-9 gap-2 px-5 rounded-[var(--admin-radius-control)]"
              >
                {searching ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                {searching ? "กำลังค้นหา..." : "ค้นหา"}
              </Button>
            </div>
          </div>

          {/* Search Result Summary Card (Persists on page, including 0 members) */}
          {hasSearched && !searching && (
            <div
              className={`rounded-[var(--admin-radius-card)] border p-4 flex items-center justify-between flex-wrap gap-4 ${
                members.length > 0
                  ? "border-[var(--admin-status-info-border)] bg-[var(--admin-status-info-bg)]"
                  : "border-[var(--admin-status-warning-border)] bg-[var(--admin-status-warning-bg)]"
              }`}
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-[var(--admin-text-muted)]">
                  ผลการค้นหายศต้นทาง
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                    style={{
                      backgroundColor: searchedRoleMeta?.color || "#94a3b8",
                    }}
                  />
                  <span className="text-base font-bold text-[var(--admin-text-primary)] truncate">
                    {searchedRoleMeta?.name || "ไม่ทราบชื่อยศ (ไม่พบในรายการยศ)"}
                  </span>
                  {searchedRoleId && (
                    <Badge variant="outline" className="font-mono text-xs bg-[var(--admin-surface-card)]">
                      ID: {searchedRoleId}
                    </Badge>
                  )}
                </div>
                {members.length === 0 && (
                  <p className="text-xs text-[var(--admin-status-warning-text)] pt-0.5">
                    ไม่พบสมาชิกคนใดในเซิร์ฟเวอร์ที่ถือยศนี้อยู่ในขณะนี้
                  </p>
                )}
              </div>

              <div className="px-4 py-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] text-right shrink-0">
                <p className="text-[11px] font-medium text-[var(--admin-text-muted)]">
                  พบสมาชิกที่มียศนี้
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[var(--admin-text-primary)] leading-tight">
                  {members.length.toLocaleString()}
                  <span className="text-xs font-semibold text-[var(--admin-text-muted)] ml-1.5">
                    คน
                  </span>
                </p>
              </div>
            </div>
          )}
        </div>
      </AdminPageSection>

      {/* Step 2: Action Type (Add / Remove) + Target Role ID + 4 Big KPI Stat Cards */}
      {members.length > 0 && (
        <AdminPageSection
          title="ขั้นตอนที่ 2: เลือกการดำเนินการ (เพิ่มยศ / ถอดยศ) และยศเป้าหมาย"
          description="ระบบจะคำนวณจำนวนคนที่ต้องเพิ่มหรือถอดจริง และติ๊กเลือกเฉพาะคนที่ต้องทำให้อัตโนมัติ"
          icon={isAddMode ? Plus : Minus}
        >
          <div className="space-y-5">
            {/* Prominent Mode Switch: Add Role vs Remove Role */}
            <div className="space-y-1.5">
              <Label className="text-xs text-[var(--admin-text-secondary)]">
                รูปแบบการดำเนินการ
              </Label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode("add")}
                  className={`h-11 px-4 rounded-[var(--admin-radius-control)] border-2 flex items-center justify-center gap-2 text-sm font-bold transition-all ${
                    isAddMode
                      ? "border-[var(--admin-status-success)] bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success-text)] shadow-xs"
                      : "border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-secondary)] hover:bg-[var(--admin-surface-subtle)]"
                  }`}
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>เพิ่มยศ (Add Role)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMode("remove")}
                  className={`h-11 px-4 rounded-[var(--admin-radius-control)] border-2 flex items-center justify-center gap-2 text-sm font-bold transition-all ${
                    !isAddMode
                      ? "border-[var(--admin-status-danger)] bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger-text)] shadow-xs"
                      : "border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-secondary)] hover:bg-[var(--admin-surface-subtle)]"
                  }`}
                >
                  <UserMinus className="w-4 h-4 shrink-0" />
                  <span>ถอดยศ (Remove Role)</span>
                </button>
              </div>
            </div>

            {/* Target Role ID Input + Matched Role Preview */}
            <div className="space-y-2">
              <Label htmlFor="targetRoleId" className="text-xs text-[var(--admin-text-secondary)]">
                Role ID เป้าหมายที่ต้องการ{isAddMode ? "เพิ่มให้สมาชิก" : "ถอดออกจากสมาชิก"}
              </Label>
              <Input
                id="targetRoleId"
                placeholder="กรอก Role ID เป้าหมาย เช่น 1382196763523420233"
                value={targetRoleId}
                onChange={(e) => setTargetRoleId(e.target.value)}
                className="h-9 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)] font-mono text-sm"
              />

              {cleanedTargetId && (
                <div className="flex items-center gap-2 flex-wrap pt-0.5 text-xs">
                  <span className="text-[var(--admin-text-muted)]">ยศเป้าหมาย:</span>
                  {targetRoleMeta ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] font-semibold text-[var(--admin-text-primary)]">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                        style={{ backgroundColor: targetRoleMeta.color || "#94a3b8" }}
                      />
                      <span>{targetRoleMeta.name}</span>
                    </div>
                  ) : (
                    <AdminStatusBadge variant="warning">
                      ไม่พบชื่อยศในแคชเซิร์ฟเวอร์ (ตรวจสอบ Role ID อีกครั้ง)
                    </AdminStatusBadge>
                  )}

                  {targetRoleMeta?.managed && (
                    <AdminStatusBadge variant="danger">
                      ยศของบอท/ระบบ (Managed Role — Discord อาจไม่อนุญาตให้แก้ไข)
                    </AdminStatusBadge>
                  )}
                </div>
              )}
            </div>

            {/* 4 Big KPI Breakdown Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Card 1: Total Found from Source Role */}
              <div className="p-4 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
                <p className="text-xs font-medium text-[var(--admin-text-muted)]">
                  พบจากยศต้นทาง
                </p>
                <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold tabular-nums text-[var(--admin-text-primary)]">
                  {members.length.toLocaleString()}
                  <span className="text-xs font-normal text-[var(--admin-text-muted)] ml-1">คน</span>
                </p>
                <p className="mt-1 text-[11px] text-[var(--admin-text-muted)]">
                  สมาชิกทั้งหมดที่ค้นเจอ
                </p>
              </div>

              {/* Card 2: Needs Add / Needs Remove */}
              <div
                className={`p-4 rounded-[var(--admin-radius-card)] border ${
                  !cleanedTargetId
                    ? "border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                    : isAddMode
                    ? "border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)]"
                    : "border-[var(--admin-status-danger-border)] bg-[var(--admin-status-danger-bg)]"
                }`}
              >
                <p
                  className={`text-xs font-semibold ${
                    !cleanedTargetId
                      ? "text-[var(--admin-text-muted)]"
                      : isAddMode
                      ? "text-[var(--admin-status-success-text)]"
                      : "text-[var(--admin-status-danger-text)]"
                  }`}
                >
                  {isAddMode ? "ต้องเพิ่มยศ" : "ต้องถอดยศ"}
                </p>
                <p
                  className={`mt-1.5 text-2xl sm:text-3xl font-extrabold tabular-nums ${
                    !cleanedTargetId
                      ? "text-[var(--admin-text-muted)]"
                      : isAddMode
                      ? "text-[var(--admin-status-success-text)]"
                      : "text-[var(--admin-status-danger-text)]"
                  }`}
                >
                  {cleanedTargetId ? needsActionMembers.length.toLocaleString() : "—"}
                  {cleanedTargetId && (
                    <span className="text-xs font-normal ml-1">คน</span>
                  )}
                </p>
                <p className="mt-1 text-[11px] text-[var(--admin-text-muted)]">
                  {!cleanedTargetId
                    ? "รอระบุ Role ID เป้าหมาย"
                    : isAddMode
                    ? "ยังไม่มียศเป้าหมาย"
                    : "มียศเป้าหมายอยู่ในตอนนี้"}
                </p>
              </div>

              {/* Card 3: Auto-Skipped */}
              <div className="p-4 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]">
                <p className="text-xs font-medium text-[var(--admin-text-muted)]">
                  ข้ามอัตโนมัติ
                </p>
                <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold tabular-nums text-[var(--admin-text-secondary)]">
                  {cleanedTargetId ? alreadyDoneMembers.length.toLocaleString() : "—"}
                  {cleanedTargetId && (
                    <span className="text-xs font-normal text-[var(--admin-text-muted)] ml-1">คน</span>
                  )}
                </p>
                <p className="mt-1 text-[11px] text-[var(--admin-text-muted)]">
                  {!cleanedTargetId
                    ? "รอระบุ Role ID เป้าหมาย"
                    : isAddMode
                    ? "มียศนี้แล้ว (ไม่ยิงซ้ำ)"
                    : "ไม่มียศนี้อยู่แล้ว"}
                </p>
              </div>

              {/* Card 4: Selected to Actually Execute */}
              <div
                className={`p-4 rounded-[var(--admin-radius-card)] border-2 ${
                  !cleanedTargetId
                    ? "border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)]"
                    : isAddMode
                    ? "border-[var(--admin-status-success)] bg-[var(--admin-surface-card)]"
                    : "border-[var(--admin-status-danger)] bg-[var(--admin-surface-card)]"
                }`}
              >
                <p className="text-xs font-bold text-[var(--admin-text-primary)]">
                  เลือก{isAddMode ? "เพิ่มยศ" : "ถอดยศ"}จริง
                </p>
                <p
                  className={`mt-1.5 text-2xl sm:text-3xl font-extrabold tabular-nums ${
                    !cleanedTargetId
                      ? "text-[var(--admin-text-primary)]"
                      : isAddMode
                      ? "text-[var(--admin-status-success-text)]"
                      : "text-[var(--admin-status-danger-text)]"
                  }`}
                >
                  {cleanedTargetId
                    ? selectedStats.willAction.toLocaleString()
                    : selectedMemberIds.size.toLocaleString()}
                  <span className="text-xs font-normal text-[var(--admin-text-muted)] ml-1">คน</span>
                </p>
                <p className="mt-1 text-[11px] text-[var(--admin-text-muted)]">
                  ติ๊กเลือก {selectedMemberIds.size.toLocaleString()} คน
                  {cleanedTargetId && selectedStats.willSkip > 0
                    ? ` (จะข้าม ${selectedStats.willSkip.toLocaleString()} คน)`
                    : ""}
                </p>
              </div>
            </div>
          </div>
        </AdminPageSection>
      )}

      {/* Step 3: Filter & Review Member List + Run Execution */}
      {members.length > 0 && (
        <AdminPageSection
          title={`ขั้นตอนที่ 3: ตรวจสอบรายชื่อและสั่งดำเนินการ (ติ๊กเลือก ${selectedMemberIds.size.toLocaleString()} / ${members.length.toLocaleString()} คน)`}
          description="ปรับเลือกสมาชิกรายคนได้ตามต้องการ และเลือกโหมดรันเบื้องหลังหรือรันหน้าเว็บทันที"
          icon={Users}
          actions={
            <div className="flex items-center gap-1.5 flex-wrap">
              {cleanedTargetId && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={selectOnlyNeedsAction}
                  className={`h-8 text-xs gap-1.5 rounded-[var(--admin-radius-control)] ${
                    isAddMode
                      ? "border-[var(--admin-status-success-border)] text-[var(--admin-status-success-text)] hover:bg-[var(--admin-status-success-bg)]"
                      : "border-[var(--admin-status-danger-border)] text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)]"
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  เลือกเฉพาะคนที่ต้อง{isAddMode ? "เพิ่ม" : "ถอด"} ({needsActionMembers.length.toLocaleString()})
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={selectAll}
                className="h-8 text-xs rounded-[var(--admin-radius-control)]"
              >
                เลือกทั้งหมด ({members.length.toLocaleString()})
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={deselectAll}
                className="h-8 text-xs rounded-[var(--admin-radius-control)]"
              >
                ล้างที่เลือก
              </Button>
            </div>
          }
        >
          <div className="space-y-5">
            {/* Filter Tabs + Member Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-[var(--admin-border-subtle)]">
              {cleanedTargetId ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Button
                    variant={filterTab === "needs_action" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setFilterTab("needs_action")}
                    className="h-8 text-xs rounded-[var(--admin-radius-control)] tabular-nums"
                  >
                    {isAddMode ? "🟢 ต้องเพิ่มยศ" : "🔴 ต้องถอดยศ"} ({needsActionMembers.length.toLocaleString()})
                  </Button>
                  <Button
                    variant={filterTab === "already_done" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setFilterTab("already_done")}
                    className="h-8 text-xs rounded-[var(--admin-radius-control)] tabular-nums"
                  >
                    ⚪ {isAddMode ? "มียศนี้แล้ว" : "ไม่มียศนี้อยู่แล้ว"} ({alreadyDoneMembers.length.toLocaleString()})
                  </Button>
                  <Button
                    variant={filterTab === "all" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setFilterTab("all")}
                    className="h-8 text-xs rounded-[var(--admin-radius-control)] tabular-nums"
                  >
                    ทั้งหมด ({members.length.toLocaleString()})
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-[var(--admin-text-muted)]">
                  แสดงสมาชิกทั้งหมด {members.length.toLocaleString()} คน (ระบุ Role ID เป้าหมายในขั้นตอนที่ 2 เพื่อแยกกลุ่มอัตโนมัติ)
                </p>
              )}

              <div className="w-full sm:w-56">
                <Input
                  placeholder="ค้นชื่อหรือ Discord ID..."
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  className="h-8 text-xs rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
                />
              </div>
            </div>

            {/* Member Scroll List */}
            <ScrollArea className="h-[320px] rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] p-2 bg-[var(--admin-surface-subtle)]">
              <div className="space-y-1">
                {displayedMembers.map((m) => {
                  const hasTargetRole = cleanedTargetId ? m.roles.includes(cleanedTargetId) : false;
                  const isChecked = selectedMemberIds.has(m.id);

                  return (
                    <label
                      key={m.id}
                      className={`flex items-center gap-3 p-2.5 rounded-[var(--admin-radius-control)] cursor-pointer transition-colors ${
                        isChecked
                          ? "bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)]"
                          : "hover:bg-[var(--admin-surface-card)] border border-transparent"
                      }`}
                    >
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => toggleMember(m.id)}
                      />
                      {m.avatar ? (
                        <img
                          src={m.avatar}
                          alt=""
                          className="w-8 h-8 rounded-full border border-[var(--admin-border-default)] shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] flex items-center justify-center text-xs font-bold shrink-0">
                          {m.username.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate leading-tight text-[var(--admin-text-primary)]">
                          {m.username}
                        </p>
                        <p className="text-xs font-mono text-[var(--admin-text-muted)] truncate">
                          {m.id}
                        </p>
                      </div>

                      {cleanedTargetId && (
                        <div className="shrink-0">
                          {isAddMode ? (
                            hasTargetRole ? (
                              <AdminStatusBadge variant="neutral">มียศนี้แล้ว (ข้าม)</AdminStatusBadge>
                            ) : (
                              <AdminStatusBadge variant="success">ต้องเพิ่มยศ</AdminStatusBadge>
                            )
                          ) : hasTargetRole ? (
                            <AdminStatusBadge variant="danger">ต้องถอดยศ</AdminStatusBadge>
                          ) : (
                            <AdminStatusBadge variant="neutral">ไม่มียศอยู่แล้ว (ข้าม)</AdminStatusBadge>
                          )}
                        </div>
                      )}
                    </label>
                  );
                })}

                {displayedMembers.length === 0 && (
                  <div className="py-10 text-center text-sm text-[var(--admin-text-muted)]">
                    {memberQuery.trim()
                      ? `ไม่พบสมาชิกที่ตรงกับ "${memberQuery.trim()}" ในแท็บนี้`
                      : cleanedTargetId && filterTab === "needs_action"
                      ? `ไม่มีสมาชิกที่ต้อง${isAddMode ? "เพิ่มยศ" : "ถอดยศ"}แล้ว (0 คน)`
                      : "ไม่พบสมาชิกในหมวดหมู่นี้"}
                  </div>
                )}
              </div>
            </ScrollArea>

            {/* Execution Mode Selector */}
            <div className="space-y-2 pt-1">
              <Label className="text-xs text-[var(--admin-text-secondary)]">
                วิธีการประมวลผล
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div
                  onClick={() => setRunInBackground(true)}
                  className={`p-3.5 rounded-[var(--admin-radius-card)] border-2 cursor-pointer transition-all ${
                    runInBackground
                      ? "border-[var(--admin-accent-primary)] bg-[var(--admin-accent-soft)]"
                      : "border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Cloud
                      className={`w-4 h-4 ${
                        runInBackground
                          ? "text-[var(--admin-accent-primary)]"
                          : "text-[var(--admin-text-muted)]"
                      }`}
                    />
                    <span className="text-sm font-semibold text-[var(--admin-text-primary)]">
                      รันในเบื้องหลัง (แนะนำ)
                    </span>
                    <AdminStatusBadge variant="info" className="ml-auto">
                      เสถียรสุด
                    </AdminStatusBadge>
                  </div>
                  <p className="text-xs text-[var(--admin-text-muted)] mt-1 leading-relaxed">
                    ทำงานบนคลาวด์ ปิดหน้าเว็บได้ เห็นยอดอัปเดตสดและไม่ติด Timeout แม้สมาชิกหลายร้อยคน
                  </p>
                </div>

                <div
                  onClick={() => setRunInBackground(false)}
                  className={`p-3.5 rounded-[var(--admin-radius-card)] border-2 cursor-pointer transition-all ${
                    !runInBackground
                      ? "border-[var(--admin-accent-primary)] bg-[var(--admin-accent-soft)]"
                      : "border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Zap
                      className={`w-4 h-4 ${
                        !runInBackground
                          ? "text-[var(--admin-accent-primary)]"
                          : "text-[var(--admin-text-muted)]"
                      }`}
                    />
                    <span className="text-sm font-semibold text-[var(--admin-text-primary)]">
                      รันหน้าเว็บทันที (เห็นเลขวิ่งทีละชุด)
                    </span>
                  </div>
                  <p className="text-xs text-[var(--admin-text-muted)] mt-1 leading-relaxed">
                    แบ่งส่งทีละ {IMMEDIATE_CHUNK_SIZE} คนพร้อมอัปเดตตัวเลขและป้ายสถานะสดทันทีบนหน้าจอ
                  </p>
                </div>
              </div>
            </div>

            {/* Action Bar + Clear Count Submit Button */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)]">
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-sm text-[var(--admin-text-primary)]">
                  พร้อม{isAddMode ? "เพิ่มยศ" : "ถอดยศ"}ให้สมาชิก{" "}
                  <span
                    className={
                      isAddMode
                        ? "text-[var(--admin-status-success-text)] font-extrabold tabular-nums"
                        : "text-[var(--admin-status-danger-text)] font-extrabold tabular-nums"
                    }
                  >
                    {cleanedTargetId ? selectedStats.willAction.toLocaleString() : 0} คน
                  </span>
                  {targetRoleName ? ` • ยศ "${targetRoleName}"` : ""}
                </p>
                <p className="text-[var(--admin-text-muted)]">
                  {!cleanedTargetId
                    ? "กรุณากรอก Role ID เป้าหมายในขั้นตอนที่ 2 ก่อนกดดำเนินการ"
                    : selectedStats.willSkip > 0
                    ? `จากที่ติ๊กเลือก ${selectedMemberIds.size.toLocaleString()} คน (ระบบจะข้าม ${selectedStats.willSkip.toLocaleString()} คนที่ไม่ต้องยิง API ซ้ำ)`
                    : `ตรงกับจำนวนที่ติ๊กเลือก ${selectedMemberIds.size.toLocaleString()} คน • โหมด${
                        runInBackground ? "รันในเบื้องหลัง" : "รันหน้าเว็บทันที"
                      }`}
                </p>
              </div>

              <Button
                onClick={handleRequestExecute}
                disabled={
                  executing ||
                  !cleanedTargetId ||
                  selectedMemberIds.size === 0 ||
                  selectedStats.willAction === 0
                }
                variant={isAddMode ? "default" : "destructive"}
                className="gap-2 w-full sm:w-auto h-10 rounded-[var(--admin-radius-control)] px-6 font-bold tabular-nums shrink-0"
              >
                {executing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : runInBackground ? (
                  <Cloud className="w-4 h-4" />
                ) : (
                  <Zap className="w-4 h-4" />
                )}
                {executing
                  ? `กำลัง${isAddMode ? "เพิ่มยศ" : "ถอดยศ"}...`
                  : `${isAddMode ? "เพิ่มยศ" : "ถอดยศ"} ${selectedStats.willAction.toLocaleString()} คน (${
                      runInBackground ? "เบื้องหลัง" : "ทันที"
                    })`}
              </Button>
            </div>
          </div>
        </AdminPageSection>
      )}

      {/* Bulk Action Confirm Dialog */}
      <AdminConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={isAddMode ? "ยืนยันการเพิ่มยศแบบกลุ่ม" : "ยืนยันการถอดยศแบบกลุ่ม"}
        description={
          <div className="space-y-2">
            <p>
              ยืนยันการ<strong>{isAddMode ? "เพิ่มยศ" : "ถอดยศ"}</strong>{" "}
              <strong>{targetRoleName || cleanedTargetId}</strong> หรือไม่?
            </p>
            <div className="rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] p-3 text-xs space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>จะ{isAddMode ? "เพิ่มยศ" : "ถอดยศ"}จริง:</span>
                <strong
                  className={
                    isAddMode
                      ? "text-[var(--admin-status-success-text)]"
                      : "text-[var(--admin-status-danger-text)]"
                  }
                >
                  {selectedStats.willAction.toLocaleString()} คน
                </strong>
              </div>
              {selectedStats.willSkip > 0 && (
                <div className="flex justify-between">
                  <span>ข้ามอัตโนมัติ:</span>
                  <strong>{selectedStats.willSkip.toLocaleString()} คน</strong>
                </div>
              )}
              <div className="flex justify-between">
                <span>โหมดประมวลผล:</span>
                <strong>
                  {runInBackground ? "รันในเบื้องหลัง (Background)" : "รันหน้าเว็บทันที"}
                </strong>
              </div>
            </div>
          </div>
        }
        confirmLabel={`ยืนยัน${isAddMode ? "เพิ่มยศ" : "ถอดยศ"} ${selectedStats.willAction.toLocaleString()} คน`}
        cancelLabel="ยกเลิก"
        variant={isAddMode ? "warning" : "destructive"}
        loading={executing}
        onConfirm={handleExecute}
      />
    </div>
  );
}
