import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import imageCompression from 'browser-image-compression';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AdminPageSection,
  AdminFilterBar,
  AdminDataTable,
  AdminTable,
  AdminTableHeader,
  AdminTableBody,
  AdminTableRow,
  AdminTableHead,
  AdminTableCell,
  AdminStatusBadge,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminSkeletonCards,
  AdminSkeletonTable,
  type AdminStatusBadgeVariant,
} from '@/components/admin/ui';
import { ExamJsonImportDialog } from '@/components/admin/ExamJsonImportDialog';
import {
  Plus,
  Pencil,
  Trash2,
  Play,
  Square,
  Copy,
  FileJson,
  Radio,
  ClipboardCheck,
  History,
  ScrollText,
  Clock,
  ShieldAlert,
  CheckCircle2,
  Users,
  RefreshCw,
  Upload,
  Image as ImageIcon,
  ArrowLeft,
  Loader2,
  Volume2,
  VolumeX,
  Eye,
  XCircle,
} from 'lucide-react';

interface ExamSet {
  id: string;
  title: string;
  description: string;
  time_limit_minutes: number | null;
  pass_percentage: number;
  shuffle_questions: boolean;
  shuffle_choices: boolean;
  question_count: number;
  has_active_session: boolean;
  created_at: string;
  updated_at: string;
}

interface ExamQuestion {
  id: string;
  exam_set_id: string;
  sort_order: number;
  question_text: string;
  image_url: string | null;
  choices: [string, string, string, string];
  correct_index: number;
  created_at: string;
}

interface ActiveSession {
  id: string;
  exam_set_id: string;
  exam_title: string;
  session_label: string | null;
  started_by_name: string | null;
  started_at: string;
  current_code: string;
  participant_count: number;
}

interface LiveAttempt {
  id: string;
  session_id: string;
  exam_set_id: string;
  exam_title: string;
  proctor_name: string;
  session_label: string | null;
  username: string;
  discord_username: string | null;
  discord_id: string | null;
  avatar_url: string | null;
  current_question_index: number;
  total_questions: number;
  violation_count: number;
  latest_violation_type?: string | null;
  started_at: string;
  expires_at: string | null;
  last_active_at: string;
}

interface ResultRow {
  id: string;
  exam_set_id: string;
  exam_title: string;
  proctor_name: string;
  session_label: string | null;
  username: string;
  discord_username: string | null;
  discord_id: string | null;
  avatar_url: string | null;
  status: string;
  total_questions: number;
  score: number | null;
  percentage: number | null;
  passed: boolean | null;
  violation_count: number;
  duration_seconds: number | null;
  started_at: string;
  submitted_at: string | null;
}

interface ResultSummary {
  total_attempts: number;
  passed_count: number;
  failed_count: number;
  pass_rate: number;
  violation_auto_submit_count: number;
  avg_duration_seconds: number;
}

interface AuditLogRow {
  id: string;
  actor_name: string;
  action: string;
  target_type: string;
  target_label: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

interface AttemptDetailItem {
  number: number;
  question_id: string;
  question_text: string;
  image_url: string | null;
  choices: string[];
  selected_original_index: number | null;
  selected_text: string | null;
  correct_index: number | null;
  correct_text: string | null;
  is_correct: boolean;
  unanswered: boolean;
}

interface AttemptDetailData {
  attempt: {
    id: string;
    exam_title: string;
    proctor_name: string;
    session_label: string | null;
    username: string;
    discord_username: string | null;
    discord_id: string | null;
    avatar_url: string | null;
    status: string;
    score: number | null;
    total_questions: number;
    percentage: number | null;
    passed: boolean | null;
    violation_count: number;
    duration_seconds: number | null;
    submitted_at: string | null;
  };
  items: AttemptDetailItem[];
}

const ACTION_LABELS: Record<string, { label: string; variant: AdminStatusBadgeVariant }> = {
  create_set: { label: 'สร้างชุดข้อสอบ', variant: 'success' },
  update_set: { label: 'แก้ไขชุดข้อสอบ', variant: 'info' },
  delete_set: { label: 'ลบชุดข้อสอบ', variant: 'danger' },
  import_json_set: { label: 'นำเข้าชุด JSON', variant: 'info' },
  create_question: { label: 'เพิ่มคำถาม', variant: 'success' },
  update_question: { label: 'แก้ไขคำถาม', variant: 'info' },
  delete_question: { label: 'ลบคำถาม', variant: 'danger' },
  import_json_questions: { label: 'นำเข้าคำถาม JSON', variant: 'info' },
  start_session: { label: 'เริ่มรันรหัส', variant: 'warning' },
  stop_session: { label: 'หยุดรหัส', variant: 'neutral' },
};

const VIOLATION_TYPE_TH: Record<string, string> = {
  tab_switch: 'สลับแท็บหรือพับหน้าจอ',
  window_blur: 'สลับไปหน้าต่างอื่น',
  fullscreen_exit: 'ออกจากโหมดเต็มหน้าจอ',
  page_refresh: 'รีเฟรชหน้าเว็บ',
  print_screen: 'กดปุ่มแคปหน้าจอ',
  copy_attempt: 'พยายามคัดลอกข้อความ',
};

const SOUND_PREF_KEY = 'exam_proctor_sound_enabled';

function playProctorAlertSound(urgent = false) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = urgent ? [880, 1175, 880] : [880, 1175];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = urgent ? 'sawtooth' : 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.13);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore autoplay restriction if user hasn't interacted yet
  }
}

