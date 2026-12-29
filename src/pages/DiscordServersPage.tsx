import React, { useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useAuth } from '@/lib/auth-context';
import { refreshServerFromDiscord } from '@/lib/discord-server-refresh';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Footer } from '@/components/bear-cafe/Footer';
import { AnimatedThemeToggler } from '@/components/ui/animated-theme-toggler';
import { ExpiredServerCard } from '@/components/discord/ExpiredServerCard';
import { VibeTraitsDropdown } from '@/components/discord/VibeTraitsDropdown';
import type { KumaPublicStats } from '@/components/discord/KumaBotShowcaseModal';

// Lazy-load heavy homepage dialogs/modals so initial JS bundle & mobile LCP stay fast
const EditLinkDialog = lazy(() => import('@/components/discord/EditLinkDialog').then((m) => ({ default: m.EditLinkDialog })));
const EditVibeDialog = lazy(() => import('@/components/discord/EditVibeDialog').then((m) => ({ default: m.EditVibeDialog })));
const FindYourVibeDialog = lazy(() => import('@/components/discord/FindYourVibeDialog').then((m) => ({ default: m.FindYourVibeDialog })));
const ShopShowcaseDialog = lazy(() => import('@/components/discord/ShopShowcaseDialog').then((m) => ({ default: m.ShopShowcaseDialog })));
const AddServerDialog = lazy(() => import('@/components/discord/AddServerDialog').then((m) => ({ default: m.AddServerDialog })));
const ServerReviewsDialog = lazy(() => import('@/components/discord/ServerReviewsDialog').then((m) => ({ default: m.ServerReviewsDialog })));
const EditSlugDialog = lazy(() => import('@/components/discord/EditSlugDialog').then((m) => ({ default: m.EditSlugDialog })));
const OwnerOnboardingTour = lazy(() => import('@/components/discord/OwnerOnboardingTour').then((m) => ({ default: m.OwnerOnboardingTour })));
const KumaBotInviteDialog = lazy(() => import('@/components/discord/KumaBotInviteDialog').then((m) => ({ default: m.KumaBotInviteDialog })));
const KumaNotifySettingsModal = lazy(() => import('@/components/discord/KumaNotifySettingsModal').then((m) => ({ default: m.KumaNotifySettingsModal })));
const KumaBotShowcaseModal = lazy(() => import('@/components/discord/KumaBotShowcaseModal').then((m) => ({ default: m.KumaBotShowcaseModal })));
import {
  DoodleCoffeeCup,
  DoodleUnderline,
  DoodleSparkle,
  DoodleEmptyCup,
  DoodleHeadphones,
  DoodleMagnifier,
} from '@/components/discord/CafeDoodles';
import discordLogo from '@/assets/discord-logo-wordmark.png';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { Loader2, ArrowUp, Timer, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { playSoftKeyClick } from '@/lib/soft-keyboard-sound';
import { sanitizeDiscordInviteUrl } from '@/lib/url-sanitizer';
import { fetchServerEntitlementsMap, type ServerEntitlement } from '@/lib/server-entitlements';
import { Doodle } from '@/components/ui/Doodle';
import { ChristmasDoodle } from '@/components/christmas/ChristmasDoodle';
import { ChristmasSnowfall } from '@/components/christmas/ChristmasSnowfall';
import { useCafeDoodleTheme, useChristmasTheme } from '@/lib/seasonal-theme';
import { CaffeLatteIcon } from '@/icon/outline';
import { ServerCardSkeletonGrid, SpotlightSkeleton } from '@/components/bear-cafe/PageSkeletons';
import { SkeletonBlock } from '@/components/bear-cafe/SkeletonBlock';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { t } from '@/content';
import {
  useSeoMeta,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  DEFAULT_SEO_TITLE,
  DEFAULT_SEO_DESCRIPTION,
} from '@/lib/seo';
import {
  trackDiscoveryEvent,
  trackSearchIntent,
  calculateRisingGrowth,
  DISCOVERY_CONSTANTS,
} from '@/lib/discovery-tracker';
import {
  calculateListingFreshness,
  normalizeDiscoveryQuality,
  calculateDecayedPenalty,
  RECOMMENDATION_CONSTANTS,
  UserStateType,
} from '@/lib/recommendation-engine';
import {
  CURATED_TRAITS,
  getTraitById,
  VIBE_GOALS,
  VIBE_ATMOSPHERES,
  type DiscordTrait,
  type ServerVibeProfile,
} from '@/lib/discord-traits';
import {
  calculateWeeklyActiveScore,
  getTimeSince,
  isRainbow,
  getHighlightCardStyle,
  getNameHighlightClass,
  getNameHighlightStyle,
} from '@/lib/discord-server-helpers';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Category { id: string; name: string; icon: string; }

interface DiscordServer {
  id: string;
  discord_id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  icon_url: string | null;
  banner_url: string | null;
  invite_url: string;
  status: string | null;
  owner_id: string;
  category_id: string | null;
  bumped_at: string | null;
  bump_count?: number | null;
  click_count: number | null;
  impression_count: number | null;
  is_featured: boolean | null;
  is_verified: boolean;
  is_partner: boolean;
  highlight_color: string | null;
  carousel_order: number | null;
  invite_status: "valid" | "expired" | "unknown";
  invite_last_checked_at: string | null;
  created_at?: string;
  // Live Activity from Akari Bot (Phase 1)
  live_voice_count?: number | null;
  weekly_joins_count?: number | null;
  has_akari_bot?: boolean | null;
  activity_synced_at?: string | null;
  // Phase 2: Traits & Server Type
  server_type?: 'community' | 'shop' | null;
  traits?: string[] | null;
  server_profile?: ServerVibeProfile | null;
  custom_slug?: string | null;
  is_kuma_premium?: boolean;
  is_kuma_boost_active?: boolean;
  bump_cooldown_days?: number;
  entitlement?: ServerEntitlement;
  // joined client-side / discovery engine
  avg_rating?: number;
  rating_count?: number;
  my_rating?: number;
  save_count?: number;
  is_saved?: boolean;
  discovery_score?: number;
  recent_clicks?: number;
  recent_saves?: number;
  previous_clicks?: number;
  previous_saves?: number;
  growth_rate?: number | null;
  is_new_breakout?: boolean;
  is_rising?: boolean;
  is_new?: boolean;
  // Plan 2: Personalized Recommendation
  recommendation_score?: number;
  recommendation_reason?: string;
  is_exploration?: boolean;
  user_state?: UserStateType | string;
  // Carousel Trending & Active (Real Weekly Data)
  trending_active_score?: number;
  trending_badge?: {
    text: string;
    color: string;
  };
}

// ─── Smart Image Fallback Components ──────────────────────────────────────────
const SafeServerBanner = React.memo(function SafeServerBanner({
  url,
  alt = '',
  className,
  imgRef,
  style,
  isExpired,
}: {
  url?: string | null;
  alt?: string;
  className?: string;
  imgRef?: React.RefObject<HTMLImageElement | null>;
  style?: React.CSSProperties;
  isExpired?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!url || failed) {
    return (
      <div className={cn('w-full h-full bg-gradient-to-br from-amber-600/25 via-amber-900/20 to-stone-900/40 relative overflow-hidden', className)}>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-amber-400/15 via-transparent to-transparent" />
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={url}
      alt={alt}
      className={cn(className, isExpired && 'grayscale-[40%]')}
      style={style}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
});

const SafeServerIcon = React.memo(function SafeServerIcon({
  url,
  name,
  className,
  fallbackClassName,
  textClassName = 'text-white text-base sm:text-lg font-black',
  isExpired,
}: {
  url?: string | null;
  name: string;
  className?: string;
  fallbackClassName?: string;
  textClassName?: string;
  isExpired?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  const initial = (name || '?').trim()[0]?.toUpperCase() || '?';

  if (!url || failed) {
    return (
      <div className={cn('w-full h-full flex items-center justify-center bg-gradient-to-br from-amber-500 to-amber-700 select-none shadow-inner', fallbackClassName)}>
        <span className={textClassName}>{initial}</span>
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={name}
      className={cn(className, isExpired && 'grayscale-[30%]')}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
});

let isTrendingScoreRpcSupported: boolean | null = null;
let isPersonalizedRecRpcSupported: boolean | null = null;

const BEARCAFE_GUILD_ID = '1144251788493602848';

// ─── Bump countdown (supports dynamic 3-day Kuma Boost / Premium vs 7-day Standard) ───
function useBumpCountdown(bumpedAt: string | null, cooldownDays = 7) {
  const [timeLeft, setTimeLeft] = useState('');
  const [canBump, setCanBump] = useState(false);

  useEffect(() => {
    if (!bumpedAt) { setCanBump(true); return; }
    const cooldownEnd = new Date(bumpedAt).getTime() + cooldownDays * 24 * 60 * 60 * 1000;
    const update = () => {
      const now = Date.now();
      if (now >= cooldownEnd) { setCanBump(true); setTimeLeft(''); return false; }
      setCanBump(false);
      const diff = cooldownEnd - now;
      const d = Math.floor(diff / (1000 * 60 * 60 * 24));
      const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      setTimeLeft(d > 0 ? `${d}ว ${h}ชม` : h > 0 ? `${h}ชม ${m}น` : `${m}น`);
      return true;
    };
    if (!update()) return;
    const id = setInterval(() => { if (!update()) clearInterval(id); }, 60000);
    return () => clearInterval(id);
  }, [bumpedAt, cooldownDays]);

  return { timeLeft, canBump };
}

function BumpButton({ server, user, onBump, bumpingId }: {
  server: DiscordServer; user: any; onBump: (id: string) => void; bumpingId: string | null;
}) {
  const { timeLeft, canBump } = useBumpCountdown(server.bumped_at, server.bump_cooldown_days || 7);
  if (!user || server.owner_id !== user.discord_id) return null;
  return (
    <Button
      size="sm" variant="outline"
      className={cn("rounded-full px-3 text-xs font-medium border-border/50 h-8", !canBump && "opacity-70")}
      onClick={() => canBump && onBump(server.id)}
      disabled={bumpingId === server.id || !canBump}
    >
      {bumpingId === server.id ? <Loader2 className="w-3 h-3 animate-spin" />
        : canBump ? <><ArrowUp className="w-3 h-3 mr-1" />ดันเซิร์ฟ</>
        : <><Timer className="w-3 h-3 mr-1" />{timeLeft}</>}
    </Button>
  );
}

// ─── Star Rating widget ───────────────────────────────────────────────────────
function StarRating({
  serverId, myRating, avgRating, ratingCount, userId, onRated,
}: {
  serverId: string; myRating: number; avgRating: number; ratingCount: number;
  userId: string | null; onRated: (serverId: string, rating: number) => void;
}) {
  const [hover, setHover] = useState(0);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const handleRate = async (star: number) => {
    if (!userId) {
      toast({ title: 'กรุณาเข้าสู่ระบบก่อนให้คะแนน', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      await (supabase.from('server_ratings' as any).upsert(
        { server_id: serverId, user_id: userId, rating: star } as any,
        { onConflict: 'server_id,user_id' }
      )) as any;
      onRated(serverId, star);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const display = hover || myRating;

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center -space-x-0.5 sm:space-x-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            disabled={saving}
            onClick={() => handleRate(star)}
            onMouseEnter={() => {
              if (typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches) {
                setHover(star);
              }
            }}
            onMouseLeave={() => {
              if (typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches) {
                setHover(0);
              }
            }}
            className="p-1 sm:p-0.5 focus:outline-none disabled:opacity-50 transition-transform active:scale-125 sm:hover:scale-110 touch-manipulation"
            aria-label={`ให้ ${star} ดาว`}
          >
            <Doodle
              name="star-rating"
              className={cn(
                'w-5 h-5 transition-colors',
                star <= display
                  ? 'fill-current text-amber-400 drop-shadow-[0_1px_2px_rgba(250,204,21,0.3)]'
                  : 'text-muted-foreground/40 hover:text-amber-400/60'
              )}
            />
          </button>
        ))}
      </div>
      {ratingCount > 0 && (
        <span className="text-xs text-muted-foreground font-normal">
          {avgRating.toFixed(1)} <span className="opacity-70">({ratingCount})</span>
        </span>
      )}
    </div>
  );
}

// ─── Server Spotlight (Cozy Discovery Hero) ─────────────────────────────────
function ServerSpotlight({
  servers,
  onClickJoin,
  carouselConfig,
  categories,
  onOpenActiveVoiceRooms,
  onOpenVoiceUpsell,
  onOpenKumaInvite,
  onOpenReviews,
  onOpenDescription,
  user,
}: {
  servers: DiscordServer[];
  onClickJoin: (s: DiscordServer) => void;
  carouselConfig?: { mode: 'manual' | 'auto_top7'; window_days: number; limit: number };
  categories?: { id: string; name: string; icon: string }[];
  onOpenActiveVoiceRooms?: (s: DiscordServer) => void;
  onOpenVoiceUpsell?: (s: DiscordServer) => void;
  onOpenKumaInvite?: (s: DiscordServer) => void;
  onOpenReviews?: (s: DiscordServer) => void;
  onOpenDescription?: (s: DiscordServer) => void;
  user?: any;
}) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [timerKey, setTimerKey] = useState(0);
  const shouldReduceMotion = useReducedMotion();
  const isChristmas = useChristmasTheme() || useCafeDoodleTheme();
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const len = servers.length;

  const prev = useCallback(() => {
    setActive((i) => (i - 1 + len) % len);
    setTimerKey((k) => k + 1);
  }, [len]);

  const next = useCallback(() => {
    setActive((i) => (i + 1) % len);
    setTimerKey((k) => k + 1);
  }, [len]);

  const goTo = useCallback((index: number) => {
    setActive(index);
    setTimerKey((k) => k + 1);
  }, []);

  // 8s Autoplay with smart pause and reset
  useEffect(() => {
    if (len <= 1 || paused || isInteracting) return;
    const id = setInterval(next, 8000);
    return () => clearInterval(id);
  }, [len, paused, isInteracting, next, timerKey]);

  // Pause when browser tab is inactive
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        setPaused(true);
      } else {
        setPaused(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  if (len === 0) return null;

  // Active server
  const server = servers[active] || servers[0];
  const isExpired = server.invite_status === 'expired';

  // Category name resolution
  const categoryName = categories && server.category_id
    ? (() => {
        const cat = categories.find((c) => c.id === server.category_id);
        return cat ? `${cat.icon} ${cat.name}` : null;
      })()
    : null;

  // Activity Signal: 1. Real Voice > 2. New Community > 3. Real Member Growth > 4. Web Interest > 5. Category/Trait Fallback
  const getActivitySignal = (): { text: string; icon?: React.ReactNode; className: string } => {
    if ((server.live_voice_count || 0) > 0) {
      return {
        text: `ตอนนี้มี ${server.live_voice_count} คนลงห้องอยู่`,
        icon: '🟢',
        className: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30 dark:border-emerald-500/40 shadow-xs',
      };
    }

    if (server.is_new) {
      return {
        text: 'ชุมชนเปิดใหม่',
        icon: <Doodle name="sparkles-magic" className="w-[18px] h-[18px]" />,
        className: 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30 dark:border-sky-500/40 shadow-xs',
      };
    }

    if ((server.weekly_joins_count || 0) >= 10) {
      return {
        text: 'สมาชิกใหม่เข้าต่อเนื่อง',
        icon: '📈',
        className: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 dark:border-amber-500/40 shadow-xs',
      };
    }

    if ((server.recent_clicks || 0) >= 15) {
      return {
        text: 'ผู้คนบนเว็บกำลังสนใจ',
        icon: <Doodle name="flame-popular" className="w-[18px] h-[18px]" />,
        className: 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30 dark:border-orange-500/40 shadow-xs',
      };
    }

    if (categoryName) {
      return {
        text: categoryName,
        className: 'bg-stone-100/90 dark:bg-stone-900/80 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700/60 shadow-xs',
      };
    }

    if (server.traits && server.traits.length > 0) {
      const firstTrait = getTraitById(server.traits[0]);
      if (firstTrait) {
        return {
          text: `${firstTrait.icon} ${firstTrait.label}`,
          className: 'bg-stone-100/90 dark:bg-stone-900/80 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700/60 shadow-xs',
        };
      }
    }

    return {
      text: 'ชุมชนแนะนำ',
      icon: isChristmas ? (
        <ChristmasDoodle name="xmas-cocoa-mug" className="w-[18px] h-[18px]" />
      ) : (
        <Doodle name="coffee-cup-small" className="w-[18px] h-[18px]" />
      ),
      className: 'bg-stone-100/90 dark:bg-stone-900/80 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700/60 shadow-xs',
    };
  };

  const signal = getActivitySignal();

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 }}
      className="mb-6 sm:mb-8"
      role="region"
      aria-roledescription="carousel"
      aria-label="เซิร์ฟเวอร์น่าสนใจ"
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between mb-2.5 sm:mb-3">
        <div className="flex items-center gap-2">
          <CaffeLatteIcon size={20} className="text-amber-500 shrink-0" />
          <h2 className="text-sm sm:text-base font-semibold text-foreground">
            {t('home.spotlight.sectionTitle')}
          </h2>
        </div>

        {len > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={prev}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-border/60 bg-card/60 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
              aria-label={t('home.spotlight.prevAria')}
            >
              <Doodle name="chevron-left" className="w-7 h-7" />
            </button>
            <span className="text-xs font-mono font-medium text-muted-foreground px-1 select-none">
              {active + 1}/{len}
            </span>
            <button
              type="button"
              onClick={next}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-border/60 bg-card/60 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
              aria-label={t('home.spotlight.nextAria')}
            >
              <Doodle name="chevron-right" className="w-7 h-7" />
            </button>
          </div>
        )}
      </div>

      {/* Hero Spotlight Card */}
      <div className="relative">
        {isChristmas && (
          <ChristmasDoodle
            name="xmas-holly-corner"
            className="pointer-events-none select-none absolute -top-3 -left-3 w-[34px] h-[34px] sm:w-[44px] sm:h-[44px] z-20"
          />
        )}
      <div
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            prev();
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            next();
          }
        }}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setPaused(false);
          }
        }}
        onTouchStart={(e) => {
          setIsInteracting(true);
          touchStartX.current = e.touches[0].clientX;
          touchStartY.current = e.touches[0].clientY;
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          const dy = e.changedTouches[0].clientY - touchStartY.current;
          if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            dx > 0 ? prev() : next();
          }
          setIsInteracting(false);
        }}
        className="relative w-full rounded-2xl sm:rounded-3xl overflow-hidden border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[4px_4px_0_0_var(--cafe-shadow-ink)] bg-[hsl(var(--cafe-paper-card))] min-h-[170px] sm:min-h-[210px] md:min-h-[230px] flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={server.id}
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.25, ease: 'easeInOut' }}
            className="absolute inset-0"
          >
            {/* Backdrop Banner */}
            <SafeServerBanner
              url={server.banner_url}
              alt={server.name}
              className="w-full h-full object-cover"
              isExpired={isExpired}
            />

            {/* Cozy Warm Gradient Overlay (Adaptive to light & dark themes) */}
            <div className="absolute inset-0 bg-[hsl(var(--cafe-paper-card))]/90 backdrop-blur-[2px] sm:bg-transparent sm:bg-gradient-to-r sm:from-[hsl(var(--cafe-paper-card))]/95 sm:via-[hsl(var(--cafe-paper-card))]/85 sm:to-[hsl(var(--cafe-paper-card))]/50 sm:backdrop-blur-[1px]" />
          </motion.div>
        </AnimatePresence>

        {/* Content Container (Card Body is NOT a click CTA) */}
        <div className="relative z-10 p-4 sm:p-6 pb-5 sm:pb-6 flex flex-col justify-between gap-3.5 sm:gap-4 flex-1 pointer-events-auto">
          {/* Upper Section */}
          <div className="flex items-start gap-3 sm:gap-4">
            {/* Server Icon */}
            <div className="w-12 h-12 sm:w-16 sm:h-16 shrink-0 rounded-2xl overflow-hidden border-2 border-white dark:border-white/20 shadow-md bg-stone-100 dark:bg-stone-900 ring-1 ring-primary/30">
              <SafeServerIcon
                url={server.icon_url}
                name={server.name}
                className="w-full h-full object-cover"
                isExpired={isExpired}
              />
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              {/* Activity Signal + Trust Badges */}
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap mb-1">
                {(() => {
                  const voiceCount = Number(server.live_voice_count || 0);
                  if (voiceCount > 0) {
                    return (
                      <span
                        className="
                          inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full
                          text-xs font-medium
                          bg-emerald-500/15
                          text-emerald-800 dark:text-emerald-300
                          border border-emerald-500/35 shadow-2xs
                          select-none
                        "
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                        <span>ตอนนี้มี {voiceCount} คนลงห้องอยู่</span>
                        <Doodle name="headphones-voice" className="w-[18px] h-[18px] ml-0.5 opacity-80" />
                      </span>
                    );
                  }
                  if (server.has_akari_bot) {
                    return (
                      <span
                        className="
                          inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full
                          text-xs font-medium bg-stone-500/10 text-muted-foreground
                          border border-stone-200/80 dark:border-stone-800
                        "
                        title="บอทคุมะเชื่อมต่อแล้ว • ตอนนี้ยังไม่มีสมาชิกในห้องเสียง"
                      >
                        <Doodle name="headphones-voice" className="w-[18px] h-[18px] opacity-70" />
                        <span>ตอนนี้ไม่มีการลงห้อง</span>
                      </span>
                    );
                  }
                  const isOwner = Boolean(user?.discord_id && server.owner_id && user.discord_id === server.owner_id);
                  if (!server.has_akari_bot && server.discord_id !== '1144251788493602848' && isOwner) {
                    return (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenKumaInvite?.(server);
                        }}
                        className="
                          inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full
                          text-xs font-medium
                          bg-amber-500/20 hover:bg-amber-500/30
                          text-amber-900 dark:text-amber-200
                          border border-amber-500/40 shadow-2xs
                          transition-all cursor-pointer active:scale-95
                        "
                        title="เพิ่มบอทคุมะและเปิดห้องเสียงสด (เฉพาะเจ้าของเซิร์ฟเวอร์)"
                      >
                        <Doodle name="headphones-voice" className="w-[18px] h-[18px] text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>เปิดห้องเสียงสด</span>
                      </button>
                    );
                  }
                  return (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium backdrop-blur-md border shadow-2xs',
                        signal.className
                      )}
                    >
                      {signal.icon && <span className="inline-flex items-center">{signal.icon}</span>}
                      <span>{signal.text}</span>
                    </span>
                  );
                })()}

                {server.is_partner && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-200 border border-purple-300 dark:border-purple-400/40 backdrop-blur-md">
                    <Doodle name="handshake-partner" className="w-[18px] h-[18px] text-purple-600 dark:text-purple-300" />
                    Partner
                  </span>
                )}

                {server.is_verified && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200 border border-sky-300 dark:border-sky-400/40 backdrop-blur-md">
                    <Doodle name="verified-shield" className="w-[18px] h-[18px] text-sky-600 dark:text-sky-300" />
                    ยืนยันแล้ว
                  </span>
                )}
              </div>

              {/* Server Name (Heading - Weight 600) */}
              <h3 className="text-foreground dark:text-white font-semibold text-lg sm:text-xl md:text-2xl truncate drop-shadow-xs">
                {server.name}
              </h3>

              {/* Description (Body - Weight 400) */}
              <div
                onClick={(e) => {
                  if (!server.description) return;
                  e.stopPropagation();
                  onOpenDescription?.(server);
                }}
                className={cn(
                  "mt-1 max-w-2xl group/desc",
                  server.description && "cursor-pointer"
                )}
                title={server.description ? "คลิกเพื่ออ่านคำอธิบายเต็ม" : undefined}
              >
                <p
                  className={cn(
                    "text-xs sm:text-sm font-normal text-stone-700 dark:text-stone-200/95 line-clamp-2 leading-relaxed",
                    server.description && "group-hover/desc:text-foreground dark:group-hover/desc:text-white transition-colors"
                  )}
                >
                  {server.description || t('home.spotlight.defaultDesc')}
                </p>
                {server.description && (server.description.length > 90 || server.description.includes('\n')) && (
                  <span className="inline-flex items-center gap-0.5 text-xs font-medium text-primary/90 group-hover/desc:text-primary mt-1 transition-colors">
                    {t('home.spotlight.readMore')}
                    <Doodle name="chevron-right" className="w-[18px] h-[18px]" />
                  </span>
                )}
              </div>

              {/* Traits Tags (sm+ screens) */}
              {server.traits && server.traits.length > 0 && (
                <div className="hidden sm:flex flex-wrap gap-1.5 mt-2">
                  {server.traits.slice(0, 2).map((tId) => {
                    const trait = getTraitById(tId);
                    if (!trait) return null;
                    return (
                      <span
                        key={tId}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-black/5 dark:bg-white/10 text-stone-700 dark:text-stone-300 border border-black/10 dark:border-white/15 backdrop-blur-xs"
                      >
                        <span>{trait.icon}</span>
                        <span>{trait.label}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Lower Action & Stats Bar */}
          <div className="flex items-center justify-between gap-2.5 sm:gap-3 flex-wrap pt-3 mt-auto border-t border-dashed border-[hsl(var(--cafe-ink-soft))]/80">
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0 text-xs sm:text-sm text-foreground/85">
              <span className="flex items-center gap-1 font-medium whitespace-nowrap" title="จำนวนสมาชิก">
                <Doodle name="users-members" className="w-5 h-5 text-muted-foreground shrink-0" />
                <span>{t('home.spotlight.membersCount', { count: (server.member_count || 0).toLocaleString() })}</span>
              </span>
              {categoryName && (
                <span className="hidden sm:inline text-xs text-muted-foreground font-medium truncate max-w-[160px]">
                  • {categoryName}
                </span>
              )}
              {/* Reviews Button in Spotlight */}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenReviews?.(server);
                }}
                className="flex items-center gap-1 px-3 py-1.5 sm:px-2.5 sm:py-0.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-semibold cursor-pointer active:scale-95 transition-all shrink-0"
                title={t('home.spotlight.reviewTitle')}
              >
                <Doodle name="star-rating" className={cn('w-5 h-5 sm:w-6 sm:h-6 text-amber-400 shrink-0', server.avg_rating && server.avg_rating > 0 && 'fill-current')} />
                <span>{server.avg_rating && server.avg_rating > 0 ? server.avg_rating.toFixed(1) : t('home.spotlight.reviewFallback')}</span>
                {(server.rating_count || 0) > 0 && (
                  <span className="opacity-75 text-xs">({server.rating_count})</span>
                )}
              </button>
            </div>

            {/* Primary Action Button (Single point for Direct Join) */}
            {isExpired ? (
              <Button
                size="sm"
                disabled
                className="rounded-full bg-destructive/15 text-destructive dark:bg-destructive/25 dark:text-red-300 border border-destructive/30 px-4 shrink-0 ml-auto text-xs sm:text-sm cursor-not-allowed font-medium select-none h-10 sm:h-9"
                title={t('home.spotlight.expiredTitle')}
              >
                <Doodle name="warning-triangle" className="w-[18px] h-[18px] mr-1 text-red-400 dark:text-red-200" />
                <span>{t('home.spotlight.expiredBadge')}</span>
              </Button>
            ) : (
              <Button
                size="sm"
                className="rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-5 sm:px-6 h-10 sm:h-9 text-xs sm:text-sm cursor-pointer shrink-0 ml-auto"
                onClick={(e) => {
                  e.stopPropagation();
                  onClickJoin(server);
                }}
              >
                <span className="hidden sm:inline">{t('home.spotlight.joinDesktop')}</span>
                <span className="sm:hidden">{t('home.spotlight.joinMobile')}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Timed Progress Bar (Only when multiple servers & not paused) */}
        {len > 1 && !paused && !isInteracting && !shouldReduceMotion && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/10 dark:bg-white/10 overflow-hidden z-20">
            <div
              key={timerKey}
              className="h-full bg-primary"
              style={{
                animation: 'spotlight-progress 8000ms linear forwards',
              }}
            />
          </div>
        )}
      </div>
      </div>

      {/* Bottom Dots Indicator */}
      {len > 1 && (
        <div className="flex justify-center items-center gap-0.5 mt-2">
          {servers.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => goTo(i)}
              className="min-w-[28px] min-h-[28px] flex items-center justify-center cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              aria-label={t('home.spotlight.goToAria', { index: i + 1 })}
            >
              <span
                className={cn(
                  'rounded-full transition-all duration-300 block',
                  i === active
                    ? 'w-6 h-1.5 bg-primary shadow-xs'
                    : 'w-1.5 h-1.5 bg-muted-foreground/35 hover:bg-muted-foreground/60'
                )}
              />
            </button>
          ))}
        </div>
      )}
    </motion.section>
  );
}

