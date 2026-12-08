import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Search, Play, CheckCircle2, XCircle, AlertTriangle,
  Loader2, DownloadCloud, RefreshCw, ArrowRight,
  SkipForward, Layers,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  AdminPageSection,
  AdminDataTable,
  AdminTable,
  AdminTableHeader,
  AdminTableBody,
  AdminTableRow,
  AdminTableHead,
  AdminTableCell,
  AdminStatusBadge,
  AdminConfirmDialog,
} from '@/components/admin/ui';

// ─── Constants ────────────────────────────────────────────────────────────────

const OLD_ROLE_NAMES: Record<string, string> = {
  '1304347182362660904': 'S',
  '1304347185646927915': 'A',
  '1304347189488910459': 'B',
  '1304347192651157514': 'C',
  '1304347196275298355': 'D',
  '1305120410106462228': 'E',
};

const NEW_CLASS_NAMES: Record<string, string> = {
  '1520600682179199116': 'คลาส 1',
  '1520598680690884644': 'คลาส 2',
  '1520607360836435988': 'คลาส 3',
};

const CLASS_COLORS: Record<string, string> = {
  '1520600682179199116': 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  '1520598680690884644': 'bg-sky-500/15 text-sky-700 dark:text-sky-400',
  '1520607360836435988': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
};

const POLL_INTERVAL_MS = 2500;

// ─── Types ────────────────────────────────────────────────────────────────────

type Step = 'idle' | 'scanning' | 'preview' | 'confirming' | 'running' | 'done';

interface DryRunSummary {
  total_members: number;
  to_assign: number;
  class1_count: number;
  class2_count: number;
  class3_count: number;
  anomaly_count: number;
  already_has_count: number;
  no_old_role_count: number;
  anomaly_members: AnomalyMember[];
  already_has_members: { discord_user_id: string; username: string; new_role_id: string }[];
}

interface AnomalyMember {
  discord_user_id: string;
  username: string;
  old_role_ids: string[];
  resolved_old_role_id: string | null;
  new_role_id: string | null;
}

interface JobState {
  id: string;
  status: string;
  total_members: number | null;
  processed: number;
  success_count: number;
  skip_count: number;
  error_count: number;
  started_at: string | null;
  completed_at: string | null;
}

interface ErrorMember {
  discord_user_id: string;
  username: string | null;
  old_role_ids: string[];
  resolved_old_role_id: string | null;
  new_role_id: string | null;
  error_message: string | null;
  processed_at: string;
}

// ─── Helper sub-components ────────────────────────────────────────────────────

function StatCard({
  label, value, sub, colorClass,
}: { label: string; value: number | string; sub?: string; colorClass?: string }) {
  return (
    <div className={cn(
      'rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-4 flex flex-col gap-1 text-center shadow-sm',
      colorClass,
    )}>
      <span className="text-2xl font-bold">{value}</span>
      <span className="text-xs font-medium">{label}</span>
      {sub && <span className="text-xs text-[var(--admin-text-muted)]">{sub}</span>}
    </div>
  );
}

function OldRoleBadge({ roleId }: { roleId: string }) {
  return (
    <Badge variant="outline" className="font-mono text-xs">
      {OLD_ROLE_NAMES[roleId] ?? roleId}
    </Badge>
  );
}

