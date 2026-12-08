import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Doodle } from '@/components/ui/Doodle';
import { cn } from '@/lib/utils';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import {
  KUMA_MINIGAME_PREVIEWS,
  type DiscordV2Button,
} from '@/data/kumaMinigameComponents';
import { DiscordComponentV2Preview } from '@/components/discord/DiscordComponentV2Preview';
import { t } from '@/content';

const KUMA_INVITE_URL =
  'https://discord.com/oauth2/authorize?client_id=1538896195253178409&permissions=8&scope=bot%20applications.commands';

export interface KumaPublicStats {
  guildCount: number;
  playerCount: number;
  totalWins: number;
}

interface KumaBotShowcaseModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stats?: KumaPublicStats | null;
}

export function KumaBotShowcaseModal({ open, onOpenChange, stats }: KumaBotShowcaseModalProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [sampleIdx, setSampleIdx] = useState(0);
  const [selectedBtnLabel, setSelectedBtnLabel] = useState<string | null>(null);
  const [demoFeedback, setDemoFeedback] = useState<{ text: string; correct: boolean } | null>(null);
  const [hasAnsweredOnce, setHasAnsweredOnce] = useState(false);

  // Reset state whenever modal opens so it starts on game #1 with the try-answer bubble visible
  useEffect(() => {
    if (open) {
      setActiveIdx(0);
      setSampleIdx(0);
      setSelectedBtnLabel(null);
      setDemoFeedback(null);
      setHasAnsweredOnce(false);
    }
  }, [open]);

  const currentGame = KUMA_MINIGAME_PREVIEWS[activeIdx];
  const currentSample = currentGame.samples[sampleIdx % currentGame.samples.length];

  const selectGame = (idx: number) => {
    setActiveIdx(idx);
    setSampleIdx(0);
    setSelectedBtnLabel(null);
    setDemoFeedback(null);
  };

  const handlePrev = () => {
    selectGame((activeIdx - 1 + KUMA_MINIGAME_PREVIEWS.length) % KUMA_MINIGAME_PREVIEWS.length);
  };

  const handleNext = () => {
    selectGame((activeIdx + 1) % KUMA_MINIGAME_PREVIEWS.length);
  };

  const handleNextSample = () => {
    setSampleIdx((prev) => (prev + 1) % currentGame.samples.length);
    setSelectedBtnLabel(null);
    setDemoFeedback(null);
  };

  const handlePreviewButtonClick = (_btn: DiscordV2Button, resolvedLabel: string) => {
    setSelectedBtnLabel(resolvedLabel);
    setHasAnsweredOnce(true);
    if (currentSample.correctLabel) {
      const isCorrect = resolvedLabel === currentSample.correctLabel;
      setDemoFeedback({
        correct: isCorrect,
        text: isCorrect
          ? t('kumaShowcase.feedbackCorrect')
          : t('kumaShowcase.feedbackWrong'),
      });
    } else {
      setDemoFeedback({
        correct: true,
        text: t('kumaShowcase.feedbackSelected', { label: resolvedLabel }),
      });
    }
  };

  const handleInvite = () => {
    window.open(KUMA_INVITE_URL, '_blank', 'noopener,noreferrer');
  };

  const showStatsLine = Boolean(stats && (stats.guildCount > 0 || stats.playerCount > 0));
  const showTryBubble = !hasAnsweredOnce && demoFeedback === null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[95vw] max-h-[90dvh] p-0 overflow-hidden flex flex-col rounded-3xl bg-[hsl(var(--cafe-paper-card))] border-2 border-[hsl(var(--cafe-ink)/0.8)] dark:border-[hsl(var(--cafe-ink)/0.35)] shadow-[6px_6px_0_0_var(--cafe-shadow-ink)]">
        {/* Compact 2-Layer Header */}
        <DialogHeader className="relative px-4 sm:px-5 pt-3.5 pb-3 border-b border-dashed border-[hsl(var(--cafe-ink-soft))] text-left space-y-0 shrink-0">
          {/* Desktop Decorative Sparkles (keeps clear of X button at right-4 top-4) */}
          <Doodle
            name="decor-sparkles"
            aria-hidden="true"
            className="hidden sm:inline-flex absolute top-1 right-10 w-[120px] h-[64px] text-foreground pointer-events-none"
          />

          <div className="flex items-center gap-3 pr-8">
            <Doodle
              name="kuma-gamepad"
              aria-hidden="true"
              className="w-14 h-14 text-foreground shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <DialogTitle className="text-lg sm:text-xl font-bold text-foreground leading-tight">
                  {t('kumaShowcase.title')}
                </DialogTitle>
                <span className="relative inline-flex items-center justify-center w-9 h-9 -rotate-6 shrink-0 select-none">
                  <Doodle
                    name="sticker-burst"
                    aria-hidden="true"
                    className="w-full h-full text-foreground"
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-[11px] font-extrabold text-[#1a1a1a] leading-none">
                    {t('kumaShowcase.freeBadge')}
                  </span>
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                {t('kumaShowcase.subtitle', { count: KUMA_MINIGAME_PREVIEWS.length })}
              </p>
              <DialogDescription className="sr-only">
                {t('kumaShowcase.srDescription')}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-3 space-y-2.5">
          {/* 1-Line Social Proof Stats (hidden when stats is null or 0) */}
          {showStatsLine && stats && (
            <p className="text-[11px] sm:text-xs font-medium text-muted-foreground leading-snug">
              {t('kumaShowcase.statsLine', {
                guilds: stats.guildCount.toLocaleString(),
                players: stats.playerCount.toLocaleString(),
                wins: stats.totalWins.toLocaleString(),
              })}
            </p>
          )}

          {/* Hero Section: 13-Game Selector + Live Discord Component V2 Preview */}
          <section className="space-y-2">
            {/* Game Selector Chips + Compact Prev/Next Arrows */}
            <div className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-0.5">
                {KUMA_MINIGAME_PREVIEWS.map((g, idx) => {
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={g.number}
                      type="button"
                      onClick={() => selectGame(idx)}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs whitespace-nowrap transition-colors motion-reduce:transition-none cursor-pointer shrink-0 border',
                        isActive
                          ? 'bg-primary text-primary-foreground border-primary font-semibold shadow-xs'
                          : 'bg-[hsl(var(--cafe-paper))] border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]'
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center justify-center w-[18px] h-[18px] text-[13px] leading-none shrink-0"
                      >
                        {g.icon}
                      </span>
                      <span>{g.shortName}</span>
                    </button>
                  );
                })}
              </div>

              <div className="hidden sm:flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handlePrev}
                  className="h-7 w-7 rounded-full border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))]"
                  aria-label={t('kumaShowcase.prevGameAria')}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleNext}
                  className="h-7 w-7 rounded-full border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))]"
                  aria-label={t('kumaShowcase.nextGameAria')}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Live Discord Component V2 Preview Frame (min width > 280px preserved for game #13 emoji rows) */}
            <div className="relative rounded-2xl border-2 border-[hsl(var(--cafe-ink)/0.3)] dark:border-white/25 bg-[#ffffff] dark:bg-[#313338] overflow-hidden shadow-[3px_3px_0_0_var(--cafe-shadow-ink)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.45)]">
              {/* Preview Top Bar */}
              <div className="px-3.5 py-2 bg-[#f2f3f5] dark:bg-[#1e1f22] border-b border-[#e3e5e8] dark:border-white/15 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span aria-hidden="true" className="text-sm shrink-0">
                    {currentGame.icon}
                  </span>
                  <span className="text-xs font-semibold text-[#060607] dark:text-white truncate">
                    #{currentGame.number} {currentGame.name}
                  </span>
                </div>
                {currentGame.samples.length > 1 && (
                  <button
                    type="button"
                    onClick={handleNextSample}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#e3e5e8] hover:bg-[#d4d7dc] text-[#313338] dark:bg-white/10 dark:hover:bg-white/15 dark:text-[#dbdee1] transition-colors motion-reduce:transition-none cursor-pointer shrink-0"
                    title={t('kumaShowcase.shuffleSampleTitle')}
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{t('kumaShowcase.shuffleSample')}</span>
                  </button>
                )}
              </div>

              {/* Preview Body + "ลองกดตอบดูสิ!" Callout Bubble */}
              <div className="relative min-h-[168px] sm:min-h-[196px] flex flex-col justify-center">
                {showTryBubble && (
                  <div
                    aria-hidden="true"
                    className="flex justify-end px-3 pt-2.5 pb-1 sm:p-0 sm:block sm:absolute sm:top-2 sm:right-2.5 z-10 pointer-events-none"
                  >
                    <div className="relative inline-flex items-center gap-1.5 rounded-xl border-2 border-[hsl(var(--cafe-ink)/0.85)] dark:border-[hsl(var(--cafe-ink)/0.45)] bg-[hsl(var(--cafe-paper-card))] text-foreground px-2.5 py-1 shadow-[3px_3px_0_0_var(--cafe-shadow-ink)]">
                      <Doodle
                        name="kuma-point"
                        aria-hidden="true"
                        className="w-8 h-8 text-foreground shrink-0"
                      />
                      <span className="text-[11px] font-bold leading-none whitespace-nowrap">
                        {t('kumaShowcase.tryAnswerBubble')}
                      </span>
                      <Doodle
                        name="bubble-tail"
                        aria-hidden="true"
                        className="absolute -bottom-[11px] right-4 w-[18px] h-[12px] text-foreground rotate-180 pointer-events-none"
                        style={
                          {
                            '--doodle-paper': 'hsl(var(--cafe-paper-card))',
                          } as React.CSSProperties
                        }
                      />
                    </div>
                  </div>
                )}

                <DiscordComponentV2Preview
                  payload={currentGame.payload}
                  sample={currentSample}
                  audioAttachment={currentGame.audioAttachment}
                  selectedButtonLabel={selectedBtnLabel}
                  onButtonClick={handlePreviewButtonClick}
                />

                {demoFeedback && (
                  <div className="px-3.5 pb-2.5 -mt-1">
                    <div
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium border',
                        demoFeedback.correct
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                      )}
                    >
                      {demoFeedback.text}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Subtle Caption & How-to-Play (no bordered bar) */}
            <div className="space-y-0.5 px-0.5 text-[11px] sm:text-xs text-muted-foreground leading-snug">
              <p className="text-foreground/85">
                <span className="font-semibold text-primary mr-1">
                  {t('kumaShowcase.howToPlayPrefix')}
                </span>
                <span>{currentGame.description}</span>
              </p>
              <p className="text-[11px] text-muted-foreground/80">
                {t('kumaShowcase.previewCaption')}
              </p>
            </div>
          </section>

          {/* Compact 2-Line Highlights & Quick Start */}
          <section className="pt-1 border-t border-dashed border-[hsl(var(--cafe-ink-soft)/0.7)] space-y-1 text-[11px] sm:text-xs text-muted-foreground leading-relaxed">
            <p>{t('kumaShowcase.highlightsLine')}</p>
            <p className="font-medium text-foreground/85">{t('kumaShowcase.quickStartLine')}</p>
          </section>
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-4 sm:px-5 py-3 border-t border-dashed border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper-card))] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0">
          {/* Desktop Terms Link (left); Mobile renders below CTA */}
          <Link
            to="/kuma-terms"
            onClick={() => onOpenChange(false)}
            className="hidden sm:inline-block text-xs text-muted-foreground hover:text-primary underline-offset-2 hover:underline"
          >
            {t('kumaShowcase.termsLink')}
          </Link>

          <div className="flex flex-col sm:flex-row items-center gap-2 sm:ml-auto w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="hidden sm:inline-flex rounded-full h-10 px-4 text-xs border-[hsl(var(--cafe-ink-soft))] bg-transparent hover:bg-[hsl(var(--cafe-kraft)/0.6)]"
            >
              {t('kumaShowcase.closeBtn')}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleInvite}
              className="w-full sm:w-auto rounded-full h-11 sm:h-10 px-5 cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm gap-1.5"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>{t('kumaShowcase.inviteCta')}</span>
            </Button>
            <Link
              to="/kuma-terms"
              onClick={() => onOpenChange(false)}
              className="sm:hidden text-[11px] text-muted-foreground hover:text-primary underline-offset-2 hover:underline"
            >
              {t('kumaShowcase.termsLink')}
            </Link>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
