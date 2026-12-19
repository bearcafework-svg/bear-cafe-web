import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth-context';
import { Footer } from '@/components/bear-cafe/Footer';
import { ServerReviewsDialog } from '@/components/discord/ServerReviewsDialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  useSeoMeta,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  DEFAULT_OG_IMAGE,
} from '@/lib/seo';
import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  MessageSquare,
  Radio,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';

interface ServerDetail {
  id: string;
  name: string;
  description: string | null;
  member_count: number | null;
  icon_url: string | null;
  banner_url: string | null;
  invite_url: string | null;
  invite_status: string | null;
  category_id: string | null;
  is_verified: boolean;
  is_partner: boolean;
  live_voice_count: number | null;
  owner_id: string | null;
  custom_slug: string | null;
  server_profile?: { custom_slug?: string | null } | null;
  bumped_at: string | null;
  created_at: string | null;
}

interface CategoryInfo {
  id: string;
  name: string;
}

interface PublicReviewRow {
  id: string;
  server_id?: string;
  user_id?: string;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at?: string | null;
  username: string | null;
  discord_username: string | null;
  avatar_url: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ServerDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const [server, setServer] = useState<ServerDetail | null>(null);
  const [category, setCategory] = useState<CategoryInfo | null>(null);
  const [reviews, setReviews] = useState<PublicReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);

  useEffect(() => {
    setBannerFailed(false);
    setIconFailed(false);
  }, [server?.id, server?.banner_url, server?.icon_url]);

  const fetchReviews = useCallback(async (serverId: string) => {
    try {
      const revRes = await Promise.resolve(
        supabase.rpc('get_server_reviews' as any, {
          _server_id: serverId,
        }) as any,
      ).catch(() => ({ data: [] }));
      setReviews(Array.isArray(revRes?.data) ? (revRes.data as PublicReviewRow[]) : []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadServer() {
      const cleaned = decodeURIComponent(slug).trim();
      if (!cleaned) {
        if (active) {
          setNotFound(true);
          setLoading(false);
        }
        return;
      }

      setLoading(true);
      setNotFound(false);

      try {
        const selectCols =
          'id, name, description, member_count, icon_url, banner_url, invite_url, invite_status, category_id, is_verified, is_partner, live_voice_count, owner_id, custom_slug, server_profile, bumped_at, created_at';

        let found: ServerDetail | null = null;

        if (UUID_REGEX.test(cleaned)) {
          const { data } = await (supabase
            .from('discord_servers' as any)
            .select(selectCols)
            .eq('id', cleaned)
            .eq('status', 'approved')
            .maybeSingle() as any);
          found = (data as ServerDetail) ?? null;
        }

        if (!found) {
          const { data } = await (supabase
            .from('discord_servers' as any)
            .select(selectCols)
            .ilike('custom_slug', cleaned)
            .eq('status', 'approved')
            .maybeSingle() as any);
          found = (data as ServerDetail) ?? null;
        }

        if (!found) {
          const { data } = await (supabase
            .from('discord_servers' as any)
            .select(selectCols)
            .filter('server_profile->>custom_slug', 'ilike', cleaned)
            .eq('status', 'approved')
            .maybeSingle() as any);
          found = (data as ServerDetail) ?? null;
        }

        if (!active) return;

        if (!found) {
          setServer(null);
          setNotFound(true);
          setLoading(false);
          return;
        }

        setServer(found);

        const [catRes, revRes] = await Promise.all([
          found.category_id
            ? (supabase
                .from('discord_server_categories' as any)
                .select('id, name')
                .eq('id', found.category_id)
                .maybeSingle() as any)
            : Promise.resolve({ data: null }),
          Promise.resolve(
            supabase.rpc('get_server_reviews' as any, {
              _server_id: found.id,
            }) as any,
          ).catch(() => ({ data: [] })),
        ]);

        if (!active) return;
        setCategory((catRes?.data as CategoryInfo) ?? null);
        setReviews(Array.isArray(revRes?.data) ? (revRes.data as PublicReviewRow[]) : []);
      } catch {
        if (active) {
          setNotFound(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadServer();
    return () => {
      active = false;
    };
  }, [slug]);

  const { avgRating, ratingCount } = useMemo(() => {
    const valid = reviews.filter((r) => typeof r.rating === 'number' && r.rating > 0);
    if (valid.length === 0) return { avgRating: null, ratingCount: 0 };
    const sum = valid.reduce((acc, r) => acc + r.rating, 0);
    return {
      avgRating: Number((sum / valid.length).toFixed(1)),
      ratingCount: valid.length,
    };
  }, [reviews]);

  const effectiveSlug =
    server?.custom_slug ||
    server?.server_profile?.custom_slug ||
    server?.id ||
    slug;

  const canonicalPath = server
    ? `/servers/${encodeURIComponent(effectiveSlug)}`
    : `/servers/${encodeURIComponent(slug)}`;

  const seoJsonLd = useMemo(() => {
    if (!server) return null;

    const crumbs = [
      { name: 'รวมกลุ่มดิสคอร์ดไทย Bear Café', path: '/' },
      ...(category
        ? [{ name: category.name, path: `/servers/category/${encodeURIComponent(category.id)}` }]
        : []),
      { name: server.name, path: canonicalPath },
    ];

    const schemas: Array<Record<string, unknown>> = [buildBreadcrumbJsonLd(crumbs)];

    const pageSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `${server.name} — เซิร์ฟเวอร์ Discord ไทย`,
      url: buildCanonicalUrl(canonicalPath),
      description:
        (server.description || '').trim().slice(0, 160) ||
        `ข้อมูลและรีวิวเซิร์ฟเวอร์ Discord ${server.name} บน Bear Café`,
      inLanguage: 'th-TH',
    };

    if (ratingCount > 0 && avgRating !== null) {
      pageSchema.mainEntity = {
        '@type': 'Organization',
        name: server.name,
        url: buildCanonicalUrl(canonicalPath),
        image: server.icon_url || server.banner_url || DEFAULT_OG_IMAGE,
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: avgRating,
          reviewCount: ratingCount,
          bestRating: 5,
          worstRating: 1,
        },
      };
    }

    schemas.push(pageSchema);
    return schemas;
  }, [server, category, canonicalPath, avgRating, ratingCount]);

  useSeoMeta({
    title: notFound
      ? 'ไม่พบเซิร์ฟเวอร์ Discord | Bear Café'
      : server
      ? `${server.name} — เซิร์ฟเวอร์ Discord ไทย${category ? ` (${category.name})` : ''} | Bear Café`
      : 'กำลังโหลดข้อมูลเซิร์ฟเวอร์ Discord | Bear Café',
    description: server
      ? `${
          (server.description || '').replace(/\s+/g, ' ').trim().slice(0, 135) ||
          `ร่วมพูดคุยและหาเพื่อนใหม่ในเซิร์ฟเวอร์ Discord ${server.name}`
        }${server.member_count ? ` • สมาชิก ${server.member_count.toLocaleString()} คน` : ''}${
          ratingCount > 0 && avgRating !== null ? ` • รีวิว ${avgRating}/5 (${ratingCount} รีวิว)` : ''
        }`
      : 'ดูข้อมูลรายละเอียด ลิงก์เข้าดิสคอร์ด และรีวิวจากสมาชิกจริงบน Bear Café',
    path: canonicalPath,
    noindex: notFound,
    ogImage: server?.banner_url || server?.icon_url || DEFAULT_OG_IMAGE,
    jsonLd: seoJsonLd,
  });

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <div className="w-full max-w-6xl space-y-4 animate-pulse">
          <div className="h-5 w-48 rounded bg-muted" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 xl:col-span-8 space-y-4">
              <div className="h-52 w-full rounded-2xl bg-muted" />
              <div className="h-8 w-2/3 rounded bg-muted" />
              <div className="h-24 w-full rounded-xl bg-muted" />
            </div>
            <div className="lg:col-span-5 xl:col-span-4 h-[420px] rounded-2xl bg-muted" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !server) {
    return (
      <div className="min-h-[70vh] flex flex-col">
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md text-center space-y-4">
            <h1 className="text-2xl font-bold text-foreground">
              ไม่พบเซิร์ฟเวอร์ Discord นี้
            </h1>
            <p className="text-sm text-muted-foreground">
              เซิร์ฟเวอร์อาจถูกลบ ถูกซ่อนชั่วคราว หรือเปลี่ยนลิงก์แล้ว ลองกลับไปค้นหากลุ่มดิสคอร์ดอื่นบนหน้าหลักได้เลย
            </p>
            <Button asChild>
              <Link to="/" className="gap-2">
                <ArrowLeft className="w-4 h-4" />
                กลับหน้ารวมกลุ่มดิสคอร์ด
              </Link>
            </Button>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  const isExpired = server.invite_status === 'expired';

  return (
    <div className="min-h-screen flex flex-col">
      <article className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {/* Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground flex-wrap"
        >
          <Link to="/" className="hover:text-primary transition-colors">
            รวมกลุ่มดิสคอร์ดไทย
          </Link>
          {category && (
            <>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <Link
                to={`/servers/category/${encodeURIComponent(category.id)}`}
                className="hover:text-primary transition-colors"
              >
                {category.name}
              </Link>
            </>
          )}
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-foreground font-medium truncate max-w-[240px] sm:max-w-none">
            {server.name}
          </span>
        </nav>

        {/* 2-Column Layout: Left = Server Detail Card, Right = Scrollable Reviews Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Main Server Hero Card */}
          <div className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
          {server.banner_url && !bannerFailed ? (
            <div className="aspect-[16/5] w-full bg-muted overflow-hidden">
              <img
                src={server.banner_url}
                alt={`แบนเนอร์เซิร์ฟเวอร์ Discord ${server.name}`}
                className="w-full h-full object-cover"
                loading="eager"
                decoding="async"
                onError={() => setBannerFailed(true)}
              />
            </div>
          ) : (
            <div className="h-24 sm:h-32 w-full bg-gradient-to-r from-amber-500/20 via-orange-400/15 to-amber-700/20" />
          )}

          <div className="p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                {server.icon_url && !iconFailed ? (
                  <img
                    src={server.icon_url}
                    alt={`ไอคอนเซิร์ฟเวอร์ ${server.name}`}
                    width={72}
                    height={72}
                    className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl border-2 border-border object-cover shrink-0 bg-muted"
                    onError={() => setIconFailed(true)}
                  />
                ) : (
                  <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl bg-primary/15 text-primary font-bold text-2xl flex items-center justify-center shrink-0">
                    {server.name.trim()[0]?.toUpperCase() || 'D'}
                  </div>
                )}

                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl sm:text-2xl font-bold text-foreground break-words">
                      {server.name}
                    </h1>
                    {server.is_verified && (
                      <Badge variant="secondary" className="gap-1 text-xs">
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                        ยืนยันแล้ว
                      </Badge>
                    )}
                    {server.is_partner && (
                      <Badge variant="outline" className="text-xs border-amber-500/50 text-amber-600 dark:text-amber-400">
                        Partner
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs sm:text-sm text-muted-foreground flex-wrap">
                    {category && (
                      <Link
                        to={`/servers/category/${encodeURIComponent(category.id)}`}
                        className="underline decoration-dotted underline-offset-4 hover:text-primary"
                      >
                        หมวดหมู่: {category.name}
                      </Link>
                    )}
                    {typeof server.member_count === 'number' && server.member_count > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {server.member_count.toLocaleString()} สมาชิก
                      </span>
                    )}
                    {typeof server.live_voice_count === 'number' && server.live_voice_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <Radio className="w-3.5 h-3.5" />
                        กำลังคุยสด {server.live_voice_count.toLocaleString()} คน
                      </span>
                    )}
                    {ratingCount > 0 && avgRating !== null && (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {avgRating}/5 ({ratingCount.toLocaleString()} รีวิว)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {server.invite_url && !isExpired ? (
                  <Button asChild className="gap-2 w-full sm:w-auto">
                    <a
                      href={server.invite_url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      เข้าร่วม Discord
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </Button>
                ) : (
                  <Button disabled variant="secondary" className="w-full sm:w-auto">
                    ลิงก์เชิญหมดอายุ
                  </Button>
                )}
              </div>
            </div>

            {/* Description */}
            <section className="space-y-2 pt-2 border-t border-border">
              <h2 className="text-base font-semibold text-foreground">
                เกี่ยวกับเซิร์ฟเวอร์ {server.name}
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground whitespace-pre-line leading-relaxed">
                {server.description?.trim() ||
                  'ยังไม่มีรายละเอียดเพิ่มเติม กดเข้าร่วม Discord เพื่อทำความรู้จักกับสมาชิกในชุมชนนี้ได้เลย'}
              </p>
            </section>
          </div>
        </div>

          {/* Right Column: Community Reviews Card (Scrollable Inside) */}
          <section className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6 rounded-2xl border border-border bg-card shadow-sm flex flex-col overflow-hidden max-h-[520px] lg:max-h-[calc(100vh-6rem)]">
            <div className="p-5 pb-3.5 border-b border-border/60 flex items-center justify-between flex-wrap gap-2 shrink-0">
              <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-primary shrink-0" />
                <span>รีวิวจากสมาชิก ({ratingCount.toLocaleString()})</span>
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReviewDialogOpen(true)}
              >
                เขียนรีวิว / ให้คะแนน
              </Button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 pt-4">
              {reviews.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">
                  ยังไม่มีรีวิวสำหรับเซิร์ฟเวอร์นี้ เป็นคนแรกที่แบ่งปันประสบการณ์ของคุณได้เลย
                </p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rev) => {
                    const displayName =
                      rev.username || rev.discord_username || 'สมาชิก Bear Café';
                    return (
                      <div
                        key={rev.id}
                        className="p-4 rounded-xl border border-border/70 bg-muted/20 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {rev.avatar_url ? (
                              <img
                                src={rev.avatar_url}
                                alt={displayName}
                                width={32}
                                height={32}
                                loading="lazy"
                                decoding="async"
                                className="w-8 h-8 rounded-full object-cover border border-border shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center shrink-0">
                                {displayName[0]?.toUpperCase() || 'U'}
                              </div>
                            )}
                            <div className="min-w-0">
                              <span className="text-sm font-semibold text-foreground truncate block">
                                {displayName}
                              </span>
                              {rev.discord_username &&
                                rev.username &&
                                rev.discord_username !== rev.username && (
                                  <span className="text-xs text-muted-foreground truncate block">
                                    @{rev.discord_username}
                                  </span>
                                )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 text-amber-500 text-xs font-semibold shrink-0">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            <span>{rev.rating}/5</span>
                          </div>
                        </div>

                        {rev.comment && (
                          <p className="text-sm text-foreground/90 whitespace-pre-line leading-relaxed break-words">
                            {rev.comment}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Back to Discovery */}
        <div className="flex items-center justify-between pt-2">
          <Button asChild variant="ghost" size="sm" className="gap-1.5">
            <Link to="/">
              <ArrowLeft className="w-4 h-4" />
              ดูเซิร์ฟเวอร์ Discord ทั้งหมด
            </Link>
          </Button>
          {category && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/servers/category/${encodeURIComponent(category.id)}`}>
                ดูกลุ่มหมวด {category.name} เพิ่มเติม
              </Link>
            </Button>
          )}
        </div>
      </article>

      <ServerReviewsDialog
        open={reviewDialogOpen}
        onOpenChange={setReviewDialogOpen}
        server={{
          id: server.id,
          name: server.name,
          icon_url: server.icon_url,
          owner_id: server.owner_id,
          category_id: server.category_id,
          member_count: server.member_count,
          avg_rating: avgRating ?? undefined,
          rating_count: ratingCount,
          custom_slug: effectiveSlug,
        }}
        user={user}
        categoryName={category?.name}
        onReviewUpdated={() => {
          fetchReviews(server.id);
        }}
      />

      <Footer />
    </div>
  );
}
