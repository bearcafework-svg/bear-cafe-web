import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth-context';
import { useSeoMeta } from '@/lib/seo';
import { useCafeDoodleTheme, useChristmasTheme } from '@/lib/seasonal-theme';
import { jazzCafeAudio } from '@/lib/jazz-cafe-audio';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { CozyNavbar } from '@/components/bear-cafe/CozyNavbar';
import { Doodle } from '@/components/ui/Doodle';
import { ChristmasDoodle } from '@/components/christmas/ChristmasDoodle';
import { CafeDoodle } from '@/components/cafe/CafeDoodle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  ChevronLeft,
  ChevronRight,
  Send,
  Maximize2,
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

// Doodle Cozy Design System classes (matching Bear Café Doodle + Christmas theme)
const doodleCanvasClass =
  'min-h-screen flex flex-col bg-[#F5F3EF] dark:bg-[#1E1916] text-[#2C211B] dark:text-[#F4EFE6]';
const doodleCardClass =
  'rounded-2xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/85 bg-[#FFFDF8] dark:bg-[#2A2521] shadow-[5px_5px_0_#D3CEC5] dark:shadow-[5px_5px_0_#0F0D0C]';
const doodlePrimaryBtnClass =
  'rounded-xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/85 bg-[#E06B6B] hover:bg-[#D85D5D] dark:bg-[#E57A7A] dark:hover:bg-[#DC6A6A] text-[#1A1A1A] font-bold shadow-[3px_3px_0_#2C211B] dark:shadow-[3px_3px_0_#0F0D0C] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all';
