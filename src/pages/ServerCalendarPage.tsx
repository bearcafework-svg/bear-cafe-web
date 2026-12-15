import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  isToday,
} from 'date-fns';
import { th } from 'date-fns/locale';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ServerEventsManageModal,
  type ServerEventRecord,
  type ServerEventManageTarget,
} from '@/components/discord/ServerEventsManageModal';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  ExternalLink,
  Gift,
  Loader2,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';

interface EnrichedCalendarEvent extends ServerEventRecord {
  server?: {
    id: string;
    name: string;
    icon_url: string | null;
    invite_url: string;
    discord_id: string | null;
  };
}

const CATEGORY_META: Record<string, { label: string; badgeClass: string }> = {
  minigame: { label: '🎮 มินิเกมคุมะ', badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30' },
  giveaway: { label: '🎁 แจกของรางวัล', badgeClass: 'bg-pink-500/15 text-pink-400 border-pink-500/30' },
  voice: { label: '🎙️ ห้องเสียง', badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  tournament: { label: '🏆 แข่งขัน', badgeClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30' },
  community: { label: '☕ คอมมูนิตี้', badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30' },
};

export default function ServerCalendarPage() {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();

  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<EnrichedCalendarEvent[]>([]);
  const [myReminders, setMyReminders] = useState<Set<string>>(new Set());
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Owner manage modal
  const [myServers, setMyServers] = useState<ServerEventManageTarget[]>([]);
  const [manageTarget, setManageTarget] = useState<ServerEventManageTarget | null>(null);
  const [isManageOpen, setIsManageOpen] = useState(false);

  const loadCalendarData = useCallback(async () => {
    setLoading(true);
    try {
      const monthStart = startOfWeek(startOfMonth(currentMonth));
      const monthEnd = endOfWeek(endOfMonth(currentMonth));
      const rangeStart = new Date(Math.min(monthStart.getTime(), Date.now() - 24 * 60 * 60 * 1000)).toISOString();
      const rangeEnd = new Date(monthEnd.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const [eventsRes, remRes, mySrvRes] = await Promise.all([
        (supabase
          .from('server_events' as any)
          .select('*, server:discord_servers(id, name, icon_url, invite_url, discord_id)')
          .eq('status', 'scheduled')
          .gte('starts_at', rangeStart)
          .lte('starts_at', rangeEnd)
          .order('starts_at', { ascending: true }) as any),
        user?.id
          ? (supabase
              .from('server_event_reminders' as any)
              .select('event_id')
              .eq('user_id', user.id) as any)
          : Promise.resolve({ data: [] }),
        user?.discord_id
          ? (supabase
              .from('discord_servers' as any)
              .select('id, name, discord_id, icon_url, owner_id')
              .eq('owner_id', user.discord_id)
              .eq('status', 'approved') as any)
          : Promise.resolve({ data: [] }),
      ]);

      const rawEvents = (Array.isArray(eventsRes?.data) ? eventsRes.data : []) as EnrichedCalendarEvent[];
      setEvents(rawEvents);

      const remSet = new Set<string>();
      if (Array.isArray(remRes?.data)) {
        remRes.data.forEach((r: any) => {
          if (r?.event_id) remSet.add(r.event_id);
        });
      }
      setMyReminders(remSet);

      setMyServers((Array.isArray(mySrvRes?.data) ? mySrvRes.data : []) as ServerEventManageTarget[]);
    } finally {
      setLoading(false);
    }
  }, [currentMonth, user?.id, user?.discord_id]);

  useEffect(() => {
    loadCalendarData();
  }, [loadCalendarData]);

  const filteredEvents = useMemo(() => {
    return events
      .filter((ev) => (selectedCategory === 'all' ? true : ev.category === selectedCategory))
      .sort((a, b) => {
        // ในวันเดียวกัน ให้กิจกรรม Premium ขึ้นก่อนเสมอ
        const dayA = format(new Date(a.starts_at), 'yyyy-MM-dd');
        const dayB = format(new Date(b.starts_at), 'yyyy-MM-dd');
        if (dayA === dayB && a.is_premium_event !== b.is_premium_event) {
          return a.is_premium_event ? -1 : 1;
        }
        return new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime();
      });
  }, [events, selectedCategory]);

  const displayedEvents = useMemo(() => {
    if (selectedDate) {
      return filteredEvents.filter((ev) => isSameDay(new Date(ev.starts_at), selectedDate));
    }
    const now = Date.now() - 2 * 60 * 60 * 1000;
    return filteredEvents.filter((ev) => new Date(ev.starts_at).getTime() >= now);
  }, [filteredEvents, selectedDate]);

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth));
    const end = endOfWeek(endOfMonth(currentMonth));
    const days: Date[] = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [currentMonth]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, { total: number; hasPremium: boolean }>();
    filteredEvents.forEach((ev) => {
      const key = format(new Date(ev.starts_at), 'yyyy-MM-dd');
      const cur = map.get(key) || { total: 0, hasPremium: false };
      cur.total += 1;
      if (ev.is_premium_event) cur.hasPremium = true;
      map.set(key, cur);
    });
    return map;
  }, [filteredEvents]);

  const handleToggleReminder = async (ev: EnrichedCalendarEvent) => {
    if (!isAuthenticated || !user?.id) {
      toast({
        title: 'กรุณาเข้าสู่ระบบก่อนกดรับแจ้งเตือน',
        description: 'ล็อกอินด้วย Discord เพื่อรับแจ้งเตือนก่อนเริ่มกิจกรรม 30 นาที',
        variant: 'destructive',
      });
      return;
    }

    setTogglingId(ev.id);
    const alreadySet = myReminders.has(ev.id);
    try {
      if (alreadySet) {
        const { error } = await (supabase
          .from('server_event_reminders' as any)
          .delete()
          .eq('event_id', ev.id)
          .eq('user_id', user.id) as any);
        if (error) throw error;

        setMyReminders((prev) => {
          const next = new Set(prev);
          next.delete(ev.id);
          return next;
        });
        setEvents((prev) =>
          prev.map((item) =>
            item.id === ev.id
              ? { ...item, interested_count: Math.max(0, (item.interested_count || 1) - 1) }
              : item
          )
        );
        toast({ title: 'ยกเลิกการแจ้งเตือนกิจกรรมแล้ว' });
      } else {
        const { error } = await (supabase.from('server_event_reminders' as any).insert({
          event_id: ev.id,
          user_id: user.id,
          discord_id: user.discord_id || null,
          notify_discord_dm: true,
        }) as any);
        if (error) throw error;

        setMyReminders((prev) => new Set(prev).add(ev.id));
        setEvents((prev) =>
          prev.map((item) =>
            item.id === ev.id
              ? { ...item, interested_count: (item.interested_count || 0) + 1 }
              : item
          )
        );
        toast({
          title: 'ตั้งแจ้งเตือนกิจกรรมเรียบร้อยแล้ว 🔔',
          description: ev.is_premium_event
            ? 'ระบบจะแจ้งเตือนคุณทั้งบนเว็บไซต์และทาง Discord DM ก่อนเริ่ม 30 นาที'
            : 'ระบบจะแจ้งเตือนคุณบนเว็บไซต์ก่อนเริ่มกิจกรรม 30 นาที',
        });
      }
    } catch (err: any) {
      toast({
        title: 'ดำเนินการไม่สำเร็จ',
        description: err?.message || 'กรุณาลองใหม่อีกครั้ง',
        variant: 'destructive',
      });
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            กลับหน้าโปรโมตเซิร์ฟเวอร์
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
            <CalendarIcon className="h-7 w-7 text-amber-500" />
            ปฏิทินกิจกรรมเซิร์ฟเวอร์
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            ดูตารางกิจกรรมจากคอมมูนิตี้บน Bear Café กดรับแจ้งเตือนล่วงหน้า และเข้าร่วมสนุกได้ทันที
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {myServers.length === 1 && (
            <Button
              onClick={() => {
                setManageTarget(myServers[0]);
                setIsManageOpen(true);
              }}
              className="rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-semibold"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              เพิ่มกิจกรรมเซิร์ฟฉัน
            </Button>
          )}
          {myServers.length > 1 && (
            <Select
              onValueChange={(srvId) => {
                const found = myServers.find((s) => s.id === srvId);
                if (found) {
                  setManageTarget(found);
                  setIsManageOpen(true);
                }
              }}
            >
              <SelectTrigger className="w-[210px] rounded-xl bg-amber-500 text-stone-950 font-semibold border-amber-500">
                <SelectValue placeholder="+ จัดการกิจกรรมเซิร์ฟฉัน" />
              </SelectTrigger>
              <SelectContent>
                {myServers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {/* Main Split Grid: Calendar Left + Events List Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Monthly Calendar Card */}
        <div className="lg:col-span-5 rounded-2xl border border-border/60 bg-card/90 p-4 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-lg"
              onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h2 className="text-base font-bold">
              {format(currentMonth, 'MMMM yyyy', { locale: th })}
            </h2>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-lg"
              onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-medium text-muted-foreground mb-2">
            {['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((day) => {
              const key = format(day, 'yyyy-MM-dd');
              const info = eventsByDay.get(key);
              const inMonth = isSameMonth(day, currentMonth);
              const selected = selectedDate ? isSameDay(day, selectedDate) : false;
              const today = isToday(day);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDate((prev) => (prev && isSameDay(prev, day) ? null : day))}
                  className={`relative flex flex-col items-center justify-center h-11 rounded-xl text-xs transition-all ${
                    !inMonth ? 'opacity-35' : ''
                  } ${
                    selected
                      ? 'bg-amber-500 text-stone-950 font-bold shadow-sm'
                      : today
                      ? 'border border-amber-500/60 bg-amber-500/10 text-amber-400 font-semibold'
                      : 'hover:bg-muted/60'
                  }`}
                >
                  <span>{format(day, 'd')}</span>
                  {info && info.total > 0 && (
                    <div className="flex items-center gap-0.5 mt-0.5">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          selected
                            ? 'bg-stone-950'
                            : info.hasPremium
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`}
                      />
                      {info.total > 1 && (
                        <span className="text-[9px] leading-none opacity-80">{info.total}</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-border/50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Premium Spotlight
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> กิจกรรมทั่วไป
              </span>
            </div>
            {selectedDate && (
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="text-amber-500 hover:underline font-medium"
              >
                แสดงทั้งหมด
              </button>
            )}
          </div>
        </div>

        {/* Events Feed Right */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold">
              {selectedDate
                ? `กิจกรรมวันที่ ${format(selectedDate, 'd MMMM yyyy', { locale: th })}`
                : 'กิจกรรมที่กำลังจะมาถึง'}
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                ({displayedEvents.length} รายการ)
              </span>
            </h3>

            <Select value={selectedCategory} onValueChange={setSelectedCategory}>
              <SelectTrigger className="w-[175px] h-9 rounded-xl text-xs">
                <SelectValue placeholder="ทุกหมวดหมู่" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">ทุกหมวดหมู่</SelectItem>
                {Object.entries(CATEGORY_META).map(([val, meta]) => (
                  <SelectItem key={val} value={val}>
                    {meta.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              กำลังโหลดตารางกิจกรรม...
            </div>
          ) : displayedEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/60 bg-card/50 p-10 text-center space-y-2">
              <CalendarIcon className="mx-auto h-10 w-10 text-muted-foreground/40" />
              <p className="font-medium text-sm">ยังไม่มีกิจกรรมในช่วงเวลานี้</p>
              <p className="text-xs text-muted-foreground">
                ลองเลือกวันอื่นบนปฏิทิน หรือหากคุณเป็นเจ้าของเซิร์ฟเวอร์ สามารถลงตารางกิจกรรมได้ฟรี!
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {displayedEvents.map((ev) => {
                const cat = CATEGORY_META[ev.category] || CATEGORY_META.community;
                const isReminded = myReminders.has(ev.id);

                return (
                  <div
                    key={ev.id}
                    className={`rounded-2xl border p-4 transition-all ${
                      ev.is_premium_event
                        ? 'border-amber-500/50 bg-gradient-to-br from-amber-500/10 via-card to-card shadow-sm shadow-amber-500/5'
                        : 'border-border/60 bg-card/90'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {ev.server?.icon_url ? (
                          <img
                            src={ev.server.icon_url}
                            alt={ev.server.name}
                            className="h-11 w-11 rounded-xl object-cover shrink-0 border border-border/50"
                          />
                        ) : (
                          <div className="h-11 w-11 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0 text-amber-500 font-bold">
                            {ev.server?.name?.slice(0, 1) || '🐻'}
                          </div>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {ev.is_premium_event && (
                              <Badge className="bg-amber-500 text-stone-950 font-semibold text-[10px] px-1.5 py-0">
                                <Crown className="mr-1 h-2.5 w-2.5" />
                                Premium Event
                              </Badge>
                            )}
                            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${cat.badgeClass}`}>
                              {cat.label}
                            </Badge>
                          </div>
                          <h4 className="font-bold text-base leading-snug">{ev.title}</h4>
                          <p className="text-xs text-muted-foreground">
                            โดย <span className="font-medium text-foreground">{ev.server?.name || 'เซิร์ฟเวอร์บน Bear Café'}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant={isReminded ? 'secondary' : 'outline'}
                          size="sm"
                          className={`rounded-xl text-xs h-8 ${
                            isReminded ? 'border-amber-500/50 bg-amber-500/15 text-amber-400' : ''
                          }`}
                          disabled={togglingId === ev.id}
                          onClick={() => handleToggleReminder(ev)}
                        >
                          {togglingId === ev.id ? (
                            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                          ) : isReminded ? (
                            <BellRing className="mr-1 h-3.5 w-3.5" />
                          ) : (
                            <Bell className="mr-1 h-3.5 w-3.5" />
                          )}
                          {isReminded ? 'รับแจ้งเตือนแล้ว' : 'แจ้งเตือนฉัน'}
                        </Button>

                        {ev.server?.invite_url && (
                          <Button
                            asChild
                            size="sm"
                            className="rounded-xl text-xs h-8 bg-amber-500 hover:bg-amber-600 text-stone-950 font-semibold"
                          >
                            <a href={ev.server.invite_url} target="_blank" rel="noopener noreferrer">
                              เข้าร่วม
                              <ExternalLink className="ml-1 h-3 w-3" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>

                    {ev.description && (
                      <p className="mt-2.5 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                        {ev.description}
                      </p>
                    )}

                    <div className="mt-3 pt-2.5 border-t border-border/40 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 text-foreground/90 font-medium">
                        <Clock className="h-3.5 w-3.5 text-amber-500" />
                        {format(new Date(ev.starts_at), 'd MMM yyyy • HH:mm น.', { locale: th })}
                      </span>
                      {ev.reward_summary && (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                          <Gift className="h-3.5 w-3.5" />
                          {ev.reward_summary}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 ml-auto">
                        <Users className="h-3.5 w-3.5" />
                        {ev.interested_count} คนสนใจ
                        {ev.is_premium_event && (
                          <span className="ml-1 text-[10px] text-amber-400/90 inline-flex items-center gap-0.5">
                            <Sparkles className="h-2.5 w-2.5" /> เตือน DM 30 นาที
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ServerEventsManageModal
        server={manageTarget}
        open={isManageOpen}
        onOpenChange={setIsManageOpen}
        onEventsChanged={loadCalendarData}
      />
    </div>
  );
}
