import React, { useEffect, useLayoutEffect, useState, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Doodle, type DoodleName } from '@/components/ui/Doodle';
import { ChevronRight, ChevronLeft, X } from 'lucide-react';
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
  title: string;
  description: string;
  extra?: string;
  chips?: string[];
  kumaDoodle: DoodleName;
  propDoodle?: DoodleName;
  targetSelector?: string;
  requiresMyOnly?: boolean;
}

const TITLE_ID = 'owner-tour-title';
const SPOTLIGHT_PAD = 6;
const BUBBLE_GAP = 12;
const BUBBLE_MARGIN = 12;
const TAIL_WIDTH = 22;

export function OwnerOnboardingTour({
  open,
  onClose,
  approvedServers,
  onEnableMyOnly,
}: OwnerOnboardingTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [bubbleSize, setBubbleSize] = useState<{ width: number; height: number }>({
    width: 312,
    height: 132,
  });
  const bubbleRef = useRef<HTMLDivElement | null>(null);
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
      title: t('ownerTour.s0Title'),
      description: t('ownerTour.s0Desc', { serverLabel }),
      kumaDoodle: 'kuma-happy',
      chips: [
        t('ownerTour.s0Chip1'),
        t('ownerTour.s0Chip2'),
        t('ownerTour.s0Chip3'),
        t('ownerTour.s0Chip4'),
      ],
    },
    {
      id: 'my-servers',
      title: t('ownerTour.s1Title'),
      description: t('ownerTour.s1Desc'),
      kumaDoodle: 'kuma-point',
      targetSelector: '#owner-my-switch-wrapper',
    },
    {
      id: 'bump-7-days',
      title: t('ownerTour.s2Title'),
      description: t('ownerTour.s2Desc'),
      extra: t('ownerTour.s2Extra'),
      kumaDoodle: 'kuma-point',
      targetSelector: '[data-tour="owner-bump-btn"]',
      requiresMyOnly: true,
    },
    {
      id: 'kuma-live-voice',
      title: t('ownerTour.s3Title'),
      description: t('ownerTour.s3Desc'),
      extra: t('ownerTour.s3Extra'),
      kumaDoodle: 'kuma-smile',
      propDoodle: 'prop-headphones',
    },
    {
      id: 'share-reviews',
      title: t('ownerTour.s4Title'),
      description: t('ownerTour.s4Desc'),
      kumaDoodle: 'kuma-happy',
      propDoodle: 'prop-link',
    },
  ];

  const currentStep = steps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const isModeC = Boolean(currentStep?.targetSelector && targetRect);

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

    const getVisibleRect = (el: Element | null): DOMRect | null => {
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 ? rect : null;
    };

    const updateRect = () => {
      if (cancelled) return;
      const el = document.querySelector(selector);
      setTargetRect(getVisibleRect(el));
    };

    const locateAndScroll = () => {
      if (cancelled) return;
      const el = document.querySelector(selector);
      const rect = getVisibleRect(el);
      if (!el || !rect) {
        // Retry briefly while React renders filtered owner cards
        if (retryCount < 6) {
          retryCount += 1;
          retryTimer = setTimeout(locateAndScroll, 120);
        } else {
          setTargetRect(null);
        }
        return;
      }

      const viewportH = window.innerHeight;
      const safeTop = 76; // Clears sticky navbar
      const upperBandLimit = viewportH * 0.42;

      // Only scroll if target is outside the comfortable upper viewport band
      const isAlreadyVisibleInUpperBand =
        rect.top >= safeTop && rect.bottom <= upperBandLimit;

      if (!isAlreadyVisibleInUpperBand) {
        const prefersReducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = '';
        const targetScrollY = Math.max(0, window.scrollY + rect.top - (safeTop + 24));
        window.scrollTo({
          top: targetScrollY,
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
        settleTimer = setTimeout(
          () => {
            if (!cancelled) {
              document.body.style.overflow = prevOverflow || 'hidden';
              updateRect();
            }
          },
          prefersReducedMotion ? 50 : 320
        );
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

  // Measure Mode C compact bubble so above/below flip and tail centering are exact
  useLayoutEffect(() => {
    if (!open || !isModeC || !bubbleRef.current) return;
    const measure = () => {
      if (!bubbleRef.current) return;
      const rect = bubbleRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBubbleSize((prev) =>
          Math.abs(prev.width - rect.width) > 1 || Math.abs(prev.height - rect.height) > 1
            ? { width: rect.width, height: rect.height }
            : prev
        );
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open, isModeC, stepIndex, targetRect]);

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

  // Compute Spotlight box + Mode C bubble geometry
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;

  const spotTop = targetRect ? Math.max(4, targetRect.top - SPOTLIGHT_PAD) : 0;
  const spotLeft = targetRect ? Math.max(4, targetRect.left - SPOTLIGHT_PAD) : 0;
  const spotWidth = targetRect ? targetRect.width + SPOTLIGHT_PAD * 2 : 0;
  const spotHeight = targetRect ? targetRect.height + SPOTLIGHT_PAD * 2 : 0;
  const spotBottom = spotTop + spotHeight;
  const spotCenterX = spotLeft + spotWidth / 2;

  let bubblePlacement: 'below' | 'above' = 'below';
  let bubbleTop = 0;
  let bubbleLeft = BUBBLE_MARGIN;
  let tailLeft = 24;
  let showDesktopPointerArrow = false;
  let arrowPos = { top: 0, left: 0 };

  if (isModeC && targetRect) {
    const effectiveBubbleW = Math.min(320, viewportW - BUBBLE_MARGIN * 2);
    const effectiveBubbleH = bubbleSize.height;
    const spaceBelow = viewportH - spotBottom - BUBBLE_GAP;
    const spaceAbove = spotTop - BUBBLE_GAP;

    if (spaceBelow >= effectiveBubbleH + BUBBLE_MARGIN || spaceBelow >= spaceAbove) {
      bubblePlacement = 'below';
      bubbleTop = Math.min(
        viewportH - effectiveBubbleH - BUBBLE_MARGIN,
        spotBottom + BUBBLE_GAP
      );
      // Ensure bubble never overlaps the spotlight target from below
      if (bubbleTop < spotBottom + 8 && spaceAbove >= effectiveBubbleH + 8) {
        bubblePlacement = 'above';
        bubbleTop = Math.max(BUBBLE_MARGIN, spotTop - BUBBLE_GAP - effectiveBubbleH);
      }
    } else {
      bubblePlacement = 'above';
      bubbleTop = Math.max(BUBBLE_MARGIN, spotTop - BUBBLE_GAP - effectiveBubbleH);
    }

    bubbleLeft = Math.max(
      BUBBLE_MARGIN,
      Math.min(viewportW - effectiveBubbleW - BUBBLE_MARGIN, spotCenterX - effectiveBubbleW / 2)
    );

    tailLeft = Math.max(
      18,
      Math.min(effectiveBubbleW - 18 - TAIL_WIDTH, spotCenterX - bubbleLeft - TAIL_WIDTH / 2)
    );

    // P2: Desktop-only pointer-arrow when bubble is > 80px away from target edge
    const verticalGap =
      bubblePlacement === 'below'
        ? bubbleTop - spotBottom
        : spotTop - (bubbleTop + effectiveBubbleH);
    if (viewportW >= 1024 && verticalGap > 80) {
      showDesktopPointerArrow = true;
      arrowPos = {
        top:
          bubblePlacement === 'below'
            ? spotBottom + verticalGap / 2 - 20
            : bubbleTop + effectiveBubbleH + verticalGap / 2 - 20,
        left: Math.max(12, Math.min(viewportW - 52, spotCenterX - 20)),
      };
    }
  }

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 transition-all duration-200 motion-reduce:transition-none',
        !isModeC && 'flex justify-center items-end sm:items-center pb-0 sm:pb-4 px-0 sm:px-4'
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby={TITLE_ID}
    >
      {/* Dimmed backdrop (when no spotlight hole is active) */}
      <div
        className={cn(
          'fixed inset-0 transition-opacity motion-reduce:transition-none',
          targetRect ? 'bg-transparent' : 'bg-black/60 backdrop-blur-[2px]'
        )}
        onClick={() => onClose(true)}
      />

      {/* Spotlight cutout + inline spotlight-ring.svg (NO transform/backdrop-filter on parents!) */}
      {targetRect && (
        <div
          className="fixed z-50 pointer-events-none rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.62)] transition-all duration-300 motion-reduce:transition-none"
          style={{
            top: spotTop,
            left: spotLeft,
            width: spotWidth,
            height: spotHeight,
          }}
        >
          <Doodle
            name="spotlight-ring"
            className="w-full h-full text-foreground pointer-events-none"
          />
        </div>
      )}

      {/* P2: Desktop-only pointer-arrow when Mode C bubble is > 80px from target */}
      {isModeC && showDesktopPointerArrow && (
        <Doodle
          name="pointer-arrow"
          className={cn(
            'fixed z-[51] w-10 h-10 text-amber-400 pointer-events-none',
            bubblePlacement === 'above' && 'rotate-180'
          )}
          style={{ top: arrowPos.top, left: arrowPos.left }}
        />
      )}

      {/* Mode C: Compact Speech Bubble (Steps 1, 2 with active Spotlight) */}
      {isModeC ? (
        <div
          ref={bubbleRef}
          className={cn(
            'fixed z-[51] w-[min(320px,calc(100vw-24px))] max-h-[148px]',
            'rounded-2xl border-2 border-[hsl(var(--cafe-ink)/0.85)] dark:border-[hsl(var(--cafe-ink)/0.4)]',
            'bg-[hsl(var(--cafe-paper-card))] text-foreground shadow-[4px_4px_0_0_var(--cafe-shadow-ink)]',
            'px-3 py-2.5 transition-all duration-200 motion-reduce:transition-none'
          )}
          style={{
            top: bubbleTop,
            left: bubbleLeft,
          }}
        >
          {/* Speech Bubble Tail aligned to target center */}
          <Doodle
            name="bubble-tail"
            className={cn(
              'absolute w-[22px] h-[15px] text-foreground pointer-events-none',
              bubblePlacement === 'below' ? '-top-[13px]' : '-bottom-[13px] rotate-180'
            )}
            style={
              {
                left: tailLeft,
                '--doodle-paper': 'hsl(var(--cafe-paper-card))',
              } as React.CSSProperties
            }
          />

          {/* Row 1: kuma-point 30px + Title + Close (X) */}
          <div className="flex items-center gap-2">
            <Doodle
              name="kuma-point"
              className="w-[30px] h-[30px] text-foreground shrink-0"
            />
            <h3
              id={TITLE_ID}
              className="flex-1 min-w-0 text-[13px] font-bold leading-tight text-foreground truncate"
            >
              {currentStep.title}
            </h3>
            <button
              type="button"
              onClick={() => onClose(true)}
              className="h-7 w-7 -mr-1 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors motion-reduce:transition-none cursor-pointer shrink-0"
              title={t('ownerTour.closeTitle')}
              aria-label={t('ownerTour.closeTitle')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Row 2: 1-sentence description (+ optional 1-line extra) */}
          <p className="mt-1 text-[12px] text-muted-foreground leading-snug">
            {currentStep.description}
          </p>
          {currentStep.extra && (
            <p className="mt-1 text-[11px] text-foreground/80 leading-snug">
              {currentStep.extra}
            </p>
          )}

          {/* Row 3: Counter "n/5" + 5 clickable dots (left) & Compact Next button (right) */}
          <div className="mt-2 pt-1.5 border-t border-border/60 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-mono font-medium text-muted-foreground shrink-0">
                {stepIndex + 1}/{steps.length}
              </span>
              <div className="flex items-center gap-1">
                {steps.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStepIndex(idx)}
                    className={cn(
                      'h-1.5 rounded-full transition-all motion-reduce:transition-none cursor-pointer',
                      idx === stepIndex
                        ? 'w-4 bg-primary'
                        : 'w-1.5 bg-border hover:bg-primary/40'
                    )}
                    aria-label={t('ownerTour.dotAria', { step: idx + 1, title: s.title })}
                    aria-current={idx === stepIndex ? 'step' : undefined}
                  />
                ))}
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={handleNext}
              className="h-7 px-2.5 rounded-lg text-[11px] gap-0.5 cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shrink-0"
            >
              {isLast ? t('ownerTour.finish') : t('ownerTour.next')}
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </Button>
          </div>
        </div>
      ) : (
        /* Mode A: Bottom Sheet on Mobile (<= 60dvh) / Centered Card on Desktop (Steps 0, 3, 4) */
        <div
          className={cn(
            'relative z-[51] w-full sm:max-w-[440px] max-h-[60dvh] sm:max-h-[85dvh]',
            'flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl',
            'border-2 border-[hsl(var(--cafe-ink)/0.8)] dark:border-[hsl(var(--cafe-ink)/0.35)]',
            'bg-[hsl(var(--cafe-paper-card))] text-foreground shadow-[5px_5px_0_0_var(--cafe-shadow-ink)]',
            'transition-all motion-reduce:transition-none'
          )}
        >
          {/* Close (X) button pinned cleanly at top-right */}
          <button
            type="button"
            onClick={() => onClose(true)}
            className="absolute top-2.5 right-2.5 z-10 h-8 w-8 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors motion-reduce:transition-none cursor-pointer"
            title={t('ownerTour.closeTitle')}
            aria-label={t('ownerTour.closeTitle')}
          >
            <X className="w-4 h-4" />
          </button>

          {/* Main Content: Left Kuma + Right Speech Bubble */}
          <div className="px-4 sm:px-5 pt-4 pb-3 overflow-y-auto flex-1">
            <div className="flex items-start gap-3 pr-7">
              {/* Kuma Bear (40px mobile / 44px desktop — NEVER hidden) */}
              <div className="shrink-0 pt-0.5">
                <Doodle
                  name={currentStep.kumaDoodle}
                  className="w-10 h-10 sm:w-11 sm:h-11 text-foreground"
                />
              </div>

              {/* Speech Bubble */}
              <div className="relative flex-1 min-w-0 rounded-2xl border-[1.5px] border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))] px-3.5 py-2.5">
                {/* Top-right decorative prop (28px, hidden on tight 375px screens before hiding Kuma) */}
                {currentStep.propDoodle && (
                  <Doodle
                    name={currentStep.propDoodle}
                    className="hidden min-[400px]:inline-flex absolute -top-2.5 -right-2 w-7 h-7 text-foreground pointer-events-none"
                  />
                )}

                <h3
                  id={TITLE_ID}
                  className={cn(
                    'text-sm sm:text-[15px] font-bold leading-snug text-foreground',
                    currentStep.propDoodle && 'min-[400px]:pr-5'
                  )}
                >
                  {currentStep.title}
                </h3>
                <p className="mt-1 text-xs sm:text-[13px] text-muted-foreground leading-relaxed">
                  {currentStep.description}
                </p>

                {/* Step 0: 4 small pill chips */}
                {currentStep.chips && currentStep.chips.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {currentStep.chips.map((chip, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center rounded-full border border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper-card))] px-2.5 py-0.5 text-[11px] font-medium text-foreground/90"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                )}

                {/* Optional single supplementary line (max 1 line for non-chip steps) */}
                {currentStep.extra && (
                  <p className="mt-2 pt-1.5 border-t border-dashed border-[hsl(var(--cafe-ink-soft))] text-[11px] text-foreground/80 leading-snug">
                    {currentStep.extra}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Pinned Footer: 5 Clickable Dots + Outline/Solid Buttons + Skip Link */}
          <div className="px-4 sm:px-5 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-border/60 bg-muted/20 space-y-2.5 shrink-0">
            {/* Step Dots (5 dots, clickable to jump) */}
            <div className="flex items-center justify-center gap-1.5">
              {steps.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  className={cn(
                    'h-2 rounded-full transition-all motion-reduce:transition-none cursor-pointer',
                    idx === stepIndex
                      ? 'w-7 bg-primary'
                      : 'w-2 bg-border hover:bg-primary/40'
                  )}
                  aria-label={t('ownerTour.dotAria', { step: idx + 1, title: s.title })}
                  aria-current={idx === stepIndex ? 'step' : undefined}
                />
              ))}
            </div>

            {/* Primary Action Buttons */}
            <div className="flex items-center gap-2">
              {!isFirst && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePrev}
                  className="flex-1 h-9 sm:h-10 rounded-xl text-xs font-medium gap-1"
                >
                  <ChevronLeft className="w-4 h-4" />
                  {t('ownerTour.back')}
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                onClick={handleNext}
                className="flex-1 h-9 sm:h-10 rounded-xl text-xs gap-1 cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
              >
                {isLast ? t('ownerTour.finish') : t('ownerTour.next')}
                {!isLast && <ChevronRight className="w-4 h-4" />}
              </Button>
            </div>

            {/* Skip Link Button */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => onClose(true)}
                className="text-[11px] font-medium text-muted-foreground hover:text-foreground underline-offset-4 hover:underline transition-colors motion-reduce:transition-none cursor-pointer py-0.5"
              >
                {t('ownerTour.skip')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
