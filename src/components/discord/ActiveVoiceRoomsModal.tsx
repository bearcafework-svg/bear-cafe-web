import { useState, useEffect, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Headphones,
  Users,
  ExternalLink,
  Radio,
  Tv,
  Volume2,
  Search,
  X,
  Gamepad2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { t } from '@/content';

export interface ActiveVoiceMember {
  id: string;
  name: string;
  avatar: string;
  streaming?: boolean;
  activity?: string | null;
}

export interface ActiveVoiceRoom {
  id: string;
  name: string;
  category: string;
  count: number;
  members: ActiveVoiceMember[];
}

interface ActiveVoiceRoomsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serverName?: string;
  serverBanner?: string | null;
  serverIcon?: string | null;
  guildId?: string;
  inviteUrl?: string;
  initialRooms?: ActiveVoiceRoom[];
  initialVoiceCount?: number | null;
}

export function ActiveVoiceRoomsModal({
  open,
  onOpenChange,
  serverName = '♡ ⸝⸝ 𝓑𝓮𝓪𝓻 𝓬𝓪𝓯𝓮 🐻𐙚',
  serverBanner = null,
  serverIcon = null,
  guildId = '1144251788493602848',
  inviteUrl = 'https://discord.gg/bearcafe',
  initialRooms = [],
  initialVoiceCount = 0,
}: ActiveVoiceRoomsModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedRoomIds, setExpandedRoomIds] = useState<Record<string, boolean>>({});
  const [rooms, setRooms] = useState<ActiveVoiceRoom[]>(initialRooms);
  const [voiceCount, setVoiceCount] = useState<number>(initialVoiceCount || 0);

  // Sync state if props change
  useEffect(() => {
    if (initialRooms) {
      setRooms(initialRooms);
    }
  }, [initialRooms]);

  useEffect(() => {
    if (typeof initialVoiceCount === 'number') {
      setVoiceCount(initialVoiceCount);
    }
  }, [initialVoiceCount]);

  // Reset filters when modal opens or switches server
  useEffect(() => {
    if (open) {
      setSelectedCategory('all');
      setSearchQuery('');
      setExpandedRoomIds({});
    }
  }, [open, guildId]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    rooms.forEach((r) => {
      if (r.category) set.add(r.category);
    });
    return Array.from(set);
  }, [rooms]);

  const streamingCount = useMemo(
    () => rooms.reduce((acc, room) => acc + room.members.filter((m) => m.streaming).length, 0),
    [rooms]
  );

  // Filtered & sorted rooms (busiest rooms first)
  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rooms
      .filter((room) => {
        if (selectedCategory !== 'all' && room.category !== selectedCategory) return false;
        if (!q) return true;
        const matchRoom =
          room.name.toLowerCase().includes(q) ||
          (room.category || '').toLowerCase().includes(q);
        const matchMember = room.members.some(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            (m.activity || '').toLowerCase().includes(q)
        );
        return matchRoom || matchMember;
      })
      .sort((a, b) => (b.count || b.members.length) - (a.count || a.members.length));
  }, [rooms, selectedCategory, searchQuery]);

  const toggleExpandRoom = (roomId: string) => {
    setExpandedRoomIds((prev) => ({ ...prev, [roomId]: !prev[roomId] }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="
          max-w-3xl w-[95vw] p-0 overflow-hidden gap-0
          bg-[hsl(var(--cafe-paper-card))] border-[1.5px] border-[hsl(var(--cafe-ink-soft))]
          shadow-[5px_5px_0_0_var(--cafe-shadow-ink)] rounded-3xl
        "
      >
        {/* Top Header / Banner Section */}
        {serverBanner ? (
          <div className="relative h-36 sm:h-44 w-full overflow-hidden bg-stone-900 shrink-0">
            <img
              src={serverBanner}
              alt={serverName}
              className="w-full h-full object-cover object-center scale-[1.02] transition-transform duration-700"
            />
            {/* High-contrast dark scrim so white text stays legible in both Light & Dark modes */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20" />

            {/* Top-left LIVE indicator */}
            <div className="absolute top-3.5 left-4 sm:left-6 z-10 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 backdrop-blur-md text-[11px] font-semibold text-emerald-200 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                LIVE VOICE
              </span>
              {streamingCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/25 border border-rose-400/40 backdrop-blur-md text-[11px] font-semibold text-rose-100 shadow-xs">
                  <Tv className="w-3 h-3" />
                  {t('voiceRooms.streamingBadge', { count: streamingCount })}
                </span>
              )}
            </div>

            {/* Bottom Info on Banner */}
            <div className="absolute bottom-3.5 left-4 right-4 sm:left-6 sm:right-6 flex items-end gap-3.5 z-10">
              {serverIcon ? (
                <img
                  src={serverIcon}
                  alt={serverName}
                  className="w-13 h-13 sm:w-15 sm:h-15 rounded-2xl object-cover border-2 border-white/85 shadow-lg shrink-0 bg-stone-800"
                />
              ) : (
                <div className="w-13 h-13 sm:w-15 sm:h-15 rounded-2xl bg-primary/80 border-2 border-white/80 flex items-center justify-center text-white font-bold text-lg shadow-lg shrink-0">
                  {serverName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <DialogTitle className="text-lg sm:text-xl font-bold text-white drop-shadow-md flex items-center gap-2 truncate">
                  <span className="truncate">{serverName}</span>
                </DialogTitle>
                <DialogDescription className="text-xs sm:text-sm text-white/85 drop-shadow-sm flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-emerald-300" />
                    <strong className="text-emerald-300 font-bold">{voiceCount}</strong> {t('voiceRooms.inVoiceLabel')}
                  </span>
                  <span className="opacity-50">•</span>
                  <span className="inline-flex items-center gap-1">
                    <Headphones className="w-3.5 h-3.5 text-amber-300" />
                    <strong className="text-white font-semibold">{rooms.length}</strong> {t('voiceRooms.activeRoomsLabel')}
                  </span>
                </DialogDescription>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative p-5 sm:p-6 pb-4 bg-gradient-to-br from-primary/10 via-amber-500/5 to-transparent border-b border-border/60">
            <div className="flex items-start gap-3.5 pr-8">
              {serverIcon ? (
                <img
                  src={serverIcon}
                  alt={serverName}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border border-border/70 shadow-sm shrink-0"
                />
              ) : (
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-primary/15 border border-primary/25 flex items-center justify-center text-primary shrink-0">
                  <Headphones className="w-6 h-6" />
                </div>
              )}
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    LIVE VOICE
                  </span>
                  {streamingCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-[10px] font-semibold text-rose-600 dark:text-rose-300">
                      <Tv className="w-2.5 h-2.5" />
                      {t('voiceRooms.streamingShort', { count: streamingCount })}
                    </span>
                  )}
                </div>
                <DialogTitle className="text-lg sm:text-xl font-bold text-foreground truncate tracking-tight">
                  {serverName}
                </DialogTitle>
                <DialogDescription className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  กำลังคุยไมค์{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400 font-bold">
                    {voiceCount}
                  </strong>{' '}
                  คน ใน{' '}
                  <strong className="text-foreground font-semibold">
                    {rooms.length}
                  </strong>{' '}
                  ห้องเสียง เลือกแวะเข้าห้องที่ถูกใจได้เลย ☕
                </DialogDescription>
              </div>
            </div>
          </div>
        )}

        {/* Controls Bar: Search (when 4+ rooms) + Category Filter Pills */}
        {(categories.length > 0 || rooms.length >= 4) && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-dashed border-[hsl(var(--cafe-ink-soft))] bg-[hsl(var(--cafe-paper))]/70 space-y-2">
            {rooms.length >= 4 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('voiceRooms.searchPlaceholder')}
                  className="h-8.5 !pl-8.5 pr-8 text-xs rounded-xl bg-[hsl(var(--cafe-paper-card))] border-[hsl(var(--cafe-ink-soft))] focus-visible:ring-primary/30"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={t('voiceRooms.clearSearchAria')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {categories.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={cn(
                    'px-3 py-1 rounded-full shrink-0 font-medium transition-all cursor-pointer text-xs',
                    selectedCategory === 'all'
                      ? 'cafe-sticker-btn bg-primary text-primary-foreground font-semibold'
                      : 'bg-[hsl(var(--cafe-paper-card))] border border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:bg-[hsl(var(--cafe-kraft))] hover:text-foreground'
                  )}
                >
                  {t('voiceRooms.categoryAll', { count: rooms.length })}
                </button>
                {categories.map((cat) => {
                  const count = rooms.filter((r) => r.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={cn(
                        'px-3 py-1 rounded-full shrink-0 font-medium transition-all cursor-pointer text-xs',
                        selectedCategory === cat
                          ? 'cafe-sticker-btn bg-primary text-primary-foreground font-semibold'
                          : 'bg-[hsl(var(--cafe-paper-card))] border border-[hsl(var(--cafe-ink-soft))] text-muted-foreground hover:bg-[hsl(var(--cafe-kraft))] hover:text-foreground'
                      )}
                    >
                      {cat} ({count})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Rooms List Area (2-column responsive cards) */}
        <ScrollArea className="max-h-[58vh] sm:max-h-[54vh] px-4 sm:px-6 py-4">
          {filteredRooms.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground space-y-2.5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-muted/60 flex items-center justify-center">
                <Radio className="w-6 h-6 text-muted-foreground/60 animate-pulse" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">{t('voiceRooms.emptyTitle')}</p>
                <p className="text-xs text-muted-foreground">{t('voiceRooms.emptyDesc')}</p>
              </div>
              {(selectedCategory !== 'all' || searchQuery) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSearchQuery('');
                  }}
                  className="rounded-full h-8 text-xs mt-1"
                >
                  {t('voiceRooms.showAllRooms')}
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pb-2">
              {filteredRooms.map((room) => {
                const discordDirectLink = `https://discord.com/channels/${guildId}/${room.id}`;
                const totalMembers = Math.max(room.count || 0, room.members.length);
                const displayMembers = room.members.slice(0, 5);
                const remainingCount = Math.max(0, totalMembers - displayMembers.length);
                const hasStreaming = room.members.some((m) => m.streaming);
                const activeActivities = Array.from(
                  new Set(room.members.map((m) => m.activity).filter((a): a is string => Boolean(a)))
                );
                const isExpanded = Boolean(expandedRoomIds[room.id]);

                const memberPreviewNames =
                  room.members.length > 0
                    ? room.members
                        .slice(0, 2)
                        .map((m) => m.name)
                        .join(', ') +
                      (totalMembers > 2 ? t('voiceRooms.andMoreMembers', { count: totalMembers - 2 }) : '')
                    : t('voiceRooms.talkingSummary', { count: totalMembers });

                return (
                  <div
                    key={room.id}
                    className={cn(
                      'p-4 rounded-2xl cafe-doodle-card',
                      'flex flex-col justify-between gap-3 group',
                      hasStreaming && 'ring-1 ring-rose-500/25'
                    )}
                  >
                    {/* Top: Café Table Header with Dotted Leader */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="min-w-0 flex items-center gap-2">
                          <div className="w-7 h-7 rounded-xl cafe-kraft-surface flex items-center justify-center shrink-0 text-primary">
                            <Volume2 className="w-3.5 h-3.5" />
                          </div>
                          <h4
                            className="font-semibold text-sm sm:text-base text-foreground tracking-tight truncate"
                            title={room.name}
                          >
                            {room.name}
                          </h4>
                        </div>

                        <span className="cafe-dotted-leader hidden sm:block min-w-[16px]" aria-hidden="true" />

                        <div className="flex items-center gap-1 shrink-0">
                          {hasStreaming && (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-300 bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 rounded-full"
                              title={t('voiceRooms.streamingRoomTitle')}
                            >
                              <Tv className="w-2.5 h-2.5" />
                              LIVE
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            {t('voiceRooms.membersCount', { count: totalMembers })}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap pl-9">
                        {room.category && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] py-0 px-2 rounded-md cafe-kraft-surface text-foreground/75 font-normal"
                          >
                            {room.category}
                          </Badge>
                        )}
                        {activeActivities.slice(0, 1).map((act) => (
                          <span
                            key={act}
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 dark:text-amber-300 bg-[hsl(var(--cafe-note))] border border-[hsl(var(--cafe-ink-soft))] px-2 py-0.5 rounded-md truncate max-w-[170px]"
                            title={t('voiceRooms.playingTitle', { activity: act })}
                          >
                            <Gamepad2 className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{act}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Middle: Members Preview (Café Seating Strip) */}
                    <div className="space-y-2 rounded-xl cafe-kraft-surface p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        {displayMembers.length === 0 ? (
                          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 opacity-60 shrink-0" />
                            <span className="truncate">{memberPreviewNames}</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <div className="flex items-center -space-x-2 shrink-0">
                              {displayMembers.map((member) => (
                                <div
                                  key={member.id}
                                  className="group/avatar relative flex items-center"
                                  title={`${member.name}${member.activity ? ` (${member.activity})` : ''}`}
                                >
                                  <img
                                    src={member.avatar}
                                    alt={member.name}
                                    className="w-7 h-7 rounded-full object-cover border-2 border-card ring-1 ring-border/40 shadow-2xs transition-transform group-hover/avatar:scale-110 group-hover/avatar:z-10"
                                    loading="lazy"
                                  />
                                  {member.streaming && (
                                    <span
                                      className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-rose-500 rounded-full flex items-center justify-center text-white shadow-xs z-20 ring-1 ring-card"
                                      title="กำลังแชร์หน้าจอ / Live"
                                    >
                                      <Tv className="w-1.5 h-1.5" />
                                    </span>
                                  )}
                                </div>
                              ))}
                              {remainingCount > 0 && (
                                <div
                                  className="w-7 h-7 rounded-full bg-primary/15 border-2 border-card ring-1 ring-primary/30 flex items-center justify-center text-[10px] font-bold text-primary shrink-0"
                                  title={`มีสมาชิกอีก ${remainingCount} คน`}
                                >
                                  +{remainingCount}
                                </div>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {memberPreviewNames}
                            </p>
                          </div>
                        )}

                        {room.members.length > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleExpandRoom(room.id)}
                            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-primary/85 hover:text-primary shrink-0 cursor-pointer transition-colors"
                            aria-expanded={isExpanded}
                          >
                            <span>{isExpanded ? t('voiceRooms.hideList') : t('voiceRooms.showList')}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>

                      {/* Expanded Member List */}
                      {isExpanded && room.members.length > 0 && (
                        <div className="pt-2 border-t border-border/50 flex flex-wrap gap-1.5">
                          {room.members.map((member) => (
                            <span
                              key={member.id}
                              className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full bg-card border border-border/60 text-[11px] text-foreground max-w-full"
                              title={member.activity ? `${member.name} • ${member.activity}` : member.name}
                            >
                              <img
                                src={member.avatar}
                                alt={member.name}
                                className="w-4 h-4 rounded-full object-cover shrink-0"
                                loading="lazy"
                              />
                              <span className="truncate max-w-[110px] font-medium">{member.name}</span>
                              {member.streaming && (
                                <Tv className="w-2.5 h-2.5 text-rose-500 shrink-0" />
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Bottom: Join Room Button */}
                    <Button
                      size="sm"
                      asChild
                      className="
                        w-full h-9 text-xs rounded-xl font-semibold
                        cafe-sticker-btn bg-primary hover:bg-primary/90 text-primary-foreground
                      "
                    >
                      <a
                        href={discordDirectLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-1.5"
                      >
                        <Headphones className="w-3.5 h-3.5" />
                        <span>{t('voiceRooms.joinRoom')}</span>
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-[hsl(var(--cafe-paper))]/75 border-t border-dashed border-[hsl(var(--cafe-ink-soft))] flex items-center justify-between gap-3 flex-wrap">
          <p className="text-[11px] sm:text-xs text-muted-foreground flex items-center gap-1.5">
            <span>{t('voiceRooms.footerHintPrefix')}<strong className="text-foreground">{t('voiceRooms.joinRoom')}</strong>{t('voiceRooms.footerHintSuffix')}</span>
          </p>

          <Button
            size="sm"
            variant="outline"
            asChild
            className="text-xs rounded-xl cafe-sticker-btn bg-[hsl(var(--cafe-paper-card))] hover:bg-[hsl(var(--cafe-kraft))] text-foreground h-8.5 font-medium"
          >
            <a href={inviteUrl} target="_blank" rel="noopener noreferrer">
              {guildId === '1144251788493602848' ? t('voiceRooms.joinMainServer') : t('voiceRooms.joinTargetServer', { serverName })}
            </a>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
