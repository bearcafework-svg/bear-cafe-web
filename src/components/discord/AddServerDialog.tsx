import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { t } from '@/content';
import { VIBE_GOALS, VIBE_ATMOSPHERES, CURATED_TRAITS, getTraitById } from '@/lib/discord-traits';
import { DoodleCoffeeCup } from './CafeDoodles';
import addServerBannerImg from '@/assets/add-server/banner.webp';
import addServerCoffeeImg from '@/assets/add-server/coffee.webp';
import addServerCookieImg from '@/assets/add-server/cookie.webp';
import { checkDiscordInvite, extractInviteCode } from '@/lib/discord-invite-checker';
import {
  Globe,
  Sparkles,
  Check,
  CheckCircle2,
  AlertTriangle,
  Users,
  Loader2,
  Info,
  RefreshCw,
  ArrowRight,
  ChevronLeft,
  ShieldCheck,
  Image as ImageIcon,
  Receipt,
} from 'lucide-react';

export interface Category {
  id: string;
  name: string;
  icon: string;
}

export interface VerifiedDiscordGuild {
  id: string;
  name: string;
  description: string | null;
  icon_url: string | null;
  banner_url: string | null;
  member_count: number | null;
  presence_count: number | null;
}

interface AddServerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  user: any;
  onSuccess: () => void;
  initialInviteUrl?: string;
  initialCategoryId?: string;
}

function getGuildIconUrl(guildId: string, iconHash: string | null): string | null {
  if (!iconHash) return null;
  const ext = iconHash.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/icons/${guildId}/${iconHash}.${ext}?size=256`;
}

function getGuildBannerUrl(
  guildId: string,
  bannerHash: string | null,
  splashHash: string | null
): string | null {
  if (bannerHash) {
    const ext = bannerHash.startsWith('a_') ? 'gif' : 'png';
    return `https://cdn.discordapp.com/banners/${guildId}/${bannerHash}.${ext}?size=512`;
  }
  if (splashHash) {
    return `https://cdn.discordapp.com/splashes/${guildId}/${splashHash}.png?size=512`;
  }
  return null;
}

