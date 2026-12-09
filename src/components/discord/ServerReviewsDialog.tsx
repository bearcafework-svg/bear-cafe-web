import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { getTimeSince } from '@/lib/discord-server-helpers';
import { cn } from '@/lib/utils';
import { t } from '@/content';
import { DoodleCoffeeCup } from '@/components/discord/CafeDoodles';
import { useNavigate } from 'react-router-dom';
import {
  Star,
  MessageSquareQuote,
  Trash2,
  Edit3,
  ShieldCheck,
  Sparkles,
  Users,
  LogIn,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Share2,
  Check,
} from 'lucide-react';

export interface ServerReviewItem {
  id: string;
  server_id: string;
  user_id: string; // discord_id
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
  user_profile?: {
    username: string;
    discord_username: string | null;
    avatar_url: string | null;
  } | null;
}

// Colorful bear avatar color themes for users without avatars
const BEAR_AVATAR_THEMES = [
  { bg: 'bg-amber-500/15', border: 'border-amber-500/30', text: 'text-amber-400' },
  { bg: 'bg-rose-500/15', border: 'border-rose-500/30', text: 'text-rose-400' },
  { bg: 'bg-sky-500/15', border: 'border-sky-500/30', text: 'text-sky-400' },
  { bg: 'bg-emerald-500/15', border: 'border-emerald-500/30', text: 'text-emerald-400' },
  { bg: 'bg-purple-500/15', border: 'border-purple-500/30', text: 'text-purple-400' },
  { bg: 'bg-orange-500/15', border: 'border-orange-500/30', text: 'text-orange-400' },
  { bg: 'bg-teal-500/15', border: 'border-teal-500/30', text: 'text-teal-400' },
  { bg: 'bg-pink-500/15', border: 'border-pink-500/30', text: 'text-pink-400' },
];

function getBearTheme(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % BEAR_AVATAR_THEMES.length;
  return BEAR_AVATAR_THEMES[index];
}

function ReviewUserAvatar({
  avatarUrl,
  userId,
  displayName,
}: {
  avatarUrl?: string | null;
  userId: string;
  displayName: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const theme = getBearTheme(userId || displayName);

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={displayName}
        onError={() => setImgFailed(true)}
        className="w-8 h-8 rounded-full object-cover shrink-0 border border-border/40 shadow-xs"
      />
    );
  }

  return (
    <div
      className={cn(
        "w-8 h-8 rounded-full flex items-center justify-center shrink-0 border shadow-xs transition-transform select-none",
        theme.bg,
        theme.border
      )}
      title={displayName}
    >
      <span className="text-sm leading-none drop-shadow-xs">🐻</span>
    </div>
  );
}

interface ServerReviewsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  server: {
    id: string;
    name: string;
    icon_url?: string | null;
    owner_id?: string | null;
    category_id?: string | null;
    member_count?: number | null;
    avg_rating?: number;
    rating_count?: number;
    custom_slug?: string | null;
  } | null;
  user: any;
  categoryName?: string;
  onReviewUpdated?: (
    serverId: string,
    newAvgRating: number,
    newCount: number,
    myRating: number
  ) => void;
}

const STAR_LABELS: Record<number, string> = {
  1: 'ควรปรับปรุง 🌧️',
  2: 'พอใช้ได้ ☁️',
  3: 'ปานกลาง บรรยากาศดี ⛅',
  4: 'ประทับใจ น่าอยู่มาก 🌤️',
  5: 'ยอดเยี่ยม ชุมชนคุณภาพสุดๆ! 🌟',
};

let serverRatingsSupportsComment: boolean | null = null;

