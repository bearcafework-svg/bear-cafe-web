import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Sparkles,
  UserCheck,
  Flame,
  Share2,
  ChevronRight,
  ChevronLeft,
  X,
  Clock,
  RefreshCw,
  Bell,
  Headphones,
  Bot,
  MessageSquareHeart,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { t } from '@/content';

export interface OwnerTourServer {
  id: string;
  name: string;
  custom_slug?: string | null;
}

interface OwnerOnboardingTourProps {
  open: boolean;
  onClose: (markCompleted: boolean) => void;
  approvedServers: OwnerTourServer[];
  onEnableMyOnly?: () => void;
}

interface TourStep {
  id: string;
  badge: string;
  title: string;
  description: string;
  highlights: { icon: React.ElementType; text: string }[];
  targetSelector?: string;
  requiresMyOnly?: boolean;
  icon: React.ElementType;
}

export function OwnerOnboardingTour({
  open,
  onClose,
  approvedServers,
  onEnableMyOnly,
}: OwnerOnboardingTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const onEnableMyOnlyRef = useRef(onEnableMyOnly);
  onEnableMyOnlyRef.current = onEnableMyOnly;

  const primaryServer = approvedServers[0];
  const serverLabel = primaryServer
    ? approvedServers.length > 1
      ? `"${primaryServer.name}" และอีก ${approvedServers.length - 1} เซิร์ฟเวอร์`
      : `"${primaryServer.name}"`
    : 'เซิร์ฟเวอร์ของคุณ';

  const steps: TourStep[] = [
    {
      id: 'welcome',
      badge: t('ownerTour.s0Badge'),
      title: t('ownerTour.s0Title'),
      description: t('ownerTour.s0Desc', { serverLabel }),
      icon: Sparkles,
      highlights: [
        {
          icon: UserCheck,
          text: 'กรองและจัดการเซิร์ฟเวอร์ของคุณได้ทันทีผ่านสวิตช์ "ของฉัน"',
        },
        {
          icon: Flame,
          text: 'กดดันเซิร์ฟเวอร์ทุก 7 วันเพื่อขึ้นหน้าแรกและรักษาสิทธิ์ Carousel',
        },
        {
          icon: Headphones,
          text: 'เชื่อมบอทคุมะเพื่อโชว์คนลงห้องเสียงสดและรับแจ้งเตือนใน Discord',
        },
        {
          icon: Bell,
          text: 'แชร์ลิงก์รีวิว (?review=...) พร้อมรับแจ้งเตือนเมื่อมีคนให้ดาว',
        },
      ],
    },
    {
      id: 'my-servers',
      badge: t('ownerTour.s1Badge'),
      title: t('ownerTour.s1Title'),
      description: t('ownerTour.s1Desc'),
      icon: UserCheck,
      targetSelector: '#owner-my-switch-wrapper',
      highlights: [
        {
          icon: UserCheck,
          text: 'รวมทุกเซิร์ฟเวอร์ของคุณไว้ในที่เดียว ทั้งแก้ไขข้อมูลและเช็กสถานะลิงก์',
        },
      ],
    },
    {
      id: 'bump-7-days',
      badge: t('ownerTour.s2Badge'),
      title: t('ownerTour.s2Title'),
      description: t('ownerTour.s2Desc'),
      icon: Flame,
      targetSelector: '[data-tour="owner-bump-btn"]',
      requiresMyOnly: true,
      highlights: [
        {
          icon: Flame,
          text: 'ดันขึ้นด้านบนสุดของหน้าแรก ให้คนเห็นเซิร์ฟเวอร์ของคุณก่อนใคร',
        },
        {
          icon: Clock,
          text: 'รักษาสิทธิ์ขึ้น Carousel อัตโนมัติ (หากเกิน 7 วันจะหลุดจาก Carousel)',
        },
        {
          icon: RefreshCw,
          text: 'ซิงค์จำนวนสมาชิก ชื่อ ไอคอน และแบนเนอร์ล่าสุดจาก Discord ให้อัตโนมัติ',
        },
      ],
    },
    {
      id: 'kuma-live-voice',
      badge: t('ownerTour.s3Badge'),
      title: t('ownerTour.s3Title'),
      description: t('ownerTour.s3Desc'),
      icon: Headphones,
      highlights: [
        {
          icon: Headphones,
          text: 'แสดงสถานะคนกำลังคุยในห้องเสียงแบบสดๆ ช่วยเพิ่มโอกาสคนกดเข้าร่วม',
        },
        {
          icon: Bot,
          text: 'ตั้งค่าห้องแจ้งเตือนสมาชิกเข้าเซิร์ฟและรีวิวได้บนเว็บไซต์ที่เมนู "จัดการ → ตั้งค่าแจ้งเตือนบอทคุมะ"',
        },
      ],
    },
    {
      id: 'share-reviews',
      badge: t('ownerTour.s4Badge'),
      title: t('ownerTour.s4Title'),
      description: t('ownerTour.s4Desc'),
      icon: Share2,
      highlights: [
        {
          icon: Share2,
          text: 'ตั้งชื่อลิงก์เฉพาะ (?review=ชื่อของคุณ) ให้สมาชิกจำง่ายและแชร์ต่อสะดวก',
        },
        {
          icon: MessageSquareHeart,
          text: 'ทุกครั้งที่มีรีวิวใหม่ ระบบจะแจ้งเตือนที่กระดิ่งมุมขวาบนและทาง Discord',
        },
      ],
    },
  ];

  const currentStep = steps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const progressPercent = ((stepIndex + 1) / steps.length) * 100;

  // Reset to step 0 when opened
  useEffect(() => {
    if (open) {
      setStepIndex(0);
    } else {
      setTargetRect(null);
    }
  }, [open]);

  // Lock background page scroll on mobile/desktop while tour is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Auto-enable "ของฉัน" whenever entering a step that requires owner's server card in DOM
  useEffect(() => {
    if (!open) return;
    if (currentStep?.requiresMyOnly) {
      onEnableMyOnlyRef.current?.();
    }
  }, [open, currentStep?.id, currentStep?.requiresMyOnly]);

  // Locate, safely scroll into upper viewport, and track spotlight target element
  useEffect(() => {
    if (!open) return;

    const selector = currentStep?.targetSelector;
    if (!selector) {
      setTargetRect(null);
      return;
    }

    let cancelled = false;
    let retryCount = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const updateRect = () => {
      if (cancelled) return;
      const el = document.querySelector(selector);
      if (el) {
        setTargetRect(el.getBoundingClientRect());
      } else {
        setTargetRect(null);
      }
    };

    const locateAndScroll = () => {
      if (cancelled) return;
      const el = document.querySelector(selector);
      if (!el) {
        // Retry briefly while React renders filtered owner cards
        if (retryCount < 6) {
          retryCount += 1;
          retryTimer = setTimeout(locateAndScroll, 120);
        } else {
          setTargetRect(null);
        }
        return;
      }

      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight;
      const safeTop = 76; // Clears sticky navbar
      const upperBandLimit = viewportH * 0.42;

      // Only scroll if target is outside the comfortable upper viewport band
      const isAlreadyVisibleInUpperBand =
        rect.top >= safeTop && rect.bottom <= upperBandLimit;

      if (!isAlreadyVisibleInUpperBand) {
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = '';
        const targetScrollY = Math.max(0, window.scrollY + rect.top - (safeTop + 24));
        window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
        settleTimer = setTimeout(() => {
          if (!cancelled) {
            document.body.style.overflow = prevOverflow || 'hidden';
            updateRect();
          }
        }, 320);
      } else {
        setTargetRect(rect);
      }
    };

    locateAndScroll();
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (settleTimer) clearTimeout(settleTimer);
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [open, stepIndex, currentStep?.targetSelector]);

  const handleNext = useCallback(() => {
    if (isLast) {
      onClose(true);
    } else {
      setStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
    }
  }, [isLast, onClose, steps.length]);

  const handlePrev = useCallback(() => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  // Keyboard navigation: Escape, ArrowRight, ArrowLeft
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose(true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, handleNext, handlePrev, isFirst]);

  if (!open || !currentStep) return null;

  const StepIcon = currentStep.icon;

  // Smart positioning so the Tour Card never covers the highlighted target
  const targetIsInLowerHalf =
    targetRect &&
    typeof window !== 'undefined' &&
    targetRect.top + targetRect.height / 2 > window.innerHeight * 0.52;

  const wrapperPositionClass = targetRect
    ? targetIsInLowerHalf
      ? 'items-start pt-16 sm:pt-20 px-3 sm:px-4'
      : 'items-end pb-0 sm:pb-8 px-0 sm:px-4'
    : 'items-end sm:items-center pb-0 sm:pb-4 px-0 sm:px-4';

  const cardShapeClass = targetRect && targetIsInLowerHalf
    ? 'rounded-3xl'
    : 'rounded-t-3xl sm:rounded-3xl';

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex justify-center transition-all duration-200',
        wrapperPositionClass
      )}
      role="dialog"
      aria-modal="true"
      aria-label={t('ownerTour.dialogAria')}
    >
      {/* Dimmed backdrop (when no spotlight hole is active) */}
      <div
        className={cn(
          'fixed inset-0 transition-opacity',
          targetRect ? 'bg-transparent' : 'bg-black/60 backdrop-blur-[2px]'
        )}
        onClick={() => onClose(true)}
      />

      {/* Spotlight ring around target element when visible */}
      {targetRect && (
        <div
          className="fixed z-50 pointer-events-none rounded-2xl border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.62)] transition-all duration-300"
          style={{
            top: Math.max(4, targetRect.top - 6),
            left: Math.max(4, targetRect.left - 6),
            width: targetRect.width + 12,
            height: targetRect.height + 12,
          }}
        />
      )}

      {/* Tour Card (Mobile Bottom Sheet / Smart-docked Desktop Card) */}
      <div
        className={cn(
          'relative z-[51] w-full sm:max-w-md max-h-[72dvh] sm:max-h-[85dvh]',
          'flex flex-col overflow-hidden',
          'border-[1.5px] border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper-card))] text-foreground shadow-[5px_5px_0_0_var(--cafe-shadow-ink)] transition-all',
          cardShapeClass
        )}
      >
        {/* Top Progress Bar */}
        <div className="h-1 w-full bg-muted/70 shrink-0">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Sticky Header */}
        <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Badge
              variant="outline"
              className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 truncate"
            >
              {currentStep.badge}
            </Badge>
            <span className="text-[11px] font-mono text-muted-foreground shrink-0">
              {stepIndex + 1}/{steps.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onClose(true)}
            className="h-9 w-9 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer shrink-0"
            title={t('ownerTour.closeTitle')}
            aria-label={t('ownerTour.closeTitle')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="px-5 py-2 space-y-3.5 overflow-y-auto flex-1">
          {/* Icon + Title */}
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-primary/15 border border-primary/25 text-primary flex items-center justify-center shrink-0">
              <StepIcon className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h3 className="text-sm sm:text-base font-bold leading-snug text-foreground">
                {currentStep.title}
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {currentStep.description}
              </p>
            </div>
          </div>

          {/* Highlights list */}
          <div className="space-y-2 rounded-2xl bg-muted/40 border border-border/60 p-3.5">
            {currentStep.highlights.map((item, idx) => {
              const ItemIcon = item.icon;
              return (
                <div key={idx} className="flex items-start gap-2.5 text-xs">
                  <ItemIcon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span className="text-foreground/90 leading-relaxed">
                    {item.text}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pinned Footer with Step Dots & Spacious Touch Buttons */}
        <div
          className="px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-border/60 bg-muted/20 space-y-3 shrink-0"
        >
          {/* Step Dots */}
          <div className="flex items-center justify-center gap-1.5">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={cn(
                  'h-2 rounded-full transition-all cursor-pointer',
                  idx === stepIndex
                    ? 'w-7 bg-primary'
                    : 'w-2 bg-border hover:bg-primary/40'
                )}
                aria-label={`ไปยังขั้นตอนที่ ${idx + 1}: ${s.title}`}
              />
            ))}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {!isFirst && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handlePrev}
                className="flex-1 h-10 rounded-xl text-xs font-medium gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                {t('ownerTour.back')}
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={handleNext}
              className="flex-1 h-10 rounded-xl text-xs gap-1 cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
            >
              {isLast ? t('ownerTour.finish') : t('ownerTour.next')}
              {!isLast && <ChevronRight className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
