import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth-context';
import { useSeoMeta } from '@/lib/seo';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { CozyNavbar } from '@/components/bear-cafe/CozyNavbar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  ShieldAlert,
  Clock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Send,
  Maximize2,
  KeyRound,
  Lock,
  Loader2,
  Home,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';

interface MemberQuestion {
  id: string;
  question_text: string;
  image_url: string | null;
  choices: string[];
}

interface ActiveAttemptState {
  attempt_id: string;
  exam_title: string;
  exam_description: string;
  time_limit_minutes: number | null;
  started_at: string;
  expires_at: string | null;
  current_question_index: number;
  answers: Record<string, number>;
  violation_count: number;
  max_violations: number;
  questions: MemberQuestion[];
}

type ExamScreen = 'loading' | 'code_entry' | 'taking' | 'submitted';
type SubmitReason = 'manual' | 'timeout' | 'violation';

const ACTIVE_EXAM_SESSION_KEY = 'bear_cafe_active_exam_flag';

function supportsFullscreenApi(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
}

async function tryEnterFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (document.fullscreenElement) return true;
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen();
      return true;
    }
    if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function tryExitFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {
    // ignore
  }
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function ExamPage() {
  useSeoMeta({
    title: 'ทำแบบทดสอบ | Bear Café',
    description: 'หน้าทำแบบทดสอบออนไลน์สำหรับสมาชิก Bear Café',
    path: '/exam',
    noindex: true,
  });

  const navigate = useNavigate();
  const { user } = useAuth();

  const [screen, setScreen] = useState<ExamScreen>('loading');
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);

  const [attempt, setAttempt] = useState<ActiveAttemptState | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [violationCount, setViolationCount] = useState(0);
  const [lastWarning, setLastWarning] = useState<string | null>(null);
  const [needsFullscreenPrompt, setNeedsFullscreenPrompt] = useState(false);
  const [blurShieldActive, setBlurShieldActive] = useState(false);

  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);

  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitReason, setSubmitReason] = useState<SubmitReason>('manual');

  // Refs to avoid stale closures inside anti-cheat listeners
  const attemptRef = useRef<ActiveAttemptState | null>(null);
  const answersRef = useRef<Record<string, number>>({});
  const screenRef = useRef<ExamScreen>('loading');
  const lastViolationTsRef = useRef<number>(0);
  const fullscreenEnforcedRef = useRef<boolean>(false);
  const autoSubmittingRef = useRef<boolean>(false);

  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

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

  const enterSubmittedState = useCallback((reason: SubmitReason) => {
    try {
      sessionStorage.removeItem(ACTIVE_EXAM_SESSION_KEY);
    } catch {
      // ignore
    }
    fullscreenEnforcedRef.current = false;
    setNeedsFullscreenPrompt(false);
    setSubmitReason(reason);
    setAttempt(null);
    setScreen('submitted');
    tryExitFullscreen();
  }, []);

  // Check if user has an in-progress attempt on page mount (handles refresh recovery + violation)
  useEffect(() => {
    let mounted = true;
    const checkActive = async () => {
      try {
        let wasActiveBeforeRefresh = false;
        try {
          wasActiveBeforeRefresh = sessionStorage.getItem(ACTIVE_EXAM_SESSION_KEY) === '1';
        } catch {
          // ignore
        }

        const data = await invokeExamApi({
          action: 'member_check_active_attempt',
          count_as_refresh: wasActiveBeforeRefresh,
        });

        if (!mounted) return;

        if (data.auto_submitted) {
          enterSubmittedState(data.reason === 'violation' ? 'violation' : 'timeout');
          return;
        }

        if (data.active && data.attempt_id) {
          const restored: ActiveAttemptState = {
            attempt_id: data.attempt_id,
            exam_title: data.exam_title,
            exam_description: data.exam_description ?? '',
            time_limit_minutes: data.time_limit_minutes ?? null,
            started_at: data.started_at,
            expires_at: data.expires_at ?? null,
            current_question_index: data.current_question_index ?? 0,
            answers: data.answers ?? {},
            violation_count: data.violation_count ?? 0,
            max_violations: data.max_violations ?? 3,
            questions: data.questions ?? [],
          };
          if (data.server_now) {
            setServerOffsetMs(new Date(data.server_now).getTime() - Date.now());
          }
          setAttempt(restored);
          setCurrentIndex(restored.current_question_index);
          setAnswers(restored.answers);
          setViolationCount(restored.violation_count);
          if (wasActiveBeforeRefresh) {
            setLastWarning(
              `ตรวจพบการรีเฟรชหน้าเว็บระหว่างสอบ (ละเมิดครั้งที่ ${restored.violation_count}/${restored.max_violations})`,
            );
          }
          try {
            sessionStorage.setItem(ACTIVE_EXAM_SESSION_KEY, '1');
          } catch {
            // ignore
          }
          if (supportsFullscreenApi() && !document.fullscreenElement) {
            fullscreenEnforcedRef.current = true;
            setNeedsFullscreenPrompt(true);
          }
          setScreen('taking');
        } else {
          try {
            sessionStorage.removeItem(ACTIVE_EXAM_SESSION_KEY);
          } catch {
            // ignore
          }
          setScreen('code_entry');
        }
      } catch (err) {
        if (!mounted) return;
        toast.error(err instanceof Error ? err.message : 'โหลดข้อมูลแบบทดสอบไม่สำเร็จ');
        setScreen('code_entry');
      }
    };

    checkActive();
    return () => {
      mounted = false;
    };
  }, [invokeExamApi, enterSubmittedState]);

  // Save progress helper
  const saveProgress = useCallback(
    async (nextIndex: number, nextAnswers: Record<string, number>) => {
      const currentAttempt = attemptRef.current;
      if (!currentAttempt || screenRef.current !== 'taking') return;
      try {
        const res = await invokeExamApi({
          action: 'member_save_progress',
          attempt_id: currentAttempt.attempt_id,
          current_question_index: nextIndex,
          answers: nextAnswers,
        });
        if (res.auto_submitted) {
          enterSubmittedState(res.reason === 'violation' ? 'violation' : 'timeout');
        }
      } catch {
        // Silent background save failure; will sync on next action/submit
      }
    },
    [invokeExamApi, enterSubmittedState],
  );

  // Report anti-cheat violation (debounced 1500ms to prevent blur+visibilitychange double count)
  const reportViolation = useCallback(
    async (violationType: string, message: string) => {
      const currentAttempt = attemptRef.current;
      if (!currentAttempt || screenRef.current !== 'taking' || autoSubmittingRef.current) return;

      const now = Date.now();
      if (now - lastViolationTsRef.current < 1500) return;
      lastViolationTsRef.current = now;

      try {
        const res = await invokeExamApi({
          action: 'member_report_violation',
          attempt_id: currentAttempt.attempt_id,
          violation_type: violationType,
          answers: answersRef.current,
        });

        const nextCount = Number(res.violation_count ?? violationCount + 1);
        const maxV = Number(res.max_violations ?? currentAttempt.max_violations ?? 3);
        setViolationCount(nextCount);

        if (res.auto_submitted || res.already_submitted) {
          autoSubmittingRef.current = true;
          toast.error('ละเมิดกฎเกิน 3 ครั้ง ระบบส่งข้อสอบอัตโนมัติทันที');
          enterSubmittedState('violation');
          return;
        }

        const warnText = `${message} (ละเมิดครั้งที่ ${nextCount}/${maxV} — เกิน ${maxV} ครั้งจะส่งข้อสอบอัตโนมัติทันที)`;
        setLastWarning(warnText);
        toast.error(warnText, { duration: 5000 });
      } catch {
        // ignore network hiccup
      }
    },
    [invokeExamApi, enterSubmittedState, violationCount],
  );

  // Submit exam handler
  const submitExam = useCallback(
    async (reason: 'manual' | 'timeout' = 'manual') => {
      const currentAttempt = attemptRef.current;
      if (!currentAttempt || autoSubmittingRef.current) return;
      autoSubmittingRef.current = true;
      setSubmitting(true);
      try {
        await invokeExamApi({
          action: 'member_submit_attempt',
          attempt_id: currentAttempt.attempt_id,
          answers: answersRef.current,
          reason,
        });
        enterSubmittedState(reason);
      } catch (err) {
        autoSubmittingRef.current = false;
        toast.error(err instanceof Error ? err.message : 'ส่งคำตอบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      } finally {
        setSubmitting(false);
        setConfirmSubmitOpen(false);
      }
    },
    [invokeExamApi, enterSubmittedState],
  );

  // Countdown timer when taking exam
  useEffect(() => {
    if (screen !== 'taking' || !attempt?.expires_at) {
      setRemainingSeconds(null);
      return;
    }

    const expiresMs = new Date(attempt.expires_at).getTime();
    const tick = () => {
      const approxServerNow = Date.now() + serverOffsetMs;
      const secs = Math.max(0, Math.ceil((expiresMs - approxServerNow) / 1000));
      setRemainingSeconds(secs);
      if (secs <= 0 && !autoSubmittingRef.current) {
        toast.warning('หมดเวลาทำข้อสอบ ระบบกำลังส่งคำตอบอัตโนมัติ...');
        submitExam('timeout');
      }
    };

    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [screen, attempt?.expires_at, serverOffsetMs, submitExam]);

  // Strict Anti-Cheat Listeners while screen === 'taking'
  useEffect(() => {
    if (screen !== 'taking') return;

    const blockEvent = (e: Event) => {
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if (e.key === 'PrintScreen') {
        e.preventDefault();
        setBlurShieldActive(true);
        window.setTimeout(() => setBlurShieldActive(false), 2000);
        reportViolation('print_screen', 'ตรวจพบการกดปุ่มแคปหน้าจอ (PrintScreen)');
        return;
      }

      if (
        e.key === 'F12' ||
        (mod && ['c', 'x', 'v', 'a', 'p', 's', 'u'].includes(key)) ||
        (mod && e.shiftKey && ['i', 'j', 'c', 's'].includes(key))
      ) {
        e.preventDefault();
        toast.warning('ไม่อนุญาตให้คัดลอก พิมพ์ หรือเปิดเครื่องมือนักพัฒนาระหว่างสอบ');
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        reportViolation('tab_switch', 'ตรวจพบการสลับแท็บหรือพับหน้าจอ');
      }
    };

    const handleWindowBlur = () => {
      if (!document.hidden) {
        reportViolation('window_blur', 'ตรวจพบการสลับไปใช้งานหน้าต่างอื่น');
      }
    };

    const handleFullscreenChange = () => {
      if (fullscreenEnforcedRef.current && !document.fullscreenElement && screenRef.current === 'taking') {
        setNeedsFullscreenPrompt(true);
        reportViolation('fullscreen_exit', 'ตรวจพบการออกจากโหมดเต็มหน้าจอ (Fullscreen)');
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    document.addEventListener('copy', blockEvent);
    document.addEventListener('cut', blockEvent);
    document.addEventListener('paste', blockEvent);
    document.addEventListener('contextmenu', blockEvent);
    document.addEventListener('selectstart', blockEvent);
    document.addEventListener('dragstart', blockEvent);
    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('copy', blockEvent);
      document.removeEventListener('cut', blockEvent);
      document.removeEventListener('paste', blockEvent);
      document.removeEventListener('contextmenu', blockEvent);
      document.removeEventListener('selectstart', blockEvent);
      document.removeEventListener('dragstart', blockEvent);
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [screen, reportViolation]);

  // Join session by 6-digit code
  const handleJoinExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '').trim();
    if (cleaned.length !== 6) {
      toast.error('กรุณากรอกรหัส 6 หลักให้ครบถ้วน');
      return;
    }

    setJoining(true);
    autoSubmittingRef.current = false;

    // Request Fullscreen inside user gesture if supported
    const fsSupported = supportsFullscreenApi();
    if (fsSupported) {
      const entered = await tryEnterFullscreen();
      fullscreenEnforcedRef.current = entered;
    } else {
      fullscreenEnforcedRef.current = false;
    }

    try {
      const data = await invokeExamApi({
        action: 'member_join_by_code',
        code: cleaned,
      });

      const started: ActiveAttemptState = {
        attempt_id: data.attempt_id,
        exam_title: data.exam_title,
        exam_description: data.exam_description ?? '',
        time_limit_minutes: data.time_limit_minutes ?? null,
        started_at: data.started_at,
        expires_at: data.expires_at ?? null,
        current_question_index: 0,
        answers: {},
        violation_count: 0,
        max_violations: data.max_violations ?? 3,
        questions: data.questions ?? [],
      };
      if (data.server_now) {
        setServerOffsetMs(new Date(data.server_now).getTime() - Date.now());
      }
      setAttempt(started);
      setCurrentIndex(0);
      setAnswers({});
      setViolationCount(0);
      setLastWarning(null);
      setNeedsFullscreenPrompt(false);
      try {
        sessionStorage.setItem(ACTIVE_EXAM_SESSION_KEY, '1');
      } catch {
        // ignore
      }
      setScreen('taking');
    } catch (err) {
      fullscreenEnforcedRef.current = false;
      tryExitFullscreen();
      toast.error(err instanceof Error ? err.message : 'เข้าห้องสอบไม่สำเร็จ');
    } finally {
      setJoining(false);
    }
  };

  const handleSelectChoice = (questionId: string, choiceIdx: number) => {
    const nextAnswers = { ...answers, [questionId]: choiceIdx };
    setAnswers(nextAnswers);
    saveProgress(currentIndex, nextAnswers);
  };

  const handleGoToQuestion = (nextIdx: number) => {
    if (!attempt) return;
    const clamped = Math.max(0, Math.min(attempt.questions.length - 1, nextIdx));
    setCurrentIndex(clamped);
    saveProgress(clamped, answers);
  };

  const watermarkLabel = useMemo(() => {
    const name = user?.discord_username || user?.username || 'Member';
    const id = user?.discord_id || user?.id?.slice(0, 8) || '';
    return `${name} • ${id}`;
  }, [user]);

  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const totalQuestions = attempt?.questions.length ?? 0;
  const currentQuestion = attempt?.questions[currentIndex] ?? null;

  // =========================================================================
  // RENDER: LOADING
  // =========================================================================
  if (screen === 'loading') {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <CozyNavbar />
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3 text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm">กำลังตรวจสอบสถานะแบบทดสอบ...</p>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER: CODE ENTRY
  // =========================================================================
  if (screen === 'code_entry') {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <CozyNavbar />
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <Card className="w-full max-w-md border-latte/40 dark:border-[#2A221E] shadow-xl">
            <CardHeader className="text-center space-y-2 pb-4">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-primary/15 text-primary flex items-center justify-center">
                <KeyRound className="w-7 h-7" />
              </div>
              <CardTitle className="text-2xl font-black">เข้าสู่ห้องทำแบบทดสอบ</CardTitle>
              <CardDescription>
                กรอกรหัสสุ่ม 6 หลักที่ได้รับจากทีมงาน (รหัสเปลี่ยนทุก 30 วินาที)
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              <form onSubmit={handleJoinExam} className="space-y-4">
                <div className="space-y-2">
                  <Input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="text-center font-mono text-3xl font-black tracking-[0.35em] h-16 rounded-xl"
                    autoFocus
                    disabled={joining}
                  />
                </div>

                <Button
                  type="submit"
                  className="w-full h-12 rounded-xl font-bold text-base"
                  disabled={joining || code.length !== 6}
                >
                  {joining ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      กำลังตรวจสอบรหัส...
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4 mr-2" />
                      เริ่มทำแบบทดสอบ
                    </>
                  )}
                </Button>
              </form>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs space-y-1.5 text-amber-900 dark:text-amber-200">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  กติกาและระบบป้องกันการทุจริต
                </p>
                <ul className="list-disc pl-5 space-y-1 opacity-90">
                  <li>ระบบจะเปิดโหมดเต็มหน้าจอ (Fullscreen) อัตโนมัติบนอุปกรณ์ที่รองรับ</li>
                  <li>ห้ามสลับแท็บ ออกนอกหน้าต่าง คัดลอกข้อความ แคปหน้าจอ หรือรีเฟรชหน้าเว็บ</li>
                  <li>หากละเมิดกฎเกิน 3 ครั้ง ระบบจะตัดจบและส่งข้อสอบอัตโนมัติทันที</li>
                  <li>หลังส่งคำตอบ ระบบจะส่งผลให้ทีมงานตรวจสอบโดยไม่แสดงคะแนนบนหน้าจอ</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  // =========================================================================
  // RENDER: SUBMITTED CONFIRMATION (NO SCORE SHOWN)
  // =========================================================================
  if (screen === 'submitted') {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <CozyNavbar />
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <Card className="w-full max-w-md text-center border-latte/40 dark:border-[#2A221E] shadow-xl">
            <CardContent className="p-8 space-y-5">
              <div
                className={`mx-auto w-16 h-16 rounded-full flex items-center justify-center ${
                  submitReason === 'violation'
                    ? 'bg-destructive/15 text-destructive'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {submitReason === 'violation' ? (
                  <ShieldAlert className="w-9 h-9" />
                ) : (
                  <CheckCircle2 className="w-9 h-9" />
                )}
              </div>

              <div className="space-y-2">
                <h1 className="text-2xl font-black">
                  {submitReason === 'violation'
                    ? 'ระบบตัดจบและส่งคำตอบอัตโนมัติ'
                    : submitReason === 'timeout'
                      ? 'หมดเวลาทำแบบทดสอบ'
                      : 'ส่งคำตอบเรียบร้อยแล้ว'}
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {submitReason === 'violation'
                    ? 'ตรวจพบการละเมิดกฎการสอบเกิน 3 ครั้ง ระบบได้บันทึกคำตอบล่าสุดและส่งให้ทีมงานตรวจสอบแล้ว'
                    : submitReason === 'timeout'
                      ? 'ระบบได้บันทึกคำตอบทั้งหมดที่คุณทำไว้และส่งให้ทีมงานตรวจสอบเรียบร้อยแล้ว'
                      : 'ขอบคุณที่ทำแบบทดสอบ คำตอบของคุณถูกส่งไปยังทีมงานเรียบร้อยแล้ว กรุณารอการประกาศผลจากทีมงาน'}
                </p>
              </div>

              <Button onClick={() => navigate('/')} className="w-full h-11 rounded-xl font-bold">
                <Home className="w-4 h-4 mr-2" />
                กลับหน้าหลัก
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  // =========================================================================
  // RENDER: ACTIVE EXAM ROOM (STRICT ANTI-CHEAT)
  // =========================================================================
  return (
    <div
      className={`min-h-screen flex flex-col bg-background select-none relative overflow-x-hidden ${
        blurShieldActive ? 'blur-lg' : ''
      }`}
      style={{ WebkitUserSelect: 'none', userSelect: 'none' }}
    >
      {/* Diagonal Anti-Screenshot Watermark Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 overflow-hidden opacity-[0.07] dark:opacity-[0.09]"
      >
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-16 -rotate-24 scale-125 h-full w-full place-items-center">
          {Array.from({ length: 16 }).map((_, idx) => (
            <span
              key={idx}
              className="font-mono text-xs sm:text-sm font-bold whitespace-nowrap text-foreground"
            >
              {watermarkLabel}
            </span>
          ))}
        </div>
      </div>

      {/* Fullscreen Re-entry Blocker */}
      {needsFullscreenPrompt && (
        <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-md flex items-center justify-center p-4">
          <Card className="max-w-md w-full border-destructive/50 shadow-2xl text-center">
            <CardContent className="p-6 space-y-4">
              <div className="mx-auto w-14 h-14 rounded-full bg-destructive/15 text-destructive flex items-center justify-center">
                <Maximize2 className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold">กรุณากลับเข้าสู่โหมดเต็มหน้าจอ</h2>
                <p className="text-xs text-muted-foreground">
                  การออกจากโหมดเต็มหน้าจอถูกบันทึกเป็นการละเมิดกฎ (ขณะนี้ {violationCount}/
                  {attempt?.max_violations ?? 3} ครั้ง — เกิน 3 ครั้งระบบจะส่งข้อสอบอัตโนมัติ)
                </p>
              </div>
              <Button
                className="w-full"
                onClick={async () => {
                  const ok = await tryEnterFullscreen();
                  if (ok || !supportsFullscreenApi()) {
                    setNeedsFullscreenPrompt(false);
                  } else {
                    toast.error('เบราว์เซอร์ปฏิเสธการเข้า Fullscreen กรุณากดลองใหม่อีกครั้ง');
                  }
                }}
              >
                <Maximize2 className="w-4 h-4 mr-2" />
                เข้าสู่โหมดเต็มหน้าจอเพื่อทำข้อสอบต่อ
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Top Exam Status Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-bold text-sm sm:text-base truncate">{attempt?.exam_title}</h1>
            <p className="text-xs text-muted-foreground">
              ข้อที่ {currentIndex + 1} จาก {totalQuestions} • ตอบแล้ว {answeredCount}/{totalQuestions}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {remainingSeconds !== null && (
              <Badge
                variant={remainingSeconds <= 60 ? 'destructive' : 'secondary'}
                className="font-mono text-sm px-2.5 py-1 gap-1.5"
              >
                <Clock className="w-3.5 h-3.5" />
                {formatCountdown(remainingSeconds)}
              </Badge>
            )}
            <Badge
              variant={violationCount > 0 ? 'destructive' : 'outline'}
              className="text-xs px-2.5 py-1 gap-1"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              ละเมิด {violationCount}/{attempt?.max_violations ?? 3}
            </Badge>
          </div>
        </div>
      </header>

      {/* Main Question Area */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 space-y-5 relative z-10">
        {lastWarning && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs sm:text-sm text-destructive font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{lastWarning}</span>
          </div>
        )}

        {currentQuestion && (
          <Card className="border-border/80 shadow-lg">
            <CardHeader className="space-y-3 pb-4">
              <div className="flex items-center justify-between">
                <Badge variant="secondary" className="font-bold">
                  คำถามข้อที่ {currentIndex + 1}
                </Badge>
                {answers[currentQuestion.id] !== undefined && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    เลือกคำตอบแล้ว
                  </span>
                )}
              </div>

              <CardTitle className="text-base sm:text-lg leading-relaxed whitespace-pre-wrap font-semibold">
                {currentQuestion.question_text}
              </CardTitle>

              {currentQuestion.image_url && (
                <div className="pt-1">
                  <img
                    src={currentQuestion.image_url}
                    alt={`ภาพประกอบข้อที่ ${currentIndex + 1}`}
                    draggable={false}
                    className="max-h-72 mx-auto rounded-xl border border-border object-contain bg-muted/20 pointer-events-none"
                  />
                </div>
              )}
            </CardHeader>

            <CardContent className="space-y-2.5">
              {currentQuestion.choices.map((choiceText, cIdx) => {
                const isSelected = answers[currentQuestion.id] === cIdx;
                return (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => handleSelectChoice(currentQuestion.id, cIdx)}
                    className={`w-full text-left flex items-start gap-3 p-3.5 sm:p-4 rounded-xl border-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary/10 text-foreground shadow-sm'
                        : 'border-border/70 bg-card hover:border-primary/40 hover:bg-muted/30 text-foreground'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {['A', 'B', 'C', 'D'][cIdx]}
                    </span>
                    <span className="text-sm sm:text-base leading-relaxed flex-1">
                      {choiceText}
                    </span>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        )}

        {/* Navigation Controls */}
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={currentIndex === 0}
            onClick={() => handleGoToQuestion(currentIndex - 1)}
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            ข้อก่อนหน้า
          </Button>

          {currentIndex < totalQuestions - 1 ? (
            <Button type="button" onClick={() => handleGoToQuestion(currentIndex + 1)}>
              ข้อถัดไป
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          ) : (
            <Button
              type="button"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => setConfirmSubmitOpen(true)}
            >
              <Send className="w-4 h-4 mr-1.5" />
              ส่งคำตอบ
            </Button>
          )}
        </div>

        {/* Question Jump Navigator */}
        <Card className="border-border/60">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-muted-foreground">เลือกข้าม / ย้อนกลับไปข้ออื่น</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setConfirmSubmitOpen(true)}
              >
                <Send className="w-3 h-3 mr-1" />
                ส่งคำตอบ ({answeredCount}/{totalQuestions})
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {attempt?.questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = answers[q.id] !== undefined;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleGoToQuestion(idx)}
                    className={`w-9 h-9 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      isCurrent
                        ? 'border-primary bg-primary text-primary-foreground ring-2 ring-primary/30'
                        : isAnswered
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-border bg-muted/30 text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </main>

      {/* Confirm Submit Dialog */}
      <AlertDialog open={confirmSubmitOpen} onOpenChange={setConfirmSubmitOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการส่งคำตอบ?</AlertDialogTitle>
            <AlertDialogDescription>
              คุณตอบไปแล้ว {answeredCount} จาก {totalQuestions} ข้อ
              {answeredCount < totalQuestions
                ? ` (ยังมีอีก ${totalQuestions - answeredCount} ข้อที่ยังไม่ได้เลือกคำตอบ)`
                : ' ครบทุกข้อแล้ว'}
              {' '}เมื่อส่งแล้วจะไม่สามารถกลับมาแก้ไขได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>กลับไปตรวจทาน</AlertDialogCancel>
            <AlertDialogAction
              disabled={submitting}
              onClick={(e) => {
                e.preventDefault();
                submitExam('manual');
              }}
            >
              {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              ยืนยันส่งคำตอบ
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