async function copyTextReliably(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext && document.hasFocus()) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('th-TH', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatDurationThai(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return '-';
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs} วิ`;
  if (secs === 0) return `${mins} นาที`;
  return `${mins} นาที ${secs} วิ`;
}

function formatAuditDetailsThai(log: AuditLogRow): string {
  const d = (log.details || {}) as Record<string, any>;
  switch (log.action) {
    case 'create_set': {
      const limit = d.time_limit_minutes ? `จำกัด ${d.time_limit_minutes} นาที` : 'ไม่จำกัดเวลา';
      const pass = d.pass_percentage !== undefined ? `เกณฑ์ผ่าน ${d.pass_percentage}%` : '';
      return [limit, pass].filter(Boolean).join(' • ') || 'สร้างชุดข้อสอบใหม่';
    }
    case 'update_set': {
      const before = d.before as Record<string, any> | null;
      const after = d.after as Record<string, any> | null;
      const parts: string[] = [];
      if (before && after) {
        if (before.title !== after.title) parts.push(`เปลี่ยนชื่อเป็น "${after.title}"`);
        if (before.time_limit_minutes !== after.time_limit_minutes) {
          const oldT = before.time_limit_minutes ? `${before.time_limit_minutes} นาที` : 'ไม่จำกัด';
          const newT = after.time_limit_minutes ? `${after.time_limit_minutes} นาที` : 'ไม่จำกัด';
          parts.push(`เวลา ${oldT} → ${newT}`);
        }
        if (before.pass_percentage !== after.pass_percentage) {
          parts.push(`เกณฑ์ผ่าน ${before.pass_percentage}% → ${after.pass_percentage}%`);
        }
      }
      return parts.length > 0 ? parts.join(' • ') : 'อัปเดตการตั้งค่าชุดข้อสอบ';
    }
    case 'delete_set':
      return d.archived_due_to_history
        ? 'ซ่อนชุดข้อสอบ (เก็บประวัติผลสอบเดิมไว้)'
        : 'ลบชุดข้อสอบถาวร';
    case 'import_json_set':
      return `สร้างชุดใหม่และนำเข้าคำถาม ${d.imported_count ?? 0} ข้อ`;
    case 'import_json_questions':
      return `เพิ่มคำถามเข้าชุด ${d.imported_count ?? 0} ข้อ`;
    case 'create_question':
      return 'เพิ่มคำถาม 4 ตัวเลือกใหม่';
    case 'update_question': {
      const letters = ['A', 'B', 'C', 'D'];
      const ans = typeof d.correct_index === 'number' ? letters[d.correct_index] : null;
      return ans ? `แก้ไขคำถาม (เฉลยข้อ ${ans})` : 'แก้ไขข้อความหรือตัวเลือกคำถาม';
    }
    case 'delete_question':
      return 'ลบคำถามออกจากชุดข้อสอบ';
    case 'start_session':
      return d.session_label ? `รอบสอบ: ${d.session_label}` : 'เปิดรันรหัสเข้าสอบ 6 หลัก';
    case 'stop_session':
      return d.session_label ? `ปิดรับรหัส (รอบสอบ: ${d.session_label})` : 'ปิดรับรหัสเข้าสอบแล้ว';
    default:
      return '-';
  }
}

const controlInputClass =
  'h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)]';

const outlineBtnClass =
  'h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)] hover:bg-[var(--admin-surface-subtle)]';

export function ExamsManagement() {
  const [activeTab, setActiveTab] = useState<'sets' | 'live' | 'results' | 'audit'>('sets');

  // Sets & Questions
  const [sets, setSets] = useState<ExamSet[]>([]);
  const [loadingSets, setLoadingSets] = useState(true);
  const [selectedSet, setSelectedSet] = useState<ExamSet | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  // Set Modal
  const [setDialogOpen, setSetDialogOpen] = useState(false);
  const [editingSet, setEditingSet] = useState<ExamSet | null>(null);
  const [setForm, setSetForm] = useState({
    title: '',
    description: '',
    time_limit_minutes: '15',
    pass_percentage: '70',
    shuffle_questions: true,
    shuffle_choices: true,
  });
  const [savingSet, setSavingSet] = useState(false);

  // Question Modal
  const [qDialogOpen, setQDialogOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<ExamQuestion | null>(null);
  const [qForm, setQForm] = useState({
    question_text: '',
    image_url: '',
    choices: ['', '', '', ''] as [string, string, string, string],
    correct_index: 0,
  });
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'set' | 'question'; id: string; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // JSON Import Dialog
  const [jsonDialogOpen, setJsonDialogOpen] = useState(false);

  // Live Control & Monitor + Proctor Alert Sound
  const [startSetId, setStartSetId] = useState<string>('');
  const [sessionLabel, setSessionLabel] = useState<string>('');
  const [startingSession, setStartingSession] = useState(false);
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [liveAttempts, setLiveAttempts] = useState<LiveAttempt[]>([]);
  const [slotExpiresAtMs, setSlotExpiresAtMs] = useState<number>(0);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(30);
  const [loadingLive, setLoadingLive] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SOUND_PREF_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const prevViolationMapRef = useRef<Map<string, number>>(new Map());
  const liveInitializedRef = useRef<boolean>(false);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      localStorage.setItem(SOUND_PREF_KEY, soundEnabled ? '1' : '0');
    } catch {
      // ignore
    }
  }, [soundEnabled]);

  // Results & History (with real filters)
  const [resultFilterSetId, setResultFilterSetId] = useState<string>('all');
  const [resultFilterProctor, setResultFilterProctor] = useState<string>('all');
  const [resultDateFrom, setResultDateFrom] = useState<string>('');
  const [resultDateTo, setResultDateTo] = useState<string>('');
  const [proctors, setProctors] = useState<string[]>([]);
  const [resultSummary, setResultSummary] = useState<ResultSummary>({
    total_attempts: 0,
    passed_count: 0,
    failed_count: 0,
    pass_rate: 0,
    violation_auto_submit_count: 0,
    avg_duration_seconds: 0,
  });
  const [results, setResults] = useState<ResultRow[]>([]);
  const [loadingResults, setLoadingResults] = useState(false);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Attempt Detail Modal (view wrong/right answers + correct answer key)
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [attemptDetail, setAttemptDetail] = useState<AttemptDetailData | null>(null);
  const [detailFilter, setDetailFilter] = useState<'wrong' | 'all'>('wrong');

  const invokeExamApi = useCallback(async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke('exam-api', { body });
    if (error) {
      const msg = await getEdgeFunctionErrorMessage(error, 'ไม่สามารถเชื่อมต่อระบบแบบทดสอบได้');
      throw new Error(msg);
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data;
  }, []);

  const notifyProctorViolation = useCallback(
    (takerName: string, violationCount: number, violationType?: string | null, isAutoSubmitted = false) => {
      const reasonTh = violationType ? (VIOLATION_TYPE_TH[violationType] || violationType) : 'พบพฤติกรรมผิดปกติ';
      if (isAutoSubmitted || violationCount > 3) {
        toast.error(`🚨 ${takerName} ถูกตัดจบข้อสอบอัตโนมัติ (${reasonTh} — เกิน 3 ครั้ง)`, {
          duration: 9000,
        });
        if (soundEnabledRef.current) playProctorAlertSound(true);
      } else {
        toast.error(`⚠️ เตือนผู้คุมสอบ: ${takerName} ${reasonTh} (ครั้งที่ ${violationCount}/3)`, {
          duration: 7000,
        });
        if (soundEnabledRef.current) playProctorAlertSound(false);
      }
    },
    [],
  );

  const fetchSets = useCallback(async () => {
    setLoadingSets(true);
    try {
      const data = await invokeExamApi({ action: 'admin_list_sets' });
      const list = (data.sets ?? []) as ExamSet[];
      setSets(list);
      if (selectedSet) {
        const refreshed = list.find((s) => s.id === selectedSet.id);
        if (refreshed) setSelectedSet(refreshed);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'โหลดชุดข้อสอบไม่สำเร็จ');
    } finally {
      setLoadingSets(false);
    }
  }, [invokeExamApi, selectedSet]);

  const fetchQuestions = useCallback(
    async (examSetId: string) => {
      setLoadingQuestions(true);
      try {
        const data = await invokeExamApi({ action: 'admin_list_questions', exam_set_id: examSetId });
        setQuestions((data.questions ?? []) as ExamQuestion[]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'โหลดคำถามไม่สำเร็จ');
      } finally {
        setLoadingQuestions(false);
      }
    },
    [invokeExamApi],
  );

  const fetchLiveState = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingLive(true);
      try {
        const data = await invokeExamApi({ action: 'admin_get_live_state' });
        const nextSessions = (data.active_sessions ?? []) as ActiveSession[];
        const nextAttempts = (data.live_attempts ?? []) as LiveAttempt[];

        // Detect new violations on polling/refresh as fallback if Realtime missed an event
        if (liveInitializedRef.current) {
          for (const a of nextAttempts) {
            const prevCount = prevViolationMapRef.current.get(a.id) ?? 0;
            if (a.violation_count > prevCount) {
              notifyProctorViolation(
                a.discord_username || a.username,
                a.violation_count,
                a.latest_violation_type,
                false,
              );
            }
          }
        }
        const nextMap = new Map<string, number>();
        for (const a of nextAttempts) nextMap.set(a.id, a.violation_count);
        prevViolationMapRef.current = nextMap;
        liveInitializedRef.current = true;

        setActiveSessions(nextSessions);
        setLiveAttempts(nextAttempts);
        if (typeof data.server_now_ms === 'number' && typeof data.slot_expires_at_ms === 'number') {
          setServerOffsetMs(data.server_now_ms - Date.now());
          setSlotExpiresAtMs(data.slot_expires_at_ms);
        }
      } catch (err) {
        if (!silent) {
          toast.error(err instanceof Error ? err.message : 'โหลดสถานะห้องสอบไม่สำเร็จ');
        }
      } finally {
        if (!silent) setLoadingLive(false);
      }
    },
    [invokeExamApi, notifyProctorViolation],
  );

  const fetchResults = useCallback(
    async (opts?: {
      examSetId?: string;
      proctorName?: string;
      dateFrom?: string;
      dateTo?: string;
    }) => {
      const setId = opts?.examSetId ?? resultFilterSetId;
      const proctor = opts?.proctorName ?? resultFilterProctor;
      const from = opts?.dateFrom ?? resultDateFrom;
      const to = opts?.dateTo ?? resultDateTo;

      setLoadingResults(true);
      try {
        const data = await invokeExamApi({
          action: 'admin_get_results',
          exam_set_id: setId,
          proctor_name: proctor,
          date_from: from || undefined,
          date_to: to || undefined,
          limit: 150,
        });
        setProctors((data.proctors ?? []) as string[]);
        setResultSummary(data.summary);
        setResults((data.results ?? []) as ResultRow[]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'โหลดประวัติผลสอบไม่สำเร็จ');
      } finally {
        setLoadingResults(false);
      }
    },
    [invokeExamApi, resultFilterSetId, resultFilterProctor, resultDateFrom, resultDateTo],
  );

  const fetchAuditLogs = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const data = await invokeExamApi({ action: 'admin_get_audit_logs', limit: 150 });
      setAuditLogs((data.logs ?? []) as AuditLogRow[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'โหลดประวัติการแก้ไขไม่สำเร็จ');
    } finally {
      setLoadingAudit(false);
    }
  }, [invokeExamApi]);

  useEffect(() => {
    fetchSets();
  }, []);

  useEffect(() => {
    if (activeTab === 'live') {
      liveInitializedRef.current = false;
      fetchLiveState();
    } else if (activeTab === 'results') {
      fetchResults();
    } else if (activeTab === 'audit') {
      fetchAuditLogs();
    }
  }, [activeTab]);

  // 30-second countdown timer for rotating 6-digit codes
  useEffect(() => {
    if (activeTab !== 'live' || activeSessions.length === 0 || !slotExpiresAtMs) {
      setSecondsLeft(30);
      return;
    }

    let triggeredRefresh = false;
    const tick = () => {
      const approxServerNow = Date.now() + serverOffsetMs;
      const remainMs = slotExpiresAtMs - approxServerNow;
      const secs = Math.max(0, Math.ceil(remainMs / 1000));
      setSecondsLeft(secs);
      if (remainMs <= 0 && !triggeredRefresh) {
        triggeredRefresh = true;
        fetchLiveState(true);
      }
    };

    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [activeTab, activeSessions.length, slotExpiresAtMs, serverOffsetMs, fetchLiveState]);

  // Supabase Realtime subscription for Live Monitor + Instant Violation Alert & Sound
  useEffect(() => {
    if (activeTab !== 'live') return;

    const channel = supabase
      .channel('admin-exam-live-monitor')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'exam_attempts' },
        (payload: any) => {
          const newRow = payload?.new;
          if (newRow && newRow.id) {
            const prevCount = prevViolationMapRef.current.get(newRow.id) ?? 0;
            const nextCount = Number(newRow.violation_count ?? 0);
            const isAutoViolation = newRow.status === 'auto_submitted_violation';

            if (nextCount > prevCount || (isAutoViolation && prevCount <= 3)) {
              const events = Array.isArray(newRow.violation_events) ? newRow.violation_events : [];
              const latest = events.length > 0 ? events[events.length - 1] : null;
              prevViolationMapRef.current.set(newRow.id, nextCount);
              notifyProctorViolation(
                newRow.discord_username || newRow.username || 'ผู้เข้าสอบ',
                nextCount,
                latest?.type ?? null,
                isAutoViolation,
              );
            }
          }
          fetchLiveState(true);
        },
      )
      .subscribe();

    const fallbackPoll = window.setInterval(() => {
      fetchLiveState(true);
    }, 10000);

    return () => {
      window.clearInterval(fallbackPoll);
      supabase.removeChannel(channel);
    };
  }, [activeTab, fetchLiveState, notifyProctorViolation]);

  // Handlers: Exam Set CRUD
  const openCreateSet = () => {
    setEditingSet(null);
    setSetForm({
      title: '',
      description: '',
      time_limit_minutes: '15',
      pass_percentage: '70',
      shuffle_questions: true,
      shuffle_choices: true,
    });
    setSetDialogOpen(true);
  };

  const openEditSet = (set: ExamSet) => {
    setEditingSet(set);
    setSetForm({
      title: set.title,
      description: set.description ?? '',
      time_limit_minutes: set.time_limit_minutes ? String(set.time_limit_minutes) : '',
      pass_percentage: String(set.pass_percentage ?? 70),
      shuffle_questions: set.shuffle_questions,
      shuffle_choices: set.shuffle_choices,
    });
    setSetDialogOpen(true);
  };

  const handleSaveSet = async () => {
    if (!setForm.title.trim()) {
      toast.error('กรุณากรอกชื่อชุดข้อสอบ');
      return;
    }
    setSavingSet(true);
    try {
      await invokeExamApi({
        action: 'admin_save_set',
        id: editingSet?.id,
        title: setForm.title.trim(),
        description: setForm.description.trim(),
        time_limit_minutes: setForm.time_limit_minutes.trim() ? Number(setForm.time_limit_minutes) : null,
        pass_percentage: Number(setForm.pass_percentage) || 0,
        shuffle_questions: setForm.shuffle_questions,
        shuffle_choices: setForm.shuffle_choices,
      });
      toast.success(editingSet ? 'แก้ไขชุดข้อสอบแล้ว' : 'สร้างชุดข้อสอบแล้ว');
      setSetDialogOpen(false);
      await fetchSets();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'บันทึกชุดข้อสอบไม่สำเร็จ');
    } finally {
      setSavingSet(false);
    }
  };

  // Handlers: Question CRUD
  const openQuestionEditor = (set: ExamSet) => {
    setSelectedSet(set);
    fetchQuestions(set.id);
  };

  const openCreateQuestion = () => {
    setEditingQuestion(null);
    setQForm({
      question_text: '',
      image_url: '',
      choices: ['', '', '', ''],
      correct_index: 0,
    });
    setQDialogOpen(true);
  };

  const openEditQuestion = (q: ExamQuestion) => {
    setEditingQuestion(q);
    setQForm({
      question_text: q.question_text,
      image_url: q.image_url ?? '',
      choices: [
        q.choices[0] ?? '',
        q.choices[1] ?? '',
        q.choices[2] ?? '',
        q.choices[3] ?? '',
      ],
      correct_index: q.correct_index,
    });
    setQDialogOpen(true);
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('รูปภาพต้องมีขนาดไม่เกิน 5MB');
      return;
    }
    setUploadingImage(true);
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 0.4,
        maxWidthOrHeight: 1600,
        fileType: 'image/webp',
        useWebWorker: true,
      });
      const filePath = `questions/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
      const { error: uploadError } = await supabase.storage
        .from('exam-images')
        .upload(filePath, compressed, {
          contentType: 'image/webp',
          cacheControl: '31536000',
          upsert: false,
        });
      if (uploadError) throw uploadError;

      const { data: pub } = supabase.storage.from('exam-images').getPublicUrl(filePath);
      setQForm((prev) => ({ ...prev, image_url: pub.publicUrl }));
      toast.success('อัปโหลดรูปภาพแล้ว');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'อัปโหลดรูปภาพไม่สำเร็จ');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSaveQuestion = async () => {
    if (!selectedSet) return;
    if (!qForm.question_text.trim()) {
      toast.error('กรุณากรอกข้อความคำถาม');
      return;
    }
    if (qForm.choices.some((c) => !c.trim())) {
      toast.error('กรุณากรอกตัวเลือกให้ครบทั้ง 4 ข้อ');
      return;
    }

    setSavingQuestion(true);
    try {
      await invokeExamApi({
        action: 'admin_save_question',
        id: editingQuestion?.id,
        exam_set_id: selectedSet.id,
        question_text: qForm.question_text.trim(),
        image_url: qForm.image_url.trim() || null,
        choices: qForm.choices.map((c) => c.trim()),
        correct_index: qForm.correct_index,
      });
      toast.success(editingQuestion ? 'แก้ไขคำถามแล้ว' : 'เพิ่มคำถามแล้ว');
      setQDialogOpen(false);
      await Promise.all([fetchQuestions(selectedSet.id), fetchSets()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'บันทึกคำถามไม่สำเร็จ');
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'set') {
        await invokeExamApi({ action: 'admin_delete_set', id: deleteTarget.id });
        toast.success('ลบชุดข้อสอบแล้ว');
        if (selectedSet?.id === deleteTarget.id) setSelectedSet(null);
        await fetchSets();
      } else {
        await invokeExamApi({ action: 'admin_delete_question', id: deleteTarget.id });
        toast.success('ลบคำถามแล้ว');
        if (selectedSet) {
          await Promise.all([fetchQuestions(selectedSet.id), fetchSets()]);
        }
      }
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'ลบไม่สำเร็จ');
    } finally {
      setDeleting(false);
    }
  };

  // Handlers: Session Start / Stop
  const handleStartSession = async () => {
    if (!startSetId) {
      toast.error('กรุณาเลือกชุดข้อสอบ');
      return;
    }
    setStartingSession(true);
    try {
      await invokeExamApi({
        action: 'admin_start_session',
        exam_set_id: startSetId,
        session_label: sessionLabel.trim() || null,
      });
      toast.success('เริ่มรันรหัส 6 หลักแล้ว');
      setSessionLabel('');
      await Promise.all([fetchLiveState(), fetchSets()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'เริ่มรันรหัสไม่สำเร็จ');
    } finally {
      setStartingSession(false);
    }
  };

  const handleStopSession = async (sessionId: string) => {
    try {
      await invokeExamApi({ action: 'admin_stop_session', session_id: sessionId });
      toast.success('หยุดรหัสแล้ว (คนที่เข้าห้องสอบไปแล้วสามารถทำต่อจนส่งได้)');
      await Promise.all([fetchLiveState(), fetchSets()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'หยุดรหัสไม่สำเร็จ');
    }
  };

  const copyCode = async (code: string) => {
    const ok = await copyTextReliably(code);
    if (ok) {
      toast.success(`คัดลอกรหัส ${code} แล้ว`);
    } else {
      toast.error('ไม่สามารถคัดลอกได้');
    }
  };

  const openAttemptDetail = async (attemptId: string) => {
    setDetailDialogOpen(true);
    setLoadingDetail(true);
    setAttemptDetail(null);
    try {
      const data = await invokeExamApi({
        action: 'admin_get_attempt_detail',
        attempt_id: attemptId,
      });
      const detail = data as AttemptDetailData;
      setAttemptDetail(detail);
      const wrongCount = (detail.items ?? []).filter((it) => !it.is_correct).length;
      setDetailFilter(wrongCount > 0 ? 'wrong' : 'all');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'โหลดรายละเอียดคำตอบไม่สำเร็จ');
      setDetailDialogOpen(false);
    } finally {
      setLoadingDetail(false);
    }
  };

  const simpleSetOptions = useMemo(
    () => sets.map((s) => ({ id: s.id, title: s.title })),
    [sets],
  );

  const hasResultFilters =
    resultFilterSetId !== 'all' ||
    resultFilterProctor !== 'all' ||
    Boolean(resultDateFrom) ||
    Boolean(resultDateTo);

  return (
    <AdminPageSection
      icon={ClipboardCheck}
      title="จัดการแบบทดสอบ"
      description="สร้างชุดข้อสอบ รันรหัสเข้าสอบ 6 หลัก และตรวจผลสอบสมาชิก"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className={outlineBtnClass} onClick={() => setJsonDialogOpen(true)}>
            <FileJson className="w-4 h-4 mr-1.5 text-[var(--admin-accent-amber)]" />
            นำเข้า JSON
          </Button>
          <Button
            size="sm"
            className="h-9 rounded-[var(--admin-radius-control)]"
            onClick={openCreateSet}
          >
            <Plus className="w-4 h-4 mr-1.5" />
            สร้างชุดข้อสอบ
          </Button>
        </div>
      }
    >
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="space-y-5">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto gap-1 p-1 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-subtle)]">
          <TabsTrigger
            value="sets"
            className="gap-1.5 py-2 text-xs sm:text-sm font-medium rounded-[10px] text-[var(--admin-text-muted)] data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs"
          >
            <ClipboardCheck className="w-4 h-4" />
            ชุดข้อสอบ ({sets.length})
          </TabsTrigger>
          <TabsTrigger
            value="live"
            className="gap-1.5 py-2 text-xs sm:text-sm font-medium rounded-[10px] text-[var(--admin-text-muted)] data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs"
          >
            <Radio className={`w-4 h-4 ${activeSessions.length > 0 ? 'text-[var(--admin-status-success)] animate-pulse' : ''}`} />
            เปิดรหัสสอบ
            {liveAttempts.length > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[var(--admin-accent-amber-soft)] text-[var(--admin-accent-amber)]">
                {liveAttempts.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="results"
            className="gap-1.5 py-2 text-xs sm:text-sm font-medium rounded-[10px] text-[var(--admin-text-muted)] data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs"
          >
            <History className="w-4 h-4" />
            ผลสอบ
          </TabsTrigger>
          <TabsTrigger
            value="audit"
            className="gap-1.5 py-2 text-xs sm:text-sm font-medium rounded-[10px] text-[var(--admin-text-muted)] data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs"
          >
            <ScrollText className="w-4 h-4" />
            ประวัติการแก้ไข
          </TabsTrigger>
        </TabsList>

        {/* ================================================================ */}
        {/* TAB 1: EXAM SETS & QUESTIONS                                     */}
        {/* ================================================================ */}
        <TabsContent value="sets" className="space-y-4 mt-0">
          {!selectedSet ? (
            loadingSets ? (
              <AdminSkeletonCards count={3} />
            ) : sets.length === 0 ? (
              <div className="rounded-[var(--admin-radius-card)] border border-dashed border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]/60">
                <AdminEmptyState
                  icon={ClipboardCheck}
                  title="ยังไม่มีชุดข้อสอบ"
                  description="สร้างชุดข้อสอบใหม่ หรือนำเข้าไฟล์ JSON เพื่อเริ่มใช้งาน"
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button variant="outline" size="sm" className={outlineBtnClass} onClick={() => setJsonDialogOpen(true)}>
                        <FileJson className="w-4 h-4 mr-1.5 text-[var(--admin-accent-amber)]" />
                        นำเข้า JSON
                      </Button>
                      <Button size="sm" className="h-9 rounded-[var(--admin-radius-control)]" onClick={openCreateSet}>
                        <Plus className="w-4 h-4 mr-1.5" />
                        สร้างชุดข้อสอบ
                      </Button>
                    </div>
                  }
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {sets.map((set) => (
                  <div
                    key={set.id}
                    className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-4 flex flex-col justify-between gap-4 transition-colors hover:border-[var(--admin-accent-amber)]/50"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-sm sm:text-base text-[var(--admin-text-heading)] leading-snug">
                          {set.title}
                        </h3>
                        {set.has_active_session && (
                          <AdminStatusBadge variant="success" size="sm" showDefaultIcon={false}>
                            กำลังรันรหัส
                          </AdminStatusBadge>
                        )}
                      </div>
                      {set.description && (
                        <p className="text-xs text-[var(--admin-text-muted)] line-clamp-2 leading-relaxed">
                          {set.description}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-1.5">
                        <AdminStatusBadge variant="neutral" size="sm" showDefaultIcon={false}>
                          {set.question_count} ข้อ
                        </AdminStatusBadge>
                        <AdminStatusBadge
                          variant="neutral"
                          size="sm"
                          showDefaultIcon={false}
                          icon={<Clock className="w-3 h-3" />}
                        >
                          {set.time_limit_minutes ? `${set.time_limit_minutes} นาที` : 'ไม่จำกัดเวลา'}
                        </AdminStatusBadge>
                        <AdminStatusBadge variant="warning" size="sm" showDefaultIcon={false}>
                          ผ่าน {set.pass_percentage}%
                        </AdminStatusBadge>
                        {set.shuffle_questions && (
                          <AdminStatusBadge variant="neutral" size="sm" showDefaultIcon={false}>
                            สุ่มข้อ
                          </AdminStatusBadge>
                        )}
                        {set.shuffle_choices && (
                          <AdminStatusBadge variant="neutral" size="sm" showDefaultIcon={false}>
                            สุ่มช้อยส์
                          </AdminStatusBadge>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-[var(--admin-border-subtle)]">
                        <Button
                          size="sm"
                          className="flex-1 h-9 rounded-[var(--admin-radius-control)]"
                          onClick={() => openQuestionEditor(set)}
                        >
                          จัดการคำถาม ({set.question_count})
                        </Button>
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-9 w-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                          onClick={() => openEditSet(set)}
                          title="แก้ไขชุดข้อสอบ"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-9 w-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-status-danger)] hover:bg-[var(--admin-status-danger-bg)]"
                          onClick={() =>
                            setDeleteTarget({ type: 'set', id: set.id, label: set.title })
                          }
                          title="ลบชุดข้อสอบ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            /* Question Manager */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-4">
                <div className="flex items-center gap-3 min-w-0">
                  <Button
                    variant="outline"
                    size="sm"
                    className={outlineBtnClass}
                    onClick={() => {
                      setSelectedSet(null);
                      setQuestions([]);
                    }}
                  >
                    <ArrowLeft className="w-4 h-4 mr-1.5" />
                    กลับ
                  </Button>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm sm:text-base text-[var(--admin-text-heading)] truncate">
                      {selectedSet.title}
                    </h3>
                    <p className="text-xs text-[var(--admin-text-muted)]">
                      {questions.length} ข้อ •{' '}
                      {selectedSet.time_limit_minutes
                        ? `${selectedSet.time_limit_minutes} นาที`
                        : 'ไม่จำกัดเวลา'}{' '}
                      • เกณฑ์ผ่าน {selectedSet.pass_percentage}%
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" className={outlineBtnClass} onClick={() => setJsonDialogOpen(true)}>
                    <FileJson className="w-4 h-4 mr-1.5 text-[var(--admin-accent-amber)]" />
                    นำเข้า JSON
                  </Button>
                  <Button size="sm" className="h-9 rounded-[var(--admin-radius-control)]" onClick={openCreateQuestion}>
                    <Plus className="w-4 h-4 mr-1.5" />
                    เพิ่มคำถาม
                  </Button>
                </div>
              </div>

              {loadingQuestions ? (
                <AdminSkeletonTable rows={4} columns={3} />
              ) : questions.length === 0 ? (
                <div className="rounded-[var(--admin-radius-card)] border border-dashed border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]/60">
                  <AdminEmptyState
                    icon={ClipboardCheck}
                    title="ยังไม่มีคำถามในชุดนี้"
                    description="เพิ่มคำถามทีละข้อ หรือนำเข้าคำถามจาก JSON"
                    action={
                      <Button size="sm" className="h-9 rounded-[var(--admin-radius-control)]" onClick={openCreateQuestion}>
                        <Plus className="w-4 h-4 mr-1.5" />
                        เพิ่มคำถามข้อแรก
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-2 flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <AdminStatusBadge variant="warning" size="sm" showDefaultIcon={false}>
                              ข้อที่ {idx + 1}
                            </AdminStatusBadge>
                            {q.image_url && (
                              <AdminStatusBadge
                                variant="neutral"
                                size="sm"
                                showDefaultIcon={false}
                                icon={<ImageIcon className="w-3 h-3" />}
                              >
                                มีรูปภาพ
                              </AdminStatusBadge>
                            )}
                          </div>
                          <p className="font-medium text-sm text-[var(--admin-text-body)] whitespace-pre-wrap leading-relaxed">
                            {q.question_text}
                          </p>
                          {q.image_url && (
                            <img
                              src={q.image_url}
                              alt={`ข้อที่ ${idx + 1}`}
                              className="max-h-40 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)] object-contain bg-[var(--admin-surface-subtle)]/40"
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
                            onClick={() => openEditQuestion(q)}
                            title="แก้ไขคำถาม"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-status-danger)] hover:bg-[var(--admin-status-danger-bg)]"
                            onClick={() =>
                              setDeleteTarget({
                                type: 'question',
                                id: q.id,
                                label: `ข้อที่ ${idx + 1}: ${q.question_text.slice(0, 40)}`,
                              })
                            }
                            title="ลบคำถาม"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.choices.map((choice, cIdx) => {
                          const isCorrect = cIdx === q.correct_index;
                          return (
                            <div
                              key={cIdx}
                              className={`flex items-center gap-2 px-3 py-2 rounded-[var(--admin-radius-control)] border text-xs ${
                                isCorrect
                                  ? 'border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success)] font-semibold'
                                  : 'border-[var(--admin-border-subtle)] bg-[var(--admin-surface-subtle)]/50 text-[var(--admin-text-muted)]'
                              }`}
                            >
                              <span className="font-bold">{['A', 'B', 'C', 'D'][cIdx]}.</span>
                              <span className="flex-1">{choice}</span>
                              {isCorrect && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB 2: ROTATING 6-DIGIT CODE CONTROL & LIVE MONITOR              */}
        {/* ================================================================ */}
        <TabsContent value="live" className="space-y-5 mt-0">
          {/* Start New Session Box */}
          <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-4 sm:p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--admin-text-heading)]">เปิดรหัสเข้าสอบ</h3>
              <p className="text-xs text-[var(--admin-text-muted)] mt-0.5">
                รหัส 6 หลักจะเปลี่ยนใหม่ทุก 30 วินาที และบันทึกผู้กดเปิดรหัสเป็นผู้คุมสอบอัตโนมัติ
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">ชุดข้อสอบ</Label>
                <Select value={startSetId} onValueChange={setStartSetId}>
                  <SelectTrigger className={controlInputClass}>
                    <SelectValue placeholder="เลือกชุดข้อสอบ..." />
                  </SelectTrigger>
                  <SelectContent>
                    {sets.map((s) => (
                      <SelectItem key={s.id} value={s.id} disabled={s.question_count === 0}>
                        {s.title} ({s.question_count} ข้อ)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">ชื่อรอบสอบ (ไม่บังคับ)</Label>
                <Input
                  value={sessionLabel}
                  onChange={(e) => setSessionLabel(e.target.value)}
                  placeholder="เช่น รอบคัดเลือกทีมงาน"
                  className={controlInputClass}
                />
              </div>
              <Button
                className="h-9 rounded-[var(--admin-radius-control)]"
                onClick={handleStartSession}
                disabled={startingSession || !startSetId}
              >
                {startingSession ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Play className="w-4 h-4 mr-1.5" />
                )}
                เริ่มรันรหัส
              </Button>
            </div>
          </div>

          {/* Active Sessions Grid */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-[var(--admin-text-heading)] flex items-center gap-2">
                <Radio className="w-4 h-4 text-[var(--admin-status-success)]" />
                ห้องที่กำลังเปิดรหัส ({activeSessions.length})
              </h3>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className={outlineBtnClass}
                  onClick={() => {
                    const next = !soundEnabled;
                    setSoundEnabled(next);
                    if (next) {
                      playProctorAlertSound(false);
                      toast.success('เปิดเสียงแจ้งเตือนเมื่อพบความผิดปกติแล้ว');
                    } else {
                      toast.info('ปิดเสียงแจ้งเตือนแล้ว');
                    }
                  }}
                >
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4 mr-1.5 text-[var(--admin-accent-amber)]" />
                  ) : (
                    <VolumeX className="w-4 h-4 mr-1.5 text-[var(--admin-text-muted)]" />
                  )}
                  {soundEnabled ? 'เสียงเตือน: เปิด' : 'เสียงเตือน: ปิด'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className={outlineBtnClass}
                  onClick={() => fetchLiveState()}
                  disabled={loadingLive}
                >
                  <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingLive ? 'animate-spin' : ''}`} />
                  รีเฟรช
                </Button>
              </div>
            </div>

            {activeSessions.length === 0 ? (
              <div className="rounded-[var(--admin-radius-card)] border border-dashed border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]/60 py-8 text-center text-xs text-[var(--admin-text-muted)]">
                ยังไม่มีห้องสอบที่เปิดรหัส เลือกชุดข้อสอบด้านบนแล้วกด &quot;เริ่มรันรหัส&quot;
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeSessions.map((session) => {
                  const pct = Math.max(0, Math.min(100, (secondsLeft / 30) * 100));
                  return (
                    <div
                      key={session.id}
                      className="rounded-[var(--admin-radius-card)] border border-[var(--admin-status-success-border)] bg-[var(--admin-surface-card)] p-4 sm:p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-sm sm:text-base text-[var(--admin-text-heading)] truncate">
                            {session.exam_title}
                          </p>
                          {session.session_label && (
                            <p className="text-xs text-[var(--admin-text-muted)]">{session.session_label}</p>
                          )}
                          <p className="text-[11px] text-[var(--admin-text-muted)] mt-0.5">
                            ผู้คุมสอบ: <span className="font-semibold text-[var(--admin-text-body)]">{session.started_by_name || 'ทีมงาน'}</span> • เข้าสอบแล้ว {session.participant_count} คน
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-8 rounded-[var(--admin-radius-control)] shrink-0"
                          onClick={() => handleStopSession(session.id)}
                        >
                          <Square className="w-3.5 h-3.5 mr-1" />
                          หยุดรหัส
                        </Button>
                      </div>

                      <div className="rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)]/60 px-4 py-3 flex items-center justify-between gap-3">
                        <div className="font-mono text-3xl sm:text-4xl font-black tracking-[0.26em] text-[var(--admin-accent-amber)] select-all">
                          {session.current_code}
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className={outlineBtnClass}
                          onClick={() => copyCode(session.current_code)}
                        >
                          <Copy className="w-4 h-4 mr-1.5" />
                          คัดลอก
                        </Button>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-[var(--admin-text-muted)]">
                          <span>เปลี่ยนรหัสในอีก</span>
                          <span className="font-semibold text-[var(--admin-text-body)]">{secondsLeft} วินาที</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[var(--admin-surface-subtle)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--admin-status-success)] transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Takers Table */}
          <div className="space-y-3">
            <h3 className="font-bold text-sm text-[var(--admin-text-heading)] flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--admin-accent-amber)]" />
              กำลังทำข้อสอบ ({liveAttempts.length} คน)
            </h3>

            <AdminDataTable
              isEmpty={liveAttempts.length === 0}
              emptyState={
                <AdminEmptyState
                  icon={Users}
                  title="ยังไม่มีผู้กำลังทำข้อสอบ"
                  description="เมื่อสมาชิกกรอกรหัส 6 หลักเข้าสอบ รายชื่อและข้อที่ทำอยู่จะแสดงที่นี่"
                />
              }
            >
              <AdminTable>
                <AdminTableHeader>
                  <AdminTableRow>
                    <AdminTableHead>ผู้เข้าสอบ</AdminTableHead>
                    <AdminTableHead>ชุดข้อสอบ</AdminTableHead>
                    <AdminTableHead>ผู้คุมสอบ</AdminTableHead>
                    <AdminTableHead>กำลังทำข้อที่</AdminTableHead>
                    <AdminTableHead>เตือนโกง</AdminTableHead>
                    <AdminTableHead>เริ่มเมื่อ</AdminTableHead>
                  </AdminTableRow>
                </AdminTableHeader>
                <AdminTableBody>
                  {liveAttempts.map((a) => {
                    const currentQ = Math.min(a.total_questions, (a.current_question_index ?? 0) + 1);
                    const progressPct =
                      a.total_questions > 0 ? Math.round((currentQ / a.total_questions) * 100) : 0;
                    return (
                      <AdminTableRow key={a.id}>
                        <AdminTableCell>
                          <div className="flex items-center gap-2.5">
                            <Avatar className="w-8 h-8">
                              <AvatarImage src={a.avatar_url || undefined} />
                              <AvatarFallback>{a.username?.slice(0, 2) || 'U'}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="font-medium text-sm text-[var(--admin-text-body)] truncate">
                                {a.discord_username || a.username}
                              </p>
                              {a.discord_id && (
                                <p className="text-[11px] text-[var(--admin-text-muted)] font-mono">
                                  {a.discord_id}
                                </p>
                              )}
                            </div>
                          </div>
                        </AdminTableCell>
                        <AdminTableCell className="text-sm">{a.exam_title}</AdminTableCell>
                        <AdminTableCell className="text-xs font-medium text-[var(--admin-text-body)]">
                          {a.proctor_name || 'ทีมงาน'}
                        </AdminTableCell>
                        <AdminTableCell>
                          <div className="space-y-1 min-w-[130px]">
                            <div className="flex justify-between text-xs font-medium">
                              <span>
                                ข้อ {currentQ} / {a.total_questions}
                              </span>
                              <span className="text-[var(--admin-text-muted)]">{progressPct}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[var(--admin-surface-subtle)] overflow-hidden">
                              <div
                                className="h-full bg-[var(--admin-accent-amber)] transition-all"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          </div>
                        </AdminTableCell>
                        <AdminTableCell>
                          {a.violation_count > 0 ? (
                            <AdminStatusBadge
                              variant="danger"
                              size="sm"
                              icon={<ShieldAlert className="w-3.5 h-3.5" />}
                            >
                              {a.violation_count} / 3 ครั้ง
                            </AdminStatusBadge>
                          ) : (
                            <AdminStatusBadge variant="success" size="sm" showDefaultIcon={false}>
                              ปกติ
                            </AdminStatusBadge>
                          )}
                        </AdminTableCell>
                        <AdminTableCell className="text-xs text-[var(--admin-text-muted)]">
                          {formatDateTime(a.started_at)}
                        </AdminTableCell>
                      </AdminTableRow>
                    );
                  })}
                </AdminTableBody>
              </AdminTable>
            </AdminDataTable>
          </div>
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB 3: SUMMARY & ATTEMPT HISTORY                                 */}
        {/* ================================================================ */}
        <TabsContent value="results" className="space-y-5 mt-0">
          {/* Real Filter-Aware Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-4">
              <p className="text-xs text-[var(--admin-text-muted)]">ผ่านเกณฑ์</p>
              <p className="text-2xl font-bold text-[var(--admin-status-success)] mt-1">
                {resultSummary.passed_count} <span className="text-sm font-normal text-[var(--admin-text-muted)]">คน</span>
              </p>
              <p className="text-[11px] text-[var(--admin-text-muted)]">
                {resultSummary.pass_rate}% จากทั้งหมด {resultSummary.total_attempts} คน
              </p>
            </div>
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-4">
              <p className="text-xs text-[var(--admin-text-muted)]">ไม่ผ่านเกณฑ์</p>
              <p className="text-2xl font-bold text-[var(--admin-text-heading)] mt-1">
                {resultSummary.failed_count} <span className="text-sm font-normal text-[var(--admin-text-muted)]">คน</span>
              </p>
              <p className="text-[11px] text-[var(--admin-text-muted)]">
                ตามตัวกรองที่เลือก
              </p>
            </div>
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-4">
              <p className="text-xs text-[var(--admin-text-muted)]">ถูกตัดจบ</p>
              <p className="text-2xl font-bold text-[var(--admin-status-danger)] mt-1">
                {resultSummary.violation_auto_submit_count} <span className="text-sm font-normal text-[var(--admin-text-muted)]">คน</span>
              </p>
              <p className="text-[11px] text-[var(--admin-text-muted)]">
                ละเมิดกฎเกิน 3 ครั้ง
              </p>
            </div>
            <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-4">
              <p className="text-xs text-[var(--admin-text-muted)]">เวลาเฉลี่ยที่ใช้ทำ</p>
              <p className="text-2xl font-bold text-[var(--admin-text-heading)] mt-1">
                {resultSummary.total_attempts > 0 ? formatDurationThai(resultSummary.avg_duration_seconds) : '-'}
              </p>
              <p className="text-[11px] text-[var(--admin-text-muted)]">
                คำนวณจากผลสอบทั้งหมด
              </p>
            </div>
          </div>

          <AdminFilterBar
            title="กรองประวัติผลสอบ"
            hasActiveFilters={hasResultFilters}
            onReset={() => {
              setResultFilterSetId('all');
              setResultFilterProctor('all');
              setResultDateFrom('');
              setResultDateTo('');
              fetchResults({ examSetId: 'all', proctorName: 'all', dateFrom: '', dateTo: '' });
            }}
            actions={
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-xs"
                onClick={() => fetchResults()}
                disabled={loadingResults}
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingResults ? 'animate-spin' : ''}`} />
                รีเฟรช
              </Button>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-[var(--admin-text-muted)]">ชุดข้อสอบ</Label>
                <Select
                  value={resultFilterSetId}
                  onValueChange={(val) => {
                    setResultFilterSetId(val);
                    fetchResults({ examSetId: val });
                  }}
                >
                  <SelectTrigger className={controlInputClass}>
                    <SelectValue placeholder="ทุกชุดข้อสอบ" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ทุกชุดข้อสอบ</SelectItem>
                    {sets.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-[var(--admin-text-muted)]">ผู้คุมสอบ</Label>
                <Select
                  value={resultFilterProctor}
                  onValueChange={(val) => {
                    setResultFilterProctor(val);
                    fetchResults({ proctorName: val });
                  }}
                >
                  <SelectTrigger className={controlInputClass}>
                    <SelectValue placeholder="ทุกคน" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ผู้คุมสอบทุกคน</SelectItem>
                    {proctors.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-[var(--admin-text-muted)]">ตั้งแต่วันที่</Label>
                <Input
                  type="date"
                  value={resultDateFrom}
                  onChange={(e) => {
                    const val = e.target.value;
                    setResultDateFrom(val);
                    fetchResults({ dateFrom: val });
                  }}
                  className={controlInputClass}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] font-semibold text-[var(--admin-text-muted)]">ถึงวันที่</Label>
                <Input
                  type="date"
                  value={resultDateTo}
                  onChange={(e) => {
                    const val = e.target.value;
                    setResultDateTo(val);
                    fetchResults({ dateTo: val });
                  }}
                  className={controlInputClass}
                />
              </div>
            </div>
          </AdminFilterBar>

          {loadingResults ? (
            <AdminSkeletonTable rows={5} columns={7} />
          ) : (
            <AdminDataTable
              isEmpty={results.length === 0}
              emptyState={
                <AdminEmptyState
                  icon={History}
                  title="ไม่พบประวัติผลสอบ"
                  description="ลองเปลี่ยนตัวกรอง หรือรอให้สมาชิกส่งคำตอบ"
                />
              }
            >
              <AdminTable>
                <AdminTableHeader>
                  <AdminTableRow>
                    <AdminTableHead>ผู้เข้าสอบ</AdminTableHead>
                    <AdminTableHead>ชุดข้อสอบ</AdminTableHead>
                    <AdminTableHead>ผู้คุมสอบ</AdminTableHead>
                    <AdminTableHead>คะแนนรวม</AdminTableHead>
                    <AdminTableHead>เวลาที่ใช้ทำ</AdminTableHead>
                    <AdminTableHead>สถานะ</AdminTableHead>
                    <AdminTableHead>เตือนโกง</AdminTableHead>
                    <AdminTableHead>การส่ง</AdminTableHead>
                    <AdminTableHead>ส่งเมื่อ</AdminTableHead>
                    <AdminTableHead className="text-right">คำตอบ</AdminTableHead>
                  </AdminTableRow>
                </AdminTableHeader>
                <AdminTableBody>
                  {results.map((r) => (
                    <AdminTableRow key={r.id}>
                      <AdminTableCell>
                        <div className="flex items-center gap-2.5">
                          <Avatar className="w-8 h-8">
                            <AvatarImage src={r.avatar_url || undefined} />
                            <AvatarFallback>{r.username?.slice(0, 2) || 'U'}</AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium text-sm text-[var(--admin-text-body)]">
                              {r.discord_username || r.username}
                            </p>
                            {r.discord_id && (
                              <p className="text-[11px] text-[var(--admin-text-muted)] font-mono">
                                {r.discord_id}
                              </p>
                            )}
                          </div>
                        </div>
                      </AdminTableCell>
                      <AdminTableCell className="text-sm">
                        <p>{r.exam_title}</p>
                        {r.session_label && (
                          <p className="text-[11px] text-[var(--admin-text-muted)]">{r.session_label}</p>
                        )}
                      </AdminTableCell>
                      <AdminTableCell className="text-xs font-medium text-[var(--admin-text-body)]">
                        {r.proctor_name || 'ทีมงาน'}
                      </AdminTableCell>
                      <AdminTableCell className="font-semibold text-sm whitespace-nowrap">
                        {r.score ?? 0} / {r.total_questions}{' '}
                        <span className="text-xs font-normal text-[var(--admin-text-muted)]">
                          ({Number(r.percentage ?? 0).toFixed(0)}%)
                        </span>
                      </AdminTableCell>
                      <AdminTableCell className="text-xs whitespace-nowrap text-[var(--admin-text-body)]">
                        {formatDurationThai(r.duration_seconds)}
                      </AdminTableCell>
                      <AdminTableCell>
                        {r.passed ? (
                          <AdminStatusBadge variant="success" size="sm">
                            ผ่าน
                          </AdminStatusBadge>
                        ) : (
                          <AdminStatusBadge variant="danger" size="sm">
                            ไม่ผ่าน
                          </AdminStatusBadge>
                        )}
                      </AdminTableCell>
                      <AdminTableCell>
                        {r.violation_count > 0 ? (
                          <AdminStatusBadge
                            variant={r.violation_count > 3 ? 'danger' : 'warning'}
                            size="sm"
                            icon={<ShieldAlert className="w-3 h-3" />}
                          >
                            {r.violation_count} ครั้ง
                          </AdminStatusBadge>
                        ) : (
                          <span className="text-xs text-[var(--admin-text-muted)]">0</span>
                        )}
                      </AdminTableCell>
                      <AdminTableCell className="text-xs whitespace-nowrap">
                        {r.status === 'submitted' && 'ส่งปกติ'}
                        {r.status === 'auto_submitted_timeout' && (
                          <span className="text-[var(--admin-status-warning)]">หมดเวลา</span>
                        )}
                        {r.status === 'auto_submitted_violation' && (
                          <span className="text-[var(--admin-status-danger)] font-semibold">ตัดจบ</span>
                        )}
                      </AdminTableCell>
                      <AdminTableCell className="text-xs text-[var(--admin-text-muted)] whitespace-nowrap">
                        {formatDateTime(r.submitted_at)}
                      </AdminTableCell>
                      <AdminTableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openAttemptDetail(r.id)}
                          className="h-8 px-2.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:bg-[var(--admin-surface-subtle)] text-xs gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5 text-[var(--admin-accent-amber)]" />
                          ดูคำตอบ
                        </Button>
                      </AdminTableCell>
                    </AdminTableRow>
                  ))}
                </AdminTableBody>
              </AdminTable>
            </AdminDataTable>
          )}
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB 4: AUDIT LOG (HUMAN-READABLE THAI)                           */}
        {/* ================================================================ */}
        <TabsContent value="audit" className="space-y-4 mt-0">
          <div className="flex justify-end">
            <Button
              variant="outline"
              size="sm"
              className={outlineBtnClass}
              onClick={fetchAuditLogs}
              disabled={loadingAudit}
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingAudit ? 'animate-spin' : ''}`} />
              รีเฟรช
            </Button>
          </div>

          {loadingAudit ? (
            <AdminSkeletonTable rows={5} columns={5} />
          ) : (
            <AdminDataTable
              isEmpty={auditLogs.length === 0}
              emptyState={
                <AdminEmptyState
                  icon={ScrollText}
                  title="ยังไม่มีประวัติการแก้ไข"
                  description="ทุกการสร้าง แก้ไข ลบ และเปิด-ปิดรหัสสอบจะถูกบันทึกไว้ที่นี่"
                />
              }
            >
              <AdminTable>
                <AdminTableHeader>
                  <AdminTableRow>
                    <AdminTableHead>วันเวลา</AdminTableHead>
                    <AdminTableHead>ผู้ดำเนินการ</AdminTableHead>
                    <AdminTableHead>รายการ</AdminTableHead>
                    <AdminTableHead>เป้าหมาย</AdminTableHead>
                    <AdminTableHead>รายละเอียด</AdminTableHead>
                  </AdminTableRow>
                </AdminTableHeader>
                <AdminTableBody>
                  {auditLogs.map((log) => {
                    const meta = ACTION_LABELS[log.action] ?? {
                      label: log.action,
                      variant: 'neutral' as AdminStatusBadgeVariant,
                    };
                    return (
                      <AdminTableRow key={log.id}>
                        <AdminTableCell className="text-xs text-[var(--admin-text-muted)] whitespace-nowrap">
                          {formatDateTime(log.created_at)}
                        </AdminTableCell>
                        <AdminTableCell className="text-sm font-medium">
                          {log.actor_name}
                        </AdminTableCell>
                        <AdminTableCell>
                          <AdminStatusBadge variant={meta.variant} size="sm" showDefaultIcon={false}>
                            {meta.label}
                          </AdminStatusBadge>
                        </AdminTableCell>
                        <AdminTableCell className="text-sm max-w-[240px] truncate">
                          {log.target_label || '-'}
                        </AdminTableCell>
                        <AdminTableCell className="text-xs text-[var(--admin-text-muted)] max-w-[300px]">
                          {formatAuditDetailsThai(log)}
                        </AdminTableCell>
                      </AdminTableRow>
                    );
                  })}
                </AdminTableBody>
              </AdminTable>
            </AdminDataTable>
          )}
        </TabsContent>
      </Tabs>

      {/* ================================================================== */}
      {/* DIALOG: CREATE / EDIT EXAM SET                                     */}
      {/* ================================================================== */}
      <Dialog open={setDialogOpen} onOpenChange={setSetDialogOpen}>
        <DialogContent className="max-w-lg rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--admin-text-heading)]">
              {editingSet ? 'แก้ไขชุดข้อสอบ' : 'สร้างชุดข้อสอบ'}
            </DialogTitle>
            <DialogDescription className="text-[var(--admin-text-muted)]">
              ตั้งชื่อชุดข้อสอบ เกณฑ์ผ่าน เวลาจำกัด และการสุ่ม
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">ชื่อชุดข้อสอบ *</Label>
              <Input
                value={setForm.title}
                onChange={(e) => setSetForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="เช่น แบบทดสอบกฎคอมมูนิตี้"
                className={controlInputClass}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">คำอธิบาย</Label>
              <Textarea
                value={setForm.description}
                onChange={(e) => setSetForm((p) => ({ ...p, description: e.target.value }))}
                rows={2}
                placeholder="รายละเอียดสั้น ๆ (ไม่บังคับ)"
                className="rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">เวลาจำกัด (นาที)</Label>
                <Input
                  type="number"
                  min={1}
                  max={300}
                  value={setForm.time_limit_minutes}
                  onChange={(e) => setSetForm((p) => ({ ...p, time_limit_minutes: e.target.value }))}
                  placeholder="เว้นว่าง = ไม่จำกัด"
                  className={controlInputClass}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">เกณฑ์ผ่าน (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={setForm.pass_percentage}
                  onChange={(e) => setSetForm((p) => ({ ...p, pass_percentage: e.target.value }))}
                  className={controlInputClass}
                />
              </div>
            </div>

            <div className="space-y-3 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-subtle)]/50 p-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[var(--admin-text-body)]">สุ่มลำดับคำถาม</p>
                  <p className="text-xs text-[var(--admin-text-muted)]">แต่ละคนจะได้ลำดับข้อต่างกัน</p>
                </div>
                <Switch
                  checked={setForm.shuffle_questions}
                  onCheckedChange={(v) => setSetForm((p) => ({ ...p, shuffle_questions: v }))}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[var(--admin-text-body)]">สุ่มลำดับตัวเลือก</p>
                  <p className="text-xs text-[var(--admin-text-muted)]">สลับตำแหน่งตัวเลือก A–D อัตโนมัติ</p>
                </div>
                <Switch
                  checked={setForm.shuffle_choices}
                  onCheckedChange={(v) => setSetForm((p) => ({ ...p, shuffle_choices: v }))}
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" className={outlineBtnClass} onClick={() => setSetDialogOpen(false)}>
              ยกเลิก
            </Button>
            <Button className="h-9 rounded-[var(--admin-radius-control)]" onClick={handleSaveSet} disabled={savingSet}>
              {savingSet && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ================================================================== */}
      {/* DIALOG: CREATE / EDIT QUESTION                                     */}
      {/* ================================================================== */}
      <Dialog open={qDialogOpen} onOpenChange={setQDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--admin-text-heading)]">
              {editingQuestion ? 'แก้ไขคำถาม' : 'เพิ่มคำถาม'}
            </DialogTitle>
            <DialogDescription className="text-[var(--admin-text-muted)]">
              กรอกคำถาม ตัวเลือกทั้ง 4 ข้อ และคลิกเลือกข้อที่เป็นเฉลย
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">คำถาม *</Label>
              <Textarea
                value={qForm.question_text}
                onChange={(e) => setQForm((p) => ({ ...p, question_text: e.target.value }))}
                rows={3}
                placeholder="พิมพ์คำถามที่นี่..."
                className="rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">รูปภาพประกอบ (ไม่บังคับ)</Label>
              <div className="flex gap-2">
                <Input
                  value={qForm.image_url}
                  onChange={(e) => setQForm((p) => ({ ...p, image_url: e.target.value }))}
                  placeholder="วางลิงก์รูปภาพ หรือกดอัปโหลด"
                  className={controlInputClass}
                />
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={handleImageFileUpload}
                />
                <Button
                  type="button"
                  variant="outline"
                  className={outlineBtnClass}
                  onClick={() => imageInputRef.current?.click()}
                  disabled={uploadingImage}
                >
                  {uploadingImage ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                </Button>
              </div>
              {qForm.image_url && (
                <img
                  src={qForm.image_url}
                  alt="Preview"
                  className="mt-2 max-h-36 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)] object-contain bg-[var(--admin-surface-subtle)]/40"
                />
              )}
            </div>

            <div className="space-y-2.5">
              <Label className="text-xs font-semibold text-[var(--admin-text-muted)]">
                ตัวเลือก 4 ข้อ * (คลิกปุ่ม A–D เพื่อตั้งเป็นเฉลย)
              </Label>
              {([0, 1, 2, 3] as const).map((idx) => {
                const isSelected = qForm.correct_index === idx;
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={isSelected ? 'default' : 'outline'}
                      className={
                        isSelected
                          ? 'h-9 w-10 shrink-0 rounded-[var(--admin-radius-control)] bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'h-9 w-10 shrink-0 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)]'
                      }
                      onClick={() => setQForm((p) => ({ ...p, correct_index: idx }))}
                      title="ตั้งเป็นเฉลย"
                    >
                      {['A', 'B', 'C', 'D'][idx]}
                    </Button>
                    <Input
                      value={qForm.choices[idx]}
                      onChange={(e) => {
                        const next = [...qForm.choices] as [string, string, string, string];
                        next[idx] = e.target.value;
                        setQForm((p) => ({ ...p, choices: next }));
                      }}
                      placeholder={`ตัวเลือก ${['A', 'B', 'C', 'D'][idx]}`}
                      className={controlInputClass}
                    />
                  </div>
                );
              })}
              <p className="text-[11px] text-[var(--admin-status-success)] font-medium">
                เฉลยที่เลือก: ตัวเลือก {['A', 'B', 'C', 'D'][qForm.correct_index]}
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" className={outlineBtnClass} onClick={() => setQDialogOpen(false)}>
              ยกเลิก
            </Button>
            <Button className="h-9 rounded-[var(--admin-radius-control)]" onClick={handleSaveQuestion} disabled={savingQuestion}>
              {savingQuestion && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* JSON Import + AI Template Dialog */}
      <ExamJsonImportDialog
        open={jsonDialogOpen}
        onOpenChange={setJsonDialogOpen}
        existingSets={simpleSetOptions}
        defaultTargetSetId={selectedSet?.id}
        onImported={async () => {
          await fetchSets();
          if (selectedSet) {
            await fetchQuestions(selectedSet.id);
          }
        }}
      />

      {/* Delete Confirm Dialog */}
      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={deleteTarget?.type === 'set' ? 'ยืนยันลบชุดข้อสอบ' : 'ยืนยันลบคำถาม'}
        description={`ต้องการลบ "${deleteTarget?.label ?? ''}" ใช่หรือไม่?`}
        confirmLabel="ยืนยันลบ"
        variant="destructive"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />

      {/* Attempt Answer Detail Dialog (Wrong/Right + Answer Key) */}
      <Dialog open={detailDialogOpen} onOpenChange={setDetailDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="text-[var(--admin-text-heading)]">
              รายละเอียดคำตอบรายข้อ
            </DialogTitle>
            <DialogDescription className="text-[var(--admin-text-muted)]">
              ตรวจสอบข้อที่ผู้เข้าสอบตอบผิด คำตอบที่เลือก และเฉลยที่ถูกต้อง
            </DialogDescription>
          </DialogHeader>

          {loadingDetail || !attemptDetail ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-[var(--admin-text-muted)]">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--admin-accent-amber)]" />
              กำลังโหลดรายละเอียดคำตอบ...
            </div>
          ) : (() => {
            const att = attemptDetail.attempt;
            const wrongItems = attemptDetail.items.filter((it) => !it.is_correct);
            const shownItems = detailFilter === 'wrong' ? wrongItems : attemptDetail.items;
            return (
              <div className="space-y-4">
                {/* Summary Header */}
                <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="w-10 h-10 shrink-0">
                      <AvatarImage src={att.avatar_url || undefined} />
                      <AvatarFallback>{att.username?.slice(0, 2) || 'U'}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[var(--admin-text-heading)] truncate">
                        {att.discord_username || att.username}
                      </p>
                      <p className="text-xs text-[var(--admin-text-muted)] truncate">
                        {att.exam_title} • ผู้คุมสอบ: {att.proctor_name} • ใช้เวลา {formatDurationThai(att.duration_seconds)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <AdminStatusBadge variant={att.passed ? 'success' : 'danger'} size="sm">
                      {att.score ?? 0} / {att.total_questions} ({Number(att.percentage ?? 0).toFixed(0)}%) •{' '}
                      {att.passed ? 'ผ่าน' : 'ไม่ผ่าน'}
                    </AdminStatusBadge>
                    {att.violation_count > 0 && (
                      <AdminStatusBadge variant="warning" size="sm" icon={<ShieldAlert className="w-3 h-3" />}>
                        เตือนโกง {att.violation_count} ครั้ง
                      </AdminStatusBadge>
                    )}
                  </div>
                </div>

                {/* Filter Toggle: Wrong Only vs All */}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={detailFilter === 'wrong' ? 'default' : 'outline'}
                    onClick={() => setDetailFilter('wrong')}
                    className={`h-8 rounded-[var(--admin-radius-control)] text-xs ${
                      detailFilter !== 'wrong' ? outlineBtnClass : ''
                    }`}
                  >
                    เฉพาะข้อที่ผิด ({wrongItems.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={detailFilter === 'all' ? 'default' : 'outline'}
                    onClick={() => setDetailFilter('all')}
                    className={`h-8 rounded-[var(--admin-radius-control)] text-xs ${
                      detailFilter !== 'all' ? outlineBtnClass : ''
                    }`}
                  >
                    ทั้งหมด ({attemptDetail.items.length})
                  </Button>
                </div>

                {/* Questions List */}
                {shownItems.length === 0 ? (
                  <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)] p-6 text-center text-sm font-semibold text-[var(--admin-status-success)]">
                    ตอบถูกครบทุกข้อ ไม่มีข้อที่ผิด!
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
                    {shownItems.map((item) => (
                      <div
                        key={item.question_id + item.number}
                        className={`rounded-[var(--admin-radius-card)] border p-4 space-y-2.5 ${
                          item.is_correct
                            ? 'border-[var(--admin-border-subtle)] bg-[var(--admin-surface-card)]'
                            : 'border-[var(--admin-status-danger-border)] bg-[var(--admin-status-danger-bg)]/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-[var(--admin-text-body)] leading-relaxed">
                            <span className="text-[var(--admin-text-heading)] mr-1.5">ข้อ {item.number}.</span>
                            {item.question_text}
                          </p>
                          {item.is_correct ? (
                            <AdminStatusBadge variant="success" size="sm">
                              ถูก
                            </AdminStatusBadge>
                          ) : item.unanswered ? (
                            <AdminStatusBadge variant="neutral" size="sm" showDefaultIcon={false}>
                              ไม่ได้ตอบ
                            </AdminStatusBadge>
                          ) : (
                            <AdminStatusBadge variant="danger" size="sm">
                              ผิด
                            </AdminStatusBadge>
                          )}
                        </div>

                        {item.image_url && (
                          <img
                            src={item.image_url}
                            alt={`ข้อ ${item.number}`}
                            className="max-h-32 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)] object-contain bg-[var(--admin-surface-card)]"
                          />
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          <div
                            className={`rounded-[var(--admin-radius-control)] border px-3 py-2 flex items-start gap-2 ${
                              item.is_correct
                                ? 'border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success)]'
                                : 'border-[var(--admin-status-danger-border)] bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger)]'
                            }`}
                          >
                            {item.is_correct ? (
                              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                            ) : (
                              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <p className="font-bold">คำตอบที่ผู้สอบเลือก</p>
                              <p className="mt-0.5">
                                {item.unanswered || !item.selected_text
                                  ? 'ไม่ได้เลือกคำตอบ'
                                  : item.selected_text}
                              </p>
                            </div>
                          </div>

                          <div className="rounded-[var(--admin-radius-control)] border border-[var(--admin-status-success-border)] bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success)] px-3 py-2 flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-bold">เฉลยที่ถูกต้อง</p>
                              <p className="mt-0.5">{item.correct_text ?? '-'}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          <DialogFooter>
            <Button variant="outline" className={outlineBtnClass} onClick={() => setDetailDialogOpen(false)}>
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPageSection>
  );
}