// ─── Shared Impression Observer (Batched every 3.5s) ──────────────────────────
const sessionViewedServers = new Set<string>();
const pendingImpressionBatch = new Set<string>();
let impressionFlushTimer: ReturnType<typeof setTimeout> | null = null;
let isBatchImpressionRpcSupported: boolean | null = null;
let sharedObserver: IntersectionObserver | null = null;
const observerCallbacks = new Map<Element, () => void>();

function flushImpressionBatch() {
  impressionFlushTimer = null;
  if (pendingImpressionBatch.size === 0) return;

  const ids = Array.from(pendingImpressionBatch);
  pendingImpressionBatch.clear();

  if (isBatchImpressionRpcSupported !== false) {
    (supabase.rpc('increment_impressions_batch' as any, { _server_ids: ids }) as any).then(
      ({ error }: { error?: { code?: string; message?: string } | null }) => {
        if (error) {
          if (error.code === 'PGRST202' || error.message?.includes('schema cache')) {
            isBatchImpressionRpcSupported = false;
            ids.forEach((id) => {
              supabase.rpc('increment_impression', { _server_id: id }).then(() => {});
            });
          } else {
            console.warn('impression batch rpc error:', error.message);
          }
        } else {
          isBatchImpressionRpcSupported = true;
        }
      }
    );
  } else {
    ids.forEach((id) => {
      supabase.rpc('increment_impression', { _server_id: id }).then(() => {});
    });
  }
}

function queueImpression(serverId: string) {
  pendingImpressionBatch.add(serverId);
  if (!impressionFlushTimer) {
    impressionFlushTimer = setTimeout(flushImpressionBatch, 3500);
  }
}

function getSharedObserver() {
  if (typeof window === 'undefined') return null;
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const cb = observerCallbacks.get(entry.target);
            if (cb) {
              cb();
              observerCallbacks.delete(entry.target);
              sharedObserver?.unobserve(entry.target);
            }
          }
        });
      },
      { threshold: 0.5 }
    );
  }
  return sharedObserver;
}

function useImpressionObserver(serverId: string) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || sessionViewedServers.has(serverId)) return;

    const observer = getSharedObserver();
    if (!observer) return;

    observerCallbacks.set(el, () => {
      if (!sessionViewedServers.has(serverId)) {
        sessionViewedServers.add(serverId);
        // Batch impression counts via increment_impressions_batch RPC only
        // (avoid firing 1 POST /server_discovery_events per card on scroll)
        queueImpression(serverId);
      }
    });

    observer.observe(el);

    return () => {
      observerCallbacks.delete(el);
      observer.unobserve(el);
    };
  }, [serverId]);

  return ref;
}

// ─── Server Card Component (Memoized) ─────────────────────────────────────────
interface ServerCardProps {
  server: DiscordServer;
  user: any;
  userId: string | null;
  getCategoryName: (catId: string | null) => string | null;
  getTimeSince: (dateStr: string | null) => string;
  handleClickJoin: (server: DiscordServer) => void;
  handleBump: (serverId: string) => void;
  bumpingId: string | null;
  handleRated: (serverId: string, rating: number) => void;
  onRefresh: (server: DiscordServer) => void;
  refreshingId: string | null;
  onEditLink?: (server: DiscordServer) => void;
  onEditVibe?: (server: DiscordServer) => void;
  sortMode?: string;
  onDelete?: (server: DiscordServer) => void;
  onToggleSave?: (serverId: string) => void;
  onOpenShopShowcase?: (server: DiscordServer) => void;
  onOpenActiveVoiceRooms?: (server: DiscordServer) => void;
  onOpenVoiceUpsell?: (server: DiscordServer) => void;
  onOpenKumaInvite?: (server: DiscordServer) => void;
  onOpenReviews?: (server: DiscordServer) => void;
  onOpenDescription?: (server: DiscordServer) => void;
  onEditSlug?: (server: DiscordServer) => void;
  onOpenKumaNotify?: (server: DiscordServer) => void;
  onOpenEventsManage?: (server: DiscordServer) => void;
}