export function ServerReviewsDialog({
  open,
  onOpenChange,
  server,
  user,
  categoryName,
  onReviewUpdated,
}: ServerReviewsDialogProps) {
  const { toast } = useToast();
  const navigate = useNavigate();

  const [reviews, setReviews] = useState<ServerReviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedStar, setSelectedStar] = useState<number>(0);
  const [hoverStar, setHoverStar] = useState<number>(0);
  const [commentText, setCommentText] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isEditingFormOpen, setIsEditingFormOpen] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  const handleCopyShareLink = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const targetSlugOrId = server?.custom_slug || server?.id;
    if (!targetSlugOrId) return;

    const shareUrl = `${window.location.origin}/?review=${targetSlugOrId}`;
    const btn = e.currentTarget;

    let copied = false;

    // 1. Try modern navigator.clipboard.writeText directly
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch (err) {
        console.warn('navigator.clipboard.writeText failed:', err);
      }
    }

    // 2. Fallback: create textarea inside dialog container (or current button parent) so Radix focus trap doesn't block selection
    if (!copied && typeof document !== 'undefined') {
      try {
        const textArea = document.createElement('textarea');
        textArea.value = shareUrl;
        textArea.setAttribute('readonly', '');
        textArea.style.contain = 'strict';
        textArea.style.position = 'absolute';
        textArea.style.left = '0';
        textArea.style.top = '0';
        textArea.style.width = '1px';
        textArea.style.height = '1px';
        textArea.style.padding = '0';
        textArea.style.border = 'none';
        textArea.style.outline = 'none';
        textArea.style.boxShadow = 'none';
        textArea.style.background = 'transparent';
        textArea.style.opacity = '0.01';

        // Append inside current active dialog / button to bypass Radix focus trap
        btn.appendChild(textArea);
        textArea.focus({ preventScroll: true });
        textArea.select();
        textArea.setSelectionRange(0, shareUrl.length);

        copied = document.execCommand('copy');
        btn.removeChild(textArea);
      } catch (fallbackErr) {
        console.error('execCommand fallback failed:', fallbackErr);
      }
    }

    if (copied) {
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2200);
      toast({
        title: 'คัดลอกลิงก์รีวิวแล้ว 📋',
        description: `นำลิงก์ไปแชร์ให้เพื่อนๆ เข้ามาอ่านและร่วมรีวิว ${server.name} ได้เลย`,
      });
    } else {
      // If OS or browser totally forbids programmatic clipboard writing, prompt the user
      try {
        window.prompt('คัดลอกลิงก์รีวิว:', shareUrl);
      } catch (_) {
        toast({
          title: 'ไม่สามารถคัดลอกอัตโนมัติได้',
          description: `ลิงก์รีวิว: ${shareUrl}`,
          variant: 'destructive',
        });
      }
    }
  };

  const userId = user?.discord_id || null;
  const isOwner = Boolean(userId && server?.owner_id && userId === server.owner_id);

  // Fetch reviews for this server (uses public-safe RPC so guests also see reviewer names & avatars)
  const fetchReviews = useCallback(async () => {
    if (!server?.id) return;
    setLoading(true);
    try {
      let formatted: ServerReviewItem[] | null = null;

      // 1. Primary path: single SECURITY DEFINER RPC (works for both anon & authenticated)
      const { data: rpcRows, error: rpcErr } = await (supabase.rpc(
        'get_server_reviews' as any,
        { _server_id: server.id }
      ) as any);

      if (!rpcErr && Array.isArray(rpcRows)) {
        serverRatingsSupportsComment = true;
        formatted = rpcRows.map((r: any) => ({
          id: r.id,
          server_id: r.server_id,
          user_id: r.user_id,
          rating: r.rating,
          comment: r.comment || null,
          created_at: r.created_at,
          updated_at: r.updated_at,
          user_profile:
            r.username || r.discord_username || r.avatar_url
              ? {
                  username: r.username || null,
                  discord_username: r.discord_username || null,
                  avatar_url: r.avatar_url || null,
                }
              : null,
        }));
      }

      // 2. Fallback path: direct table queries if RPC is not deployed yet
      if (!formatted) {
        let ratingRows: any[] = [];
        if (serverRatingsSupportsComment !== false) {
          const { data, error: ratingErr } = await (supabase
            .from('server_ratings' as any)
            .select('id, server_id, user_id, rating, comment, created_at, updated_at')
            .eq('server_id', server.id)
            .order('updated_at', { ascending: false })) as any;

          if (ratingErr) {
            serverRatingsSupportsComment = false;
            const { data: fallbackData, error: fallbackErr } = await (supabase
              .from('server_ratings' as any)
              .select('id, server_id, user_id, rating, created_at, updated_at')
              .eq('server_id', server.id)
              .order('updated_at', { ascending: false })) as any;

            if (fallbackErr) throw fallbackErr;
            ratingRows = fallbackData || [];
          } else {
            serverRatingsSupportsComment = true;
            ratingRows = data || [];
          }
        } else {
          const { data: fallbackData, error: fallbackErr } = await (supabase
            .from('server_ratings' as any)
            .select('id, server_id, user_id, rating, created_at, updated_at')
            .eq('server_id', server.id)
            .order('updated_at', { ascending: false })) as any;

          if (fallbackErr) throw fallbackErr;
          ratingRows = fallbackData || [];
        }

        const rawReviews: any[] = ratingRows;
        const userIds = Array.from(new Set(rawReviews.map((r) => r.user_id).filter(Boolean)));
        const profileMap = new Map<string, any>();

        if (userIds.length > 0) {
          try {
            const { data: profilesData } = await (supabase
              .from('profiles' as any)
              .select('discord_id, username, discord_username, avatar_url')
              .in('discord_id', userIds)) as any;

            (profilesData || []).forEach((p: any) => {
              profileMap.set(p.discord_id, p);
            });
          } catch (pErr) {
            console.warn('Could not fetch profiles for raters:', pErr);
          }
        }

        formatted = rawReviews.map((r) => ({
          id: r.id,
          server_id: r.server_id,
          user_id: r.user_id,
          rating: r.rating,
          comment: r.comment || null,
          created_at: r.created_at,
          updated_at: r.updated_at,
          user_profile: profileMap.get(r.user_id) || null,
        }));
      }

      setReviews(formatted);

      // Check if user has an existing review
      if (userId) {
        const mine = formatted.find((r) => r.user_id === userId);
        if (mine) {
          setSelectedStar(mine.rating);
          setCommentText(mine.comment || '');
        } else {
          setSelectedStar(0);
          setCommentText('');
        }
      }
    } catch (err: any) {
      console.error('Error fetching server reviews:', err);
      toast({
        title: 'โหลดรีวิวไม่สำเร็จ',
        description: err.message || 'เกิดข้อผิดพลาดในการโหลดข้อมูลรีวิว',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [server?.id, userId, toast]);

  useEffect(() => {
    if (open && server?.id) {
      fetchReviews();
      setIsEditingFormOpen(false);
    }
  }, [open, server?.id, fetchReviews]);

  // Derived user review
  const myReview = useMemo(() => {
    if (!userId) return null;
    return reviews.find((r) => r.user_id === userId) || null;
  }, [reviews, userId]);

  // Star breakdown calculation
  const stats = useMemo(() => {
    const total = reviews.length;
    if (total === 0) {
      return {
        avg: 0,
        total: 0,
        counts: [0, 0, 0, 0, 0],
        percentages: [0, 0, 0, 0, 0],
      };
    }
    const counts = [0, 0, 0, 0, 0]; // 1 star index 0, ..., 5 stars index 4
    let sum = 0;
    reviews.forEach((r) => {
      sum += r.rating;
      if (r.rating >= 1 && r.rating <= 5) {
        counts[r.rating - 1] += 1;
      }
    });

    return {
      avg: sum / total,
      total,
      counts,
      percentages: counts.map((c) => Math.round((c / total) * 100)),
    };
  }, [reviews]);

  // Submit / Update review
  const handleSubmitReview = async () => {
    if (!userId) {
      toast({ title: 'เข้าสู่ระบบก่อนนะ', description: 'ล็อกอินด้วย Discord เพื่อส่งรีวิว', variant: 'destructive' });
      return;
    }
    if (isOwner) {
      toast({ title: 'ไม่สามารถรีวิวได้', description: 'เจ้าของเซิร์ฟเวอร์ไม่สามารถรีวิวเซิร์ฟเวอร์ตัวเองได้นะ', variant: 'destructive' });
      return;
    }
    if (selectedStar < 1 || selectedStar > 5) {
      toast({ title: 'กรุณาเลือกดาว', description: 'เลือกคะแนน 1-5 ดาวก่อนส่งรีวิวนะ', variant: 'destructive' });
      return;
    }

    const trimmedComment = commentText.trim();
    if (trimmedComment.length > 500) {
      toast({ title: 'ข้อความยาวเกินไป', description: 'เขียนรีวิวได้ไม่เกิน 500 ตัวอักษรนะ', variant: 'destructive' });
      return;
    }

    // Save review
    setSubmitting(true);
    try {
      const payload: any = {
        server_id: server!.id,
        user_id: userId,
        rating: selectedStar,
        updated_at: new Date().toISOString(),
      };
      if (trimmedComment) {
        payload.comment = trimmedComment;
      }

      // Try upserting with comment first
      let { error: upsertErr } = await (supabase
        .from('server_ratings' as any)
        .upsert(payload, { onConflict: 'server_id,user_id' })) as any;

      // If failed because UNIQUE (server_id, user_id) constraint is missing in DB (42P10),
      // fall back to explicit update (if user already reviewed) or insert
      if (
        upsertErr &&
        (upsertErr.code === '42P10' || upsertErr.message?.includes('ON CONFLICT'))
      ) {
        const { data: existingRow } = await (supabase
          .from('server_ratings' as any)
          .select('id')
          .eq('server_id', server!.id)
          .eq('user_id', userId)
          .maybeSingle()) as any;

        if (existingRow?.id) {
          const updateFields: any = {
            rating: selectedStar,
            updated_at: payload.updated_at,
            comment: trimmedComment || null,
          };
          const { error: updErr } = await (supabase
            .from('server_ratings' as any)
            .update(updateFields)
            .eq('id', existingRow.id)) as any;
          upsertErr = updErr;
        } else {
          const { error: insErr } = await (supabase
            .from('server_ratings' as any)
            .insert(payload)) as any;
          upsertErr = insErr;
        }
      }

      // If failed because comment column is missing in DB schema, retry without comment column
      if (upsertErr && (upsertErr.message?.includes('comment') || upsertErr.code === '42703')) {
        console.warn('Upsert failed with comment column, falling back without comment:', upsertErr.message);
        delete payload.comment;
        const { error: retryErr } = await (supabase
          .from('server_ratings' as any)
          .upsert(payload, { onConflict: 'server_id,user_id' })) as any;
        upsertErr = retryErr;
      }

      if (upsertErr) throw upsertErr;

      // Notify server owner via web_notifications (non-blocking)
      if (server?.owner_id && server.owner_id !== user?.discord_id) {
        try {
          const { data: ownerProfile } = await supabase
            .from('profiles')
            .select('id')
            .eq('discord_id', server.owner_id)
            .maybeSingle();

          if (ownerProfile?.id) {
            const reviewerName =
              user?.username || user?.discord_username || 'สมาชิกในคอมมูนิตี้';
            const snippet = trimmedComment
              ? `\n"${trimmedComment.length > 100 ? `${trimmedComment.slice(0, 97)}...` : trimmedComment}"`
              : '';
            await supabase.from('web_notifications').insert({
              user_id: ownerProfile.id,
              title: myReview
                ? `มีผู้แก้ไขรีวิวสำหรับ "${server.name}" ⭐`
                : `มีรีวิวใหม่สำหรับ "${server.name}" ⭐`,
              message: `${reviewerName} ให้คะแนน ${selectedStar}/5 ดาว${snippet}`,
              type: 'info',
            });
          }
        } catch (notifErr) {
          console.warn('Failed to send review notification:', notifErr);
        }
      }

      // Queue Kuma Bot review channel notification event (non-blocking)
      try {
        await (supabase.from('kuma_discovery_events' as any).insert({
          event_type: 'server_review',
          server_id: server!.id,
          guild_id: server?.discord_id || null,
          actor_discord_id: userId,
          target_discord_id: server?.owner_id || null,
          payload: {
            server_name: server!.name,
            rating: selectedStar,
            comment: trimmedComment || null,
            is_edit: Boolean(myReview),
            actor_username: user?.discord_username || user?.username || null,
            actor_avatar_url: user?.avatar_url || null,
            custom_slug: server?.custom_slug || null,
          },
        } as any)) as any;
      } catch (evtErr) {
        console.warn('Failed to queue server_review event for Kuma:', evtErr);
      }

      toast({
        title: myReview ? 'แก้ไขรีวิวเรียบร้อย ✨' : 'ส่งรีวิวสำเร็จ! 🎉',
        description: 'ขอบคุณที่ร่วมแบ่งปันคะแนนและบรรยากาศคอมมูนิตี้นะ',
      });

      setIsEditingFormOpen(false);
      await fetchReviews();

      // Trigger optimistic update for parent
      if (server) {
        const wasRated = !!myReview;
        const newCount = wasRated ? stats.total : stats.total + 1;
        const oldSum = stats.avg * stats.total;
        const newSum = wasRated
          ? oldSum - myReview.rating + selectedStar
          : oldSum + selectedStar;
        const newAvg = newCount > 0 ? newSum / newCount : 0;
        onReviewUpdated?.(server.id, newAvg, newCount, selectedStar);
      }
    } catch (err: any) {
      console.error('Error submitting review:', err);
      toast({
        title: 'บันทึกรีวิวไม่สำเร็จ',
        description: err.message || 'เกิดปัญหานิดหน่อย ลองใหม่อีกครั้งนะ',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Delete review
  const handleDeleteReview = async () => {
    if (!userId || !server) return;
    setDeleting(true);
    try {
      const { error } = await (supabase
        .from('server_ratings' as any)
        .delete()
        .eq('server_id', server.id)
        .eq('user_id', userId)) as any;

      if (error) throw error;

      toast({
        title: 'ลบรีวิวเรียบร้อยแล้ว',
        description: 'นำคะแนนและรีวิวของคุณออกจากเซิร์ฟเวอร์นี้แล้วนะ',
      });

      setSelectedStar(0);
      setCommentText('');
      setIsEditingFormOpen(false);
      await fetchReviews();

      // Update parent state
      if (myReview) {
        const newCount = Math.max(0, stats.total - 1);
        const oldSum = stats.avg * stats.total;
        const newSum = oldSum - myReview.rating;
        const newAvg = newCount > 0 ? newSum / newCount : 0;
        onReviewUpdated?.(server.id, newAvg, newCount, 0);
      }
    } catch (err: any) {
      console.error('Error deleting review:', err);
      toast({
        title: 'ลบรีวิวไม่สำเร็จ',
        description: err.message || 'เกิดปัญหานิดหน่อย ลองใหม่อีกครั้งนะ',
        variant: 'destructive',
      });
    } finally {
      setDeleting(false);
    }
  };

  const activeStar = hoverStar || selectedStar;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl w-[95vw] sm:w-full rounded-3xl p-0 overflow-hidden bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] text-foreground shadow-[5px_5px_0_0_var(--cafe-shadow-ink)] flex flex-col max-h-[90vh]">
        {/* ── Dialog Header (Café Receipt Top) ── */}
        <div className="p-4 sm:p-5 border-b border-dashed border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))]/80">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full cafe-kraft-surface text-foreground/80 mb-2">
            <DoodleCoffeeCup className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="cafe-receipt-label font-semibold">CAFÉ RECEIPT • COMMUNITY REVIEWS</span>
          </div>
          <DialogHeader className="text-left space-y-1">
            <div className="flex items-center gap-3">
              {server?.icon_url ? (
                <img
                  src={server.icon_url}
                  alt={server?.name}
                  className="w-12 h-12 rounded-2xl object-cover border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-xs shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 font-bold text-lg shrink-0">
                  {server?.name?.charAt(0) || '🐻'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-base sm:text-lg font-bold text-foreground truncate flex items-center gap-1.5">
                  <span>{server?.name}</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                  {categoryName && (
                    <span className="px-2 py-0.5 rounded-full cafe-kraft-surface text-foreground/80 text-[11px] font-medium">
                      {categoryName}
                    </span>
                  )}
                  {server?.member_count != null && (
                    <span className="flex items-center gap-1 text-[11px]">
                      <Users className="w-3 h-3" />
                      <span>{t('reviews.membersCount', { count: server.member_count.toLocaleString() })}</span>
                    </span>
                  )}
                </DialogDescription>
              </div>

              {/* Share Review Button */}
              {server && (
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className={cn(
                    "relative z-10 mr-7 sm:mr-9 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 cursor-pointer select-none cafe-sticker-btn",
                    copiedShareLink
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-[hsl(var(--cafe-paper-card))] hover:bg-[hsl(var(--cafe-kraft))] text-foreground"
                  )}
                  title={t('reviews.shareTitle')}
                >
                  {copiedShareLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{t('reviews.shareCopied')}</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5 text-primary" />
                      <span>{t('reviews.shareButton')}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </DialogHeader>
        </div>

        {/* ── Scrollable Body ── */}
        <div
          className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 touch-pan-y overscroll-contain"
          onTouchMove={(e) => e.stopPropagation()}
        >
          {/* ── 1. Overview & Rating Breakdown (Café Receipt Summary) ── */}
          <div className="bg-[hsl(var(--cafe-paper))] border-[1.5px] border-dashed border-[hsl(var(--cafe-ink-soft))] rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
            {/* Left: Big Score */}
            <div className="text-center sm:text-left shrink-0">
              <div className="text-3xl sm:text-4xl font-extrabold text-amber-500 dark:text-amber-400 font-display flex items-center justify-center sm:justify-start gap-1">
                <span>{stats.avg > 0 ? stats.avg.toFixed(1) : '-'}</span>
                <span className="text-base font-normal text-muted-foreground/70">/ 5.0</span>
              </div>
              <div className="flex items-center justify-center sm:justify-start gap-0.5 my-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={cn(
                      'w-4 h-4',
                      star <= Math.round(stats.avg)
                        ? 'fill-amber-400 text-amber-400'
                        : 'fill-muted/30 text-muted-foreground/30'
                    )}
                  />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {t('reviews.totalReviewsText', { count: stats.total })}
              </p>
            </div>

            {/* Right: Star breakdown bars */}
            <div className="flex-1 w-full space-y-1.5">
              {[5, 4, 3, 2, 1].map((starNum) => {
                const count = stats.counts[starNum - 1];
                const pct = stats.percentages[starNum - 1];
                return (
                  <div key={starNum} className="flex items-center gap-2 text-xs">
                    <span className="w-4 text-right text-muted-foreground font-mono font-medium">
                      {starNum}
                    </span>
                    <Star className="w-3 h-3 fill-amber-400/90 text-amber-400/90 shrink-0" />
                    <div className="flex-1 h-2 bg-[hsl(var(--cafe-kraft))] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-400 rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-muted-foreground text-[11px] font-mono">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── 2. My Review Form / Actions ── */}
          <div className="space-y-3">
            {!userId ? (
              /* Guest Notice */
              <div className="rounded-2xl cafe-note-surface p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-foreground flex items-center justify-center sm:justify-start gap-1.5">
                    <LogIn className="w-4 h-4 text-primary" />
                    <span>{t('reviews.guestTitle')}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('reviews.guestDesc')}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => navigate('/login')}
                  className="rounded-full cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs px-4"
                >
                  {t('reviews.guestCta')}
                </Button>
              </div>
            ) : isOwner ? (
              /* Owner Notice */
              <div className="rounded-2xl cafe-kraft-surface p-3.5 flex items-center gap-2.5 text-xs text-muted-foreground">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                <span>
                  {t('reviews.ownerNoticePrefix')}<strong className="text-foreground">{t('reviews.ownerNoticeBold')}</strong>{t('reviews.ownerNoticeSuffix')}
                </span>
              </div>
            ) : myReview && !isEditingFormOpen ? (
              /* Existing Review Card with Edit/Delete Buttons (Post-it Note Style) */
              <div className="rounded-2xl cafe-note-surface p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      {t('reviews.myReviewTitle')}
                    </span>
                    <span className="text-xs text-muted-foreground">• {getTimeSince(myReview.updated_at)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsEditingFormOpen(true)}
                      className="h-7 px-2 text-xs rounded-lg hover:bg-primary/10 text-primary"
                    >
                      <Edit3 className="w-3 h-3 mr-1" />
                      {t('reviews.editBtn')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleDeleteReview}
                      disabled={deleting}
                      className="h-7 px-2 text-xs rounded-lg hover:bg-destructive/10 text-destructive"
                    >
                      {deleting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3 mr-1" />
                      )}
                      {t('reviews.deleteBtn')}
                    </Button>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={cn(
                        'w-4 h-4',
                        star <= myReview.rating
                          ? 'fill-amber-400 text-amber-400'
                          : 'fill-muted/30 text-muted-foreground/30'
                      )}
                    />
                  ))}
                  <span className="text-xs font-medium ml-1.5 text-amber-700 dark:text-amber-300">
                    {STAR_LABELS[myReview.rating]}
                  </span>
                </div>

                {myReview.comment && (
                  <p className="text-xs leading-relaxed text-foreground/95 whitespace-pre-wrap break-words bg-[hsl(var(--cafe-paper-card))]/85 p-2.5 rounded-xl border border-[hsl(var(--cafe-ink-soft))]/70">
                    {myReview.comment}
                  </p>
                )}
              </div>
            ) : (
              /* Review Form (New or Editing) */
              <div className="bg-[hsl(var(--cafe-paper))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] rounded-2xl p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs sm:text-sm font-semibold text-foreground flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-primary" />
                    <span>{myReview ? t('reviews.formEditTitle') : t('reviews.formNewTitle')}</span>
                  </h4>
                  {isEditingFormOpen && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsEditingFormOpen(false)}
                      className="text-xs h-6 px-2 text-muted-foreground"
                    >
                      {t('reviews.cancel')}
                    </Button>
                  )}
                </div>

                {/* Star Picker */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setSelectedStar(star)}
                        onMouseEnter={() => setHoverStar(star)}
                        onMouseLeave={() => setHoverStar(0)}
                        className="p-1 focus:outline-none transition-transform active:scale-125 hover:scale-110"
                        aria-label={`ให้ ${star} ดาว`}
                      >
                        <Star
                          className={cn(
                            'w-6 h-6 transition-colors',
                            star <= activeStar
                              ? 'fill-amber-400 text-amber-400 drop-shadow-[0_1px_4px_rgba(251,191,36,0.4)]'
                              : 'fill-transparent text-muted-foreground/40 hover:text-amber-400/60'
                          )}
                        />
                      </button>
                    ))}
                    {activeStar > 0 && (
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-300 ml-2 animate-fade-in">
                        {STAR_LABELS[activeStar]}
                      </span>
                    )}
                  </div>
                </div>

                {/* Comment Textarea */}
                <div className="space-y-1">
                  <Textarea
                    placeholder={t('reviews.commentPlaceholder')}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    maxLength={500}
                    rows={3}
                    className="rounded-xl resize-none text-xs sm:text-sm bg-[hsl(var(--cafe-paper-card))] border-[hsl(var(--cafe-ink-soft))] focus-visible:ring-primary/40 placeholder:text-muted-foreground/60"
                  />
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground/75 px-1">
                    <span>{t('reviews.maxLengthHint')}</span>
                    <span className={cn(commentText.length >= 480 ? 'text-amber-600 dark:text-amber-400 font-medium' : '')}>
                      {commentText.length}/500
                    </span>
                  </div>
                </div>

                {/* Submit button */}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={handleSubmitReview}
                    disabled={submitting || selectedStar === 0}
                    className="rounded-xl cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs px-5"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                        {t('reviews.saving')}
                      </>
                    ) : (
                      <span>{myReview ? t('reviews.updateReviewBtn') : t('reviews.submitReviewBtn')}</span>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* ── 3. Reviews Community Feed (Café Board Notes) ── */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs sm:text-sm font-semibold text-foreground flex items-center gap-1.5">
                <MessageSquareQuote className="w-4 h-4 text-primary" />
                <span>{t('reviews.feedTitle', { count: reviews.length })}</span>
              </h4>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-10 space-y-2 text-muted-foreground">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
                <span className="text-xs">{t('reviews.loadingFeed')}</span>
              </div>
            ) : reviews.length === 0 ? (
              <div className="text-center py-10 px-4 rounded-2xl cafe-kraft-surface space-y-2">
                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
                  <Star className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-foreground">{t('reviews.emptyTitle')}</p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
                  {t('reviews.emptyDesc')}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => {
                  const isMine = rev.user_id === userId;
                  const profile = rev.user_profile;
                  const displayName =
                    profile?.discord_username || profile?.username || 'สมาชิก Bear Cafe';
                  const avatar = profile?.avatar_url;

                  return (
                    <div
                      key={rev.id}
                      className={cn(
                        'rounded-2xl p-3.5 transition-all text-xs space-y-2',
                        isMine
                          ? 'cafe-note-surface'
                          : 'bg-[hsl(var(--cafe-paper))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))] shadow-[2px_2px_0_0_var(--cafe-shadow-ink)]'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ReviewUserAvatar
                            avatarUrl={avatar}
                            userId={rev.user_id}
                            displayName={displayName}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-foreground truncate max-w-[140px] sm:max-w-[200px]">
                                {displayName}
                              </span>
                              {isMine && (
                                <span className="px-1.5 py-0.2 rounded-md bg-primary/15 text-primary text-[10px] font-semibold border border-primary/30">
                                  {t('reviews.youBadge')}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-muted-foreground/80">
                              {getTimeSince(rev.updated_at || rev.created_at)}
                            </span>
                          </div>
                        </div>

                        {/* Stars Badge */}
                        <div className="flex items-center gap-0.5 shrink-0 bg-[hsl(var(--cafe-paper-card))] px-2 py-1 rounded-lg border border-[hsl(var(--cafe-ink-soft))]">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          <span className="font-bold text-amber-600 dark:text-amber-400 text-xs ml-0.5 font-mono">
                            {rev.rating}
                          </span>
                        </div>
                      </div>

                      {/* Comment text */}
                      {rev.comment && (
                        <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap break-words pl-10">
                          {rev.comment}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