function NewClassBadge({ roleId }: { roleId: string | null }) {
  if (!roleId) return <span className="text-muted-foreground text-xs">—</span>;
  return (
    <Badge className={cn('text-xs font-medium', CLASS_COLORS[roleId])}>
      {NEW_CLASS_NAMES[roleId] ?? roleId}
    </Badge>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function RoleMigrationManagement() {
  const { toast } = useToast();
  const [step, setStep] = useState<Step>('idle');

  // dry-run state
  const [dryRunJobId, setDryRunJobId] = useState<string | null>(null);
  const [summary, setSummary] = useState<DryRunSummary | null>(null);

  // execute state
  const [execJobId, setExecJobId] = useState<string | null>(null);
  const [jobState, setJobState] = useState<JobState | null>(null);
  const [errorMembers, setErrorMembers] = useState<ErrorMember[]>([]);

  // confirm dialog
  const [showConfirm, setShowConfirm] = useState(false);
  const [retryMode, setRetryMode] = useState(false);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Cleanup poll on unmount ─────────────────────────────────────
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  // ── Poll job progress ───────────────────────────────────────────
  const startPolling = useCallback((jobId: string) => {
    if (pollRef.current) clearInterval(pollRef.current);

    const poll = async () => {
      try {
        const res = await supabase.functions.invoke('bulk-role-migrate', {
          body: { action: 'progress', job_id: jobId },
        });
        if (res.error) throw new Error(res.error.message);
        const { job } = res.data as { job: JobState; error_count: number };
        setJobState(job);

        if (job.status === 'completed' || job.status === 'failed') {
          clearInterval(pollRef.current!);
          pollRef.current = null;
          setStep('done');
          // Fetch error members
          if (job.error_count > 0) {
            const errRes = await supabase.functions.invoke('bulk-role-migrate', {
              body: { action: 'get_error_members', job_id: jobId },
            });
            if (!errRes.error) setErrorMembers(errRes.data?.members ?? []);
          }
        }
      } catch (e) {
        console.error('Polling error', e);
      }
    };

    poll();
    pollRef.current = setInterval(poll, POLL_INTERVAL_MS);
  }, []);

  // ── Dry run ─────────────────────────────────────────────────────
  const handleDryRun = async () => {
    setStep('scanning');
    setSummary(null);
    setDryRunJobId(null);
    setExecJobId(null);
    setJobState(null);
    setErrorMembers([]);

    try {
      const res = await supabase.functions.invoke('bulk-role-migrate', {
        body: { action: 'dry_run' },
      });
      if (res.error) throw res.error;
      const { job_id, summary: s } = res.data as { job_id: string; summary: DryRunSummary };
      setDryRunJobId(job_id);
      setSummary(s);
      setStep('preview');
    } catch (e: unknown) {
      toast({ title: 'ตรวจสอบล้มเหลว', description: await getEdgeFunctionErrorMessage(e), variant: 'destructive' });
      setStep('idle');
    }
  };

  // ── Execute ──────────────────────────────────────────────────────
  const handleExecute = async (isRetry = false) => {
    setShowConfirm(false);
    setRetryMode(isRetry);
    setStep('running');
    setJobState(null);
    setErrorMembers([]);

    try {
      const body: Record<string, unknown> = { action: 'execute' };
      if (isRetry && execJobId) {
        body.retry_errors_only = true;
        body.source_job_id = execJobId;
      }

      const res = await supabase.functions.invoke('bulk-role-migrate', { body });
      if (res.error) throw res.error;
      const { job_id } = res.data as { job_id: string };
      setExecJobId(job_id);
      startPolling(job_id);
    } catch (e: unknown) {
      toast({ title: 'เริ่มงานล้มเหลว', description: await getEdgeFunctionErrorMessage(e), variant: 'destructive' });
      setStep('preview');
    }
  };

  // ── Export CSV ───────────────────────────────────────────────────
  const handleExportCsv = async () => {
    const jobId = execJobId;
    if (!jobId) return;
    try {
      const res = await supabase.functions.invoke('bulk-role-migrate', {
        body: { action: 'export_csv', job_id: jobId },
      });
      if (res.error) throw res.error;
      const blob = new Blob([res.data as string], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `role_migration_${jobId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: unknown) {
      toast({ title: 'Export ล้มเหลว', description: await getEdgeFunctionErrorMessage(e), variant: 'destructive' });
    }
  };

  // ── Progress percentage ──────────────────────────────────────────
  const progressPct = jobState && jobState.total_members
    ? Math.round((jobState.processed / jobState.total_members) * 100)
    : 0;

  // ═══════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════
  return (
    <div className="space-y-6 pb-10">
      {/* ── Page header ─────────────────────────────────────────── */}
      <AdminPageSection
        title="ย้ายคลาสยศสมาชิก (Bulk Migration)"
        description="เพิ่ม role คลาสใหม่ (1–3) ให้สมาชิกตามยศเก่า (S–E) โดยไม่ลบยศเก่าออก"
        icon={Layers}
      >
        <AdminDataTable>
          <AdminTable>
            <AdminTableHeader>
              <AdminTableRow>
                <AdminTableHead className="w-28">ยศเก่า</AdminTableHead>
                <AdminTableHead className="w-8 text-center"></AdminTableHead>
                <AdminTableHead>คลาสใหม่</AdminTableHead>
                <AdminTableHead className="text-[var(--admin-text-muted)] text-xs font-normal">Role ID (เก่า)</AdminTableHead>
                <AdminTableHead className="text-[var(--admin-text-muted)] text-xs font-normal">Role ID (ใหม่)</AdminTableHead>
              </AdminTableRow>
            </AdminTableHeader>
            <AdminTableBody>
              {[
                ['S', '1304347182362660904', '1520600682179199116'],
                ['A', '1304347185646927915', '1520600682179199116'],
                ['B', '1304347189488910459', '1520600682179199116'],
                ['C', '1304347192651157514', '1520598680690884644'],
                ['D', '1304347196275298355', '1520598680690884644'],
                ['E', '1305120410106462228', '1520607360836435988'],
              ].map(([rank, oldId, newId]) => (
                <AdminTableRow key={rank}>
                  <AdminTableCell><Badge variant="outline" className="font-bold">{rank}</Badge></AdminTableCell>
                  <AdminTableCell className="text-center"><ArrowRight className="w-3.5 h-3.5 text-[var(--admin-text-muted)]" /></AdminTableCell>
                  <AdminTableCell><NewClassBadge roleId={newId} /></AdminTableCell>
                  <AdminTableCell className="font-mono text-xs text-[var(--admin-text-muted)]">{oldId}</AdminTableCell>
                  <AdminTableCell className="font-mono text-xs text-[var(--admin-text-muted)]">{newId}</AdminTableCell>
                </AdminTableRow>
              ))}
            </AdminTableBody>
          </AdminTable>
        </AdminDataTable>
      </AdminPageSection>

      {/* ── STEP: idle ───────────────────────────────────────────── */}
      {(step === 'idle') && (
        <AdminPageSection>
          <div className="py-4 flex flex-col items-center gap-4 text-center">
            <div className="w-14 h-14 rounded-full bg-[var(--admin-accent-primary)]/10 flex items-center justify-center">
              <Search className="w-7 h-7 text-[var(--admin-accent-primary)]" />
            </div>
            <div>
              <p className="font-semibold text-[var(--admin-text-primary)]">พร้อมเริ่มตรวจสอบ</p>
              <p className="text-sm text-[var(--admin-text-muted)] mt-1">
                กดปุ่มด้านล่างเพื่อ fetch สมาชิกทั้งหมดและดูพรีวิวก่อนทำจริง
              </p>
            </div>
            <Button onClick={handleDryRun} className="h-9 rounded-[var(--admin-radius-control)] gap-2 mt-2">
              <Search className="w-4 h-4" />
              ตรวจสอบ (Dry Run)
            </Button>
          </div>
        </AdminPageSection>
      )}

      {/* ── STEP: scanning ───────────────────────────────────────── */}
      {step === 'scanning' && (
        <AdminPageSection>
          <div className="py-4 flex flex-col items-center gap-4 text-center">
            <Loader2 className="w-10 h-10 animate-spin text-[var(--admin-accent-primary)]" />
            <div>
              <p className="font-semibold text-[var(--admin-text-primary)]">กำลัง fetch สมาชิกทั้งหมด…</p>
              <p className="text-sm text-[var(--admin-text-muted)] mt-1">อาจใช้เวลาสักครู่ขึ้นอยู่กับจำนวนสมาชิก</p>
            </div>
          </div>
        </AdminPageSection>
      )}

      {/* ── STEP: preview ────────────────────────────────────────── */}
      {step === 'preview' && summary && (
        <AdminPageSection
          title={`ผลการตรวจสอบ — สมาชิกทั้งหมด ${summary.total_members.toLocaleString()} คน`}
          icon={CheckCircle2}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              <StatCard label="จะย้ายทั้งหมด" value={summary.to_assign} colorClass="border-[var(--admin-accent-primary)]/40" />
              <StatCard label="คลาส 1" value={summary.class1_count}
                sub="S, A, B" colorClass={CLASS_COLORS['1520600682179199116']} />
              <StatCard label="คลาส 2" value={summary.class2_count}
                sub="C, D" colorClass={CLASS_COLORS['1520598680690884644']} />
              <StatCard label="คลาส 3" value={summary.class3_count}
                sub="E" colorClass={CLASS_COLORS['1520607360836435988']} />
              <StatCard label="มี role ใหม่แล้ว (ข้าม)" value={summary.already_has_count} />
              <StatCard label="ไม่มียศเก่าเลย (ข้าม)" value={summary.no_old_role_count} />
              <StatCard label="ผิดปกติ (ยศเก่าหลายระดับ)" value={summary.anomaly_count}
                colorClass="border-[var(--admin-status-warning-border)] text-[var(--admin-status-warning-text)]" />
            </div>

            <Separator />

            {/* Anomaly members */}
            {summary.anomaly_count > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold flex items-center gap-1.5 text-[var(--admin-status-warning-text)]">
                  <AlertTriangle className="w-4 h-4" />
                  สมาชิกที่มียศเก่าหลายระดับพร้อมกัน ({summary.anomaly_count} คน)
                  <span className="text-[var(--admin-text-muted)] font-normal ml-1">— ใช้ยศสูงสุดเป็นตัวตัดสิน</span>
                </p>
                <ScrollArea className="h-48 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)]">
                  <AdminTable>
                    <AdminTableHeader>
                      <AdminTableRow>
                        <AdminTableHead>สมาชิก</AdminTableHead>
                        <AdminTableHead>ยศเก่าที่ถือ</AdminTableHead>
                        <AdminTableHead>ใช้ยศ</AdminTableHead>
                        <AdminTableHead>คลาสที่จะได้</AdminTableHead>
                      </AdminTableRow>
                    </AdminTableHeader>
                    <AdminTableBody>
                      {summary.anomaly_members.map((m) => (
                        <AdminTableRow key={m.discord_user_id}>
                          <AdminTableCell className="font-medium text-sm">{m.username}</AdminTableCell>
                          <AdminTableCell className="flex flex-wrap gap-1">
                            {m.old_role_ids.map(id => <OldRoleBadge key={id} roleId={id} />)}
                          </AdminTableCell>
                          <AdminTableCell><OldRoleBadge roleId={m.resolved_old_role_id ?? ''} /></AdminTableCell>
                          <AdminTableCell><NewClassBadge roleId={m.new_role_id} /></AdminTableCell>
                        </AdminTableRow>
                      ))}
                    </AdminTableBody>
                  </AdminTable>
                </ScrollArea>
              </div>
            )}

            {/* Already has new role */}
            {summary.already_has_count > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold flex items-center gap-1.5 text-[var(--admin-text-muted)]">
                  <SkipForward className="w-4 h-4" />
                  สมาชิกที่มี role คลาสใหม่อยู่แล้ว (จะถูกข้าม)
                </p>
                <ScrollArea className="h-36 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] p-2.5 bg-[var(--admin-surface-subtle)]">
                  <div className="flex flex-wrap gap-1.5">
                    {summary.already_has_members.map((m) => (
                      <Badge key={m.discord_user_id} variant="secondary" className="text-xs gap-1">
                        {m.username}
                        <NewClassBadge roleId={m.new_role_id} />
                      </Badge>
                    ))}
                  </div>
                </ScrollArea>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <Button onClick={() => { setStep('idle'); setSummary(null); }} variant="outline" className="h-9 rounded-[var(--admin-radius-control)] gap-2">
                <RefreshCw className="w-4 h-4" />
                ตรวจสอบใหม่
              </Button>
              <Button
                onClick={() => setShowConfirm(true)}
                disabled={summary.to_assign === 0}
                className="h-9 rounded-[var(--admin-radius-control)] gap-2"
              >
                <Play className="w-4 h-4" />
                ยืนยันเริ่มย้ายจริง ({summary.to_assign} คน)
              </Button>
            </div>
          </div>
        </AdminPageSection>
      )}

      {/* ── STEP: running ────────────────────────────────────────── */}
      {step === 'running' && (
        <AdminPageSection
          title={`กำลังย้าย role…${retryMode ? ' (retry เฉพาะที่ error)' : ''}`}
          icon={Loader2}
        >
          <div className="space-y-4">
            {jobState ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm text-[var(--admin-text-muted)]">
                    <span>
                      {jobState.processed.toLocaleString()}
                      {jobState.total_members ? ` / ${jobState.total_members.toLocaleString()}` : ''} คน
                    </span>
                    <span>{progressPct}%</span>
                  </div>
                  <Progress value={progressPct} className="h-3 rounded-full" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <StatCard label="สำเร็จ" value={jobState.success_count}
                    colorClass="border-[var(--admin-status-success-border)] text-[var(--admin-status-success-text)]" />
                  <StatCard label="ข้าม" value={jobState.skip_count} />
                  <StatCard label="Error" value={jobState.error_count}
                    colorClass={jobState.error_count > 0 ? 'border-[var(--admin-status-danger-border)] text-[var(--admin-status-danger-text)]' : ''} />
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-sm text-[var(--admin-text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                กำลังเริ่มต้น…
              </div>
            )}
          </div>
        </AdminPageSection>
      )}

      {/* ── STEP: done ───────────────────────────────────────────── */}
      {step === 'done' && jobState && (
        <AdminPageSection
          title={jobState.status === 'completed' ? 'ย้าย role เสร็จสิ้น' : 'งานล้มเหลว'}
          icon={jobState.status === 'completed' ? CheckCircle2 : XCircle}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <StatCard label="สำเร็จ" value={jobState.success_count}
                colorClass="border-[var(--admin-status-success-border)] text-[var(--admin-status-success-text)]" />
              <StatCard label="ข้าม" value={jobState.skip_count} />
              <StatCard label="Error" value={jobState.error_count}
                colorClass={jobState.error_count > 0 ? 'border-[var(--admin-status-danger-border)] text-[var(--admin-status-danger-text)]' : ''} />
            </div>

            {/* Error member list */}
            {errorMembers.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold flex items-center gap-1.5 text-[var(--admin-status-danger-text)]">
                  <XCircle className="w-4 h-4" />
                  รายชื่อที่ error ({errorMembers.length} คน)
                </p>
                <ScrollArea className="h-52 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)]">
                  <AdminTable>
                    <AdminTableHeader>
                      <AdminTableRow>
                        <AdminTableHead>สมาชิก</AdminTableHead>
                        <AdminTableHead>Discord ID</AdminTableHead>
                        <AdminTableHead>คลาสที่พยายามเพิ่ม</AdminTableHead>
                        <AdminTableHead>เหตุผล</AdminTableHead>
                      </AdminTableRow>
                    </AdminTableHeader>
                    <AdminTableBody>
                      {errorMembers.map((m) => (
                        <AdminTableRow key={m.discord_user_id}>
                          <AdminTableCell className="font-medium text-sm">{m.username ?? '—'}</AdminTableCell>
                          <AdminTableCell className="font-mono text-xs text-[var(--admin-text-muted)]">{m.discord_user_id}</AdminTableCell>
                          <AdminTableCell><NewClassBadge roleId={m.new_role_id} /></AdminTableCell>
                          <AdminTableCell className="text-xs text-[var(--admin-status-danger-text)] max-w-xs truncate">
                            {m.error_message ?? '—'}
                          </AdminTableCell>
                        </AdminTableRow>
                      ))}
                    </AdminTableBody>
                  </AdminTable>
                </ScrollArea>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <Button variant="outline" className="h-9 rounded-[var(--admin-radius-control)] gap-2" onClick={() => { setStep('idle'); setSummary(null); }}>
                <RefreshCw className="w-4 h-4" />
                เริ่มใหม่ทั้งหมด
              </Button>
              {errorMembers.length > 0 && (
                <Button variant="outline" className="h-9 rounded-[var(--admin-radius-control)] gap-2 border-[var(--admin-status-warning-border)] text-[var(--admin-status-warning-text)] hover:bg-[var(--admin-status-warning-bg)]"
                  onClick={() => { setShowConfirm(true); setRetryMode(true); }}>
                  <RefreshCw className="w-4 h-4" />
                  รันใหม่เฉพาะที่ error ({errorMembers.length} คน)
                </Button>
              )}
              {execJobId && (
                <Button variant="outline" className="h-9 rounded-[var(--admin-radius-control)] gap-2" onClick={handleExportCsv}>
                  <DownloadCloud className="w-4 h-4" />
                  Export CSV
                </Button>
              )}
            </div>
          </div>
        </AdminPageSection>
      )}

      {/* ── Confirm dialog ───────────────────────────────────────── */}
      <AdminConfirmDialog
        open={showConfirm}
        onOpenChange={setShowConfirm}
        title={retryMode ? 'ยืนยัน: รันใหม่เฉพาะที่ error?' : 'ยืนยัน: เริ่มย้าย role จริง?'}
        description={
          retryMode ? (
            <span>ระบบจะพยายามเพิ่ม role ให้สมาชิกที่ error อีกครั้ง</span>
          ) : (
            <div className="space-y-1.5">
              <p>
                ระบบจะ <strong>เพิ่ม</strong> role คลาสใหม่ให้สมาชิก{' '}
                <strong>{summary?.to_assign ?? 0} คน</strong> โดยไม่ลบยศเก่าออก
              </p>
              <p className="text-[var(--admin-text-muted)] text-xs">
                การดำเนินการนี้ไม่สามารถ undo อัตโนมัติได้ แต่สามารถตรวจสอบย้อนหลังผ่าน log ได้
              </p>
            </div>
          )
        }
        confirmLabel={retryMode ? 'รันใหม่' : 'ยืนยัน เริ่มย้าย'}
        cancelLabel="ยกเลิก"
        onConfirm={() => handleExecute(retryMode)}
      />
    </div>
  );
}