const ServerCard = React.memo(function ServerCard({
  server, user, userId, sortMode, getCategoryName, getTimeSince,
  handleClickJoin, handleBump, bumpingId, handleRated,
  onRefresh, refreshingId, onEditLink, onEditVibe, onDelete, onToggleSave,
  onOpenShopShowcase, onOpenActiveVoiceRooms, onOpenVoiceUpsell, onOpenKumaInvite, onOpenReviews, onOpenDescription, onEditSlug, onOpenKumaNotify, onOpenEventsManage,
}: ServerCardProps) {
  const cardRef = useImpressionObserver(server.id);
  const bannerRef = useRef<HTMLImageElement>(null);
  const canAnimate = server.is_verified === true;
  const isExpired = server.invite_status === 'expired';
  const bumpCooldownDays = server.bump_cooldown_days || 7;
  const { timeLeft, canBump } = useBumpCountdown(server.bumped_at, bumpCooldownDays);

  const categoryLabel = getCategoryName(server.category_id) || '';
  const isShop =
    server.server_type === 'shop' ||
    Boolean(server.traits?.includes('shop')) ||
    server.category_id === '4cf49c38-0cd3-480e-aa16-f4a0d0e6d6bc' ||
    /ร้านค้า|บริการ|รับจ้าง|shop|store|market|commerce/i.test(categoryLabel);

  const isChristmas = useChristmasTheme() || useCafeDoodleTheme();

  const handleCardMouseEnter = () => {
    if (!canAnimate || !bannerRef.current) return;
    bannerRef.current.style.transform = 'scale(1.1) translateX(8px)';
  };

  const handleCardMouseLeave = () => {
    if (!canAnimate || !bannerRef.current) return;
    bannerRef.current.style.transform = '';
  };

  return (
    <div
      ref={cardRef}
      className="h-full"
      onMouseEnter={handleCardMouseEnter}
      onMouseLeave={handleCardMouseLeave}
    >
      <div
        className={cn(
          'group relative overflow-hidden rounded-2xl sm:rounded-3xl h-full flex flex-col cafe-doodle-card',
          isRainbow(server.highlight_color) && 'rainbow-border-glow',
          isExpired && 'opacity-90 border-red-500/40'
        )}
        style={getHighlightCardStyle(server.highlight_color)}
      >
        {/* Banner */}
        <div className="relative h-16 sm:h-28 overflow-hidden shrink-0 bg-muted/20">
          <SafeServerBanner
            imgRef={bannerRef}
            url={server.banner_url}
            alt={server.name}
            className="w-full h-full object-cover"
            isExpired={isExpired}
            style={canAnimate ? {
              transition: 'transform 700ms ease-out',
              willChange: 'transform',
            } : undefined}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />

          {/* Top-Left Save Button (Micro-interaction) */}
          {onToggleSave && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleSave(server.id);
              }}
              className={cn(
                'absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 z-10 w-8 h-8 sm:w-auto sm:h-auto p-0 sm:p-1.5 rounded-full backdrop-blur-md transition-all duration-200 shadow-sm flex items-center justify-center gap-1 group/save',
                server.is_saved
                  ? 'bg-rose-500 text-white hover:bg-rose-600 scale-105 ring-2 ring-white/40'
                  : 'bg-black/45 hover:bg-black/65 text-white/95 hover:text-white'
              )}
              title={server.is_saved ? 'ลบออกจากที่บันทึกไว้' : 'บันทึกเซิร์ฟเวอร์นี้'}
              aria-label={server.is_saved ? 'Unsave server' : 'Save server'}
            >
              <Doodle
                name="heart-save"
                className={cn(
                  'w-4 h-4 sm:w-5 sm:h-5 transition-all duration-200',
                  server.is_saved
                    ? 'fill-current scale-110'
                    : 'group-hover/save:scale-110'
                )}
              />
              {(server.save_count ?? 0) > 0 && (
                <span className="hidden sm:inline text-xs font-medium font-mono px-0.5">
                  {server.save_count}
                </span>
              )}
            </button>
          )}

          {/* Top-Right Badges (prioritized to prevent crowding) */}
          <div className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 flex items-center gap-1 z-10">
            {isExpired ? (
              <span className="text-[11px] sm:text-xs font-medium px-2 sm:px-2.5 py-0.5 rounded-full bg-red-500/90 text-white backdrop-blur-md shadow-xs flex items-center gap-1">
                <Doodle name="warning-triangle" className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px]" />
                <span className="sm:hidden">หมดอายุ</span>
                <span className="hidden sm:inline">ลิงก์หมดอายุ</span>
              </span>
            ) : server.is_partner ? (
              <span className="text-[11px] sm:text-xs font-medium px-2 sm:px-2.5 py-0.5 rounded-full bg-purple-600/90 text-white backdrop-blur-md shadow-xs flex items-center gap-1">
                <Doodle name="handshake-partner" className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px]" /> Partner
              </span>
            ) : server.is_featured ? (
              <span className="relative text-[11px] sm:text-xs font-medium px-2 sm:px-2.5 py-0.5 rounded-full bg-amber-500 text-stone-950 shadow-xs flex items-center gap-1">
                {isChristmas && (
                  <ChristmasDoodle
                    name="xmas-wreath-ring"
                    className="pointer-events-none select-none absolute -top-2 -right-2 w-[18px] h-[18px] sm:w-[24px] sm:h-[24px] z-20"
                  />
                )}
                <Doodle name="star-rating" className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] fill-current" /> แนะนำ
              </span>
            ) : null}
          </div>
        </div>

        <CardContent className="p-2.5 sm:p-5 -mt-5 sm:-mt-8 relative flex-1 flex flex-col">
          {/* Icon + Subtle Category Pill Row */}
          <div className="flex items-end justify-between gap-2 mb-1.5 sm:mb-2">
            <div className="w-10 h-10 sm:w-16 sm:h-16 shrink-0 rounded-xl sm:rounded-2xl overflow-hidden border-2 border-background shadow-md bg-card ring-1 ring-border/40">
              <SafeServerIcon
                url={server.icon_url}
                name={server.name}
                className="w-full h-full object-cover"
                isExpired={isExpired}
              />
            </div>
            {getCategoryName(server.category_id) && (
              <span className="hidden sm:inline-block text-xs font-medium px-2.5 py-0.5 rounded-full cafe-kraft-surface text-foreground/85 truncate max-w-[65%]">
                {getCategoryName(server.category_id)}
              </span>
            )}
          </div>

          {/* Name + Verified (Primary Focus) */}
          <div className="flex items-center gap-1 sm:gap-1.5 mb-0.5 sm:mb-1 min-w-0">
            <h3
              className={cn(
                "font-semibold text-sm sm:text-base truncate text-foreground group-hover:text-primary transition-colors",
                getNameHighlightClass(server.highlight_color)
              )}
              style={getNameHighlightStyle(server.highlight_color)}
            >
              <Link
                to={`/servers/${encodeURIComponent(server.custom_slug || server.id)}`}
                className="hover:underline focus:outline-none focus-visible:underline"
              >
                {server.name}
              </Link>
            </h3>
            {server.is_verified && (
              <Doodle name="verified-shield" className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 shrink-0" aria-label="Verified" />
            )}
          </div>

          {/* Subtle Category Line (Mobile 2-col only) */}
          {getCategoryName(server.category_id) && (
            <p className="sm:hidden text-[11px] text-muted-foreground/80 truncate mb-1">
              {getCategoryName(server.category_id)}
            </p>
          )}

          {/* Description with clickable affordance */}
          <div
            onClick={(e) => {
              if (!server.description) return;
              e.preventDefault();
              e.stopPropagation();
              onOpenDescription?.(server);
            }}
            className={cn(
              "mb-2 sm:mb-3 flex-1 group/desc",
              server.description && "cursor-pointer"
            )}
            title={server.description ? "คลิกเพื่ออ่านคำอธิบายเต็ม" : undefined}
          >
            <p
              className={cn(
                "text-xs sm:text-sm text-muted-foreground leading-snug sm:leading-relaxed line-clamp-2",
                server.description && "group-hover/desc:text-foreground transition-colors"
              )}
            >
              {server.description || 'ไม่มีคำอธิบาย'}
            </p>
            {server.description && (server.description.length > 75 || server.description.includes('\n')) && (
              <span className="hidden sm:inline-flex items-center gap-0.5 text-xs font-medium text-primary/90 group-hover/desc:text-primary mt-1 transition-colors">
                อ่านต่อ
                <Doodle name="chevron-right" className="w-[18px] h-[18px]" />
              </span>
            )}
          </div>

          {/* Phase 2: Traits Badges (Desktop / sm+ only to keep mobile 2-col cards compact) */}
          {server.traits && server.traits.length > 0 && (
            <div className="hidden sm:flex flex-wrap gap-1.5 mb-3">
              {server.traits.slice(0, 2).map((traitId) => {
                const trait = getTraitById(traitId);
                if (!trait) return null;
                return (
                  <span
                    key={traitId}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted/50 text-muted-foreground border border-border/50"
                    title={trait.description}
                  >
                    <span>{trait.icon}</span>
                    <span>{trait.label}</span>
                  </span>
                );
              })}
              {server.traits.length > 2 && (
                <span className="text-xs text-muted-foreground/80 self-center px-1 font-mono font-medium">
                  +{server.traits.length - 2}
                </span>
              )}
            </div>
          )}

          {/* Voice Status Row (Dedicated row; compact on mobile 2-col) */}
          {(() => {
            const voiceCount = Number(server.live_voice_count || 0);
            if (voiceCount > 0) {
              return (
                <div className="mb-1.5 sm:mb-2 flex">
                  <span
                    className="
                      inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full
                      bg-emerald-500/15
                      text-emerald-700 dark:text-emerald-300
                      border border-emerald-500/30 dark:border-emerald-500/40
                      shadow-2xs text-[11px] sm:text-xs font-medium select-none max-w-full
                    "
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                    <span className="truncate sm:hidden">{voiceCount} ลงห้องอยู่</span>
                    <span className="truncate hidden sm:inline">ตอนนี้มี {voiceCount} คนลงห้องอยู่</span>
                    <Doodle name="headphones-voice" className="hidden sm:inline-block w-[18px] h-[18px] ml-0.5 opacity-80 shrink-0" />
                  </span>
                </div>
              );
            }
            if (server.has_akari_bot) {
              return (
                <div className="hidden sm:flex mb-2">
                  <span
                    className="
                      inline-flex items-center gap-1 px-2 py-0.5 rounded-full
                      bg-stone-500/10 text-muted-foreground
                      border border-stone-200/80 dark:border-stone-800
                      text-xs font-medium
                    "
                    title="บอทคุมะเชื่อมต่อแล้ว • ตอนนี้ยังไม่มีสมาชิกในห้องเสียง"
                  >
                    <Doodle name="headphones-voice" className="w-[18px] h-[18px] opacity-70" />
                    <span>ตอนนี้ไม่มีการลงห้อง</span>
                  </span>
                </div>
              );
            }
            const isOwner = Boolean(user?.discord_id && server.owner_id && user.discord_id === server.owner_id);
            if (!server.has_akari_bot && server.discord_id !== '1144251788493602848' && isOwner) {
              return (
                <div className="hidden sm:flex mb-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenKumaInvite?.(server);
                    }}
                    className="
                      inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full
                      bg-amber-500/15 hover:bg-amber-500/25
                      text-amber-800 dark:text-amber-300
                      border border-amber-500/30 hover:border-amber-500/50
                      shadow-2xs text-xs font-medium
                      transition-all cursor-pointer active:scale-95
                    "
                    title="เพิ่มบอทคุมะและเปิดห้องเสียงสด (เฉพาะเจ้าของเซิร์ฟเวอร์)"
                  >
                    <Doodle name="headphones-voice" className="w-[18px] h-[18px] text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>เปิดห้องเสียงสด</span>
                  </button>
                </div>
              );
            }
            return null;
          })()}

          {/* Footer Stats (Mobile: Members + Compact Review; Desktop: Members + Timestamp) */}
          <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-dashed border-[hsl(var(--cafe-ink-soft))]/80 pt-2 sm:pt-2.5 mt-auto gap-1.5 sm:gap-2">
            <span className="flex items-center gap-1 font-medium text-foreground/80 shrink-0">
              <Doodle name="users-members" className="w-4 h-4 sm:w-5 sm:h-5 text-muted-foreground shrink-0" />
              <span>{server.member_count ? server.member_count.toLocaleString() : 0}</span>
            </span>

            {/* Mobile Compact Review Button (Lives in stats row on 2-col mobile) */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenReviews?.(server);
              }}
              className="sm:hidden inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-[11px] font-semibold active:scale-95 transition-all shrink-0"
              title={`คลิกเพื่อดูรีวิวและให้คะแนน ${server.name}`}
            >
              <Doodle name="star-rating" className={cn('w-4 h-4 text-amber-400 shrink-0', server.avg_rating && server.avg_rating > 0 && 'fill-current')} />
              <span>{server.avg_rating && server.avg_rating > 0 ? server.avg_rating.toFixed(1) : 'รีวิว'}</span>
            </button>

            {/* Desktop Context-aware time / stats display */}
            {server.discord_id === BEARCAFE_GUILD_ID ? (
              <span className="hidden sm:inline-flex text-amber-700 dark:text-amber-300 items-center gap-1 text-xs bg-amber-500/15 px-2 py-0.5 rounded-full font-medium truncate">
                <Doodle name="crown-vip" className="w-[18px] h-[18px] text-amber-500 shrink-0" />
                <span className="truncate">เซิร์ฟเวอร์หลัก</span>
              </span>
            ) : sortMode === 'new' ? (
              server.created_at ? (
                <span className="hidden sm:inline-flex text-muted-foreground/85 items-center gap-1 text-xs bg-primary/10 px-2 py-0.5 rounded-full font-normal truncate">
                  <Doodle name="sparkles-magic" className="w-[18px] h-[18px] text-amber-500 shrink-0" />
                  <span className="truncate">มาใหม่ {getTimeSince(server.created_at)}</span>
                </span>
              ) : null
            ) : (
              (server.bumped_at || server.created_at) && (
                <span className="hidden sm:inline-flex text-muted-foreground/80 items-center gap-1 text-xs font-normal truncate">
                  <Doodle name="clock-time" className="w-[18px] h-[18px] opacity-60 shrink-0" />
                  <span className="truncate">
                    {server.bumped_at
                      ? `ดันเมื่อ ${getTimeSince(server.bumped_at)}`
                      : `สร้างเมื่อ ${getTimeSince(server.created_at)}`}
                  </span>
                </span>
              )
            )}
          </div>

          {/* Actions Bar */}
          <div className="mt-2 sm:mt-3 flex items-center gap-1.5 sm:gap-2">
            {/* 1. Review Button (Desktop sm+ only; mobile uses compact review in footer stats) */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenReviews?.(server);
              }}
              className="hidden sm:inline-flex rounded-full border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 h-9 px-3 text-xs font-semibold shrink-0 gap-1 transition-all active:scale-95"
              title={`คลิกเพื่อดูรีวิวและให้คะแนน ${server.name}`}
            >
              <Doodle name="star-rating" className={cn('w-6 h-6 text-amber-400 shrink-0', server.avg_rating && server.avg_rating > 0 && 'fill-current')} />
              <span>{server.avg_rating && server.avg_rating > 0 ? server.avg_rating.toFixed(1) : 'รีวิว'}</span>
              {(server.rating_count || 0) > 0 && (
                <span className="text-muted-foreground/80 font-normal text-xs">({server.rating_count})</span>
              )}
            </Button>

            {/* 2. Unified Owner Manage Button (Center - Owner Only) */}
            {user && server.owner_id === user.discord_id && (() => {
              const hasPremiumAccess = Boolean(
                server.is_kuma_premium ||
                user.is_owner ||
                user.discord_username?.toLowerCase() === 'zeab1u' ||
                user.username?.toLowerCase().includes('zeab1u')
              );

              return (
                <div data-tour="owner-bump-btn" className="shrink-0">
                  <DropdownMenu
                    options={[
                    {
                      label: canBump
                        ? (bumpCooldownDays <= 3 ? "ดันเซิร์ฟเวอร์ทันที (คูลดาวน์ 3 วัน ⚡)" : "ดันเซิร์ฟเวอร์ทันที")
                        : (timeLeft ? `ดันเซิร์ฟ (รอ ${timeLeft})` : "ดันเซิร์ฟเวอร์"),
                      onClick: () => canBump && handleBump(server.id),
                      Icon: bumpingId === server.id
                        ? <Doodle name="loading-spinner" className="w-7 h-7 animate-spin text-amber-500" />
                        : <Doodle name="arrow-up-bump" className={cn("w-7 h-7", canBump ? "text-emerald-500" : "text-muted-foreground")} />,
                      disabled: bumpingId === server.id || !canBump,
                    },
                    // Temporarily hidden: /calendar events management
                    // ...(onOpenEventsManage ? [{
                    //   label: server.is_kuma_premium ? "จัดการปฏิทินกิจกรรม (สูงสุด 3 ✨)" : "จัดการปฏิทินกิจกรรม (1 กิจกรรม)",
                    //   onClick: () => onOpenEventsManage(server),
                    //   Icon: <Doodle name="sparkles-magic" className="w-7 h-7 text-amber-400" />,
                    // }] : []),
                    ...(onOpenKumaNotify ? [{
                      label: "ตั้งค่าแจ้งเตือนบอทคุมะ",
                      onClick: () => onOpenKumaNotify(server),
                      Icon: <Doodle name="notification-bell" className="w-7 h-7 text-amber-500" />,
                    }] : []),
                    ...(onEditVibe ? [{
                      label: "ตั้งค่า Vibe & จุดเด่น",
                      onClick: () => onEditVibe(server),
                      Icon: <Doodle name="sparkles-magic" className="w-7 h-7 text-amber-500" />,
                    }] : []),
                    ...(hasPremiumAccess && onEditSlug ? [{
                      label: server.custom_slug ? `ชื่อเฉพาะ (?review=${server.custom_slug})` : "ตั้งชื่อลิงก์เฉพาะ (Vanity URL)",
                      onClick: () => onEditSlug(server),
                      Icon: <Doodle name="crown-vip" className="w-7 h-7 text-amber-400" />,
                    }] : []),
                    {
                      label: "รีโหลดข้อมูลจาก Discord",
                      onClick: () => onRefresh(server),
                      Icon: <Doodle name="refresh-sync" className={cn("w-7 h-7", refreshingId === server.id && "animate-spin")} />,
                      disabled: refreshingId === server.id,
                    },
                    ...(onEditLink ? [{
                      label: "แก้ไขลิงก์เชิญ",
                      onClick: () => onEditLink(server),
                      Icon: <Doodle name="link-invite" className="w-7 h-7 text-amber-500" />,
                    }] : []),
                    ...(onDelete ? [{
                      label: "ลบเซิร์ฟเวอร์",
                      onClick: () => onDelete(server),
                      Icon: <Doodle name="trash-bin" className="w-7 h-7" />,
                      variant: "destructive" as const,
                    }] : []),
                  ]}
                  align="start"
                  trigger={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full w-9 h-9 p-0 sm:w-auto sm:px-3 text-xs font-medium border-border/70 hover:border-amber-500/40 bg-background/60 hover:bg-muted/60 text-muted-foreground hover:text-foreground shrink-0 gap-1.5 transition-all"
                      title="จัดการเซิร์ฟเวอร์ของคุณ"
                      aria-label="จัดการเซิร์ฟเวอร์ของคุณ"
                    >
                      <Doodle name="gear-settings" className="w-5 h-5 sm:w-6 sm:h-6 text-amber-500 shrink-0" />
                      <span className="hidden sm:inline">จัดการ</span>
                      <Doodle name="chevron-down" className="hidden sm:inline-block w-[18px] h-[18px] opacity-60" />
                    </Button>
                  }
                  />
                </div>
              );
            })()}

            {/* 3. Main Action Button (Right) */}
            {isExpired ? (
              user && server.owner_id === user.discord_id && onEditLink ? (
                <Button
                  size="sm"
                  className="rounded-full bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-md shadow-primary/20 px-2.5 sm:px-4 flex-1 sm:flex-none sm:ml-auto text-xs shrink-0 gap-1 h-9"
                  onClick={() => onEditLink(server)}
                  title="แก้ไขลิงก์เชิญใหม่"
                >
                  <Doodle name="link-invite" className="w-4 h-4 sm:w-6 sm:h-6 shrink-0" />
                  <span>แก้ลิงก์</span>
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled
                  className="rounded-full bg-destructive/15 text-destructive dark:bg-destructive/25 dark:text-red-300 border border-destructive/30 px-2.5 sm:px-3.5 flex-1 sm:flex-none sm:ml-auto text-xs cursor-not-allowed opacity-90 font-medium select-none shrink-0 h-9"
                  title="ลิงก์เชิญหมดอายุ ไม่สามารถเข้าร่วมได้"
                >
                  <Doodle name="warning-triangle" className="w-4 h-4 sm:w-6 sm:h-6 mr-0.5 sm:mr-1 text-destructive shrink-0" />
                  <span>ลิงก์พัง</span>
                </Button>
              )
            ) : (
              <Button
                size="sm"
                className="rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-2.5 sm:px-5 flex-1 sm:flex-none sm:ml-auto text-xs sm:text-sm h-9 shrink-0"
                onClick={() => handleClickJoin(server)}
              >
                เข้าดิสคอร์ด
              </Button>
            )}
          </div>
        </CardContent>
      </div>
    </div>
  );
});

// ─── Animated Number Counter ──────────────────────────────────────────────────
function AnimatedCounter({ target, duration = 1400 }: { target: number; duration?: number }) {
  const [count, setCount] = useState(target > 0 ? 1 : 0);

  useEffect(() => {
    if (target <= 0) {
      setCount(0);
      return;
    }

    let startTimestamp: number | null = null;
    const startValue = 1;
    let animFrame: number;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const elapsed = timestamp - startTimestamp;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutExpo: fast start, smooth deceleration
      const easeOut = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = Math.floor(startValue + (target - startValue) * easeOut);
      setCount(current);

      if (progress < 1) {
        animFrame = requestAnimationFrame(step);
      } else {
        setCount(target);
      }
    };

    animFrame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animFrame);
  }, [target, duration]);

  return <span className="tabular-nums">{count.toLocaleString()}</span>;
}