const doodleOutlineBtnClass =
  'rounded-xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 bg-[#FFFDF8] hover:bg-[#F5F3EF] dark:bg-[#2A2521] dark:hover:bg-[#352E29] text-[#2C211B] dark:text-[#F4EFE6] font-bold shadow-[3px_3px_0_#D3CEC5] dark:shadow-[3px_3px_0_#0F0D0C] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all';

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
  const isChristmas = useChristmasTheme();
  const isCafeDoodle = useCafeDoodleTheme();
  const isDoodleMode = isChristmas || isCafeDoodle;

  // Pause background cafe BGM immediately upon entering /exam
  useEffect(() => {
    jazzCafeAudio.pause();
  }, []);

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
  const [fiveMinWarningOpen, setFiveMinWarningOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitReason, setSubmitReason] = useState<SubmitReason>('manual');

  const attemptRef = useRef<ActiveAttemptState | null>(null);
  const answersRef = useRef<Record<string, number>>({});
  const screenRef = useRef<ExamScreen>('loading');
  const lastViolationTsRef = useRef<number>(0);
  const fullscreenEnforcedRef = useRef<boolean>(false);
  const autoSubmittingRef = useRef<boolean>(false);
  const fiveMinWarningShownForRef = useRef<string | null>(null);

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

  // Check active attempt on mount (refresh recovery + violation count)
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
        // Silent background save failure
      }
    },
    [invokeExamApi, enterSubmittedState],
  );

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
        // ignore
      }
    },
    [invokeExamApi, enterSubmittedState, violationCount],
  );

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

  // Countdown timer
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

      // Show 5-minute last-call clock popup once per attempt
      if (
        secs > 0 &&
        secs <= 300 &&
        fiveMinWarningShownForRef.current !== attempt.attempt_id
      ) {
        fiveMinWarningShownForRef.current = attempt.attempt_id;
        setFiveMinWarningOpen(true);
      }

      if (secs <= 0 && !autoSubmittingRef.current) {
        setFiveMinWarningOpen(false);
        toast.warning('หมดเวลาทำข้อสอบ ระบบกำลังส่งคำตอบอัตโนมัติ...');
        submitExam('timeout');
      }
    };

    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [screen, attempt?.expires_at, serverOffsetMs, submitExam]);

  // Strict Anti-Cheat Listeners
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
        reportViolation('fullscreen_exit', 'ตรวจพบการออกจากโหมดเต็มหน้าจอ');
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

  const handleJoinExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '').trim();
    if (cleaned.length !== 6) {
      toast.error('กรุณากรอกรหัส 6 หลักให้ครบถ้วน');
      return;
    }

    setJoining(true);
    autoSubmittingRef.current = false;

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
      <div className={doodleCanvasClass}>
        <CozyNavbar />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className={`${doodleCardClass} px-8 py-7 flex flex-col items-center gap-3`}>
            {isDoodleMode ? (
              <ChristmasDoodle name="xmas-bear-scarf-empty" className="w-16 h-16 animate-bounce" />
            ) : (
              <Doodle name="bear-avatar-fallback" className="w-14 h-14 animate-bounce" />
            )}
            <p className="text-sm font-bold">กำลังเตรียมห้องทำแบบทดสอบ...</p>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER: CODE ENTRY (DOODLE COZY + SEASONAL)
  // =========================================================================
  if (screen === 'code_entry') {
    return (
      <div className={doodleCanvasClass}>
        <CozyNavbar />
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="relative w-full max-w-md">
            {isDoodleMode && (
              <ChristmasDoodle
                name="xmas-santa-hat"
                className="pointer-events-none select-none absolute -top-6 -left-4 w-14 h-14 sm:w-16 sm:h-16 -rotate-12 z-20"
              />
            )}

            <div className={`${doodleCardClass} p-6 sm:p-8 space-y-5 relative`}>
              {isDoodleMode && (
                <div className="flex justify-center -mt-2">
                  <ChristmasDoodle
                    name="xmas-fairy-lights"
                    className="pointer-events-none select-none w-48 h-10"
                  />
                </div>
              )}

              <div className="flex flex-col items-center text-center space-y-2">
                {isDoodleMode ? (
                  <ChristmasDoodle name="xmas-bear-scarf-empty" className="w-20 h-20" />
                ) : (
                  <div className="w-16 h-16 rounded-2xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 bg-[#F2C96B]/30 flex items-center justify-center shadow-[3px_3px_0_#D3CEC5] dark:shadow-[3px_3px_0_#0F0D0C]">
                    <Doodle name="bear-avatar-fallback" className="w-12 h-12" />
                  </div>
                )}

                <h1 className="text-2xl font-black tracking-tight">เข้าสู่ห้องทำแบบทดสอบ</h1>
                <p className="text-xs sm:text-sm text-[#574E47] dark:text-[#CFC5BC] leading-relaxed">
                  กรอกรหัส 6 หลักที่ได้รับจากผู้คุมสอบ (รหัสเปลี่ยนทุก 30 วินาที)
                </p>
              </div>

              <form onSubmit={handleJoinExam} className="space-y-4">
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="text-center font-mono text-3xl font-black tracking-[0.35em] h-16 rounded-xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 bg-white dark:bg-[#1E1916] shadow-[3px_3px_0_#D3CEC5] dark:shadow-[3px_3px_0_#0F0D0C] focus-visible:ring-0"
                  autoFocus
                  disabled={joining}
                />

                <Button
                  type="submit"
                  className={`w-full h-12 text-base ${doodlePrimaryBtnClass}`}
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

              <div className="rounded-xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/60 bg-[#F2C96B]/25 dark:bg-[#F2C96B]/12 p-4 text-xs space-y-1.5">
                <p className="font-bold flex items-center gap-1.5 text-[#2C211B] dark:text-[#F6D57D]">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  กติกาการทำแบบทดสอบ
                </p>
                <ul className="list-disc pl-5 space-y-1 text-[#4E3F30] dark:text-[#E8DFD5]/90">
                  <li>เปิดโหมดเต็มหน้าจออัตโนมัติบนอุปกรณ์ที่รองรับ</li>
                  <li>ห้ามสลับแท็บ ออกนอกหน้าต่าง คัดลอก แคปหน้าจอ หรือรีเฟรชหน้าเว็บ</li>
                  <li>หากละเมิดกฎเกิน 3 ครั้ง ระบบจะส่งคำตอบอัตโนมัติทันที</li>
                  <li>หลังส่งแล้ว ระบบจะส่งผลให้ผู้คุมสอบตรวจโดยไม่แสดงคะแนนบนหน้าจอ</li>
                </ul>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // RENDER: SUBMITTED CONFIRMATION (NO SCORE SHOWN)
  // =========================================================================
  if (screen === 'submitted') {
    return (
      <div className={doodleCanvasClass}>
        <CozyNavbar />
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="relative w-full max-w-md">
            {isDoodleMode && (
              <ChristmasDoodle
                name="xmas-santa-hat"
                className="pointer-events-none select-none absolute -top-6 -left-4 w-14 h-14 -rotate-12 z-20"
              />
            )}

            <div className={`${doodleCardClass} p-8 text-center space-y-5`}>
              <div
                className={`mx-auto w-20 h-20 rounded-2xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 flex items-center justify-center shadow-[3px_3px_0_#D3CEC5] dark:shadow-[3px_3px_0_#0F0D0C] ${
                  submitReason === 'violation'
                    ? 'bg-[#E06B6B]/25'
                    : 'bg-[#6FA883]/25'
                }`}
              >
                {submitReason === 'violation' ? (
                  <ShieldAlert className="w-10 h-10 text-[#E06B6B]" />
                ) : isDoodleMode ? (
                  <ChristmasDoodle name="xmas-bear-scarf-empty" className="w-16 h-16" />
                ) : (
                  <Doodle name="status-success-circle" className="w-12 h-12" />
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
                <p className="text-sm text-[#574E47] dark:text-[#CFC5BC] leading-relaxed">
                  {submitReason === 'violation'
                    ? 'ตรวจพบการละเมิดกฎเกิน 3 ครั้ง ระบบได้บันทึกคำตอบล่าสุดและส่งให้ผู้คุมสอบแล้ว'
                    : submitReason === 'timeout'
                      ? 'ระบบได้บันทึกคำตอบทั้งหมดที่ทำไว้และส่งให้ผู้คุมสอบเรียบร้อยแล้ว'
                      : 'ขอบคุณที่ทำแบบทดสอบ คำตอบของคุณถูกส่งไปยังผู้คุมสอบเรียบร้อยแล้ว กรุณารอประกาศผลจากทีมงาน'}
                </p>
              </div>

              <Button
                onClick={() => navigate('/')}
                className={`w-full h-11 ${doodlePrimaryBtnClass}`}
              >
                <Home className="w-4 h-4 mr-2" />
                กลับหน้าหลัก
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // RENDER: ACTIVE EXAM ROOM (DOODLE + STRICT ANTI-CHEAT)
  // =========================================================================
  return (
    <div
      className={`${doodleCanvasClass} select-none relative overflow-x-hidden ${
        blurShieldActive ? 'blur-lg' : ''
      }`}
      style={{ WebkitUserSelect: 'none', userSelect: 'none' }}
    >
      {/* Diagonal Anti-Screenshot Watermark Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 overflow-hidden opacity-[0.06] dark:opacity-[0.08]"
      >
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-16 -rotate-24 scale-125 h-full w-full place-items-center">
          {Array.from({ length: 16 }).map((_, idx) => (
            <span
              key={idx}
              className="font-mono text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              {watermarkLabel}
            </span>
          ))}
        </div>
      </div>

      {/* Fullscreen Re-entry Blocker */}
      {needsFullscreenPrompt && (
        <div className="fixed inset-0 z-50 bg-[#F5F3EF]/95 dark:bg-[#1E1916]/95 backdrop-blur-md flex items-center justify-center p-4">
          <div className={`${doodleCardClass} max-w-md w-full p-6 text-center space-y-4`}>
            <div className="mx-auto w-14 h-14 rounded-2xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 bg-[#E06B6B]/25 text-[#E06B6B] flex items-center justify-center">
              <Maximize2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-black">กรุณากลับเข้าสู่โหมดเต็มหน้าจอ</h2>
              <p className="text-xs text-[#574E47] dark:text-[#CFC5BC]">
                การออกจากโหมดเต็มหน้าจอถูกบันทึกเป็นการละเมิดกฎ (ขณะนี้ {violationCount}/
                {attempt?.max_violations ?? 3} ครั้ง — เกิน 3 ครั้งระบบจะส่งข้อสอบอัตโนมัติ)
              </p>
            </div>
            <Button
              className={`w-full h-11 ${doodlePrimaryBtnClass}`}
              onClick={async () => {
                const ok = await tryEnterFullscreen();
                if (ok || !supportsFullscreenApi()) {
                  setNeedsFullscreenPrompt(false);
                } else {
                  toast.error('เบราว์เซอร์ปฏิเสธการเข้าโหมดเต็มหน้าจอ กรุณากดลองใหม่อีกครั้ง');
                }
              }}
            >
              <Maximize2 className="w-4 h-4 mr-2" />
              กลับเข้าสู่โหมดเต็มหน้าจอ
            </Button>
          </div>
        </div>
      )}

      {/* Top Doodle Exam Status Bar */}
      <header className="sticky top-0 z-30 border-b-2 border-[#2C211B] dark:border-[#F4EFE6]/70 bg-[#FFFDF8]/95 dark:bg-[#2A2521]/95 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {isDoodleMode ? (
              <CafeDoodle name="cafe-exam-clipboard" className="w-7 h-7 shrink-0" />
            ) : (
              <Doodle name="bear-avatar-fallback" className="w-7 h-7 shrink-0" />
            )}
            <div className="min-w-0">
              <h1 className="font-black text-sm sm:text-base truncate">{attempt?.exam_title}</h1>
              <p className="text-xs text-[#574E47] dark:text-[#CFC5BC]">
                ข้อที่ {currentIndex + 1} จาก {totalQuestions} • ตอบแล้ว {answeredCount}/{totalQuestions}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {remainingSeconds !== null && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 font-mono text-xs sm:text-sm font-black ${
                  remainingSeconds <= 60
                    ? 'bg-[#E06B6B] text-[#1A1A1A]'
                    : 'bg-[#F2C96B] text-[#1A1A1A]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {formatCountdown(remainingSeconds)}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 text-xs font-bold ${
                violationCount > 0
                  ? 'bg-[#E06B6B] text-[#1A1A1A]'
                  : 'bg-[#FFFDF8] dark:bg-[#1E1916]'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              เตือน {violationCount}/{attempt?.max_violations ?? 3}
            </span>
          </div>
        </div>
      </header>

      {/* Main Question Area */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 space-y-5 relative z-10">
        {lastWarning && (
          <div className="rounded-xl border-2 border-[#2C211B] dark:border-[#E57A7A] bg-[#E06B6B]/20 px-4 py-3 text-xs sm:text-sm text-[#8F1D1D] dark:text-[#FFD6D6] font-bold flex items-center gap-2 shadow-[3px_3px_0_#D3CEC5] dark:shadow-[3px_3px_0_#0F0D0C]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{lastWarning}</span>
          </div>
        )}

        {currentQuestion && (
          <div className={`${doodleCardClass} p-5 sm:p-7 space-y-5`}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center px-3 py-1 rounded-full border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 bg-[#F2C96B] text-[#1A1A1A] text-xs font-black">
                ข้อที่ {currentIndex + 1}
              </span>
              {answers[currentQuestion.id] !== undefined && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#3D7A54] dark:text-[#7DC296]">
                  <Doodle name="check-mark" className="w-4 h-4" />
                  เลือกคำตอบแล้ว
                </span>
              )}
            </div>

            <h2 className="text-base sm:text-lg leading-relaxed whitespace-pre-wrap font-bold">
              {currentQuestion.question_text}
            </h2>

            {currentQuestion.image_url && (
              <div className="pt-1">
                <img
                  src={currentQuestion.image_url}
                  alt={`ภาพประกอบข้อที่ ${currentIndex + 1}`}
                  draggable={false}
                  className="max-h-72 mx-auto rounded-xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/60 object-contain bg-white dark:bg-[#1E1916] pointer-events-none"
                />
              </div>
            )}

            <div className="space-y-3 pt-1">
              {currentQuestion.choices.map((choiceText, cIdx) => {
                const isSelected = answers[currentQuestion.id] === cIdx;
                return (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => handleSelectChoice(currentQuestion.id, cIdx)}
                    className={`w-full text-left flex items-start gap-3 p-3.5 sm:p-4 rounded-xl border-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#2C211B] dark:border-[#F4EFE6] bg-[#6FA883]/25 dark:bg-[#7DC296]/25 shadow-[3px_3px_0_#2C211B] dark:shadow-[3px_3px_0_#0F0D0C] -translate-x-[1px] -translate-y-[1px]'
                        : 'border-[#2C211B]/50 dark:border-[#F4EFE6]/40 bg-white dark:bg-[#1E1916]/80 hover:border-[#2C211B] dark:hover:border-[#F4EFE6] hover:bg-[#F5F3EF] dark:hover:bg-[#352E29]'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 flex items-center justify-center text-xs font-black shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-[#6FA883] text-[#1A1A1A]'
                          : 'bg-[#F5F3EF] dark:bg-[#2A2521]'
                      }`}
                    >
                      {['A', 'B', 'C', 'D'][cIdx]}
                    </span>
                    <span className="text-sm sm:text-base leading-relaxed font-medium flex-1">
                      {choiceText}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Navigation Controls */}
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            className={`h-11 px-4 ${doodleOutlineBtnClass}`}
            disabled={currentIndex === 0}
            onClick={() => handleGoToQuestion(currentIndex - 1)}
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            ข้อก่อนหน้า
          </Button>

          {currentIndex < totalQuestions - 1 ? (
            <Button
              type="button"
              className={`h-11 px-5 ${doodlePrimaryBtnClass}`}
              onClick={() => handleGoToQuestion(currentIndex + 1)}
            >
              ข้อถัดไป
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          ) : (
            <Button
              type="button"
              className="h-11 px-5 rounded-xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/85 bg-[#6FA883] hover:bg-[#629B76] text-[#1A1A1A] font-bold shadow-[3px_3px_0_#2C211B] dark:shadow-[3px_3px_0_#0F0D0C] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all"
              onClick={() => setConfirmSubmitOpen(true)}
            >
              <Send className="w-4 h-4 mr-1.5" />
              ส่งคำตอบ
            </Button>
          )}
        </div>

        {/* Question Jump Navigator */}
        <div className={`${doodleCardClass} p-4 sm:p-5 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#574E47] dark:text-[#CFC5BC]">
              เลือกข้าม / ย้อนกลับไปข้ออื่น
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={`h-8 text-xs ${doodleOutlineBtnClass}`}
              onClick={() => setConfirmSubmitOpen(true)}
            >
              <Send className="w-3 h-3 mr-1" />
              ส่งคำตอบ ({answeredCount}/{totalQuestions})
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {attempt?.questions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = answers[q.id] !== undefined;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => handleGoToQuestion(idx)}
                  className={`w-9 h-9 rounded-xl text-xs font-black border-2 transition-all cursor-pointer ${
                    isCurrent
                      ? 'border-[#2C211B] dark:border-[#F4EFE6] bg-[#F2C96B] text-[#1A1A1A] shadow-[2px_2px_0_#2C211B] dark:shadow-[2px_2px_0_#0F0D0C]'
                      : isAnswered
                        ? 'border-[#2C211B]/70 dark:border-[#7DC296] bg-[#6FA883]/30 text-[#2C211B] dark:text-[#F4EFE6]'
                        : 'border-[#2C211B]/35 dark:border-[#F4EFE6]/30 bg-white dark:bg-[#1E1916] text-[#574E47] dark:text-[#CFC5BC] hover:border-[#2C211B]'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {/* 5-Minute Last-Call Clock Warning Popup */}
      <AlertDialog open={fiveMinWarningOpen} onOpenChange={setFiveMinWarningOpen}>
        <AlertDialogContent className="max-w-sm rounded-2xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/85 bg-[#FFFDF8] dark:bg-[#2A2521] shadow-[5px_5px_0_#D3CEC5] dark:shadow-[5px_5px_0_#0F0D0C] text-center">
          <AlertDialogHeader className="items-center text-center space-y-3">
            <div className="mx-auto w-16 h-16 rounded-2xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 bg-[#F2C96B] text-[#1A1A1A] flex items-center justify-center shadow-[3px_3px_0_#2C211B] dark:shadow-[3px_3px_0_#0F0D0C]">
              <Clock className="w-9 h-9 animate-pulse" />
            </div>
            <AlertDialogTitle className="text-xl font-black text-[#2C211B] dark:text-[#F4EFE6]">
              เหลือเวลา 5 นาทีสุดท้าย!
            </AlertDialogTitle>
            {remainingSeconds !== null && (
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border-2 border-[#2C211B] dark:border-[#F4EFE6]/80 bg-[#E06B6B] text-[#1A1A1A] font-mono text-2xl font-black">
                <Clock className="w-5 h-5" />
                {formatCountdown(remainingSeconds)}
              </div>
            )}
            <AlertDialogDescription className="text-xs sm:text-sm text-[#574E47] dark:text-[#CFC5BC] leading-relaxed">
              กรุณาตรวจสอบคำตอบให้ครบถ้วน (ขณะนี้ตอบแล้ว {answeredCount}/{totalQuestions} ข้อ)
              เมื่อหมดเวลาระบบจะส่งคำตอบอัตโนมัติทันที
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center pt-1">
            <AlertDialogAction
              className={`w-full h-11 ${doodlePrimaryBtnClass}`}
              onClick={() => setFiveMinWarningOpen(false)}
            >
              รับทราบ ทำข้อสอบต่อ
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Submit Dialog */}
      <AlertDialog open={confirmSubmitOpen} onOpenChange={setConfirmSubmitOpen}>
        <AlertDialogContent className="rounded-2xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/85 bg-[#FFFDF8] dark:bg-[#2A2521] shadow-[5px_5px_0_#D3CEC5] dark:shadow-[5px_5px_0_#0F0D0C]">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-black text-[#2C211B] dark:text-[#F4EFE6]">
              ยืนยันการส่งคำตอบ?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[#574E47] dark:text-[#CFC5BC]">
              คุณตอบไปแล้ว {answeredCount} จาก {totalQuestions} ข้อ
              {answeredCount < totalQuestions
                ? ` (ยังมีอีก ${totalQuestions - answeredCount} ข้อที่ยังไม่ได้เลือกคำตอบ)`
                : ' ครบทุกข้อแล้ว'}{' '}
              เมื่อส่งแล้วจะไม่สามารถกลับมาแก้ไขได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={submitting}
              className="rounded-xl border-2 border-[#2C211B] dark:border-[#F4EFE6]/70"
            >
              กลับไปตรวจทาน
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={submitting}
              className={doodlePrimaryBtnClass}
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