export function AddServerDialog({
  open,
  onOpenChange,
  categories,
  user,
  onSuccess,
  initialInviteUrl = '',
  initialCategoryId = '',
}: AddServerDialogProps) {
  const { toast } = useToast();

  // Form states
  const [inviteUrl, setInviteUrl] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [primaryGoal, setPrimaryGoal] = useState<string>('');
  const [atmosphere, setAtmosphere] = useState<string>('');
  const [selectedTraits, setSelectedTraits] = useState<string[]>([]);

  // Verification states
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifiedGuild, setVerifiedGuild] = useState<VerifiedDiscordGuild | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Wizard step state (1: Link, 2: Menu Category, 3: Vibe & Tags, 4: Receipt Bill)
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [traitGroupFilter, setTraitGroupFilter] = useState<'all' | 'atmosphere' | 'activity' | 'interest'>('all');

  // Submitting state
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset form
  const resetForm = useCallback(() => {
    setInviteUrl('');
    setCategoryId('');
    setPrimaryGoal('');
    setAtmosphere('');
    setSelectedTraits([]);
    setVerifiedGuild(null);
    setVerifyError(null);
    setIsVerifying(false);
    setIsSubmitting(false);
    setStep(1);
    setTraitGroupFilter('all');
  }, []);

  // When dialog opens or initial props change
  useEffect(() => {
    if (open) {
      if (initialInviteUrl) {
        setInviteUrl(initialInviteUrl);
        setCategoryId(initialCategoryId);
        // Auto-verify prefilled invite
        handleVerifyInvite(initialInviteUrl);
      } else {
        resetForm();
      }
    }
  }, [open, initialInviteUrl, initialCategoryId, resetForm]);

  // Handle Verify Invite
  const handleVerifyInvite = async (urlToVerify?: string) => {
    const targetUrl = (urlToVerify || inviteUrl).trim();
    if (!targetUrl) {
      setVerifyError(t('addServer.errors.emptyInvite'));
      return;
    }

    const code = extractInviteCode(targetUrl);
    if (!code) {
      setVerifyError(t('addServer.errors.invalidFormat'));
      setVerifiedGuild(null);
      return;
    }

    setIsVerifying(true);
    setVerifyError(null);

    try {
      const res = await checkDiscordInvite(targetUrl);

      if (!res.valid || !res.guild) {
        setVerifyError(res.error || t('addServer.errors.notFoundOrExpired'));
        setVerifiedGuild(null);
        return;
      }

      const guild = res.guild;
      const iconUrl = getGuildIconUrl(guild.id, guild.icon);
      const bannerUrl = getGuildBannerUrl(guild.id, guild.banner, guild.splash);

      setVerifiedGuild({
        id: guild.id,
        name: guild.name,
        description: guild.description || null,
        icon_url: iconUrl,
        banner_url: bannerUrl,
        member_count: res.approximate_member_count ?? null,
        presence_count: res.approximate_presence_count ?? null,
      });
      setVerifyError(null);
    } catch (err: any) {
      setVerifyError(err.message || t('addServer.errors.verifyFailed'));
      setVerifiedGuild(null);
    } finally {
      setIsVerifying(false);
    }
  };

  // Handle Submit
  const handleSubmit = async () => {
    if (!user) {
      toast({ title: t('addServer.errors.loginFirst'), variant: 'destructive' });
      return;
    }

    if (!inviteUrl.trim() || !verifiedGuild) {
      toast({ title: t('addServer.errors.verifyFirst'), variant: 'destructive' });
      return;
    }

    if (!categoryId) {
      toast({ title: t('addServer.errors.selectCategoryFirst'), variant: 'destructive' });
      return;
    }

    setIsSubmitting(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast({ title: t('addServer.errors.pleaseLogin'), variant: 'destructive' });
        setIsSubmitting(false);
        return;
      }

      const isShopCategorySubmit = categoryId === '4cf49c38-0cd3-480e-aa16-f4a0d0e6d6bc';
      const determinedServerType = isShopCategorySubmit ? 'shop' : 'community';

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/resolve-discord-invite`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            invite_url: inviteUrl.trim(),
            category_id: categoryId,
            server_type: determinedServerType,
            traits: selectedTraits,
            server_profile: {
              primary_goal: primaryGoal || undefined,
              atmosphere: atmosphere || undefined,
            },
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'เกิดข้อผิดพลาดในการส่งข้อมูลเซิร์ฟเวอร์');
      }

      toast({
        title: t('addServer.success.title'),
        description: t('addServer.success.desc'),
        className: 'bg-green-600 text-white',
      });

      onOpenChange(false);
      resetForm();
      onSuccess();
    } catch (error: any) {
      toast({
        title: t('addServer.errors.submitErrorTitle'),
        description: error.message || t('addServer.errors.submitErrorDefault'),
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.id === categoryId) || null,
    [categories, categoryId]
  );

  const selectedGoalObj = useMemo(
    () => VIBE_GOALS.find((g) => g.id === primaryGoal) || null,
    [primaryGoal]
  );

  const selectedAtmosphereObj = useMemo(
    () => VIBE_ATMOSPHERES.find((a) => a.id === atmosphere) || null,
    [atmosphere]
  );

  const visibleTraits = useMemo(
    () =>
      traitGroupFilter === 'all'
        ? CURATED_TRAITS
        : CURATED_TRAITS.filter((t) => t.category === traitGroupFilter),
    [traitGroupFilter]
  );

  const toggleTrait = useCallback(
    (traitId: string) => {
      if (isSubmitting) return;
      setSelectedTraits((prev) => {
        if (prev.includes(traitId)) {
          return prev.filter((id) => id !== traitId);
        }
        if (prev.length >= 7) {
          toast({
            title: t('addServer.errors.maxTraitsTitle'),
            description: t('addServer.errors.maxTraitsDesc'),
            variant: 'destructive',
          });
          return prev;
        }
        return [...prev, traitId];
      });
    },
    [isSubmitting, toast]
  );

  const isShopCategory = categoryId === '4cf49c38-0cd3-480e-aa16-f4a0d0e6d6bc';

  const wizardSteps: { id: 1 | 2 | 3 | 4; code: string; label: string; canJump: boolean }[] = [
    { id: 1, code: '01', label: t('addServer.steps.s1Label'), canJump: true },
    { id: 2, code: '02', label: t('addServer.steps.s2Label'), canJump: Boolean(verifiedGuild) },
    { id: 3, code: '03', label: t('addServer.steps.s3Label'), canJump: Boolean(verifiedGuild && categoryId) },
    { id: 4, code: '04', label: t('addServer.steps.s4Label'), canJump: Boolean(verifiedGuild && categoryId) },
  ];

  const receiptDateLabel = useMemo(() => {
    const now = new Date();
    return now.toLocaleDateString('th-TH', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) resetForm();
      }}
    >
      <DialogContent className="max-w-xl w-[95vw] sm:w-full max-h-[92dvh] p-0 overflow-hidden rounded-3xl bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[5px_5px_0_0_var(--cafe-shadow-ink)] flex flex-col gap-0">
        {/* ── Café Order Menu Header ── */}
        <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-3.5 border-b border-dashed border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))]/85 shrink-0 space-y-3">
          <DialogHeader className="space-y-1 text-left">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full cafe-kraft-surface text-foreground/80 w-fit">
              <DoodleCoffeeCup className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="cafe-receipt-label font-semibold">ORDER MENU • BEAR CAFÉ</span>
            </div>
            <DialogTitle className="text-lg sm:text-xl font-bold tracking-tight text-foreground flex items-center gap-2 pr-7">
              <span>
                {step === 1 && t('addServer.steps.s1Title')}
                {step === 2 && t('addServer.steps.s2Title')}
                {step === 3 && t('addServer.steps.s3Title')}
                {step === 4 && t('addServer.steps.s4Title')}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {step === 1 && t('addServer.steps.s1Desc')}
              {step === 2 && t('addServer.steps.s2Desc')}
              {step === 3 && t('addServer.steps.s3Desc')}
              {step === 4 && t('addServer.steps.s4Desc')}
            </DialogDescription>
          </DialogHeader>

          {/* Step Tabs (Menu Order Breadcrumb) */}
          <div className="grid grid-cols-4 gap-1.5">
            {wizardSteps.map((s) => {
              const isCurrent = step === s.id;
              const isDone = step > s.id && s.canJump;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={!s.canJump || isSubmitting}
                  onClick={() => s.canJump && setStep(s.id)}
                  className={cn(
                    'flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-medium border transition-all',
                    isCurrent
                      ? 'bg-primary text-primary-foreground border-[hsl(var(--cafe-ink))]/25 shadow-[2px_2px_0_0_var(--cafe-shadow-ink)] font-semibold'
                      : isDone
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/20 cursor-pointer'
                      : s.canJump
                      ? 'bg-[hsl(var(--cafe-paper-card))] text-muted-foreground border-[hsl(var(--cafe-ink-soft))] hover:text-foreground cursor-pointer'
                      : 'bg-muted/30 text-muted-foreground/50 border-border/40 cursor-not-allowed'
                  )}
                >
                  <span className="font-mono text-[10px] opacity-80 hidden sm:inline">{s.code}</span>
                  <span className="truncate">{s.label}</span>
                  {isDone && <Check className="w-3 h-3 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Scrollable Step Content ── */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
          <AnimatePresence mode="wait">
            {/* ════════════════ STEP 1: INVITE LINK & CHECK-IN ════════════════ */}
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                {/* Step 1 Cozy Café Banner */}
                <div className="w-full h-28 sm:h-32 rounded-2xl overflow-hidden border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[3px_3px_0_0_var(--cafe-shadow-ink)] bg-[hsl(var(--cafe-kraft))] select-none">
                  <img
                    src={addServerBannerImg}
                    alt="Bear Café Banner"
                    className="w-full h-full object-cover object-center"
                    loading="eager"
                  />
                </div>

                {/* Invite Link Input */}
                <div className="space-y-2">
                  <Label className="font-semibold text-xs sm:text-sm text-foreground flex items-center justify-between">
                    <span>
                      {t('addServer.step1.inviteLabel')} <span className="text-destructive">*</span>
                    </span>
                    {verifiedGuild && (
                      <button
                        type="button"
                        onClick={() => {
                          setVerifiedGuild(null);
                          setVerifyError(null);
                        }}
                        className="text-xs text-primary hover:underline font-normal cursor-pointer flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t('addServer.step1.changeLink')}</span>
                      </button>
                    )}
                  </Label>

                  <div className="relative">
                    <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      placeholder="https://discord.gg/..."
                      className={cn(
                        '!pl-10 h-10 rounded-xl text-xs sm:text-sm bg-[hsl(var(--cafe-paper))] border-[hsl(var(--cafe-ink-soft))] transition-all w-full',
                        verifiedGuild && 'border-emerald-500/60 ring-2 ring-emerald-500/15 bg-emerald-500/5',
                        verifyError && 'border-destructive/60 ring-2 ring-destructive/10'
                      )}
                      value={inviteUrl}
                      onChange={(e) => {
                        setInviteUrl(e.target.value);
                        if (verifiedGuild) setVerifiedGuild(null);
                        if (verifyError) setVerifyError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleVerifyInvite();
                        }
                      }}
                      disabled={isVerifying || isSubmitting}
                    />
                  </div>

                  {verifyError && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-destructive/10 border border-destructive/30 text-destructive rounded-xl p-2.5 text-xs flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{verifyError}</span>
                    </motion.div>
                  )}

                  {!verifiedGuild && !verifyError && (
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 italic">
                      <Info className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span>{t('addServer.step1.inviteHint')}</span>
                    </p>
                  )}
                </div>

                {/* Verified Server Preview Card */}
                {verifiedGuild && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.97, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    className="relative overflow-hidden rounded-2xl cafe-doodle-card"
                  >
                    <div className="h-16 w-full relative bg-gradient-to-r from-amber-600/25 via-orange-500/15 to-stone-800/30 overflow-hidden">
                      {verifiedGuild.banner_url && (
                        <img
                          src={verifiedGuild.banner_url}
                          alt={verifiedGuild.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[hsl(var(--cafe-paper-card))] via-[hsl(var(--cafe-paper-card))]/50 to-transparent" />
                    </div>

                    <div className="p-3.5 pt-0 relative flex items-start gap-3">
                      <div className="w-12 h-12 rounded-2xl border-2 border-[hsl(var(--cafe-paper-card))] overflow-hidden shrink-0 shadow-sm -mt-5 bg-[hsl(var(--cafe-kraft))] flex items-center justify-center">
                        {verifiedGuild.icon_url ? (
                          <img
                            src={verifiedGuild.icon_url}
                            alt={verifiedGuild.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-base font-bold text-muted-foreground">
                            {verifiedGuild.name[0]?.toUpperCase() || '?'}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-bold text-sm sm:text-base text-foreground truncate">
                            {verifiedGuild.name}
                          </h4>
                          <Badge className="bg-emerald-500 text-white text-[10px] px-1.5 py-0 rounded-full flex items-center gap-0.5 font-medium">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            <span>{t('addServer.step1.readyBadge')}</span>
                          </Badge>
                        </div>

                        <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                          {verifiedGuild.member_count != null && (
                            <span className="flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-primary" />
                              <span>{t('addServer.step1.membersCount', { count: verifiedGuild.member_count.toLocaleString() })}</span>
                            </span>
                          )}
                          {verifiedGuild.presence_count != null && (
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                              <span>{t('addServer.step1.onlineCount', { count: verifiedGuild.presence_count.toLocaleString() })}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </motion.div>
            )}

            {/* ════════════════ STEP 2: CAFÉ MENU CATEGORY SELECTION ════════════════ */}
            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                {/* Menu Banner Row with Iced Coffee Illustration */}
                <div className="flex items-center gap-3.5 p-3 rounded-2xl cafe-kraft-surface">
                  <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-xl bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[2px_2px_0_0_var(--cafe-shadow-ink)] flex items-center justify-center p-1.5 shrink-0 select-none">
                    <img
                      src={addServerCoffeeImg}
                      alt="Bear Café Iced Coffee"
                      className="w-full h-full object-contain drop-shadow-xs"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="cafe-receipt-label text-primary font-semibold">TODAY&apos;S CATEGORY MENU</p>
                    <p className="text-xs sm:text-sm font-semibold text-foreground">
                      {t('addServer.step2.menuHeadline')}
                    </p>
                  </div>
                </div>

                {/* Category Menu Grid with cafe.pauwee.com Focus-on-Select Effect */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {categories.map((cat) => {
                    const isSelected = categoryId === cat.id;
                    const hasAnySelection = Boolean(categoryId);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        className={cn(
                          'relative p-3.5 rounded-2xl text-left transition-all duration-200 cursor-pointer flex flex-col items-center justify-center text-center gap-1.5 min-h-[92px]',
                          isSelected
                            ? 'cafe-note-surface border-[1.5px] border-primary ring-2 ring-primary/25 scale-[1.02]'
                            : cn(
                                'bg-[hsl(var(--cafe-paper))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] hover:border-primary/50 hover:bg-[hsl(var(--cafe-kraft))]/60',
                                hasAnySelection && 'opacity-60 grayscale-[35%] hover:opacity-100 hover:grayscale-0'
                              )
                        )}
                      >
                        {isSelected && (
                          <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-primary text-primary-foreground border-2 border-[hsl(var(--cafe-paper-card))] flex items-center justify-center text-[11px] font-bold shadow-xs">
                            1
                          </span>
                        )}
                        <span className="text-2xl leading-none select-none">{cat.icon}</span>
                        <span className="text-xs font-semibold text-foreground leading-snug">
                          {cat.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {/* ════════════════ STEP 3: VIBE & TOPPINGS (OPTIONAL) ════════════════ */}
            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                {/* Primary Goal */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground shrink-0">
                      {t('addServer.step3.goalLabel')}
                    </span>
                    <span className="cafe-dotted-leader" aria-hidden="true" />
                    <span className="text-[11px] text-muted-foreground shrink-0">{t('addServer.step3.pickOne')}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {VIBE_GOALS.map((goal) => {
                      const isSelected = primaryGoal === goal.id;
                      return (
                        <button
                          key={goal.id}
                          type="button"
                          onClick={() => setPrimaryGoal(isSelected ? '' : goal.id)}
                          className={cn(
                            'p-2.5 rounded-xl border-[1.5px] text-left transition-all flex items-center gap-2 cursor-pointer',
                            isSelected
                              ? 'cafe-note-surface border-primary font-semibold'
                              : 'border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))] hover:bg-[hsl(var(--cafe-kraft))]/60 text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <span className="text-base shrink-0">{goal.icon}</span>
                          <span className="text-xs truncate flex-1">{goal.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Atmosphere */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground shrink-0">
                      {t('addServer.step3.atmosphereLabel')}
                    </span>
                    <span className="cafe-dotted-leader" aria-hidden="true" />
                    <span className="text-[11px] text-muted-foreground shrink-0">{t('addServer.step3.pickOne')}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {VIBE_ATMOSPHERES.map((vibe) => {
                      const isSelected = atmosphere === vibe.id;
                      return (
                        <button
                          key={vibe.id}
                          type="button"
                          onClick={() => setAtmosphere(isSelected ? '' : vibe.id)}
                          className={cn(
                            'p-2.5 rounded-xl border-[1.5px] text-left transition-all flex items-center gap-2 cursor-pointer',
                            isSelected
                              ? 'cafe-note-surface border-primary font-semibold'
                              : 'border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))] hover:bg-[hsl(var(--cafe-kraft))]/60 text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <span className="text-base shrink-0">{vibe.icon}</span>
                          <span className="text-xs truncate flex-1">{vibe.label}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Inline Cozy Tag Picker (No nested popover!) */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground shrink-0">
                      {t('addServer.step3.tagsLabel')}
                    </span>
                    <span className="cafe-dotted-leader" aria-hidden="true" />
                    <span className="text-[11px] text-muted-foreground font-mono shrink-0">
                      {t('addServer.step3.tagsCount', { count: selectedTraits.length })}
                    </span>
                  </div>

                  {/* Mini Category Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {(
                      [
                        { id: 'all', label: t('addServer.step3.tabAll') },
                        { id: 'atmosphere', label: t('addServer.step3.tabAtmosphere') },
                        { id: 'activity', label: t('addServer.step3.tabActivity') },
                        { id: 'interest', label: t('addServer.step3.tabInterest') },
                      ] as const
                    ).map((tab) => {
                      const active = traitGroupFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setTraitGroupFilter(tab.id)}
                          className={cn(
                            'px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-all cursor-pointer shrink-0 border',
                            active
                              ? 'bg-primary text-primary-foreground border-primary font-semibold'
                              : 'bg-[hsl(var(--cafe-paper))] border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]'
                          )}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                    {selectedTraits.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedTraits([])}
                        className="ml-auto px-2 py-1 text-[11px] text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                      >
                        {t('addServer.step3.clearTags')}
                      </button>
                    )}
                  </div>

                  {/* Tactile Inline Tag Chips */}
                  <div className="p-3 rounded-2xl cafe-kraft-surface flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                    {visibleTraits.map((trait) => {
                      const isSelected = selectedTraits.includes(trait.id);
                      const isDisabled = !isSelected && selectedTraits.length >= 7;
                      return (
                        <button
                          key={trait.id}
                          type="button"
                          onClick={() => toggleTrait(trait.id)}
                          disabled={isSubmitting}
                          title={trait.description}
                          className={cn(
                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs transition-all cursor-pointer border',
                            isSelected
                              ? 'cafe-note-surface border-primary text-foreground font-semibold'
                              : isDisabled
                              ? 'bg-[hsl(var(--cafe-paper))]/40 border-border/40 text-muted-foreground/50 cursor-not-allowed'
                              : 'bg-[hsl(var(--cafe-paper-card))] border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:text-foreground hover:border-primary/50'
                          )}
                        >
                          <span>{trait.icon}</span>
                          <span>{trait.label}</span>
                          {isSelected && <Check className="w-3 h-3 text-primary shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}

            {/* ════════════════ STEP 4: CAFÉ RECEIPT BILL SUMMARY ════════════════ */}
            {step === 4 && verifiedGuild && (
              <motion.div
                key="step-4"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-3.5"
              >
                {/* The Receipt Sheet */}
                <div className="rounded-2xl bg-[hsl(var(--cafe-paper))] border-[1.5px] border-dashed border-[hsl(var(--cafe-ink-soft))] p-4 sm:p-5 space-y-3.5 shadow-[3px_3px_0_0_var(--cafe-shadow-ink)]">
                  {/* Receipt Top Header + Image Placeholder Slot #3 (Stamp / Sticker) */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-dashed border-[hsl(var(--cafe-ink-soft))]">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-primary">
                        <Receipt className="w-4 h-4" />
                        <span className="cafe-receipt-label font-bold">BEAR CAFÉ • ORDER RECEIPT</span>
                      </div>
                      <p className="text-[11px] font-mono text-muted-foreground">
                        DATE: {receiptDateLabel} • BY: {user?.discord_username || user?.username || 'OWNER'}
                      </p>
                    </div>

                    {/* Step 4 Bear Cookie Sticker */}
                    <div className="w-14 h-14 rounded-xl bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[2px_2px_0_0_var(--cafe-shadow-ink)] flex items-center justify-center p-1 shrink-0 rotate-3 select-none">
                      <img
                        src={addServerCookieImg}
                        alt="Bear Café Cookie Sticker"
                        className="w-full h-full object-contain drop-shadow-xs"
                      />
                    </div>
                  </div>

                  {/* Server Identity Row */}
                  <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[hsl(var(--cafe-paper-card))] border border-[hsl(var(--cafe-ink-soft))]/80">
                    <div className="w-10 h-10 rounded-xl overflow-hidden bg-[hsl(var(--cafe-kraft))] border border-[hsl(var(--cafe-ink-soft))] shrink-0 flex items-center justify-center">
                      {verifiedGuild.icon_url ? (
                        <img
                          src={verifiedGuild.icon_url}
                          alt={verifiedGuild.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-bold text-muted-foreground">
                          {verifiedGuild.name[0]?.toUpperCase() || '?'}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-foreground truncate">{verifiedGuild.name}</p>
                      <p className="text-[11px] font-mono text-muted-foreground truncate">
                        {inviteUrl.trim()}
                      </p>
                    </div>
                  </div>

                  {/* Dotted-Leader Bill Items */}
                  <div className="space-y-2 text-xs">
                    <div className="flex items-baseline">
                      <span className="text-muted-foreground shrink-0">{t('addServer.step4.categoryRow')}</span>
                      <span className="cafe-dotted-leader" aria-hidden="true" />
                      <span className="font-semibold text-foreground shrink-0">
                        {selectedCategoryObj ? `${selectedCategoryObj.icon} ${selectedCategoryObj.name}` : '-'}
                      </span>
                    </div>

                    <div className="flex items-baseline">
                      <span className="text-muted-foreground shrink-0">{t('addServer.step4.typeRow')}</span>
                      <span className="cafe-dotted-leader" aria-hidden="true" />
                      <span className="font-medium text-foreground shrink-0">
                        {isShopCategory ? t('addServer.step4.typeShop') : t('addServer.step4.typeCommunity')}
                      </span>
                    </div>

                    {verifiedGuild.member_count != null && (
                      <div className="flex items-baseline">
                        <span className="text-muted-foreground shrink-0">{t('addServer.step4.membersRow')}</span>
                        <span className="cafe-dotted-leader" aria-hidden="true" />
                        <span className="font-mono font-medium text-foreground shrink-0">
                          {t('addServer.step4.membersUnit', { count: verifiedGuild.member_count.toLocaleString() })}
                        </span>
                      </div>
                    )}

                    <div className="flex items-baseline">
                      <span className="text-muted-foreground shrink-0">{t('addServer.step4.goalRow')}</span>
                      <span className="cafe-dotted-leader" aria-hidden="true" />
                      <span className="font-medium text-foreground shrink-0">
                        {selectedGoalObj ? `${selectedGoalObj.icon} ${selectedGoalObj.label}` : t('addServer.step4.notSpecified')}
                      </span>
                    </div>

                    <div className="flex items-baseline">
                      <span className="text-muted-foreground shrink-0">{t('addServer.step4.atmosphereRow')}</span>
                      <span className="cafe-dotted-leader" aria-hidden="true" />
                      <span className="font-medium text-foreground shrink-0">
                        {selectedAtmosphereObj
                          ? `${selectedAtmosphereObj.icon} ${selectedAtmosphereObj.label}`
                          : t('addServer.step4.notSpecified')}
                      </span>
                    </div>

                    <div className="flex items-baseline">
                      <span className="text-muted-foreground shrink-0">{t('addServer.step4.tagsRow')}</span>
                      <span className="cafe-dotted-leader" aria-hidden="true" />
                      <span className="font-mono font-medium text-foreground shrink-0">
                        {selectedTraits.length > 0 ? t('addServer.step4.tagsUnit', { count: selectedTraits.length }) : t('addServer.step4.noTags')}
                      </span>
                    </div>

                    {selectedTraits.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {selectedTraits.map((tId) => {
                          const tr = getTraitById(tId);
                          if (!tr) return null;
                          return (
                            <span
                              key={tId}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] cafe-kraft-surface text-foreground/85"
                            >
                              <span>{tr.icon}</span>
                              <span>{tr.label}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Receipt Total Section */}
                  <div className="pt-3 border-t border-dashed border-[hsl(var(--cafe-ink-soft))] space-y-1.5">
                    <div className="flex items-baseline text-sm">
                      <span className="font-bold text-foreground shrink-0">{t('addServer.step4.totalRow')}</span>
                      <span className="cafe-dotted-leader" aria-hidden="true" />
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400 font-mono shrink-0">
                        {t('addServer.step4.totalFree')}
                      </span>
                    </div>
                    <div className="flex items-baseline text-[11px]">
                      <span className="text-muted-foreground shrink-0">{t('addServer.step4.statusRow')}</span>
                      <span className="cafe-dotted-leader" aria-hidden="true" />
                      <span className="font-medium text-amber-700 dark:text-amber-300 shrink-0">
                        {t('addServer.step4.statusPending')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Terms Note */}
                <div className="cafe-kraft-surface rounded-2xl p-3 space-y-1 text-[11px] text-muted-foreground">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{t('addServer.step4.termsTitle')}</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 pl-1">
                    <li>{t('addServer.step4.termsItem1Prefix')}<strong className="text-foreground">{t('addServer.step4.termsItem1Bold')}</strong>{t('addServer.step4.termsItem1Suffix')}</li>
                    <li>{t('addServer.step4.termsItem2')}</li>
                  </ul>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── Pinned Footer Controls ── */}
        <DialogFooter className="px-4 sm:px-6 py-3.5 border-t border-dashed border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))]/85 flex-row items-center justify-between gap-2 shrink-0">
          {step === 1 ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
                resetForm();
              }}
              className="rounded-full font-medium text-xs sm:text-sm"
              size="sm"
              disabled={isSubmitting}
            >
              {t('addServer.footer.cancel')}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep((prev) => Math.max(1, prev - 1) as 1 | 2 | 3 | 4)}
              className="rounded-full text-xs sm:text-sm border-[hsl(var(--cafe-ink-soft))] gap-1"
              size="sm"
              disabled={isSubmitting}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{t('addServer.footer.back')}</span>
            </Button>
          )}

          {step === 1 && (
            verifiedGuild ? (
              <Button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm px-5 gap-1.5"
                size="sm"
              >
                <span>{t('addServer.footer.goStep2')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => handleVerifyInvite()}
                disabled={isVerifying || !inviteUrl.trim()}
                className="rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm px-5 gap-1.5"
                size="sm"
              >
                {isVerifying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isVerifying ? t('addServer.footer.verifyingBtn') : t('addServer.footer.verifyBtn')}</span>
                {!isVerifying && <ArrowRight className="w-3.5 h-3.5" />}
              </Button>
            )
          )}

          {step === 2 && (
            <Button
              type="button"
              onClick={() => setStep(3)}
              disabled={!categoryId}
              className={cn(
                'rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm px-5 gap-1.5',
                !categoryId && 'opacity-60 cursor-not-allowed'
              )}
              size="sm"
            >
              <span>{categoryId ? t('addServer.footer.goStep3') : t('addServer.footer.pickCategoryFirst')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          )}

          {step === 3 && (
            <Button
              type="button"
              onClick={() => setStep(4)}
              className="rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm px-5 gap-1.5"
              size="sm"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>{t('addServer.footer.goStep4')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          )}

          {step === 4 && (
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || !categoryId || !verifiedGuild}
              className="rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm px-5 gap-1.5"
              size="sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t('addServer.footer.submitting')}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t('addServer.footer.confirmSubmit')}</span>
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
