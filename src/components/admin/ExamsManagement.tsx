import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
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
  AdminDataTable,
  AdminTable,
  AdminTableHeader,
  AdminTableBody,
  AdminTableRow,
  AdminTableHead,
  AdminTableCell,
  AdminConfirmDialog,
  AdminEmptyState,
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
  XCircle,
  Users,
  RefreshCw,
  Upload,
  Image as ImageIcon,
  ArrowLeft,
  Loader2,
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
  username: string;
  discord_username: string | null;
  discord_id: string | null;
  avatar_url: string | null;
  current_question_index: number;
  total_questions: number;
  violation_count: number;
  started_at: string;
  expires_at: string | null;
  last_active_at: string;
}

interface ResultRow {
  id: string;
  exam_set_id: string;
  exam_title: string;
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
  started_at: string;
  submitted_at: string | null;
}

interface ResultSummary {
  total_attempts: number;
  passed_count: number;
  pass_rate: number;
  avg_percentage: number;
  violation_auto_submit_count: number;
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

const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  create_set: { label: 'สร้างชุดข้อสอบ', color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  update_set: { label: 'แก้ไขชุดข้อสอบ', color: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  delete_set: { label: 'ลบชุดข้อสอบ', color: 'bg-red-500/15 text-red-600 dark:text-red-400' },
  import_json_set: { label: 'นำเข้าชุด JSON', color: 'bg-violet-500/15 text-violet-600 dark:text-violet-400' },
  create_question: { label: 'เพิ่มคำถาม', color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  update_question: { label: 'แก้ไขคำถาม', color: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  delete_question: { label: 'ลบคำถาม', color: 'bg-red-500/15 text-red-600 dark:text-red-400' },
  import_json_questions: { label: 'นำเข้าคำถาม JSON', color: 'bg-violet-500/15 text-violet-600 dark:text-violet-400' },
  start_session: { label: 'เริ่มรันรหัส 6 หลัก', color: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  stop_session: { label: 'หยุดรันรหัส 6 หลัก', color: 'bg-stone-500/15 text-stone-600 dark:text-stone-400' },
};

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

  // Live Control & Monitor
  const [startSetId, setStartSetId] = useState<string>('');
  const [sessionLabel, setSessionLabel] = useState<string>('');
  const [startingSession, setStartingSession] = useState(false);
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [liveAttempts, setLiveAttempts] = useState<LiveAttempt[]>([]);
  const [slotExpiresAtMs, setSlotExpiresAtMs] = useState<number>(0);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(30);
  const [loadingLive, setLoadingLive] = useState(false);

  // Results & History
  const [resultFilterSetId, setResultFilterSetId] = useState<string>('all');
  const [resultSummary, setResultSummary] = useState<ResultSummary>({
    total_attempts: 0,
    passed_count: 0,
    pass_rate: 0,
    avg_percentage: 0,
    violation_auto_submit_count: 0,
  });
  const [results, setResults] = useState<ResultRow[]>([]);
  const [loadingResults, setLoadingResults] = useState(false);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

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
        setActiveSessions((data.active_sessions ?? []) as ActiveSession[]);
        setLiveAttempts((data.live_attempts ?? []) as LiveAttempt[]);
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
    [invokeExamApi],
  );

  const fetchResults = useCallback(
    async (setId = resultFilterSetId) => {
      setLoadingResults(true);
      try {
        const data = await invokeExamApi({
          action: 'admin_get_results',
          exam_set_id: setId,
          limit: 150,
        });
        setResultSummary(data.summary);
        setResults((data.results ?? []) as ResultRow[]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'โหลดประวัติผลสอบไม่สำเร็จ');
      } finally {
        setLoadingResults(false);
      }
    },
    [invokeExamApi, resultFilterSetId],
  );

  const fetchAuditLogs = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const data = await invokeExamApi({ action: 'admin_get_audit_logs', limit: 150 });
      setAuditLogs((data.logs ?? []) as AuditLogRow[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'โหลด Audit Log ไม่สำเร็จ');
    } finally {
      setLoadingAudit(false);
    }
  }, [invokeExamApi]);

  // Initial load
  useEffect(() => {
    fetchSets();
  }, []);

  // Load tab data on switch
  useEffect(() => {
    if (activeTab === 'live') {
      fetchLiveState();
    } else if (activeTab === 'results') {
      fetchResults(resultFilterSetId);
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

  // Supabase Realtime subscription for Live Monitor (exam_attempts)
  useEffect(() => {
    if (activeTab !== 'live') return;

    const channel = supabase
      .channel('admin-exam-live-monitor')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'exam_attempts' },
        () => {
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
  }, [activeTab, fetchLiveState]);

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
      toast.success(editingSet ? 'แก้ไขชุดข้อสอบแล้ว' : 'สร้างชุดข้อสอบเรียบร้อยแล้ว');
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
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const filePath = `questions/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('exam-images')
        .upload(filePath, file, { cacheControl: '3600', upsert: false });
      if (uploadError) throw uploadError;

      const { data: pub } = supabase.storage.from('exam-images').getPublicUrl(filePath);
      setQForm((prev) => ({ ...prev, image_url: pub.publicUrl }));
      toast.success('อัปโหลดรูปภาพเรียบร้อยแล้ว');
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
      toast.success(editingQuestion ? 'แก้ไขคำถามแล้ว' : 'เพิ่มคำถามเรียบร้อยแล้ว');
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
        toast.success('ลบชุดข้อสอบเรียบร้อยแล้ว');
        if (selectedSet?.id === deleteTarget.id) setSelectedSet(null);
        await fetchSets();
      } else {
        await invokeExamApi({ action: 'admin_delete_question', id: deleteTarget.id });
        toast.success('ลบคำถามเรียบร้อยแล้ว');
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
      toast.error('กรุณาเลือกชุดข้อสอบที่ต้องการเปิดรันรหัส');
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
      toast.success('หยุดรันรหัสแล้ว (ผู้ที่เข้าสอบไปแล้วสามารถทำต่อจนส่งได้)');
      await Promise.all([fetchLiveState(), fetchSets()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'หยุดรันรหัสไม่สำเร็จ');
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`คัดลอกรหัส ${code} แล้ว`);
    } catch {
      toast.error('ไม่สามารถคัดลอกได้');
    }
  };

  const simpleSetOptions = useMemo(
    () => sets.map((s) => ({ id: s.id, title: s.title })),
    [sets],
  );

  return (
    <AdminPageSection
      title="จัดการแบบทดสอบ (Exam System)"
      description="สร้างชุดข้อสอบ 4 ตัวเลือก นำเข้าแบบ JSON เปิดรันรหัสสุ่ม 6 หลักทุก 30 วินาที และติดตามผลสอบแบบเรียลไทม์"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setJsonDialogOpen(true)}>
            <FileJson className="w-4 h-4 mr-1.5" />
            นำเข้า JSON / แม่แบบ AI
          </Button>
          <Button size="sm" onClick={openCreateSet}>
            <Plus className="w-4 h-4 mr-1.5" />
            สร้างชุดข้อสอบใหม่
          </Button>
        </div>
      }
    >
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto gap-1 p-1">
          <TabsTrigger value="sets" className="gap-1.5 py-2">
            <ClipboardCheck className="w-4 h-4" />
            ชุดข้อสอบ ({sets.length})
          </TabsTrigger>
          <TabsTrigger value="live" className="gap-1.5 py-2">
            <Radio className={`w-4 h-4 ${activeSessions.length > 0 ? 'text-emerald-500 animate-pulse' : ''}`} />
            รหัส 6 หลัก &amp; Live
            {liveAttempts.length > 0 && (
              <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[10px]">
                {liveAttempts.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="results" className="gap-1.5 py-2">
            <History className="w-4 h-4" />
            สรุปผลและประวัติ
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-1.5 py-2">
            <ScrollText className="w-4 h-4" />
            Audit Log
          </TabsTrigger>
        </TabsList>

        {/* ================================================================ */}
        {/* TAB 1: EXAM SETS & QUESTIONS                                     */}
        {/* ================================================================ */}
        <TabsContent value="sets" className="space-y-4 pt-4">
          {!selectedSet ? (
            loadingSets ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : sets.length === 0 ? (
              <AdminEmptyState
                icon={<ClipboardCheck className="w-10 h-10 text-muted-foreground" />}
                title="ยังไม่มีชุดข้อสอบ"
                description="สร้างชุดข้อสอบใหม่ หรือใช้แม่แบบ Prompt AI แล้วนำเข้าไฟล์ JSON ได้ทันที"
                action={
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setJsonDialogOpen(true)}>
                      <FileJson className="w-4 h-4 mr-1.5" />
                      นำเข้า JSON / แม่แบบ AI
                    </Button>
                    <Button onClick={openCreateSet}>
                      <Plus className="w-4 h-4 mr-1.5" />
                      สร้างชุดข้อสอบ
                    </Button>
                  </div>
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {sets.map((set) => (
                  <Card key={set.id} className="flex flex-col justify-between">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base leading-snug">{set.title}</CardTitle>
                        {set.has_active_session && (
                          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 shrink-0">
                            กำลังรันรหัส
                          </Badge>
                        )}
                      </div>
                      {set.description && (
                        <CardDescription className="line-clamp-2 text-xs">
                          {set.description}
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-3 pt-0">
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        <Badge variant="secondary">{set.question_count} ข้อ</Badge>
                        <Badge variant="outline">
                          <Clock className="w-3 h-3 mr-1" />
                          {set.time_limit_minutes ? `${set.time_limit_minutes} นาที` : 'ไม่จำกัดเวลา'}
                        </Badge>
                        <Badge variant="outline">ผ่าน {set.pass_percentage}%</Badge>
                        {set.shuffle_questions && <Badge variant="outline">สุ่มข้อ</Badge>}
                        {set.shuffle_choices && <Badge variant="outline">สุ่มช้อยส์</Badge>}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-border/50">
                        <Button
                          size="sm"
                          className="flex-1"
                          onClick={() => openQuestionEditor(set)}
                        >
                          จัดการคำถาม ({set.question_count})
                        </Button>
                        <Button
                          size="icon"
                          variant="outline"
                          onClick={() => openEditSet(set)}
                          title="แก้ไขชุดข้อสอบ"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="outline"
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            setDeleteTarget({ type: 'set', id: set.id, label: set.title })
                          }
                          title="ลบชุดข้อสอบ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )
          ) : (
            /* Question Manager for selectedSet */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card p-4">
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedSet(null);
                      setQuestions([]);
                    }}
                  >
                    <ArrowLeft className="w-4 h-4 mr-1.5" />
                    กลับรายการชุด
                  </Button>
                  <div>
                    <h3 className="font-bold text-base">{selectedSet.title}</h3>
                    <p className="text-xs text-muted-foreground">
                      {questions.length} ข้อ •{' '}
                      {selectedSet.time_limit_minutes
                        ? `${selectedSet.time_limit_minutes} นาที`
                        : 'ไม่จำกัดเวลา'}{' '}
                      • เกณฑ์ผ่าน {selectedSet.pass_percentage}%
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setJsonDialogOpen(true)}>
                    <FileJson className="w-4 h-4 mr-1.5" />
                    นำเข้าคำถาม JSON
                  </Button>
                  <Button size="sm" onClick={openCreateQuestion}>
                    <Plus className="w-4 h-4 mr-1.5" />
                    เพิ่มคำถาม
                  </Button>
                </div>
              </div>

              {loadingQuestions ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : questions.length === 0 ? (
                <AdminEmptyState
                  icon={<ClipboardCheck className="w-10 h-10 text-muted-foreground" />}
                  title="ยังไม่มีคำถามในชุดนี้"
                  description="กดเพิ่มคำถามทีละข้อ หรือกดนำเข้าคำถามแบบ JSON จาก AI"
                  action={
                    <Button onClick={openCreateQuestion}>
                      <Plus className="w-4 h-4 mr-1.5" />
                      เพิ่มคำถามข้อแรก
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {questions.map((q, idx) => (
                    <Card key={q.id}>
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-2 flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary">ข้อที่ {idx + 1}</Badge>
                              {q.image_url && (
                                <Badge variant="outline" className="gap-1 text-[11px]">
                                  <ImageIcon className="w-3 h-3" /> มีรูปภาพ
                                </Badge>
                              )}
                            </div>
                            <p className="font-medium text-sm whitespace-pre-wrap">
                              {q.question_text}
                            </p>
                            {q.image_url && (
                              <img
                                src={q.image_url}
                                alt={`ข้อที่ ${idx + 1}`}
                                className="max-h-40 rounded-lg border border-border object-contain bg-muted/30"
                              />
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              size="icon"
                              variant="outline"
                              onClick={() => openEditQuestion(q)}
                              title="แก้ไขคำถาม"
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="outline"
                              className="text-destructive hover:text-destructive"
                              onClick={() =>
                                setDeleteTarget({
                                  type: 'question',
                                  id: q.id,
                                  label: `ข้อที่ ${idx + 1}: ${q.question_text.slice(0, 40)}`,
                                })
                              }
                              title="ลบคำถาม"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.choices.map((choice, cIdx) => {
                            const isCorrect = cIdx === q.correct_index;
                            return (
                              <div
                                key={cIdx}
                                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
                                  isCorrect
                                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                                    : 'border-border/60 bg-muted/20 text-muted-foreground'
                                }`}
                              >
                                <span className="font-bold">{['A', 'B', 'C', 'D'][cIdx]}.</span>
                                <span className="flex-1">{choice}</span>
                                {isCorrect && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />}
                              </div>
                            );
                          })}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB 2: ROTATING 6-DIGIT CODE CONTROL & LIVE MONITOR              */}
        {/* ================================================================ */}
        <TabsContent value="live" className="space-y-6 pt-4">
          {/* Start New Session Card */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">เปิดรันรหัสสุ่ม 6 หลัก (เปลี่ยนอัตโนมัติทุก 30 วินาที)</CardTitle>
              <CardDescription className="text-xs">
                สามารถเปิดพร้อมกันได้หลายชุดข้อสอบ สมาชิกจะกรอกเฉพาะเลข 6 หลักที่หน้า /exam ระบบจะจับคู่ห้องสอบให้อัตโนมัติ
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <div className="space-y-1.5">
                  <Label>เลือกชุดข้อสอบ</Label>
                  <Select value={startSetId} onValueChange={setStartSetId}>
                    <SelectTrigger>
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
                  <Label>ชื่อรอบสอบ (ไม่บังคับ)</Label>
                  <Input
                    value={sessionLabel}
                    onChange={(e) => setSessionLabel(e.target.value)}
                    placeholder="เช่น รอบคัดเลือกทีมงาน #1"
                  />
                </div>
                <Button onClick={handleStartSession} disabled={startingSession || !startSetId}>
                  {startingSession ? (
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 mr-1.5" />
                  )}
                  เริ่มรันรหัส 6 หลัก
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Active Sessions Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-500" />
                ห้องสอบที่กำลังเปิดรับรหัส ({activeSessions.length})
              </h3>
              <Button variant="outline" size="sm" onClick={() => fetchLiveState()} disabled={loadingLive}>
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingLive ? 'animate-spin' : ''}`} />
                รีเฟรช
              </Button>
            </div>

            {activeSessions.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  ยังไม่มีห้องสอบที่กำลังรันรหัส เลือกชุดข้อสอบด้านบนแล้วกด &quot;เริ่มรันรหัส 6 หลัก&quot;
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeSessions.map((session) => {
                  const pct = Math.max(0, Math.min(100, (secondsLeft / 30) * 100));
                  return (
                    <Card key={session.id} className="border-emerald-500/40 bg-emerald-500/[0.03]">
                      <CardContent className="p-5 space-y-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-base">{session.exam_title}</p>
                            {session.session_label && (
                              <p className="text-xs text-muted-foreground">{session.session_label}</p>
                            )}
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              เปิดโดย {session.started_by_name || 'ทีมงาน'} • เข้าสอบแล้ว{' '}
                              {session.participant_count} คน
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleStopSession(session.id)}
                          >
                            <Square className="w-3.5 h-3.5 mr-1" />
                            หยุดรันรหัส
                          </Button>
                        </div>

                        {/* Big 6-digit code box */}
                        <div className="rounded-2xl border border-border bg-background p-4 flex items-center justify-between gap-3">
                          <div className="font-mono text-3xl sm:text-4xl font-black tracking-[0.28em] text-primary select-all">
                            {session.current_code}
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => copyCode(session.current_code)}
                          >
                            <Copy className="w-4 h-4 mr-1.5" />
                            คัดลอก
                          </Button>
                        </div>

                        {/* 30s progress bar */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs text-muted-foreground">
                            <span>รหัสใหม่ในอีก</span>
                            <span className="font-semibold text-foreground">{secondsLeft} วินาที</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Takers Table */}
          <div className="space-y-3">
            <h3 className="font-semibold text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              ผู้กำลังทำข้อสอบขณะนี้ ({liveAttempts.length} คน)
            </h3>

            {liveAttempts.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  ยังไม่มีสมาชิกที่กำลังทำข้อสอบอยู่ในขณะนี้
                </CardContent>
              </Card>
            ) : (
              <AdminDataTable>
                <AdminTable>
                  <AdminTableHeader>
                    <AdminTableRow>
                      <AdminTableHead>ผู้เข้าสอบ</AdminTableHead>
                      <AdminTableHead>ชุดข้อสอบ</AdminTableHead>
                      <AdminTableHead>กำลังทำข้อที่</AdminTableHead>
                      <AdminTableHead>การละเมิดกฎ</AdminTableHead>
                      <AdminTableHead>เริ่มสอบเมื่อ</AdminTableHead>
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
                                <p className="font-medium text-sm truncate">
                                  {a.discord_username || a.username}
                                </p>
                                {a.discord_id && (
                                  <p className="text-[11px] text-muted-foreground font-mono">
                                    {a.discord_id}
                                  </p>
                                )}
                              </div>
                            </div>
                          </AdminTableCell>
                          <AdminTableCell className="text-sm">{a.exam_title}</AdminTableCell>
                          <AdminTableCell>
                            <div className="space-y-1 min-w-[130px]">
                              <div className="flex justify-between text-xs font-medium">
                                <span>
                                  ข้อ {currentQ} / {a.total_questions}
                                </span>
                                <span className="text-muted-foreground">{progressPct}%</span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                                <div
                                  className="h-full bg-primary transition-all"
                                  style={{ width: `${progressPct}%` }}
                                />
                              </div>
                            </div>
                          </AdminTableCell>
                          <AdminTableCell>
                            {a.violation_count > 0 ? (
                              <Badge variant="destructive" className="gap-1">
                                <ShieldAlert className="w-3.5 h-3.5" />
                                {a.violation_count} / 3 ครั้ง
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-emerald-600 dark:text-emerald-400">
                                ปกติ (0)
                              </Badge>
                            )}
                          </AdminTableCell>
                          <AdminTableCell className="text-xs text-muted-foreground">
                            {formatDateTime(a.started_at)}
                          </AdminTableCell>
                        </AdminTableRow>
                      );
                    })}
                  </AdminTableBody>
                </AdminTable>
              </AdminDataTable>
            )}
          </div>
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB 3: SUMMARY & ATTEMPT HISTORY                                 */}
        {/* ================================================================ */}
        <TabsContent value="results" className="space-y-5 pt-4">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">ผู้เข้าสอบทั้งหมด</p>
                <p className="text-2xl font-bold mt-1">{resultSummary.total_attempts}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">อัตราผ่านเกณฑ์</p>
                <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
                  {resultSummary.pass_rate}%
                </p>
                <p className="text-[11px] text-muted-foreground">
                  ผ่าน {resultSummary.passed_count} คน
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">คะแนนเฉลี่ย</p>
                <p className="text-2xl font-bold mt-1">{resultSummary.avg_percentage}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">ถูกตัดจบ (ละเมิดเกิน 3 ครั้ง)</p>
                <p className="text-2xl font-bold mt-1 text-destructive">
                  {resultSummary.violation_auto_submit_count}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-full sm:w-72">
              <Select
                value={resultFilterSetId}
                onValueChange={(val) => {
                  setResultFilterSetId(val);
                  fetchResults(val);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="กรองตามชุดข้อสอบ" />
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
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchResults(resultFilterSetId)}
              disabled={loadingResults}
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingResults ? 'animate-spin' : ''}`} />
              รีเฟรช
            </Button>
          </div>

          {loadingResults ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : results.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                ยังไม่มีประวัติการทำแบบทดสอบ
              </CardContent>
            </Card>
          ) : (
            <AdminDataTable>
              <AdminTable>
                <AdminTableHeader>
                  <AdminTableRow>
                    <AdminTableHead>ผู้เข้าสอบ</AdminTableHead>
                    <AdminTableHead>ชุดข้อสอบ</AdminTableHead>
                    <AdminTableHead>คะแนนรวม</AdminTableHead>
                    <AdminTableHead>ผลการประเมิน</AdminTableHead>
                    <AdminTableHead>ละเมิดกฎ</AdminTableHead>
                    <AdminTableHead>วิธีส่ง</AdminTableHead>
                    <AdminTableHead>ส่งเมื่อ</AdminTableHead>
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
                            <p className="font-medium text-sm">
                              {r.discord_username || r.username}
                            </p>
                            {r.discord_id && (
                              <p className="text-[11px] text-muted-foreground font-mono">
                                {r.discord_id}
                              </p>
                            )}
                          </div>
                        </div>
                      </AdminTableCell>
                      <AdminTableCell className="text-sm">{r.exam_title}</AdminTableCell>
                      <AdminTableCell className="font-semibold text-sm">
                        {r.score ?? 0} / {r.total_questions}{' '}
                        <span className="text-xs font-normal text-muted-foreground">
                          ({Number(r.percentage ?? 0).toFixed(0)}%)
                        </span>
                      </AdminTableCell>
                      <AdminTableCell>
                        {r.passed ? (
                          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            ผ่าน
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="gap-1">
                            <XCircle className="w-3.5 h-3.5" />
                            ไม่ผ่าน
                          </Badge>
                        )}
                      </AdminTableCell>
                      <AdminTableCell>
                        {r.violation_count > 0 ? (
                          <Badge
                            variant={r.violation_count > 3 ? 'destructive' : 'secondary'}
                            className="gap-1"
                          >
                            <ShieldAlert className="w-3 h-3" />
                            {r.violation_count} ครั้ง
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">0</span>
                        )}
                      </AdminTableCell>
                      <AdminTableCell className="text-xs">
                        {r.status === 'submitted' && 'ส่งปกติ'}
                        {r.status === 'auto_submitted_timeout' && (
                          <span className="text-amber-600 dark:text-amber-400">หมดเวลา</span>
                        )}
                        {r.status === 'auto_submitted_violation' && (
                          <span className="text-destructive font-semibold">ตัดจบ (ละเมิดกฎ)</span>
                        )}
                      </AdminTableCell>
                      <AdminTableCell className="text-xs text-muted-foreground">
                        {formatDateTime(r.submitted_at)}
                      </AdminTableCell>
                    </AdminTableRow>
                  ))}
                </AdminTableBody>
              </AdminTable>
            </AdminDataTable>
          )}
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB 4: AUDIT LOG                                                 */}
        {/* ================================================================ */}
        <TabsContent value="audit" className="space-y-4 pt-4">
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={fetchAuditLogs} disabled={loadingAudit}>
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingAudit ? 'animate-spin' : ''}`} />
              รีเฟรช
            </Button>
          </div>

          {loadingAudit ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : auditLogs.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                ยังไม่มีประวัติการแก้ไข
              </CardContent>
            </Card>
          ) : (
            <AdminDataTable>
              <AdminTable>
                <AdminTableHeader>
                  <AdminTableRow>
                    <AdminTableHead>วันเวลา</AdminTableHead>
                    <AdminTableHead>ผู้ดำเนินการ</AdminTableHead>
                    <AdminTableHead>การกระทำ</AdminTableHead>
                    <AdminTableHead>เป้าหมาย</AdminTableHead>
                    <AdminTableHead>รายละเอียด</AdminTableHead>
                  </AdminTableRow>
                </AdminTableHeader>
                <AdminTableBody>
                  {auditLogs.map((log) => {
                    const meta = ACTION_LABELS[log.action] ?? {
                      label: log.action,
                      color: 'bg-muted text-foreground',
                    };
                    return (
                      <AdminTableRow key={log.id}>
                        <AdminTableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(log.created_at)}
                        </AdminTableCell>
                        <AdminTableCell className="text-sm font-medium">
                          {log.actor_name}
                        </AdminTableCell>
                        <AdminTableCell>
                          <Badge className={`${meta.color} border-0`}>{meta.label}</Badge>
                        </AdminTableCell>
                        <AdminTableCell className="text-sm max-w-[240px] truncate">
                          {log.target_label || '-'}
                        </AdminTableCell>
                        <AdminTableCell className="text-xs text-muted-foreground font-mono max-w-[280px] truncate">
                          {Object.keys(log.details || {}).length > 0
                            ? JSON.stringify(log.details)
                            : '-'}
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
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingSet ? 'แก้ไขชุดข้อสอบ' : 'สร้างชุดข้อสอบใหม่'}</DialogTitle>
            <DialogDescription>กำหนดชื่อ เกณฑ์ผ่าน เวลาจำกัด และการสุ่มข้อสอบ</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>ชื่อชุดข้อสอบ *</Label>
              <Input
                value={setForm.title}
                onChange={(e) => setSetForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="เช่น แบบทดสอบความรู้กฎเซิร์ฟเวอร์"
              />
            </div>

            <div className="space-y-1.5">
              <Label>คำอธิบาย</Label>
              <Textarea
                value={setForm.description}
                onChange={(e) => setSetForm((p) => ({ ...p, description: e.target.value }))}
                rows={2}
                placeholder="รายละเอียดสั้น ๆ สำหรับทีมงานและผู้เข้าสอบ"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>เวลาจำกัด (นาที)</Label>
                <Input
                  type="number"
                  min={1}
                  max={300}
                  value={setForm.time_limit_minutes}
                  onChange={(e) => setSetForm((p) => ({ ...p, time_limit_minutes: e.target.value }))}
                  placeholder="เว้นว่าง = ไม่จำกัดเวลา"
                />
              </div>
              <div className="space-y-1.5">
                <Label>เกณฑ์ผ่าน (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={setForm.pass_percentage}
                  onChange={(e) => setSetForm((p) => ({ ...p, pass_percentage: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-border/60 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">สุ่มลำดับคำถาม</p>
                  <p className="text-xs text-muted-foreground">แต่ละคนจะเห็นลำดับข้อแตกต่างกัน</p>
                </div>
                <Switch
                  checked={setForm.shuffle_questions}
                  onCheckedChange={(v) => setSetForm((p) => ({ ...p, shuffle_questions: v }))}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">สุ่มลำดับช้อยส์ 4 ตัวเลือก</p>
                  <p className="text-xs text-muted-foreground">ลดโอกาสการบอกตัวอักษรคำตอบกัน</p>
                </div>
                <Switch
                  checked={setForm.shuffle_choices}
                  onCheckedChange={(v) => setSetForm((p) => ({ ...p, shuffle_choices: v }))}
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSetDialogOpen(false)}>
              ยกเลิก
            </Button>
            <Button onClick={handleSaveSet} disabled={savingSet}>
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
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingQuestion ? 'แก้ไขคำถาม' : 'เพิ่มคำถามใหม่'}</DialogTitle>
            <DialogDescription>กรอกคำถาม ตัวเลือกทั้ง 4 ข้อ และเลือกข้อที่เป็นคำตอบที่ถูกต้อง</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>ข้อความคำถาม *</Label>
              <Textarea
                value={qForm.question_text}
                onChange={(e) => setQForm((p) => ({ ...p, question_text: e.target.value }))}
                rows={3}
                placeholder="พิมพ์คำถามที่นี่..."
              />
            </div>

            <div className="space-y-1.5">
              <Label>รูปภาพประกอบ (ไม่บังคับ — วาง URL หรืออัปโหลด)</Label>
              <div className="flex gap-2">
                <Input
                  value={qForm.image_url}
                  onChange={(e) => setQForm((p) => ({ ...p, image_url: e.target.value }))}
                  placeholder="https://..."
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
                  className="mt-2 max-h-36 rounded-lg border border-border object-contain bg-muted/20"
                />
              )}
            </div>

            <div className="space-y-2.5">
              <Label>ตัวเลือกทั้ง 4 ข้อ * (คลิกปุ่มด้านซ้ายเพื่อเลือกข้อที่ถูก)</Label>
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
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 w-10'
                          : 'shrink-0 w-10'
                      }
                      onClick={() => setQForm((p) => ({ ...p, correct_index: idx }))}
                      title="ตั้งเป็นคำตอบที่ถูกต้อง"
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
                    />
                  </div>
                );
              })}
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                เฉลยที่เลือกไว้: ตัวเลือก {['A', 'B', 'C', 'D'][qForm.correct_index]}
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setQDialogOpen(false)}>
              ยกเลิก
            </Button>
            <Button onClick={handleSaveQuestion} disabled={savingQuestion}>
              {savingQuestion && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              บันทึกคำถาม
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
        description={`คุณต้องการลบ "${deleteTarget?.label ?? ''}" ใช่หรือไม่? การกระทำนี้จะถูกบันทึกใน Audit Log`}
        confirmLabel="ยืนยันลบ"
        variant="destructive"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </AdminPageSection>
  );
}
