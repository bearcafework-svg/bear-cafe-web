import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { BearLogo } from '@/components/bear-cafe/BearLogo';
import { ChristmasDoodle } from '@/components/christmas/ChristmasDoodle';
import { TurnstileWidget, TurnstileHandle } from '@/components/security/TurnstileWidget';
import { useAuth } from '@/lib/auth-context';
import { useCafeDoodleTheme, useChristmasTheme } from '@/lib/seasonal-theme';
import { t } from '@/content';
import { toast } from 'sonner';
import { ExternalLink, Loader2, Mic, Sparkles, Star, UserX } from 'lucide-react';

function DiscordMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

const PERK_PILLS = [
  { icon: Sparkles, label: 'แปะเซิร์ฟเวอร์ฟรี' },
  { icon: Star, label: 'รีวิว & บันทึกกลุ่มโปรด' },
  { icon: Mic, label: 'จัดการห้องเสียง & บอทคุมะ' },
];

export function LoginDialog() {
  const {
    login,
    isAuthenticated,
    isLoginModalOpen,
    loginModalError,
    closeLoginModal,
  } = useAuth();
  const isChristmas = useChristmasTheme();
  const isCafeDoodle = useCafeDoodleTheme();
  const isDoodleLogin = isChristmas || isCafeDoodle;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const turnstileRef = useRef<TurnstileHandle | null>(null);

  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
  const discordInviteLink =
    import.meta.env.VITE_DISCORD_INVITE_LINK || 'https://discord.gg/bearcafe';
  const isNotMember = loginModalError === 'not_member';

  // Auto-close if user becomes authenticated
  useEffect(() => {
    if (isAuthenticated && isLoginModalOpen) {
      closeLoginModal();
    }
  }, [isAuthenticated, isLoginModalOpen, closeLoginModal]);

  // Reset submitting state whenever modal re-opens
  useEffect(() => {
    if (!isLoginModalOpen) {
      setIsSubmitting(false);
    }
  }, [isLoginModalOpen]);

  const handleDiscordLogin = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      let token = 'TURNSTILE_BYPASS_DEV';
      const isTurnstileDisabled = import.meta.env.VITE_DISABLE_TURNSTILE === 'true';

      if (siteKey && !isTurnstileDisabled) {
        if (!turnstileRef.current?.isReady()) {
          toast.error('ระบบยืนยันความปลอดภัยกำลังโหลด กรุณารอสักครู่แล้วกดเข้าสู่ระบบอีกครั้ง');
          setIsSubmitting(false);
          return;
        }
        try {
          const turnstileToken = await turnstileRef.current.execute();
          if (!turnstileToken) {
            throw new Error('Empty Turnstile token');
          }
          token = turnstileToken;
        } catch (err) {
          console.warn('[LoginDialog] Turnstile error:', err);
          turnstileRef.current?.reset();
          const errMsg = err instanceof Error ? err.message : '';
          if (errMsg.includes('200100')) {
            toast.error('ยืนยันความปลอดภัยไม่ผ่าน (200100) กรุณาตรวจสอบวันที่และเวลาของเครื่องให้ตรงกับปัจจุบัน แล้วรีเฟรชหน้าเว็บ');
          } else {
            toast.error('การยืนยันความปลอดภัยไม่สำเร็จ กรุณารีเฟรชหน้าเว็บแล้วลองใหม่อีกครั้ง');
          }
          setIsSubmitting(false);
          return;
        }
      }

      await login(token);
      setIsSubmitting(false);
    } catch (error) {
      console.error('[LoginDialog] Error:', error);
      setIsSubmitting(false);
      turnstileRef.current?.reset();
      toast.error(t('login.errorAuth'));
    }
  };

  if (isDoodleLogin) {
    return (
      <Dialog
        open={isLoginModalOpen}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) closeLoginModal();
        }}
      >
        <DialogContent className="xmas-login-font w-[calc(100vw-2rem)] max-w-[420px] p-0 overflow-visible border-0 bg-transparent shadow-none gap-0 [&>button]:top-6 [&>button]:right-6 [&>button]:z-30 [&>button]:text-[var(--xmas-login-ink)] [&>button]:opacity-85 [&>button:hover]:opacity-100 [&>button>svg]:h-5 [&>button>svg]:w-5">
          {/* Torn-paper layered background (Light: 9px white edge; Dark: 8px #0F0D0C + 2px #F4EFE6 outer rim) */}
          <div className="xmas-torn-card-backdrop" aria-hidden="true">
            <div className="xmas-torn-card-rim" />
            <div className="xmas-torn-card-edge" />
            <div className="xmas-torn-card-fill" />
          </div>

          {/* Santa Hat perched on top-left corner */}
          <ChristmasDoodle
            name="xmas-santa-hat"
            className="pointer-events-none select-none absolute -top-6 -left-5 sm:-top-7 sm:-left-6 w-[62px] h-[62px] sm:w-[72px] sm:h-[72px] -rotate-12 z-20"
          />

          {/* Main Card Content */}
          <div className="relative z-10 px-6 sm:px-8 pt-5 pb-7 space-y-4">
            {/* Top Fairy Lights */}
            <div className="flex justify-center -mt-1 pr-6">
              <ChristmasDoodle
                name="xmas-fairy-lights"
                className="pointer-events-none select-none w-[196px] sm:w-[224px] h-[44px] sm:h-[50px]"
              />
            </div>

            {/* Bear Mascot + Title & Subtitle */}
            <div className="flex flex-col items-center text-center space-y-2">
              <ChristmasDoodle
                name="xmas-bear-scarf-empty"
                className="pointer-events-none select-none w-[84px] h-[84px] sm:w-[96px] sm:h-[96px]"
              />

              <DialogHeader className="space-y-1.5 text-center sm:text-center">
                <DialogTitle className="xmas-login-font text-2xl sm:text-[26px] font-bold tracking-tight text-[var(--xmas-login-ink)]">
                  {t('login.title')}
                </DialogTitle>
                <DialogDescription className="xmas-login-font text-xs sm:text-sm leading-relaxed max-w-[320px] mx-auto text-[var(--xmas-login-muted)]">
                  เข้าสู่ระบบด้วย Discord เพื่อแปะเซิร์ฟเวอร์ฟรี เขียนรีวิว และบันทึกกลุ่มที่ชอบไว้ดูภายหลัง
                </DialogDescription>
              </DialogHeader>
            </div>

            {/* 3 Perk Pills (clean outline matching doodle aesthetic) */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
              {PERK_PILLS.map((perk) => (
                <span
                  key={perk.label}
                  className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold text-[var(--xmas-login-ink)] border-[1.5px] border-[var(--xmas-login-ink)] bg-transparent"
                >
                  {perk.label}
                </span>
              ))}
            </div>

            {/* Not-a-Member Warning (Yellow torn-paper card + Green torn-paper button) */}
            {isNotMember && (
              <div className="xmas-torn-alert-wrap">
                <div className="xmas-torn-alert-edge" aria-hidden="true" />
                <div className="xmas-torn-alert-fill px-4 py-3.5 text-center space-y-2.5">
                  <div className="space-y-1">
                    <p className="font-bold text-sm text-[#1A1A1A] leading-snug">
                      {t('login.notMember.title')}
                    </p>
                    <p className="text-xs text-[#2B241E] leading-relaxed">
                      {t('login.notMember.desc')}
                    </p>
                  </div>

                  <div className="xmas-torn-btn-wrap mx-auto max-w-[280px]">
                    <div className="xmas-torn-btn-rim" aria-hidden="true" />
                    <div className="xmas-torn-btn-edge" aria-hidden="true" />
                    <a
                      href={discordInviteLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="xmas-torn-btn-face inline-flex items-center justify-center gap-1.5 h-10 px-4 text-sm font-bold text-[#1A1A1A] bg-[var(--xmas-login-btn-green)] hover:bg-[var(--xmas-login-btn-green-hover)] transition-colors"
                    >
                      <span>เข้าร่วมเซิร์ฟเวอร์ Bear Café</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* Primary Discord Login Button (Red torn-paper + Jingle Bell icon) */}
            <div
              className="xmas-torn-btn-wrap pt-1"
              data-disabled={isSubmitting ? 'true' : 'false'}
            >
              <div className="xmas-torn-btn-rim" aria-hidden="true" />
              <div className="xmas-torn-btn-edge" aria-hidden="true" />
              <button
                type="button"
                onClick={handleDiscordLogin}
                disabled={isSubmitting}
                className="xmas-torn-btn-face h-12 px-5 flex items-center justify-center gap-2.5 text-sm sm:text-base font-bold text-[#1A1A1A] bg-[var(--xmas-login-btn-red)] hover:bg-[var(--xmas-login-btn-red-hover)] disabled:opacity-80 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin text-[#1A1A1A] shrink-0" />
                    <span>{t('login.connectingDiscord')}</span>
                  </>
                ) : (
                  <>
                    <ChristmasDoodle
                      name="xmas-jingle-bell"
                      className="w-6 h-6 shrink-0"
                    />
                    <span>{t('login.discordButton')}</span>
                  </>
                )}
              </button>
            </div>

            {/* Cloudflare Turnstile (mounted only when modal is open & siteKey exists) */}
            {isLoginModalOpen && siteKey && (
              <div className="flex justify-center">
                <TurnstileWidget ref={turnstileRef} siteKey={siteKey} action="login" />
              </div>
            )}

            {/* Footer Terms & Privacy Notice */}
            <p className="text-[11px] sm:text-xs text-center text-[var(--xmas-login-muted)] leading-relaxed pt-1">
              {t('login.termsNoticePrefix')}
              <br />
              <Link
                to="/terms"
                onClick={closeLoginModal}
                className="underline underline-offset-2 font-semibold text-[var(--xmas-login-ink)] hover:opacity-80"
              >
                {t('login.termsNoticeLink').trim()}
              </Link>{' '}
              และ{' '}
              <Link
                to="/privacy"
                onClick={closeLoginModal}
                className="underline underline-offset-2 font-semibold text-[var(--xmas-login-ink)] hover:opacity-80"
              >
                นโยบายความเป็นส่วนตัว
              </Link>
            </p>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={isLoginModalOpen}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) closeLoginModal();
      }}
    >
      <DialogContent className="w-[calc(100vw-2rem)] max-w-[430px] p-0 overflow-hidden rounded-3xl border-2 border-mocha/20 dark:border-amber-200/20 bg-card shadow-2xl gap-0">
        {/* Top Cozy Cafe Header */}
        <div className="relative px-6 pt-7 pb-5 bg-gradient-to-b from-amber-100/75 via-amber-50/40 to-transparent dark:from-amber-950/40 dark:via-amber-950/15 dark:to-transparent border-b border-border/50">
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-3">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-primary/25 blur-xl scale-125"
              />
              <div className="relative w-16 h-16 rounded-2xl bg-card border-2 border-mocha/15 dark:border-amber-200/20 shadow-md flex items-center justify-center">
                <BearLogo size="md" noFloat />
              </div>
            </div>

            <DialogHeader className="space-y-1 text-center sm:text-center">
              <DialogTitle className="font-display text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">
                {t('login.title')}
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-[320px] mx-auto">
                เข้าสู่ระบบด้วย Discord เพื่อแปะเซิร์ฟเวอร์ฟรี เขียนรีวิว และบันทึกกลุ่มที่ชอบไว้ดูภายหลัง
              </DialogDescription>
            </DialogHeader>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          {/* Compact 3-Perk Pills */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {PERK_PILLS.map((perk) => (
              <span
                key={perk.label}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-medium bg-secondary/70 text-foreground/90 border border-border/70"
              >
                <perk.icon className="w-3.5 h-3.5 text-primary shrink-0" />
                {perk.label}
              </span>
            ))}
          </div>

          {/* Not-a-Member Warning (from OAuth callback error) */}
          {isNotMember && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50/90 dark:bg-amber-900/25 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <div className="shrink-0 w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-800/50 flex items-center justify-center">
                  <UserX className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-xs sm:text-sm text-amber-900 dark:text-amber-200 leading-snug">
                    {t('login.notMember.title')}
                  </p>
                  <p className="text-[11px] sm:text-xs text-amber-800/90 dark:text-amber-300/90 mt-0.5 leading-snug">
                    {t('login.notMember.desc')}
                  </p>
                </div>
              </div>
              <Button
                asChild
                size="sm"
                className="w-full h-9 text-xs font-semibold bg-[#5865F2] hover:bg-[#4752C4] text-white rounded-xl"
              >
                <a href={discordInviteLink} target="_blank" rel="noopener noreferrer">
                  เข้าร่วมเซิร์ฟเวอร์ Bear Café
                  <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                </a>
              </Button>
            </div>
          )}

          {/* Primary Discord Login Button */}
          <Button
            type="button"
            onClick={handleDiscordLogin}
            disabled={isSubmitting}
            className="w-full h-12 rounded-2xl text-sm sm:text-base font-bold bg-[#5865F2] hover:bg-[#4752C4] text-white shadow-lg shadow-[#5865F2]/25 transition-all hover:-translate-y-0.5 active:translate-y-0"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                {t('login.connectingDiscord')}
              </>
            ) : (
              <>
                <DiscordMark className="w-5 h-5 mr-2.5 shrink-0" />
                {t('login.discordButton')}
              </>
            )}
          </Button>

          {/* Mount Cloudflare Turnstile only when modal is open & siteKey is configured */}
          {isLoginModalOpen && siteKey && (
            <TurnstileWidget ref={turnstileRef} siteKey={siteKey} action="login" />
          )}

          {/* Compact Terms Notice */}
          <p className="text-[11px] sm:text-xs text-center text-muted-foreground leading-relaxed pt-0.5">
            {t('login.termsNoticePrefix')}
            <Link
              to="/terms"
              onClick={closeLoginModal}
              className="text-primary hover:underline font-medium"
            >
              {t('login.termsNoticeLink')}
            </Link>
            และ{' '}
            <Link
              to="/privacy"
              onClick={closeLoginModal}
              className="text-primary hover:underline font-medium"
            >
              นโยบายความเป็นส่วนตัว
            </Link>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