// ─── Main Page ────────────────────────────────────────────────────────────────
const HOME_SEO_FAQ_ITEMS = [
  {
    q: 'Bear Café คือเว็บไซต์อะไร?',
    a: 'Bear Café คือแพลตฟอร์มรวมกลุ่มดิสคอร์ดไทย (Discord Discovery) สำหรับค้นหาเซิร์ฟเวอร์ Discord ที่น่าอยู่ ทั้งกลุ่มหาเพื่อนคุย ดิสคอร์ดเกมไทย คอมมูนิตี้นั่งทำงาน ฟังเพลง และห้องเสียงสด พร้อมให้เจ้าของเซิร์ฟเวอร์ลงโปรโมทได้ฟรี',
  },
  {
    q: 'หาเพื่อนเข้าดิสคอร์ดหรือเลือกเซิร์ฟเวอร์ยังไงดี?',
    a: 'สามารถพิมพ์ค้นหาด้วยคำค้น เลือกกรองตามหมวดหมู่ (เช่น หาเพื่อน เกม พูดคุย) หรือเปิดดูแท็บ “กำลังคุยสด” เพื่อดูเซิร์ฟเวอร์ที่มีสมาชิกออนไลน์อยู่ในห้องเสียงจริง รวมถึงอ่านรีวิวจากสมาชิกก่อนกดเข้าร่วมได้',
  },
  {
    q: 'เจ้าของเซิร์ฟเวอร์โปรโมทดิสคอร์ดฟรีได้ไหม?',
    a: 'ลงโปรโมทได้ฟรี 100% เพียงเข้าสู่ระบบด้วย Discord แล้วกดปุ่ม “แปะเซิร์ฟเวอร์ฟรี” จากนั้นสามารถกดดันเซิร์ฟเวอร์เพื่อขึ้นอันดับหน้าแรกได้ทุก 7 วัน (หรือทุก 3 วันเมื่อใช้สิทธิ์บูสต์)',
  },
];

export default function DiscordServersPage() {
  const { user, isAuthenticated, openLoginModal } = useAuth();
  const navigate = useNavigate();
  const { categoryId: routeCategoryId } = useParams<{ categoryId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const [servers, setServers] = useState<DiscordServer[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isVibeOpen, setIsVibeOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState<string>(() => routeCategoryId || 'all');

  // Sync category & search query from URL route/params
  useEffect(() => {
    if (routeCategoryId) {
      setSelectedCategory(routeCategoryId);
    } else if (!routeCategoryId) {
      setSelectedCategory((prev) => (prev === 'all' ? prev : 'all'));
    }
  }, [routeCategoryId]);

  const activeCategoryObj = useMemo(
    () => (routeCategoryId ? categories.find((c) => c.id === routeCategoryId) || null : null),
    [categories, routeCategoryId],
  );

  const seoJsonLd = useMemo(() => {
    if (routeCategoryId && activeCategoryObj) {
      const catPath = `/servers/category/${encodeURIComponent(activeCategoryObj.id)}`;
      return [
        buildBreadcrumbJsonLd([
          { name: 'รวมกลุ่มดิสคอร์ดไทย Bear Café', path: '/' },
          { name: activeCategoryObj.name, path: catPath },
        ]),
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `รวมกลุ่มดิสคอร์ด ${activeCategoryObj.name} | Bear Café`,
          url: buildCanonicalUrl(catPath),
          description: `รวมเซิร์ฟเวอร์ Discord ไทยหมวด ${activeCategoryObj.name} คัดสรรชุมชนน่าอยู่ พร้อมรีวิวและลิงก์เข้าร่วมฟรี`,
          inLanguage: 'th-TH',
        },
      ];
    }

    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: HOME_SEO_FAQ_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    };
  }, [routeCategoryId, activeCategoryObj]);

  useSeoMeta({
    title: activeCategoryObj
      ? `รวมกลุ่มดิสคอร์ด ${activeCategoryObj.name} — หาเพื่อนเข้า Discord ไทย | Bear Café`
      : DEFAULT_SEO_TITLE,
    description: activeCategoryObj
      ? `ค้นหาเซิร์ฟเวอร์ Discord ไทยในหมวด ${activeCategoryObj.name} หาเพื่อนคุย เล่นเกม และเข้าร่วมชุมชนที่ตรงสไตล์คุณได้ฟรีบน Bear Café`
      : DEFAULT_SEO_DESCRIPTION,
    path: routeCategoryId
      ? `/servers/category/${encodeURIComponent(routeCategoryId)}`
      : '/',
    jsonLd: seoJsonLd,
  });
  const [bumpingId, setBumpingId] = useState<string | null>(null);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<'bumped' | 'new' | 'live_voice' | 'popular' | 'recommendation'>('bumped');
  const [userState, setUserState] = useState<UserStateType>('NEW');
  const [showMyOnly, setShowMyOnly] = useState(false);
  const [isOwnerTourOpen, setIsOwnerTourOpen] = useState(false);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [savingServerId, setSavingServerId] = useState<string | null>(null);
  const [addInitialInvite, setAddInitialInvite] = useState('');
  const [addInitialCategory, setAddInitialCategory] = useState('');
  const [editVibeServer, setEditVibeServer] = useState<DiscordServer | null>(null);
  const [kumaNotifyServer, setKumaNotifyServer] = useState<DiscordServer | null>(null);
  const [isKumaNotifyOpen, setIsKumaNotifyOpen] = useState(false);
  const [eventsManageServer, setEventsManageServer] = useState<DiscordServer | null>(null);
  const [isEventsManageOpen, setIsEventsManageOpen] = useState(false);
  const [isKumaShowcaseOpen, setIsKumaShowcaseOpen] = useState(false);
  const [kumaPublicStats, setKumaPublicStats] = useState<KumaPublicStats | null>(null);
  const [isEditVibeOpen, setIsEditVibeOpen] = useState(false);

  // ── UI Pagination, Back-to-Top & Category Scroll Cue ──────────────────────
  const PAGE_SIZE = 12;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollCatLeft, setCanScrollCatLeft] = useState(false);
  const [canScrollCatRight, setCanScrollCatRight] = useState(false);

  const updateCategoryScrollState = useCallback(() => {
    const el = categoryScrollRef.current;
    if (!el) return;
    setCanScrollCatLeft(el.scrollLeft > 4);
    setCanScrollCatRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  const scrollCategoriesBy = useCallback((delta: number) => {
    categoryScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, selectedCategory, showMyOnly, showSavedOnly, sortMode]);

  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 520);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    updateCategoryScrollState();
    window.addEventListener('resize', updateCategoryScrollState);
    return () => window.removeEventListener('resize', updateCategoryScrollState);
  }, [categories.length, updateCategoryScrollState]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    selectedCategory !== 'all' ||
    showMyOnly ||
    showSavedOnly ||
    sortMode !== 'bumped'
  );

  const resetAllFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('all');
    setShowMyOnly(false);
    setShowSavedOnly(false);
    setSortMode('bumped');
  }, []);
  const [carouselConfig, setCarouselConfig] = useState<{
    mode: 'manual' | 'auto_top7';
    window_days: number;
    limit: number;
    prioritize_partners?: boolean;
  }>({ mode: 'auto_top7', window_days: 7, limit: 5 });

  // ── Global Soft Mechanical Keyboard Sound on Click ─────────────────────────
  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      // Play sound for all interactive click actions (buttons, links, inputs, tags, dialogs)
      playSoftKeyClick();
    };

    window.addEventListener('click', handleGlobalClick, { capture: true, passive: true });
    return () => {
      window.removeEventListener('click', handleGlobalClick, { capture: true });
    };
  }, []);
  const [ownerExpiredServers, setOwnerExpiredServers] = useState<DiscordServer[]>([]);
  const [ownerRejectedServers, setOwnerRejectedServers] = useState<DiscordServer[]>([]);
  const [editLinkServer, setEditLinkServer] = useState<DiscordServer | null>(null);
  const [isEditLinkOpen, setIsEditLinkOpen] = useState(false);
  const [isUpdatingLink, setIsUpdatingLink] = useState(false);

  // ── Delete Server state (Owner only) ──────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<DiscordServer | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // ── Shop Showcase state (Demo) ───────────────────────────────────────────
  const [shopShowcaseServer, setShopShowcaseServer] = useState<DiscordServer | null>(null);
  const [isShopShowcaseOpen, setIsShopShowcaseOpen] = useState(false);

  // ── Kuma Bot Invite Dialog state ───
  const [isKumaInviteOpen, setIsKumaInviteOpen] = useState(false);
  const [kumaInviteServer, setKumaInviteServer] = useState<DiscordServer | null>(null);

  const handleOpenKumaInvite = useCallback((targetServer: DiscordServer) => {
    setKumaInviteServer(targetServer);
    setIsKumaInviteOpen(true);
  }, []);

  // ── Full Description Popup state ───
  const [descriptionTarget, setDescriptionTarget] = useState<DiscordServer | null>(null);

  const userId = user?.discord_id || null;
  const activeServerCount = useMemo(
    () => servers.filter((s) => s.invite_status !== 'expired').length,
    [servers]
  );

  // Explicit column list for Home discovery cards (verified against discord_servers schema)
  const HOME_SERVER_COLUMNS =
    'id, discord_id, name, description, member_count, icon_url, banner_url, invite_url, status, owner_id, category_id, bumped_at, bump_count, click_count, impression_count, is_featured, is_verified, is_partner, highlight_color, carousel_order, invite_status, invite_last_checked_at, created_at, live_voice_count, weekly_joins_count, has_akari_bot, activity_synced_at, server_type, traits, server_profile';

  // ── Fetch ────────────────────────────────────────────────────────────────────
  const fetchData = async () => {
    try {
      setLoading(true);
      const [catRes, serverRes, engagementRpcRes, settingRes, tenantConfigsRes, kumaStatsRes] = await Promise.all([
        (supabase.from('discord_server_categories' as any).select('id, name, icon').order('sort_order', { ascending: true })) as any,
        (supabase.from('discord_servers' as any).select(HOME_SERVER_COLUMNS).eq('status', 'approved').order('bumped_at', { ascending: false })) as any,
        (supabase.rpc('get_discord_servers_engagement_summary' as any, { _user_id: userId })) as any,
        (supabase.from('site_settings' as any).select('value').eq('key', 'discord_carousel_settings').maybeSingle()) as any,
        // Fetch premium tenant configs in parallel ONLY for logged-in users (used for owner Vanity URL menu)
        userId
          ? (supabase.from('tenant_configs' as any).select('guild_id, plan, expires_at').eq('plan', 'premium')) as any
          : Promise.resolve({ data: [] }),
        // Fetch public aggregate Kuma stats (~60 bytes) for Hero button & Showcase modal
        (supabase.rpc('get_kuma_public_stats' as any)) as any,
      ]);

      if (!kumaStatsRes?.error && kumaStatsRes?.data) {
        setKumaPublicStats({
          guildCount: Number(kumaStatsRes.data.guild_count) || 0,
          playerCount: Number(kumaStatsRes.data.player_count) || 0,
          totalWins: Number(kumaStatsRes.data.total_wins) || 0,
        });
      }

      const tenantConfigsData: any[] = Array.isArray(tenantConfigsRes?.data) ? tenantConfigsRes.data : [];

      if (settingRes?.data?.value) {
        const val = typeof settingRes.data.value === 'string' ? JSON.parse(settingRes.data.value) : settingRes.data.value;
        setCarouselConfig({
          mode: val.mode || 'auto_top7',
          window_days: val.window_days || 7,
          limit: val.limit || 5,
          prioritize_partners: !!val.prioritize_partners,
        });
      }

      setCategories((catRes.data || []) as Category[]);

      const rawServers = (serverRes.data || []) as DiscordServer[];

      // Unified Entitlements (Single Source of Truth shared with Kuma Bot: Premium + 3-Day Bump Boost)
      const guildIdsForEntitlements = rawServers
        .map((s) => s.discord_id)
        .filter((id): id is string => Boolean(id));
      const entitlementsMap = await fetchServerEntitlementsMap(guildIdsForEntitlements);

      // Legacy fallback map in case view isn't migrated yet
      const premiumGuildSet = new Set<string>();
      const nowTimestamp = Date.now();
      tenantConfigsData.forEach((t) => {
        if (t.guild_id && t.plan === 'premium') {
          const notExpired = !t.expires_at || new Date(t.expires_at).getTime() > nowTimestamp;
          if (notExpired) {
            premiumGuildSet.add(t.guild_id);
          }
        }
      });

      const ratingMap = new Map<string, { sum: number; count: number; mine: number }>();
      const saveCountMap = new Map<string, number>();
      const userSavedSet = new Set<string>();

      if (!engagementRpcRes?.error && engagementRpcRes?.data) {
        const rpcRatings = (engagementRpcRes.data.ratings || []) as {
          server_id: string;
          rating_sum: number;
          rating_count: number;
          my_rating: number;
        }[];
        const rpcSaves = (engagementRpcRes.data.saves || []) as {
          server_id: string;
          save_count: number;
          is_saved: boolean;
        }[];

        rpcRatings.forEach((r) => {
          ratingMap.set(r.server_id, {
            sum: Number(r.rating_sum) || 0,
            count: Number(r.rating_count) || 0,
            mine: Number(r.my_rating) || 0,
          });
        });

        rpcSaves.forEach((s) => {
          saveCountMap.set(s.server_id, Number(s.save_count) || 0);
          if (s.is_saved) userSavedSet.add(s.server_id);
        });
      } else {
        // Graceful fallback if SQL engagement summary RPC hasn't been deployed yet
        const [ratingRes, saveRes] = await Promise.all([
          (supabase.from('server_ratings' as any).select('server_id, rating, user_id')) as any,
          (supabase.from('server_saves' as any).select('server_id, user_id')) as any,
        ]);
        const ratings = (ratingRes.data || []) as { server_id: string; rating: number; user_id: string }[];
        const saves = (saveRes.data || []) as { server_id: string; user_id: string }[];

        ratings.forEach(({ server_id, rating, user_id: ruid }) => {
          const cur = ratingMap.get(server_id) || { sum: 0, count: 0, mine: 0 };
          cur.sum += rating;
          cur.count += 1;
          if (ruid === userId) cur.mine = rating;
          ratingMap.set(server_id, cur);
        });

        saves.forEach(({ server_id, user_id: suid }) => {
          saveCountMap.set(server_id, (saveCountMap.get(server_id) || 0) + 1);
          if (userId && suid === userId) {
            userSavedSet.add(server_id);
          }
        });
      }

      // Fetch discovery trending scores & real growth rate from RPC (Rule 6, 7)
      const trendingScoreMap = new Map<
        string,
        {
          discovery_score: number;
          recent_clicks: number;
          recent_saves: number;
          previous_clicks: number;
          previous_saves: number;
          growth_rate: number | null;
          is_new_breakout: boolean;
          is_rising: boolean;
        }
      >();

      if (isTrendingScoreRpcSupported !== false) {
        try {
          const { data: scoreData, error: rpcErr } = await (supabase.rpc('get_discovery_trending_scores' as any)) as any;
          if (rpcErr) {
            if (rpcErr.code === 'PGRST202' || rpcErr.message?.includes('schema cache')) {
              isTrendingScoreRpcSupported = false;
            }
          } else if (scoreData && Array.isArray(scoreData)) {
            isTrendingScoreRpcSupported = true;
            scoreData.forEach((row: any) => {
              trendingScoreMap.set(row.server_id, {
                discovery_score: Number(row.discovery_score) || 0,
                recent_clicks: Number(row.recent_clicks) || 0,
                recent_saves: Number(row.recent_saves) || 0,
                previous_clicks: Number(row.previous_clicks) || 0,
                previous_saves: Number(row.previous_saves) || 0,
                growth_rate: row.growth_rate != null ? Number(row.growth_rate) : null,
                is_new_breakout: !!row.is_new_breakout,
                is_rising: !!row.is_rising,
              });
            });
          }
        } catch (err) {
          isTrendingScoreRpcSupported = false;
        }
      }

      // Fetch personalized recommendations from RPC (Plan 2)
      const recMap = new Map<
        string,
        {
          recommendation_score: number;
          recommendation_reason: string;
          is_exploration: boolean;
          user_state: UserStateType;
        }
      >();
      let determinedUserState: UserStateType = 'NEW';

      if (isPersonalizedRecRpcSupported !== false) {
        try {
          const { data: recData, error: recErr } = await (supabase.rpc('get_personalized_recommendations' as any, { p_limit: 50 })) as any;
          if (recErr) {
            if (recErr.code === 'PGRST202' || recErr.message?.includes('schema cache')) {
              isPersonalizedRecRpcSupported = false;
            }
          } else if (recData && Array.isArray(recData)) {
            isPersonalizedRecRpcSupported = true;
            recData.forEach((row: any) => {
              recMap.set(row.server_id, {
                recommendation_score: Number(row.recommendation_score) || 0,
                recommendation_reason: row.recommendation_reason || '',
                is_exploration: !!row.is_exploration,
                user_state: (row.user_state as UserStateType) || 'NEW',
              });
              if (row.user_state) determinedUserState = row.user_state as UserStateType;
            });
          }
        } catch (err) {
          isPersonalizedRecRpcSupported = false;
        }
      }
      setUserState(determinedUserState);

      const now = Date.now();
      const enriched = rawServers.map((s) => {
        const r = ratingMap.get(s.id);
        const t = trendingScoreMap.get(s.id);
        const rec = recMap.get(s.id);
        const saveCount = saveCountMap.get(s.id) || 0;
        const isNew = s.created_at
          ? now - new Date(s.created_at).getTime() <= DISCOVERY_CONSTANTS.NEW_SERVER_DAYS * 24 * 60 * 60 * 1000
          : false;
        const hoursSinceBump = s.bumped_at ? (now - new Date(s.bumped_at).getTime()) / (1000 * 60 * 60) : 100;
        const fallbackDiscoveryScore = Math.round(
          ((s.click_count || 0) * 3.0 + saveCount * 5.0 + (s.bump_count || 0) * 4.0) /
            Math.pow(hoursSinceBump + 2, 0.5)
        );

        // Client-side fallback using identical growth calculation function (Rule 7 & Rule 9)
        const fallbackGrowth = calculateRisingGrowth(s.click_count || 0, saveCount, 0, 0);

        // Fallback recommendation score
        const fallbackListingFreshness = calculateListingFreshness(s.created_at);
        const fallbackDiscQuality = normalizeDiscoveryQuality(t ? t.discovery_score : fallbackDiscoveryScore);
        const fallbackRecScore = Math.round(((fallbackDiscQuality * 0.70) + (fallbackListingFreshness * 0.30)) * 10000) / 10000;

        const effectiveCustomSlug =
          s.custom_slug ||
          (s.server_profile as any)?.custom_slug ||
          null;

        const ent = s.discord_id ? entitlementsMap.get(s.discord_id) : undefined;
        const isKumaPremium = Boolean(ent?.isPremium || (s.discord_id && premiumGuildSet.has(s.discord_id)));
        const isKumaBoostActive = Boolean(ent?.isKumaBoostActive);
        const bumpCooldownDays = ent?.bumpCooldownDays || (isKumaPremium || isKumaBoostActive ? 3 : 7);

        return {
          ...s,
          custom_slug: effectiveCustomSlug,
          is_kuma_premium: isKumaPremium,
          is_kuma_boost_active: isKumaBoostActive,
          bump_cooldown_days: bumpCooldownDays,
          entitlement: ent,
          avg_rating: r ? r.sum / r.count : 0,
          rating_count: r?.count ?? 0,
          my_rating: r?.mine ?? 0,
          save_count: saveCount,
          is_saved: userSavedSet.has(s.id),
          discovery_score: t ? t.discovery_score : fallbackDiscoveryScore,
          recent_clicks: t ? t.recent_clicks : (s.click_count || 0),
          recent_saves: t ? t.recent_saves : saveCount,
          previous_clicks: t ? t.previous_clicks : 0,
          previous_saves: t ? t.previous_saves : 0,
          growth_rate: t ? t.growth_rate : fallbackGrowth.growth_rate,
          is_new_breakout: t ? t.is_new_breakout : fallbackGrowth.is_new_breakout,
          is_rising: t ? t.is_rising : fallbackGrowth.is_rising,
          is_new: isNew,
          recommendation_score: rec ? rec.recommendation_score : fallbackRecScore,
          recommendation_reason: rec?.recommendation_reason || (isNew ? '🆕 เซิร์ฟเวอร์ใหม่น่าสนใจ' : '🔥 กำลังได้รับความสนใจในขณะนี้'),
          is_exploration: rec ? rec.is_exploration : false,
          user_state: rec ? rec.user_state : determinedUserState,
        };
      });

      setServers(enriched);

      // Owner expired & rejected query — only when authenticated (Req 2.3, 4.3)
      if (isAuthenticated && user?.discord_id) {
        const [expiredRes, rejectedRes] = await Promise.all([
          (supabase
            .from('discord_servers' as any)
            .select('*')
            .eq('status', 'approved')
            .eq('invite_status', 'expired')
            .eq('owner_id', user.discord_id)) as any,
          (supabase
            .from('discord_servers' as any)
            .select('*')
            .eq('status', 'rejected')
            .eq('owner_id', user.discord_id)) as any,
        ]);
        setOwnerExpiredServers((expiredRes.data || []) as DiscordServer[]);
        setOwnerRejectedServers((rejectedRes.data || []) as DiscordServer[]);
      } else {
        setOwnerExpiredServers([]);
        setOwnerRejectedServers([]);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // ── Rating callback (optimistic) ─────────────────────────────────────────────
  const handleRated = useCallback((serverId: string, newRating: number) => {
    setServers((prev) =>
      prev.map((s) => {
        if (s.id !== serverId) return s;
        const wasRated = (s.my_rating ?? 0) > 0;
        const oldSum = (s.avg_rating ?? 0) * (s.rating_count ?? 0);
        const newCount = wasRated ? (s.rating_count ?? 0) : (s.rating_count ?? 0) + 1;
        const newSum = wasRated ? oldSum - (s.my_rating ?? 0) + newRating : oldSum + newRating;
        return { ...s, my_rating: newRating, avg_rating: newSum / newCount, rating_count: newCount };
      })
    );
  }, []);

  // ── Toggle Save callback (Micro-interaction) ──────────────────────────────
  const handleToggleSave = useCallback(async (serverId: string) => {
    if (!isAuthenticated || !userId) {
      toast({
        title: 'เข้าสู่ระบบก่อนนะ',
        description: 'ล็อกอินด้วย Discord เพื่อบันทึกเซิร์ฟเวอร์โปรดของคุณ',
        variant: 'destructive',
      });
      return;
    }

    const currentServer = servers.find((s) => s.id === serverId);
    if (!currentServer) return;

    const willSave = !currentServer.is_saved;

    // Optimistic UI update
    setServers((prev) =>
      prev.map((s) =>
        s.id === serverId
          ? {
              ...s,
              is_saved: willSave,
              save_count: Math.max(0, (s.save_count || 0) + (willSave ? 1 : -1)),
            }
          : s
      )
    );

    setSavingServerId(serverId);

    try {
      const { data, error } = await (supabase.rpc('toggle_server_save' as any, {
        _server_id: serverId,
        _user_id: userId,
      })) as any;

      if (error) throw error;

      if (data?.saved) {
        toast({
          title: '✓ บันทึกไว้แล้ว',
          description: `บันทึก "${currentServer.name}" ไว้ในรายการของคุณแล้ว`,
          className: 'bg-rose-500 text-white border-none',
        });
      } else {
        toast({
          title: 'ยกเลิกการบันทึกแล้ว',
          description: `นำ "${currentServer.name}" ออกจากรายการที่บันทึกไว้แล้ว`,
        });
      }
    } catch (err: any) {
      // Revert optimistic update on error
      setServers((prev) =>
        prev.map((s) =>
          s.id === serverId
            ? {
                ...s,
                is_saved: currentServer.is_saved,
                save_count: currentServer.save_count,
              }
            : s
        )
      );
      toast({
        title: 'ไม่สามารถบันทึกได้',
        description: err.message || 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้งนะ',
        variant: 'destructive',
      });
    } finally {
      setSavingServerId(null);
    }
  }, [isAuthenticated, userId, servers, toast]);

  // ── Auth guard ───────────────────────────────────────────────────────────────
  const requireLogin = (action: () => void) => {
    if (!isAuthenticated) {
      toast({ title: 'กรุณาเข้าสู่ระบบก่อน', description: 'คุณต้องล็อกอินเพื่อใช้งานฟีเจอร์นี้' });
      openLoginModal();
      return;
    }
    action();
  };

  const handleOpenAdd = () => requireLogin(() => {
    setAddInitialInvite('');
    setAddInitialCategory('');
    setIsAddOpen(true);
  });

  // ── Bump ─────────────────────────────────────────────────────────────────────
  const handleBump = useCallback(async (serverId: string) => {
    if (!user) return;
    setBumpingId(serverId);
    try {
      const server = servers.find((s) => s.id === serverId);
      if (!server || server.owner_id !== user.discord_id) {
        toast({ title: 'คุณไม่ใช่เจ้าของเซิร์ฟเวอร์นี้', variant: 'destructive' });
        return;
      }

      // ── ดึงข้อมูลใหม่จาก Discord API ──────────────────────────────────────
      let freshData: Partial<DiscordServer> = {};
      try {
        // Extract invite code from invite_url
        const inviteMatch = server.invite_url.match(/discord\.gg\/([a-zA-Z0-9-]+)/);
        if (inviteMatch) {
          const inviteCode = inviteMatch[1];
          const discordRes = await fetch(
            `https://discord.com/api/v10/invites/${inviteCode}?with_counts=true`
          );
          if (discordRes.ok) {
            const data = await discordRes.json();
            freshData = {
              invite_status: 'valid',
              member_count: data.approximate_member_count ?? server.member_count,
              icon_url: data.guild?.icon
                ? `https://cdn.discordapp.com/icons/${data.guild.id}/${data.guild.icon}.${data.guild.icon.startsWith('a_') ? 'gif' : 'png'}?size=256`
                : server.icon_url?.includes('cdn.discordapp.com/')
                ? null
                : server.icon_url,
              banner_url: data.guild?.banner
                ? `https://cdn.discordapp.com/banners/${data.guild.id}/${data.guild.banner}.${data.guild.banner.startsWith('a_') ? 'gif' : 'png'}?size=512`
                : data.guild?.splash
                ? `https://cdn.discordapp.com/splashes/${data.guild.id}/${data.guild.splash}.png?size=512`
                : server.banner_url?.includes('cdn.discordapp.com/')
                ? null
                : server.banner_url,
            };
          } else if (discordRes.status === 404 || discordRes.status === 403) {
            freshData = { invite_status: 'expired' };
          }
        }
      } catch {
        // ถ้าดึงไม่ได้ก็ bump ต่อได้ ไม่ต้อง block
      }

      // ── อัปเดต bumped_at + bump_count + ข้อมูลใหม่ ──────────────────────────────────────
      const currentBumpCount = (server.bump_count ?? 0) + 1;
      const updatePayload = {
        bumped_at: new Date().toISOString(),
        bump_count: currentBumpCount,
        ...freshData,
      };

      const { data: updatedRows, error } = await (supabase
        .from('discord_servers' as any)
        .update(updatePayload as any)
        .eq('id', serverId)
        .select()) as any;
      if (error) throw error;

      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('ดันเซิร์ฟเวอร์ไม่สำเร็จ คุณต้องเป็นเจ้าของเซิร์ฟเวอร์นี้จึงจะดันได้นะ');
      }

      // Track individual bump in discord_server_bumps log table
      try {
        await (supabase.from('discord_server_bumps' as any).insert({
          server_id: serverId,
          user_id: user.discord_id,
          created_at: new Date().toISOString(),
        } as any)) as any;
      } catch (logErr) {
        console.warn('Could not record bump log', logErr);
      }

      // Track bump in discovery events
      trackDiscoveryEvent({
        event_type: 'bump',
        server_id: serverId,
        user_id: user.discord_id,
        metadata: { bump_count: currentBumpCount },
      });

      toast({
        title: '🔥 ดันเซิร์ฟเวอร์สำเร็จ!',
        description: `บันทึกการดันครั้งที่ ${currentBumpCount} แล้ว${freshData.member_count ? ` • อัปเดต: ${freshData.member_count.toLocaleString()} สมาชิก` : ''}`,
        className: 'bg-green-500 text-white',
      });
      fetchData();
    } catch (error: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    } finally {
      setBumpingId(null);
    }
  }, [user, servers, toast]);

  // ── Refresh server from Discord ──────────────────────────────────────────────
  const handleRefreshServer = useCallback(async (server: DiscordServer) => {
    setRefreshingId(server.id);
    const result = await refreshServerFromDiscord(server.id, server.invite_url);
    setRefreshingId(null);
    if (result.success && result.updated) {
      setServers((prev) => prev.map((s) =>
        s.id === server.id ? { ...s, ...result.updated, invite_status: 'valid' } : s
      ));
      toast({
        title: '✅ อัปเดตข้อมูลสำเร็จ',
        description: `${result.updated.member_count != null ? `${result.updated.member_count.toLocaleString()} สมาชิก` : ''}`,
        className: 'bg-green-500 text-white',
      });
    } else if (result.isExpired) {
      setServers((prev) => prev.map((s) =>
        s.id === server.id ? { ...s, invite_status: 'expired' } : s
      ));
      toast({
        title: '⚠️ ลิงก์เชิญหมดอายุ',
        description: 'ลิงก์เชิญเซิร์ฟเวอร์นี้ใช้งานไม่ได้แล้วใน Discord',
        variant: 'destructive',
      });
    } else {
      toast({ title: 'อัปเดตไม่สำเร็จ', description: result.error, variant: 'destructive' });
    }
  }, [toast]);

  // ── Click tracking ───────────────────────────────────────────────────────────
  const handleClickJoin = useCallback(async (server: DiscordServer) => {
    if (server.invite_status === 'expired') {
      toast({
        title: '⚠️ ลิงก์เชิญหมดอายุแล้ว',
        description: 'เซิร์ฟเวอร์นี้ลิงก์เชิญหมดอายุ ไม่สามารถเข้าร่วมได้ เจ้าของเซิร์ฟเวอร์ต้องอัปเดตลิงก์ใหม่',
        variant: 'destructive',
      });
      return;
    }

    const safeInviteUrl = sanitizeDiscordInviteUrl(server.invite_url);
    if (!safeInviteUrl) {
      toast({
        title: '⚠️ ลิงก์เชิญไม่ถูกต้อง',
        description: 'ลิงก์เชิญของเซิร์ฟเวอร์นี้ไม่ปลอดภัยหรือไม่ใช่ลิงก์ Discord',
        variant: 'destructive',
      });
      return;
    }

    // Open the invite immediately — don't block on tracking
    window.open(safeInviteUrl, '_blank', 'noopener,noreferrer');

    // Discovery Funnel Event (click with source attribution)
    trackDiscoveryEvent({
      event_type: 'click',
      server_id: server.id,
      user_id: user?.discord_id || null,
      source: sortMode,
      metadata: { server_name: server.name, invite_url: server.invite_url },
    });

    // Queue Kuma Bot join notification event (works for both logged-in and guest clicks)
    (async () => {
      try {
        await (supabase.from('kuma_discovery_events' as any).insert({
          event_type: 'server_join_click',
          server_id: server.id,
          guild_id: server.discord_id || null,
          actor_discord_id: user?.discord_id || null,
          payload: {
            server_name: server.name,
            actor_username: user?.discord_username || user?.username || null,
            source: sortMode,
          },
        } as any)) as any;
      } catch (evtErr) {
        console.warn('Failed to queue server_join_click event for Kuma:', evtErr);
      }
    })();

    if (!user) return;

    // Run all tracking + notification in background (fire-and-forget)
    (async () => {
      try {
        const uid = user.discord_id || user.id;
        const today = new Date().toISOString().slice(0, 10);

        // 1. Unique-click dedup per user/server
        await (supabase.from('server_clicks' as any).upsert(
          { server_id: server.id, user_id: uid } as any,
          { onConflict: 'server_id,user_id', ignoreDuplicates: true }
        )) as any;

        // 2. Daily stats: increment today's row via safe increment-only RPC
        await (supabase.rpc('increment_server_click_stat' as any, {
          _server_id: server.id,
        }) as any);

        // 3. Sync total unique click_count on discord_servers
        const { count } = await (supabase
          .from('server_clicks' as any)
          .select('*', { count: 'exact', head: true })
          .eq('server_id', server.id)) as any;
        if (count != null) {
          await (supabase.from('discord_servers' as any).update({ click_count: count } as any).eq('id', server.id)) as any;
          setServers((prev) => prev.map((s) => s.id === server.id ? { ...s, click_count: count } : s));
        }
      } catch (err) {
        console.error('Click tracking failed:', err);
      }
    })();
  }, [user, sortMode, toast]);

  // ── Delete Server Handler (Owner only) ───────────────────────────────────────
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const { error } = await (supabase
        .from('discord_servers' as any)
        .delete()
        .eq('id', deleteTarget.id)) as any;

      if (error) throw error;

      toast({
        title: 'ลบเซิร์ฟเวอร์สำเร็จ',
        description: `เซิร์ฟเวอร์ "${deleteTarget.name}" ถูกลบออกจากระบบแล้ว`,
      });

      // Remove from local states
      setServers((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setOwnerExpiredServers((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setOwnerRejectedServers((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err: any) {
      toast({
        title: 'ลบเซิร์ฟเวอร์ไม่สำเร็จ',
        description: err.message || 'ตรวจสอบสิทธิ์เจ้าของแล้วลองใหม่อีกครั้งนะ',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // ── Helpers & Category Map (O(1) lookup) ───────────────────────────────────
  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => {
      map.set(c.id, `${c.icon} ${c.name}`);
    });
    return map;
  }, [categories]);

  const getCategoryName = useCallback((catId: string | null) => {
    if (!catId) return null;
    return categoryMap.get(catId) || null;
  }, [categoryMap]);

  // Stable callbacks for ServerCard to prevent unnecessary re-renders
  const handleOpenEditLink = useCallback((s: DiscordServer) => {
    setEditLinkServer(s);
    setIsEditLinkOpen(true);
  }, []);

  const handleOpenEditVibe = useCallback((s: DiscordServer) => {
    setEditVibeServer(s);
    setIsEditVibeOpen(true);
  }, []);

  const handleOpenKumaNotify = useCallback((s: DiscordServer) => {
    setKumaNotifyServer(s);
    setIsKumaNotifyOpen(true);
  }, []);

  const handleKumaBotStatusSynced = useCallback((serverId: string, hasBot: boolean) => {
    setServers((prev) =>
      prev.map((s) => (s.id === serverId && Boolean(s.has_akari_bot) !== hasBot ? { ...s, has_akari_bot: hasBot } : s))
    );
  }, []);

  const handleDeleteTarget = useCallback((s: DiscordServer) => {
    setDeleteTarget(s);
  }, []);

  const handleOpenShopShowcase = useCallback((s: DiscordServer) => {
    setShopShowcaseServer(s);
    setIsShopShowcaseOpen(true);
  }, []);

  // ── Community Server Reviews State & Handlers ───────────────────────────
  const [reviewTargetServer, setReviewTargetServer] = useState<DiscordServer | null>(null);
  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);

  // ── Edit Custom Slug State & Handlers (Kuma Premium) ───────────────────
  const [isEditSlugOpen, setIsEditSlugOpen] = useState(false);
  const [editSlugServer, setEditSlugServer] = useState<DiscordServer | null>(null);

  const handleOpenEditSlug = useCallback((s: DiscordServer) => {
    setEditSlugServer(s);
    setIsEditSlugOpen(true);
  }, []);

  const handleSlugSaved = useCallback((serverId: string, newSlug: string | null) => {
    setServers((prev) =>
      prev.map((s) => (s.id === serverId ? { ...s, custom_slug: newSlug } : s))
    );
    if (reviewTargetServer?.id === serverId) {
      setReviewTargetServer((prev) => (prev ? { ...prev, custom_slug: newSlug } : null));
    }
  }, [reviewTargetServer?.id]);

  const lastHandledReviewParamRef = useRef<string | null>(null);

  const handleOpenReviews = useCallback((s: DiscordServer) => {
    const slugOrId = s.custom_slug || s.id;
    lastHandledReviewParamRef.current = slugOrId;
    setReviewTargetServer(s);
    setIsReviewDialogOpen(true);
    // Update URL query with custom_slug if available, otherwise server id
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('review', slugOrId);
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const handleCloseReviews = useCallback((open: boolean) => {
    setIsReviewDialogOpen(open);
    if (!open) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('review');
        return next;
      }, { replace: true });
    }
  }, [setSearchParams]);

  // Check URL query param `?review=:slugOrId` once servers are loaded (without re-opening on close)
  useEffect(() => {
    const reviewParam = searchParams.get('review');
    if (!reviewParam) {
      lastHandledReviewParamRef.current = null;
      return;
    }
    if (servers.length === 0 || lastHandledReviewParamRef.current === reviewParam) return;

    const matched = servers.find((s) => s.id === reviewParam || s.custom_slug === reviewParam);
    if (matched) {
      lastHandledReviewParamRef.current = reviewParam;
      setReviewTargetServer(matched);
      setIsReviewDialogOpen(true);
    }
  }, [searchParams, servers]);

  // Approved servers owned by current user
  const myApprovedServers = useMemo(() => {
    if (!user?.discord_id) return [];
    return servers.filter((s) => s.status === 'approved' && s.owner_id === user.discord_id);
  }, [servers, user?.discord_id]);

  // Auto-open Owner Onboarding Tour when user opens the site after their server is approved
  useEffect(() => {
    if (loading || !isAuthenticated || !user?.discord_id || isReviewDialogOpen) return;
    if (myApprovedServers.length === 0) return;

    const storageKey = `bearcafe_owner_tour_v1_${user.discord_id}`;
    try {
      if (!localStorage.getItem(storageKey)) {
        setIsOwnerTourOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [loading, isAuthenticated, user?.discord_id, myApprovedServers.length, isReviewDialogOpen]);

  const handleCloseOwnerTour = useCallback(
    (markCompleted: boolean) => {
      setIsOwnerTourOpen(false);
      if (markCompleted && user?.discord_id) {
        try {
          localStorage.setItem(`bearcafe_owner_tour_v1_${user.discord_id}`, 'done');
        } catch {
          // ignore storage errors
        }
      }
    },
    [user?.discord_id]
  );

  const handleReviewUpdated = useCallback(
    (serverId: string, newAvgRating: number, newCount: number, myRating: number) => {
      setServers((prev) =>
        prev.map((s) =>
          s.id === serverId
            ? { ...s, avg_rating: newAvgRating, rating_count: newCount, my_rating: myRating }
            : s
        )
      );
      if (reviewTargetServer?.id === serverId) {
        setReviewTargetServer((prev) =>
          prev
            ? { ...prev, avg_rating: newAvgRating, rating_count: newCount, my_rating: myRating }
            : null
        );
      }
    },
    [reviewTargetServer?.id]
  );

  // ── Filter + Sort (Memoized) ────────────────────────────────────────────────
  const featuredServers = useMemo(() => {
    if (carouselConfig.mode === 'manual') {
      return [...servers]
        .filter((s) => s.is_featured && s.invite_status !== 'expired')
        .sort((a, b) => (a.carousel_order ?? 999) - (b.carousel_order ?? 999));
    }

    // Auto Top 7 mode: Active within window_days (default 7 days) and ranked by weekly active score
    const windowDays = carouselConfig.window_days || 7;
    const cutoffTime = Date.now() - windowDays * 24 * 60 * 60 * 1000;
    const limitCount = carouselConfig.limit || 5;

    const scoredServers = servers
      .filter((s) => {
        if (s.invite_status === 'expired') return false;
        if (s.discord_id === BEARCAFE_GUILD_ID) return true;
        if (!s.bumped_at) return false;
        return new Date(s.bumped_at).getTime() >= cutoffTime;
      })
      .map((s) => {
        const computed = calculateWeeklyActiveScore(s);
        return {
          ...s,
          trending_active_score: computed.score,
          trending_badge: computed.badge,
        };
      });

    return scoredServers
      .sort((a, b) => {
        if (carouselConfig.prioritize_partners && a.is_partner !== b.is_partner) {
          return a.is_partner ? -1 : 1;
        }
        const scoreA = a.trending_active_score ?? 0;
        const scoreB = b.trending_active_score ?? 0;
        if (Math.abs(scoreB - scoreA) > 0.01) return scoreB - scoreA;
        return new Date(b.bumped_at ?? 0).getTime() - new Date(a.bumped_at ?? 0).getTime();
      })
      .slice(0, limitCount);
  }, [servers, carouselConfig]);

  const activeCategory = useMemo(() => {
    return selectedCategory !== 'all' ? categories.find((c) => c.id === selectedCategory) : null;
  }, [selectedCategory, categories]);

  const filteredServers = useMemo(() => {
    return servers
      .filter((server) => {
        // ซ่อนเซิร์ฟเวอร์ที่ลิงก์หมดอายุ ไม่ต้องแสดงจนกว่าเจ้าของจะแก้ไขลิงก์
        if (server.invite_status === 'expired') return false;

        const q = searchQuery.toLowerCase().trim();
        const matchSearch =
          !q ||
          server.name.toLowerCase().includes(q) ||
          (server.description ?? '').toLowerCase().includes(q) ||
          (server.discord_id ?? '').toLowerCase().includes(q) ||
          (server.owner_id ?? '').toLowerCase().includes(q);

        const matchCat = selectedCategory === 'all' || server.category_id === selectedCategory;
        const matchMine = !showMyOnly || (user && server.owner_id === user.discord_id);
        const matchSaved = !showSavedOnly || server.is_saved === true;
        const voiceCount =
          Number(server.live_voice_count || 0) ||
          (Array.isArray((server.server_profile as any)?.active_voice_rooms)
            ? (server.server_profile as any).active_voice_rooms.reduce(
                (acc: number, r: any) => acc + (r.count || r.members?.length || 0),
                0
              )
            : 0);
        const matchLiveVoice = sortMode !== 'live_voice' || voiceCount > 0;
        return matchSearch && matchCat && matchMine && matchSaved && matchLiveVoice;
      })
      .sort((a, b) => {
        const aIsBearCafe = a.discord_id === BEARCAFE_GUILD_ID;
        const bIsBearCafe = b.discord_id === BEARCAFE_GUILD_ID;
        if (aIsBearCafe !== bIsBearCafe) return aIsBearCafe ? -1 : 1;

        // 1. In 'recommendation' mode: Partners & Featured float to top to showcase curated servers
        if (sortMode === 'recommendation') {
          if (a.is_partner !== b.is_partner) return a.is_partner ? -1 : 1;
          if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
          const recDiff = (b.recommendation_score || 0) - (a.recommendation_score || 0);
          if (recDiff !== 0) return recDiff;
          return (b.discovery_score || 0) - (a.discovery_score || 0);
        }

        // 2. In 'bumped' mode (default): Strictly sort by bumped_at DESC (fallback to created_at)
        if (sortMode === 'bumped' || (sortMode as any) === 'recent') {
          const timeB = new Date(b.bumped_at || b.created_at || 0).getTime();
          const timeA = new Date(a.bumped_at || a.created_at || 0).getTime();
          return timeB - timeA;
        }

        // 3. In 'new' mode: Strictly sort by created_at DESC (newest servers first)
        if (sortMode === 'new') {
          const timeB = new Date(b.created_at || 0).getTime();
          const timeA = new Date(a.created_at || 0).getTime();
          return timeB - timeA;
        }

        // 4. In 'live_voice' mode: Sort by active live voice participants DESC
        if (sortMode === 'live_voice') {
          const voiceDiff = (b.live_voice_count || 0) - (a.live_voice_count || 0);
          if (voiceDiff !== 0) return voiceDiff;
          return (b.member_count || 0) - (a.member_count || 0);
        }

        // 5. In 'popular' mode: Sort by total member count DESC, then impression count
        if (sortMode === 'popular') {
          const memDiff = (b.member_count || 0) - (a.member_count || 0);
          if (memDiff !== 0) return memDiff;
          return (b.impression_count || 0) - (a.impression_count || 0);
        }

        // Fallback: Bumped timestamp
        const fallbackB = new Date(b.bumped_at || b.created_at || 0).getTime();
        const fallbackA = new Date(a.bumped_at || a.created_at || 0).getTime();
        return fallbackB - fallbackA;
      });
  }, [servers, searchQuery, selectedCategory, showMyOnly, showSavedOnly, sortMode, user]);

  // ── Track Search Intent (Debounced via discovery tracker) ───────────────────
  useEffect(() => {
    if (searchQuery.trim()) {
      trackSearchIntent(searchQuery, selectedCategory, filteredServers.length, userId);
    }
  }, [searchQuery, selectedCategory, userId, filteredServers.length]);

  // ── Render ────────────────────────────────────────────────────────────────────
  const [isLgDesktop, setIsLgDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setIsLgDesktop(mql.matches);
    mql.addEventListener('change', onChange);
    setIsLgDesktop(mql.matches);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  const isChristmas = useChristmasTheme() || useCafeDoodleTheme();

  const visibleServers = useMemo(
    () => filteredServers.slice(0, visibleCount),
    [filteredServers, visibleCount]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of servers) {
      if (s.category_id) {
        counts[s.category_id] = (counts[s.category_id] || 0) + 1;
      }
    }
    return counts;
  }, [servers]);

  const savedServersCount = useMemo(
    () => servers.filter((s) => s.is_saved).length,
    [servers]
  );

  const liveVoiceServers = useMemo(
    () =>
      servers
        .map((s) => {
          const count =
            Number(s.live_voice_count || 0) ||
            (Array.isArray((s.server_profile as any)?.active_voice_rooms)
              ? (s.server_profile as any).active_voice_rooms.reduce(
                  (acc: number, r: any) => acc + (r.count || r.members?.length || 0),
                  0
                )
              : 0);
          return { server: s, count };
        })
        .filter((x) => x.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 4),
    [servers]
  );

  return (
    <div className="flex-1 flex flex-col cafe-paper-bg relative">
      <ChristmasSnowfall />
      <div className="container max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-6 lg:py-7 flex-1">
        {/* Split Hero (Desktop 2-col: Left Storefront Hero, Right ServerSpotlight; Mobile stacked) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-center mb-6 lg:mb-8">
          {/* Left: Cozy Café Storefront Hero */}
          <div className="relative lg:col-span-5 text-center lg:text-left space-y-2.5">
            {/* Subtle decorative sparkles / Christmas snowflakes */}
            {isChristmas ? (
              <>
                <ChristmasDoodle
                  name="xmas-snowflake"
                  className="hidden md:block lg:hidden absolute top-6 left-12 w-5 h-5 opacity-75 rotate-12 pointer-events-none select-none"
                />
                <ChristmasDoodle
                  name="xmas-snowflake"
                  className="hidden md:block absolute top-2 right-4 lg:right-2 w-4 h-4 sm:w-5 sm:h-5 opacity-75 -rotate-12 pointer-events-none select-none"
                />
              </>
            ) : (
              <>
                <DoodleSparkle className="hidden md:block lg:hidden absolute top-6 left-12 w-5 h-5 text-primary/45 rotate-12 pointer-events-none" />
                <DoodleSparkle className="hidden md:block absolute top-2 right-4 lg:right-2 w-4 h-4 text-amber-500/50 -rotate-12 pointer-events-none" />
              </>
            )}

            {/* Storefront Open Sign Pill */}
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="flex justify-center lg:justify-start"
            >
              <span className="relative inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full cafe-kraft-surface text-foreground/85 shadow-2xs">
                {isChristmas && (
                  <ChristmasDoodle
                    name="xmas-snow-cap"
                    className="pointer-events-none select-none absolute -top-2.5 right-3 w-[52px] h-[14px] sm:w-[64px] sm:h-[18px] z-10"
                  />
                )}
                {isChristmas ? (
                  <ChristmasDoodle name="xmas-cocoa-mug" className="w-5 h-5 shrink-0" />
                ) : (
                  <DoodleCoffeeCup className="w-4 h-4 text-primary shrink-0" />
                )}
                <span className="cafe-receipt-label font-semibold">{t('home.hero.openSign')}</span>
              </span>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.88, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="flex justify-center lg:justify-start items-center pt-0.5"
            >
              <img
                src={discordLogo}
                alt={t('home.hero.discordAlt')}
                className="h-8 sm:h-9 md:h-10 w-auto object-contain drop-shadow-sm select-none hover:scale-105 transition-transform duration-300"
                loading="eager"
                decoding="async"
              />
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-2xl sm:text-3xl xl:text-[2.25rem] font-bold text-foreground tracking-tight font-athiti leading-tight"
              style={{ fontFamily: "'Athiti', sans-serif" }}
            >
              {activeCategoryObj ? (
                <>
                  รวมกลุ่มดิสคอร์ด{' '}
                  <span className="relative inline-block text-primary font-bold">
                    {activeCategoryObj.name}
                    <DoodleUnderline className="absolute -bottom-1.5 left-0 text-primary/70 pointer-events-none" />
                  </span>
                </>
              ) : (
                <>
                  {t('home.hero.titlePrefix')}{' '}
                  <span className="relative inline-block text-primary font-bold">
                    {t('home.hero.titleHighlight')}
                    <DoodleUnderline className="absolute -bottom-1.5 left-0 text-primary/70 pointer-events-none" />
                  </span>
                </>
              )}
            </motion.h1>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="text-base sm:text-xl font-bold text-foreground/90 font-athiti pt-0.5 flex items-center justify-center lg:justify-start gap-2 flex-wrap"
              style={{ fontFamily: "'Athiti', sans-serif" }}
            >
              <span>{t('home.hero.counterPrefix')}</span>
              <span className="inline-flex items-center px-3 py-0.5 rounded-xl cafe-note-surface text-primary font-extrabold -rotate-1">
                <AnimatedCounter target={activeServerCount} />
              </span>
              <span>{t('home.hero.counterSuffix')}</span>
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-muted-foreground text-xs sm:text-sm font-normal max-w-xl mx-auto lg:mx-0 leading-relaxed"
            >
              {t('home.hero.subtitle')}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="pt-1.5 flex flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3"
            >
              <Button
                onClick={handleOpenAdd}
                size="default"
                className="rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm px-5 h-11 cursor-pointer"
              >
                <Doodle name="plus-add" className="w-7 h-7 mr-1.5" />
                <span>{t('home.hero.addServerCta')}</span>
              </Button>
              <Button
                type="button"
                size="default"
                variant="outline"
                onClick={() => setIsKumaShowcaseOpen(true)}
                className="rounded-full cafe-sticker-btn bg-[hsl(var(--cafe-paper-card))] hover:bg-[hsl(var(--cafe-kraft))] text-foreground font-medium text-sm px-5 h-11 cursor-pointer gap-1.5"
              >
                <Doodle name="gamepad-bot" className="w-7 h-7 text-primary shrink-0" />
                <span>{t('home.hero.minigameBotCta')}</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full cafe-note-surface text-primary border border-[hsl(var(--cafe-ink-soft))]/70">
                  {kumaPublicStats && kumaPublicStats.guildCount > 0
                    ? `${kumaPublicStats.guildCount.toLocaleString()} เซิร์ฟใช้แล้ว`
                    : '13 เกม'}
                </span>
              </Button>
            </motion.div>
          </div>

          {/* Right: Server Spotlight Carousel (or Bone Skeleton while initial servers load) */}
          <div className="lg:col-span-7 min-w-0 [&>section]:mb-0">
            {loading ? (
              <SpotlightSkeleton />
            ) : (
              <ServerSpotlight
                servers={featuredServers}
                onClickJoin={handleClickJoin}
                carouselConfig={carouselConfig}
                categories={categories}
                onOpenKumaInvite={handleOpenKumaInvite}
                onOpenReviews={handleOpenReviews}
                onOpenDescription={setDescriptionTarget}
                user={user}
              />
            )}
          </div>
        </div>

        {/* Owner Expired Alert Banner */}
        {isAuthenticated && ownerExpiredServers.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 rounded-3xl bg-amber-500/10 dark:bg-amber-950/30 border border-amber-500/30 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0">
                <Doodle name="warning-triangle" className="w-7 h-7" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                  คุณมี {ownerExpiredServers.length} เซิร์ฟเวอร์ที่ลิงก์เชิญหมดอายุและถูกซ่อนอยู่
                </p>
                <p className="text-xs font-normal text-amber-700/80 dark:text-amber-300/70">
                  เซิร์ฟเวอร์เหล่านี้จะถูกพักการแสดงไว้ชั่วคราว จนกว่าคุณจะอัปเดตลิงก์เชิญใหม่นะ
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const el = document.getElementById('owner-expired-section');
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth' });
                } else if (ownerExpiredServers[0]) {
                  setEditLinkServer(ownerExpiredServers[0]);
                  setIsEditLinkOpen(true);
                }
              }}
              className="rounded-full border-amber-500/40 hover:bg-amber-500/15 text-amber-800 dark:text-amber-200 shrink-0 h-8 text-xs font-medium self-end sm:self-center"
            >
              แก้ไขลิงก์ ({ownerExpiredServers.length})
            </Button>
          </motion.div>
        )}

        {/* ── 2-Column Discovery Layout on PC (Left Sticky Café Menu Sidebar + Right Main Feed) ── */}
        <div className="flex flex-col lg:flex-row lg:items-start gap-6">
          {/* Left Sticky Sidebar (Desktop lg+ only) */}
          <aside className="hidden lg:flex flex-col gap-4 w-[264px] shrink-0 sticky top-20">
            {/* Card 1: Vertical Café Category Menu */}
            <div className="relative rounded-2xl bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[3px_3px_0_0_var(--cafe-shadow-ink)] p-4 space-y-3">
              {isChristmas && (
                <ChristmasDoodle
                  name="xmas-candy-cane"
                  className="hidden lg:inline-flex pointer-events-none select-none absolute -bottom-2.5 -right-2 w-[32px] h-[32px] rotate-12 z-10"
                />
              )}
              <div className="flex items-center justify-between pb-2.5 border-b border-dashed border-[hsl(var(--cafe-ink-soft))]">
                <div className="flex items-center gap-1.5">
                  {isChristmas ? (
                    <ChristmasDoodle name="xmas-cocoa-mug" className="w-5 h-5 shrink-0" />
                  ) : (
                    <DoodleCoffeeCup className="w-4 h-4 text-primary shrink-0" />
                  )}
                  <span className="cafe-receipt-label font-semibold text-foreground/85">
                    CAFÉ MENU • หมวดหมู่
                  </span>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground">
                  {activeServerCount}
                </span>
              </div>

              <div className="space-y-1">
                {/* All */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setShowSavedOnly(false);
                  }}
                  className={cn(
                    'w-full flex items-center px-2.5 py-2 rounded-xl text-xs transition-all cursor-pointer',
                    selectedCategory === 'all' && !showSavedOnly
                      ? 'cafe-note-surface font-semibold text-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]/60'
                  )}
                >
                  <Doodle name="globe-all-categories" className="w-5 h-5 mr-2 shrink-0" />
                  <span className="truncate">{t('home.filters.chipAll')}</span>
                  <span className="cafe-dotted-leader" aria-hidden="true" />
                  <span className="font-mono text-[11px] opacity-80 shrink-0">{activeServerCount}</span>
                </button>

                {/* Saved */}
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      toast({
                        title: 'กรุณาเข้าสู่ระบบก่อน',
                        description: 'เข้าสู่ระบบด้วย Discord เพื่อดูเซิร์ฟเวอร์ที่คุณบันทึกไว้',
                        variant: 'destructive',
                      });
                      return;
                    }
                    setShowSavedOnly(!showSavedOnly);
                    if (!showSavedOnly) {
                      setSelectedCategory('all');
                    }
                  }}
                  className={cn(
                    'w-full flex items-center px-2.5 py-2 rounded-xl text-xs transition-all cursor-pointer',
                    showSavedOnly
                      ? 'bg-rose-500/15 border border-rose-500/40 font-semibold text-rose-700 dark:text-rose-300'
                      : 'text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]/60'
                  )}
                >
                  <Doodle name="heart-save" className={cn('w-5 h-5 mr-2 shrink-0 text-rose-500', showSavedOnly && 'fill-current')} />
                  <span className="truncate">{t('home.filters.chipSaved')}</span>
                  <span className="cafe-dotted-leader" aria-hidden="true" />
                  <span className="font-mono text-[11px] opacity-80 shrink-0">{savedServersCount}</span>
                </button>

                {/* DB Categories */}
                {loading && categories.length === 0 ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <SkeletonBlock key={i} className="h-8 w-full rounded-xl" />
                  ))
                ) : (
                  categories.map((cat) => {
                  const isSelected = selectedCategory === cat.id && !showSavedOnly;
                  const count = categoryCounts[cat.id] || 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(isSelected ? 'all' : cat.id);
                        setShowSavedOnly(false);
                      }}
                      className={cn(
                        'w-full flex items-center px-2.5 py-2 rounded-xl text-xs transition-all cursor-pointer',
                        isSelected
                          ? 'cafe-note-surface font-semibold text-foreground'
                          : 'text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]/60'
                      )}
                    >
                      <span className="mr-2 shrink-0">{cat.icon}</span>
                      <span className="truncate">{cat.name}</span>
                      <span className="cafe-dotted-leader" aria-hidden="true" />
                      <span className="font-mono text-[11px] opacity-80 shrink-0">{count}</span>
                    </button>
                  );
                })
                )}
              </div>

              {/* Owner Controls (My Servers + Guide) inside Desktop Sidebar */}
              {user && (
                <div className="pt-3 border-t border-dashed border-[hsl(var(--cafe-ink-soft))] space-y-2">
                  <label
                    id={isLgDesktop ? 'owner-my-switch-wrapper' : undefined}
                    htmlFor="show-my-switch-desktop"
                    className={cn(
                      'w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 border transition-all cursor-pointer select-none',
                      showMyOnly
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-800 dark:text-amber-300 font-semibold'
                        : 'bg-[hsl(var(--cafe-paper))]/85 border-[hsl(var(--cafe-ink-soft))] hover:bg-[hsl(var(--cafe-kraft))] text-muted-foreground'
                    )}
                    title={t('home.filters.myServersTitle')}
                  >
                    <span className="text-xs font-medium">{t('home.filters.myServers')}</span>
                    <Switch
                      id="show-my-switch-desktop"
                      checked={showMyOnly}
                      onCheckedChange={(val) => {
                        setShowMyOnly(val);
                        if (val) setShowSavedOnly(false);
                      }}
                    />
                  </label>

                  {myApprovedServers.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsOwnerTourOpen(true)}
                      className="w-full h-10 rounded-xl cafe-sticker-btn bg-[hsl(var(--cafe-note))] hover:bg-[hsl(var(--cafe-note))]/80 text-foreground gap-1.5 text-xs font-semibold justify-center"
                      title={t('home.filters.ownerGuideTitle')}
                    >
                      {isChristmas ? (
                        <ChristmasDoodle name="xmas-gift-star" className="w-7 h-7 shrink-0" />
                      ) : (
                        <Doodle name="sparkles-magic" className="w-7 h-7 text-primary shrink-0" />
                      )}
                      <span>{t('home.filters.ownerGuide')}</span>
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Card 2: Live Voice Now Widget */}
            <div className="rounded-2xl bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[3px_3px_0_0_var(--cafe-shadow-ink)] p-4 space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-dashed border-[hsl(var(--cafe-ink-soft))]">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="cafe-receipt-label font-semibold text-foreground/85">
                    LIVE VOICE NOW
                  </span>
                </div>
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                  {liveVoiceServers.length}
                </span>
              </div>

              {liveVoiceServers.length === 0 ? (
                <p className="text-xs text-muted-foreground leading-relaxed py-1">
                  ตอนนี้ยังไม่มีห้องเสียงสดที่เปิดอยู่ ลองแวะดูเซิร์ฟเวอร์ทั้งหมดก่อนได้เลย
                  {isChristmas ? (
                    <ChristmasDoodle name="xmas-cocoa-mug" className="inline-block w-5 h-5 ml-1 align-text-bottom" />
                  ) : (
                    <Doodle name="coffee-cup-small" className="inline-block w-[18px] h-[18px] ml-1 align-text-bottom" />
                  )}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {liveVoiceServers.map(({ server: srv, count }) => (
                    <div
                      key={srv.id}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-[hsl(var(--cafe-paper))]/80 border border-[hsl(var(--cafe-ink-soft))]/70 text-left select-none"
                    >
                      <div className="w-8 h-8 rounded-xl overflow-hidden shrink-0 border border-[hsl(var(--cafe-ink-soft))] bg-card">
                        <SafeServerIcon
                          url={srv.icon_url}
                          name={srv.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {srv.name}
                        </p>
                        <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                          <Doodle name="headphones-voice" className="w-[18px] h-[18px] shrink-0" />
                          <span>ตอนนี้มี {count} คนลงห้องอยู่</span>
                        </p>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => setSortMode('live_voice')}
                    className="w-full mt-1 py-1.5 rounded-xl text-[11px] font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                  >
                    <span>เรียงตามกำลังคุยสดทั้งหมด</span>
                    <Doodle name="arrow-right-text" className="w-[18px] h-[18px]" />
                  </button>
                </div>
              )}
            </div>
          </aside>

          {/* Right Main Feed (Search/Sort Bar + Server Grid) */}
          <div className="flex-1 min-w-0">
        {/* Filters & Discovery Hub (Café Menu Sheet Sticky Bar) */}
        <div className="sticky top-14 sm:top-16 z-30 -mx-3 sm:mx-0 px-3 sm:px-4 py-2.5 sm:py-3 mb-5 bg-[hsl(var(--cafe-paper-card))]/95 backdrop-blur-xl border-y sm:border-[1.5px] border-[hsl(var(--cafe-ink-soft))] sm:rounded-2xl sm:shadow-[3px_3px_0_0_var(--cafe-shadow-ink)] flex flex-col gap-2.5 transition-shadow">
          {isChristmas && (
            <ChristmasDoodle
              name="xmas-snow-cap"
              className="hidden sm:inline-flex pointer-events-none select-none absolute -top-3 right-6 w-[64px] h-[18px] z-20"
            />
          )}
          {/* Row 1: Search Input + Sort Dropdown + My Servers Switch */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full">
            {/* Search Input (Flex-1) */}
            <div className="relative flex-1 min-w-0">
              <Doodle name="search-magnifier" className="absolute left-3 top-1/2 -translate-y-1/2 w-7 h-7 text-muted-foreground pointer-events-none z-10" />
              <Input
                placeholder={t('home.filters.searchPlaceholder')}
                className="!pl-12 pr-10 rounded-xl bg-[hsl(var(--cafe-paper))]/85 border-[hsl(var(--cafe-ink-soft))] h-11 text-xs sm:text-sm focus-visible:ring-primary/30 w-full font-normal"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-full transition-colors cursor-pointer"
                  title={t('home.filters.clearSearchTitle')}
                >
                  <Doodle name="close-x" className="w-6 h-6" />
                </button>
              )}
            </div>

            {/* Controls Right (Sort Dropdown + Switch) */}
            <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
              {/* Sort Dropdown */}
              <Select value={sortMode} onValueChange={(val: any) => setSortMode(val)}>
                <SelectTrigger className="h-11 w-auto min-w-[140px] sm:min-w-[165px] rounded-xl bg-[hsl(var(--cafe-paper))]/85 border-[hsl(var(--cafe-ink-soft))] px-3.5 text-xs sm:text-sm font-medium gap-2 shrink-0 focus:ring-primary/20 cursor-pointer">
                  <div className="flex items-center gap-1.5 truncate">
                    <Doodle name="sort-up-down" className="w-6 h-6 text-muted-foreground shrink-0" />
                    <span className="text-muted-foreground hidden lg:inline font-normal">{t('home.filters.sortPrefix')}</span>
                    <span className="font-semibold text-foreground truncate inline-flex items-center gap-1.5">
                      {sortMode === 'bumped' && (
                        <>
                          <Doodle name="rocket-bump" className="w-6 h-6 text-amber-500 shrink-0" />
                          <span>{t('home.filters.sortBumped')}</span>
                        </>
                      )}
                      {sortMode === 'new' && (
                        <>
                          {isChristmas ? (
                            <ChristmasDoodle name="xmas-gift-star" className="w-6 h-6 shrink-0" />
                          ) : (
                            <Doodle name="sparkles-magic" className="w-6 h-6 text-amber-400 shrink-0" />
                          )}
                          <span>{t('home.filters.sortNew')}</span>
                        </>
                      )}
                      {sortMode === 'live_voice' && (
                        <>
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                          <span>{t('home.filters.sortLiveVoice')}</span>
                        </>
                      )}
                      {sortMode === 'popular' && (
                        <>
                          <Doodle name="flame-popular" className="w-6 h-6 text-orange-500 shrink-0" />
                          <span>{t('home.filters.sortPopular')}</span>
                        </>
                      )}
                      {sortMode === 'recommendation' && (
                        <>
                          <Doodle name="star-rating" className="w-6 h-6 text-amber-400 fill-current shrink-0" />
                          <span>{userState === 'ESTABLISHED' || userState === 'EARLY' ? t('home.filters.sortRecPersonal') : t('home.filters.sortRecCurated')}</span>
                        </>
                      )}
                    </span>
                  </div>
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper-card))] shadow-xl p-1 z-50">
                  <SelectItem value="bumped" className="rounded-xl text-xs sm:text-sm font-medium py-2 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <Doodle name="rocket-bump" className="w-6 h-6 text-amber-500" />
                      <span>{t('home.filters.sortBumpedDefault')}</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="new" className="rounded-xl text-xs sm:text-sm font-medium py-2 cursor-pointer">
                    <div className="flex items-center gap-2">
                      {isChristmas ? (
                        <ChristmasDoodle name="xmas-gift-star" className="w-6 h-6" />
                      ) : (
                        <Doodle name="sparkles-magic" className="w-6 h-6 text-amber-400" />
                      )}
                      <span>{t('home.filters.sortNewItem')}</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="live_voice" className="rounded-xl text-xs sm:text-sm font-medium py-2 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                      <span>{t('home.filters.sortLiveVoice')}</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="popular" className="rounded-xl text-xs sm:text-sm font-medium py-2 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <Doodle name="flame-popular" className="w-6 h-6 text-orange-500" />
                      <span>{t('home.filters.sortPopularItem')}</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="recommendation" className="rounded-xl text-xs sm:text-sm font-medium py-2 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <Doodle name="star-rating" className="w-6 h-6 text-amber-400 fill-current" />
                      <span>{userState === 'ESTABLISHED' || userState === 'EARLY' ? t('home.filters.sortRecPersonalItem') : t('home.filters.sortRecCuratedItem')}</span>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>

              {/* My Only switch + Owner Guide (Mobile/Tablet < lg; Desktop lg+ lives in Left Sidebar) */}
              {user && (
                <div className="flex lg:hidden items-center gap-1.5 shrink-0">
                  <label
                    id={!isLgDesktop ? 'owner-my-switch-wrapper' : undefined}
                    htmlFor="show-my-switch"
                    className={cn(
                      "flex items-center gap-2 shrink-0 rounded-xl px-3 h-10 border transition-all cursor-pointer select-none",
                      showMyOnly
                        ? "bg-amber-500/15 border-amber-500/50 text-amber-800 dark:text-amber-300"
                        : "bg-[hsl(var(--cafe-paper))]/85 border-[hsl(var(--cafe-ink-soft))] hover:bg-[hsl(var(--cafe-kraft))] text-muted-foreground"
                    )}
                    title={t('home.filters.myServersTitle')}
                  >
                    <Switch
                      id="show-my-switch"
                      checked={showMyOnly}
                      onCheckedChange={(val) => { setShowMyOnly(val); if (val) setShowSavedOnly(false); }}
                    />
                    <span className="text-xs font-medium whitespace-nowrap">{t('home.filters.myServers')}</span>
                  </label>

                  {myApprovedServers.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsOwnerTourOpen(true)}
                      className="h-11 px-3 rounded-xl cafe-sticker-btn bg-[hsl(var(--cafe-note))] hover:bg-[hsl(var(--cafe-note))]/80 text-foreground shrink-0 gap-1.5 text-xs font-semibold"
                      title={t('home.filters.ownerGuideTitle')}
                    >
                      {isChristmas ? (
                        <ChristmasDoodle name="xmas-gift-star" className="w-6 h-6 shrink-0" />
                      ) : (
                        <Doodle name="sparkles-magic" className="w-6 h-6 text-primary shrink-0" />
                      )}
                      <span>{t('home.filters.ownerGuide')}</span>
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Horizontal Café Menu Category Chips (Mobile/Tablet < lg; Desktop lg+ lives in Left Sidebar) */}
          <div className="relative lg:hidden">
            {canScrollCatLeft && (
              <>
                <div className="pointer-events-none absolute left-0 top-0 bottom-1 w-10 bg-gradient-to-r from-[hsl(var(--cafe-paper-card))] via-[hsl(var(--cafe-paper-card))]/75 to-transparent z-10" />
                <button
                  type="button"
                  onClick={() => scrollCategoriesBy(-220)}
                  aria-label={t('home.filters.scrollCatLeftAria')}
                  className="hidden sm:flex items-center justify-center absolute left-0 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-[hsl(var(--cafe-paper-card))] border border-[hsl(var(--cafe-ink-soft))] shadow-sm text-foreground hover:bg-[hsl(var(--cafe-kraft))] transition-colors cursor-pointer"
                >
                  <Doodle name="chevron-left" className="w-7 h-7" />
                </button>
              </>
            )}

            <div
              ref={categoryScrollRef}
              onScroll={updateCategoryScrollState}
              className="flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar touch-pan-x"
            >
              {/* Chip: All */}
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setShowSavedOnly(false);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all shrink-0 cursor-pointer',
                  selectedCategory === 'all' && !showSavedOnly
                    ? 'cafe-sticker-btn bg-primary text-primary-foreground font-semibold'
                    : 'bg-[hsl(var(--cafe-paper))]/80 border border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]'
                )}
              >
                <Doodle name="globe-all-categories" className="w-[18px] h-[18px] shrink-0" />
                <span>{t('home.filters.chipAll')}</span>
              </button>

              {/* Chip: Saved */}
              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) {
                    toast({
                      title: 'กรุณาเข้าสู่ระบบก่อน',
                      description: 'เข้าสู่ระบบด้วย Discord เพื่อดูเซิร์ฟเวอร์ที่คุณบันทึกไว้',
                      variant: 'destructive',
                    });
                    return;
                  }
                  setShowSavedOnly(!showSavedOnly);
                  if (!showSavedOnly) {
                    setSelectedCategory('all');
                  }
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all shrink-0 cursor-pointer',
                  showSavedOnly
                    ? 'cafe-sticker-btn bg-rose-500 text-white font-semibold'
                    : 'bg-[hsl(var(--cafe-paper))]/80 border border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]'
                )}
              >
                <Doodle name="heart-save" className={cn('w-[18px] h-[18px] shrink-0', showSavedOnly ? 'fill-current text-white' : 'text-rose-500')} />
                <span>{t('home.filters.chipSaved')}</span>
              </button>

              {/* Chips: Categories from DB */}
              {loading && categories.length === 0 ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <SkeletonBlock key={i} className="h-7 w-20 shrink-0 rounded-full" />
                ))
              ) : (
                categories.map((cat) => {
                const isSelected = selectedCategory === cat.id && !showSavedOnly;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(isSelected ? 'all' : cat.id);
                      setShowSavedOnly(false);
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all shrink-0 cursor-pointer',
                      isSelected
                        ? 'cafe-sticker-btn bg-primary text-primary-foreground font-semibold'
                        : 'bg-[hsl(var(--cafe-paper))]/80 border border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:text-foreground hover:bg-[hsl(var(--cafe-kraft))]'
                    )}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.name}</span>
                  </button>
                );
              })
              )}
            </div>

            {canScrollCatRight && (
              <>
                <div className="pointer-events-none absolute right-0 top-0 bottom-1 w-10 bg-gradient-to-l from-[hsl(var(--cafe-paper-card))] via-[hsl(var(--cafe-paper-card))]/75 to-transparent z-10" />
                <button
                  type="button"
                  onClick={() => scrollCategoriesBy(220)}
                  aria-label={t('home.filters.scrollCatRightAria')}
                  className="hidden sm:flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-[hsl(var(--cafe-paper-card))] border border-[hsl(var(--cafe-ink-soft))] shadow-sm text-foreground hover:bg-[hsl(var(--cafe-kraft))] transition-colors cursor-pointer"
                >
                  <Doodle name="chevron-right" className="w-7 h-7" />
                </button>
              </>
            )}
          </div>

          {/* Row 3: Compact Café Menu Result Count & Quick Filter Reset */}
          {!loading && (
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-dashed border-[hsl(var(--cafe-ink-soft))]/80 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                <span className="cafe-receipt-label text-primary/80 font-semibold hidden sm:inline">MENU •</span>
                <span>
                  {filteredServers.length > visibleCount ? (
                    <>
                      กำลังแสดง <strong className="text-foreground font-semibold">{visibleServers.length.toLocaleString()}</strong> จาก{' '}
                      <strong className="text-foreground font-semibold">{filteredServers.length.toLocaleString()}</strong> เซิร์ฟเวอร์
                    </>
                  ) : (
                    <>
                      พบ <strong className="text-foreground font-semibold">{filteredServers.length.toLocaleString()}</strong> เซิร์ฟเวอร์
                      {hasActiveFilters && activeServerCount > 0 && (
                        <span className="text-muted-foreground/75"> (จากทั้งหมด {activeServerCount.toLocaleString()})</span>
                      )}
                    </>
                  )}
                </span>
              </span>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[hsl(var(--cafe-kraft))] hover:bg-muted border border-[hsl(var(--cafe-ink-soft))] text-foreground/85 hover:text-foreground font-medium transition-colors cursor-pointer shrink-0"
                >
                  <Doodle name="close-x" className="w-[18px] h-[18px]" />
                  <span>{t('home.filters.clearFilters')}</span>
                </button>
              )}
            </div>
          )}
        </div>

            {/* Server Grid */}
            {loading ? (
              <ServerCardSkeletonGrid count={6} />
            ) : filteredServers.length === 0 ? (
              showSavedOnly ? (
                <div className="text-center py-12 sm:py-16 px-4 bg-[hsl(var(--cafe-paper-card))] rounded-3xl border-[1.5px] border-dashed border-[hsl(var(--cafe-ink-soft))] space-y-3">
                  {isChristmas ? (
                    <ChristmasDoodle name="xmas-bear-scarf-empty" className="mx-auto w-[80px] h-[80px] sm:w-[96px] sm:h-[96px]" />
                  ) : (
                    <DoodleEmptyCup className="mx-auto text-foreground/80" />
                  )}
                  <div className="space-y-1">
                    <p className="cafe-receipt-label text-primary/80 font-semibold">SAVED LIST • EMPTY</p>
                    <h3 className="text-base sm:text-lg font-bold text-foreground">{t('home.empty.savedTitle')}</h3>
                    <p className="text-muted-foreground text-xs sm:text-sm max-w-sm mx-auto leading-relaxed">
                      {t('home.empty.savedDesc')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => setShowSavedOnly(false)}
                    className="rounded-full px-5 h-9 text-xs sm:text-sm font-semibold cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground"
                  >
                    {t('home.empty.savedCta')}
                  </Button>
                </div>
              ) : sortMode === 'live_voice' ? (
                <div className="text-center py-12 sm:py-16 px-4 bg-[hsl(var(--cafe-paper-card))] rounded-3xl border-[1.5px] border-dashed border-[hsl(var(--cafe-ink-soft))] space-y-3">
                  {isChristmas ? (
                    <ChristmasDoodle name="xmas-cozy-earmuffs-empty" className="mx-auto w-[80px] h-[80px] sm:w-[96px] sm:h-[96px]" />
                  ) : (
                    <DoodleHeadphones className="mx-auto text-foreground/80" />
                  )}
                  <div className="space-y-1">
                    <p className="cafe-receipt-label text-emerald-600 dark:text-emerald-400 font-semibold">LIVE VOICE • QUIET HOUR</p>
                    <h3 className="text-base sm:text-lg font-bold text-foreground">{t('home.empty.liveVoiceTitle')}</h3>
                    <p className="text-muted-foreground text-xs sm:text-sm max-w-sm mx-auto leading-relaxed">
                      {t('home.empty.liveVoiceDesc')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => setSortMode('bumped')}
                    className="rounded-full px-5 h-9 text-xs sm:text-sm font-semibold cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground"
                  >
                    {t('home.empty.liveVoiceCta')}
                  </Button>
                </div>
              ) : (
                <div className="text-center py-12 sm:py-16 px-4 bg-[hsl(var(--cafe-paper-card))] rounded-3xl border-[1.5px] border-dashed border-[hsl(var(--cafe-ink-soft))] space-y-3">
                  {isChristmas ? (
                    <ChristmasDoodle name="xmas-snowglobe-search-empty" className="mx-auto w-[80px] h-[80px] sm:w-[96px] sm:h-[96px]" />
                  ) : (
                    <DoodleMagnifier className="mx-auto text-foreground/80" />
                  )}
                  <div className="space-y-1">
                    <p className="cafe-receipt-label text-primary/80 font-semibold">MENU SEARCH • NO MATCH</p>
                    <h3 className="text-base sm:text-lg font-bold text-foreground">{t('home.empty.searchTitle')}</h3>
                    <p className="text-muted-foreground text-xs sm:text-sm max-w-sm mx-auto leading-relaxed">
                      {t('home.empty.searchDesc')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={resetAllFilters}
                    className="rounded-full px-5 h-9 text-xs sm:text-sm font-semibold cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground"
                  >
                    {t('home.empty.searchCta')}
                  </Button>
                </div>
              )
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-2.5 sm:gap-5 xl:grid-cols-3 items-stretch">
                  {visibleServers.map((server, index) => (
                    <motion.div
                      key={server.id}
                      className="h-full"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        delay: Math.min(index % PAGE_SIZE, 6) * 0.03,
                        duration: 0.25,
                        ease: 'easeOut',
                      }}
                    >
                      <ServerCard
                        server={server}
                        user={user}
                        userId={userId}
                        sortMode={sortMode}
                        getCategoryName={getCategoryName}
                        getTimeSince={getTimeSince}
                        handleClickJoin={handleClickJoin}
                        handleBump={handleBump}
                        bumpingId={bumpingId}
                        handleRated={handleRated}
                        onRefresh={handleRefreshServer}
                        refreshingId={refreshingId}
                        onEditLink={handleOpenEditLink}
                        onEditVibe={handleOpenEditVibe}
                        onDelete={handleDeleteTarget}
                        onToggleSave={handleToggleSave}
                        onOpenShopShowcase={handleOpenShopShowcase}
                        onOpenKumaInvite={handleOpenKumaInvite}
                        onOpenReviews={handleOpenReviews}
                        onOpenDescription={setDescriptionTarget}
                        onEditSlug={handleOpenEditSlug}
                        onOpenKumaNotify={handleOpenKumaNotify}
                        onOpenEventsManage={(srv) => {
                          setEventsManageServer(srv);
                          setIsEventsManageOpen(true);
                        }}
                      />
                    </motion.div>
                  ))}
                </div>

                {visibleCount < filteredServers.length && (
                  <div className="flex flex-col items-center gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                      className="rounded-full px-6 h-11 text-xs sm:text-sm font-semibold cafe-sticker-btn bg-[hsl(var(--cafe-paper-card))] hover:bg-[hsl(var(--cafe-kraft))] text-foreground gap-2 cursor-pointer"
                    >
                      <Doodle name="chevron-down" className="w-7 h-7 text-primary" />
                      <span>
                        {t('home.filters.loadMore', { count: (filteredServers.length - visibleCount).toLocaleString() })}
                      </span>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Owner rejected servers section — visible only to the server owner, placed at bottom to keep top hero clean */}
        {isAuthenticated && ownerRejectedServers.length > 0 && (
          <div id="owner-rejected-section" className="mt-8 sm:mt-12 scroll-mt-24">
            <div className="flex items-center gap-2 mb-4">
              <Doodle name="status-rejected-circle" className="w-7 h-7 text-red-500" aria-hidden="true" />
              <h3 className="text-base sm:text-lg font-semibold text-foreground">
                เซิร์ฟเวอร์ของคุณที่ไม่ผ่านการอนุมัติ <span className="text-xs sm:text-sm font-normal text-muted-foreground">({ownerRejectedServers.length} รายการ - สามารถแก้ไขเพื่อส่งตรวจสอบใหม่ได้)</span>
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {ownerRejectedServers.map((srv) => (
                <div key={srv.id} className="p-4 rounded-2xl bg-card/90 border border-red-500/30 text-xs space-y-3 shadow-xs">
                  <div className="flex items-center justify-between font-semibold text-foreground">
                    <span className="text-sm font-medium">{srv.name}</span>
                    <Badge variant="destructive" className="text-[10px]">ไม่ผ่านการอนุมัติ</Badge>
                  </div>
                  {srv.qc_comment && (
                    <p className="text-muted-foreground whitespace-pre-line bg-red-500/5 dark:bg-red-950/20 p-2.5 rounded-xl border border-red-500/20">
                      <span className="font-semibold text-destructive">เหตุผลจากทีมงาน:</span> {srv.qc_comment}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/40">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-9 text-xs rounded-xl text-destructive border-destructive/30 hover:bg-destructive/10 gap-1.5"
                      onClick={() => setDeleteTarget(srv)}
                    >
                      <Doodle name="trash-bin" className="w-7 h-7" />
                      <span>ลบรายการนี้</span>
                    </Button>
                    <Button
                      size="sm"
                      className="h-9 text-xs rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                      onClick={() => {
                        setAddInitialInvite(srv.invite_url || '');
                        setAddInitialCategory(srv.category_id || '');
                        setIsAddOpen(true);
                      }}
                    >
                      <Doodle name="refresh-sync" className="w-7 h-7" />
                      <span>แก้ไข & ส่งใหม่</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Owner expired servers section — visible only to the server owner (Req 2.3, 4.3, 4.4, 5.1, 5.2, 5.6) */}
        {isAuthenticated && ownerExpiredServers.length > 0 && (
          <div id="owner-expired-section" className="mt-8 sm:mt-12 scroll-mt-24">
            <div className="flex items-center gap-2 mb-4">
              <Doodle name="warning-triangle" className="w-7 h-7 text-orange-500" aria-hidden="true" />
              <h3 className="text-base sm:text-lg font-semibold text-foreground">
                เซิร์ฟเวอร์ของคุณที่ลิงก์หมดอายุ <span className="text-xs sm:text-sm font-normal text-muted-foreground">(ถูกซ่อนอยู่จนกว่าจะแก้ไขลิงก์)</span>
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {ownerExpiredServers.map((server) => (
                <ExpiredServerCard
                  key={server.id}
                  server={server}
                  onEditLink={(s) => {
                    setEditLinkServer(s);
                    setIsEditLinkOpen(true);
                  }}
                  onDelete={(s) => setDeleteTarget(s)}
                />
              ))}
            </div>
          </div>
        )}

      </div>

      {/* SEO Internal Category Links & Helpful FAQ Section */}
      <section
        aria-label="หมวดหมู่ดิสคอร์ดและคำถามที่พบบ่อย"
        className="max-w-7xl mx-auto w-full px-3 sm:px-6 pb-8 sm:pb-12 space-y-6"
      >
        {categories.length > 0 && (
          <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-6 space-y-3">
            <h2 className="text-sm sm:text-base font-bold text-foreground">
              หมวดหมู่รวมกลุ่มดิสคอร์ดไทยยอดนิยม
            </h2>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/"
                className="text-xs sm:text-sm px-3 py-1.5 rounded-full border border-border bg-background hover:border-primary/60 hover:text-primary transition-colors"
              >
                รวม Discord ทั้งหมด
              </Link>
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/servers/category/${encodeURIComponent(cat.id)}`}
                  className="text-xs sm:text-sm px-3 py-1.5 rounded-full border border-border bg-background hover:border-primary/60 hover:text-primary transition-colors"
                >
                  ดิสคอร์ด {cat.name}
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-6 space-y-4">
          <h2 className="text-sm sm:text-base font-bold text-foreground">
            คำถามที่พบบ่อยเกี่ยวกับการหาเพื่อนเข้าดิสคอร์ดบน Bear Café
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {HOME_SEO_FAQ_ITEMS.map((item) => (
              <div key={item.q} className="space-y-1.5">
                <h3 className="text-xs sm:text-sm font-semibold text-foreground">
                  {item.q}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Footer />

      <Suspense fallback={null}>
        {/* Kuma Bot Showcase Modal — Interactive 13-game preview before inviting */}
        {isKumaShowcaseOpen && (
          <KumaBotShowcaseModal
            open={isKumaShowcaseOpen}
            onOpenChange={setIsKumaShowcaseOpen}
            stats={kumaPublicStats}
          />
        )}

        {/* Kuma Bot Invite Dialog */}
        {isKumaInviteOpen && (
          <KumaBotInviteDialog
            open={isKumaInviteOpen}
            onOpenChange={setIsKumaInviteOpen}
            serverName={kumaInviteServer?.name}
            serverIcon={kumaInviteServer?.icon_url}
            discordId={kumaInviteServer?.discord_id}
            hasKumaBot={Boolean(kumaInviteServer?.has_akari_bot)}
          />
        )}

        {/* EditLinkDialog — for owner to update expired invite links (Req 5.3–5.6, 6.1–6.9) */}
        {isEditLinkOpen && (
          <EditLinkDialog
            server={editLinkServer}
            open={isEditLinkOpen}
            onOpenChange={(open) => {
              setIsEditLinkOpen(open);
              if (!open) setEditLinkServer(null);
            }}
            onSuccess={(serverId, updatedData) => {
              // Update the server in public listing and clear from expired section
              setServers((prev) =>
                prev.map((s) =>
                  s.id === serverId
                    ? {
                        ...s,
                        invite_status: 'valid' as const,
                        ...(updatedData || {}),
                  }
                : s
            )
          );
            setOwnerExpiredServers((prev) => prev.filter((s) => s.id !== serverId));
            setEditLinkServer(null);
          }}
          />
        )}

        {/* EditVibeDialog — for owner to configure Server Vibe Profile & Traits */}
        {isEditVibeOpen && (
          <EditVibeDialog
            server={editVibeServer}
            open={isEditVibeOpen}
            onOpenChange={(open) => {
              setIsEditVibeOpen(open);
              if (!open) setEditVibeServer(null);
            }}
            onSuccess={(serverId, updatedData) => {
              setServers((prev) =>
                prev.map((s) =>
                  s.id === serverId
                    ? {
                        ...s,
                        traits: updatedData.traits,
                        server_profile: updatedData.server_profile,
                      }
                    : s
                )
              );
              setEditVibeServer(null);
            }}
          />
        )}

        {/* Kuma Notify Settings Modal — Configure Join & Review notifications on Web */}
        {isKumaNotifyOpen && (
          <KumaNotifySettingsModal
            server={kumaNotifyServer}
            open={isKumaNotifyOpen}
            onOpenChange={(open) => {
              setIsKumaNotifyOpen(open);
              if (!open) setKumaNotifyServer(null);
            }}
            onBotStatusSynced={handleKumaBotStatusSynced}
          />
        )}
      </Suspense>

      {/* Delete Confirmation Dialog (Owner only) */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!isDeleting && !open) setDeleteTarget(null); }}>
        <DialogContent className="max-w-md rounded-3xl mx-2">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              {t('home.deleteDialog.title')}
            </DialogTitle>
            <DialogDescription className="space-y-2 pt-2 text-left">
              <p className="text-sm">
                คุณแน่ใจหรือไม่ว่าต้องการลบเซิร์ฟเวอร์ <span className="font-semibold text-foreground">"{deleteTarget?.name}"</span> ออกจากระบบ?
              </p>
              <p className="text-xs text-muted-foreground">
                {t('home.deleteDialog.warning')}
              </p>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              variant="outline"
              className="rounded-full"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              {t('home.deleteDialog.cancel')}
            </Button>
            <Button
              variant="destructive"
              className="rounded-full gap-1.5"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
            >
              {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              <span>{isDeleting ? t('home.deleteDialog.deleting') : t('home.deleteDialog.confirm')}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Suspense fallback={null}>
        {/* Add Server Dialog (Progressive Disclosure) */}
        {isAddOpen && (
          <AddServerDialog
            open={isAddOpen}
            onOpenChange={setIsAddOpen}
            categories={categories}
            user={user}
            onSuccess={fetchData}
            initialInviteUrl={addInitialInvite}
            initialCategoryId={addInitialCategory}
          />
        )}

        {/* Find Your Vibe Matchmaker Dialog (Phase 3) */}
        {isVibeOpen && (
          <FindYourVibeDialog
            open={isVibeOpen}
            onOpenChange={setIsVibeOpen}
            servers={servers}
            onJoinServer={handleClickJoin}
          />
        )}

        {/* Shop Showcase Dialog (Demo) */}
        {isShopShowcaseOpen && (
          <ShopShowcaseDialog
            open={isShopShowcaseOpen}
            onOpenChange={setIsShopShowcaseOpen}
            server={shopShowcaseServer}
            isOwner={Boolean(user && shopShowcaseServer && shopShowcaseServer.owner_id === user.discord_id) || true}
            onJoinDiscord={handleClickJoin}
          />
        )}

        {/* Edit Custom Slug Dialog (Kuma Premium) */}
        {isEditSlugOpen && (
          <EditSlugDialog
            open={isEditSlugOpen}
            onOpenChange={setIsEditSlugOpen}
            server={editSlugServer}
            onSaved={handleSlugSaved}
          />
        )}

        {/* Community Server Reviews Dialog */}
        {isReviewDialogOpen && (
          <ServerReviewsDialog
            open={isReviewDialogOpen}
            onOpenChange={handleCloseReviews}
            server={reviewTargetServer}
            user={user}
            categoryName={reviewTargetServer ? getCategoryName(reviewTargetServer.category_id) || undefined : undefined}
            onReviewUpdated={handleReviewUpdated}
          />
        )}

        {/* Owner Onboarding & Product Tour */}
        {isOwnerTourOpen && (
          <OwnerOnboardingTour
            open={isOwnerTourOpen}
            onClose={handleCloseOwnerTour}
            approvedServers={myApprovedServers}
            onEnableMyOnly={() => {
              setShowMyOnly(true);
              setShowSavedOnly(false);
            }}
          />
        )}
      </Suspense>

      {/* Full Server Description Dialog (Cozy Café Note Card) */}
      <Dialog open={!!descriptionTarget} onOpenChange={(open) => !open && setDescriptionTarget(null)}>
        <DialogContent className="max-w-lg rounded-3xl bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[5px_5px_0_0_var(--cafe-shadow-ink)]">
          <DialogHeader>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full cafe-kraft-surface text-foreground/80 w-fit mb-1">
              <DoodleCoffeeCup className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="cafe-receipt-label font-semibold">NOTE FROM • SERVER MENU</span>
            </div>
            <div className="flex items-center gap-3 min-w-0">
              {descriptionTarget?.icon_url ? (
                <img
                  src={descriptionTarget.icon_url}
                  alt={descriptionTarget.name}
                  className="w-11 h-11 rounded-2xl object-cover border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 font-bold shrink-0">
                  {descriptionTarget?.name?.slice(0, 2).toUpperCase() || 'DC'}
                </div>
              )}
              <div className="min-w-0">
                <DialogTitle className="text-base sm:text-lg font-bold truncate">
                  {descriptionTarget?.name}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  {t('home.descriptionDialog.subtitle')}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="max-h-[55vh] overflow-y-auto rounded-2xl cafe-note-surface p-4 text-xs sm:text-sm text-foreground/95 leading-relaxed whitespace-pre-wrap break-words">
            {descriptionTarget?.description || t('home.descriptionDialog.empty')}
          </div>

          <DialogFooter className="pt-1">
            {descriptionTarget && (
              <Button
                type="button"
                onClick={() => {
                  const target = descriptionTarget;
                  setDescriptionTarget(null);
                  handleClickJoin(target);
                }}
                className="w-full sm:w-auto rounded-xl h-9 text-xs cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-5"
              >
                {t('home.descriptionDialog.join')}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Floating Back-to-Top Button */}
      <AnimatePresence>
        {showBackToTop && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.85, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label={t('home.filters.backToTop')}
            title={t('home.filters.backToTop')}
            className="fixed bottom-5 right-5 z-40 w-11 h-11 rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground flex items-center justify-center cursor-pointer"
          >
            <Doodle name="arrow-up-bump" className="w-7 h-7" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
