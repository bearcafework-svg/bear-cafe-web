import React, { useEffect, useState, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import {
  fetchSingleServerEntitlement,
  formatPremiumSourceLabel,
  type ServerEntitlement,
} from '@/lib/server-entitlements';
import {
  Bell,
  Calendar,
  Crown,
  Gift,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';

export interface ServerEventRecord {
  id: string;
  server_id: string;
  guild_id: string;
  owner_discord_id: string;
  title: string;
  description: string | null;
  category: 'minigame' | 'giveaway' | 'voice' | 'tournament' | 'community';
  reward_summary: string | null;
  starts_at: string;
  ends_at: string | null;
  is_premium_event: boolean;
  notify_channel_id: string | null;
  interested_count: number;
  status: 'scheduled' | 'cancelled';
}

export interface ServerEventManageTarget {
  id: string;
  name: string;
  discord_id?: string | null;
  icon_url?: string | null;
  owner_id?: string | null;
}

interface ServerEventsManageModalProps {
  server: ServerEventManageTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEventsChanged?: () => void;
}

const EVENT_CATEGORIES = [
  { value: 'minigame', label: '🎮 มินิเกมคุมะ' },
  { value: 'giveaway', label: '🎁 แจกของรางวัล / กิจกรรมแจกยศ' },
  { value: 'voice', label: '🎙️ กิจกรรมห้องเสียง / ร้องเพลง / พูดคุย' },
  { value: 'tournament', label: '🏆 แข่งขัน / ทัวร์นาเมนต์' },
  { value: 'community', label: '☕ คอมมูนิตี้ / พบปะสมาชิก' },
] as const;

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function ServerEventsManageModal({
  server,
  open,
  onOpenChange,
  onEventsChanged,
}: ServerEventsManageModalProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [events, setEvents] = useState<ServerEventRecord[]>([]);
  const [entitlement, setEntitlement] = useState<ServerEntitlement | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ServerEventRecord['category']>('minigame');
  const [rewardSummary, setRewardSummary] = useState('');
  const [description, setDescription] = useState('');
  const [startsAt, setStartsAt] = useState(() => {
    const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return toLocalDateTimeInput(d);
  });
  const [endsAt, setEndsAt] = useState('');
  const [notifyChannelId, setNotifyChannelId] = useState('');

  const loadData = useCallback(async () => {
    if (!server?.id) return;
    setLoading(true);
    try {
      const [ent, evRes] = await Promise.all([
        fetchSingleServerEntitlement(server.discord_id),
        (supabase
          .from('server_events' as any)
          .select('*')
          .eq('server_id', server.id)
          .eq('status', 'scheduled')
          .order('starts_at', { ascending: true }) as any),
      ]);

      setEntitlement(ent);
      const now = Date.now();
      const rows = (Array.isArray(evRes?.data) ? evRes.data : []) as ServerEventRecord[];
      // แสดงเฉพาะกิจกรรมที่ยังไม่จบ
      const active = rows.filter((r) => {
        const endMs = r.ends_at
          ? new Date(r.ends_at).getTime()
          : new Date(r.starts_at).getTime() + 2 * 60 * 60 * 1000;
        return endMs > now;
      });
      setEvents(active);
    } finally {
      setLoading(false);
    }
  }, [server?.id, server?.discord_id]);

  useEffect(() => {
    if (open && server?.id) {
      loadData();
    }
  }, [open, server?.id, loadData]);

  const maxQuota = entitlement?.maxCalendarEvents ?? 1;
  const canAddMore = events.length < maxQuota;

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!server?.id || !canAddMore) return;

    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) {
      toast({
        title: 'กรุณาระบุชื่อกิจกรรมอย่างน้อย 3 ตัวอักษร',
        variant: 'destructive',
      });
      return;
    }

    const startDate = new Date(startsAt);
    if (Number.isNaN(startDate.getTime()) || startDate.getTime() < Date.now() - 5 * 60 * 1000) {
      toast({
        title: 'กรุณาเลือกวันและเวลาเริ่มต้นในอนาคต',
        variant: 'destructive',
      });
      return;
    }

    let endIso: string | null = null;
    if (endsAt) {
      const endDate = new Date(endsAt);
      if (Number.isNaN(endDate.getTime()) || endDate.getTime() <= startDate.getTime()) {
        toast({
          title: 'เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่มต้น',
          variant: 'destructive',
        });
        return;
      }
      endIso = endDate.toISOString();
    }

    setSaving(true);
    try {
      const { error } = await (supabase.from('server_events' as any).insert({
        server_id: server.id,
        guild_id: server.discord_id || '',
        owner_discord_id: server.owner_id || '',
        title: cleanTitle,
        category,
        reward_summary: rewardSummary.trim() || null,
        description: description.trim() || null,
        starts_at: startDate.toISOString(),
        ends_at: endIso,
        notify_channel_id:
          entitlement?.allowEventReminders && notifyChannelId.trim()
            ? notifyChannelId.trim()
            : null,
      }) as any);

      if (error) {
        toast({
          title: 'ไม่สามารถสร้างกิจกรรมได้',
          description: error.message.includes('Event quota exceeded')
            ? `เซิร์ฟเวอร์ของคุณใช้โควตากิจกรรมครบแล้ว (${events.length}/${maxQuota})`
            : error.message,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: 'เพิ่มกิจกรรมลงปฏิทินเรียบร้อยแล้ว 🎉',
        description: entitlement?.isPremium
          ? 'กิจกรรมของคุณได้รับสิทธิ์ไฮไลต์ Premium และระบบแจ้งเตือนก่อนเริ่ม 30 นาที'
          : 'กิจกรรมแสดงบนหน้าปฏิทิน Bear Café แล้ว',
      });

      setTitle('');
      setRewardSummary('');
      setDescription('');
      setEndsAt('');
      setNotifyChannelId('');
      await loadData();
      onEventsChanged?.();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    setDeletingId(eventId);
    try {
      const { error } = await (supabase
        .from('server_events' as any)
        .delete()
        .eq('id', eventId) as any);

      if (error) {
        toast({ title: 'ลบกิจกรรมไม่สำเร็จ', description: error.message, variant: 'destructive' });
        return;
      }
      toast({ title: 'ยกเลิกกิจกรรมเรียบร้อยแล้ว' });
      await loadData();
      onEventsChanged?.();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl border-border/60 bg-card p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              <Calendar className="h-5 w-5 text-amber-500" />
              จัดการปฏิทินกิจกรรม
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs sm:text-sm">
              {server?.name} • กำหนดตารางกิจกรรมเพื่อให้สมาชิกบน Bear Café เห็นและกดรับแจ้งเตือนได้
            </DialogDescription>
          </div>
          {entitlement && (
            <Badge
              variant="outline"
              className={
                entitlement.isPremium
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-400'
                  : 'border-border/60 bg-muted/40 text-muted-foreground'
              }
            >
              {entitlement.isPremium && <Crown className="mr-1 h-3 w-3" />}
              {formatPremiumSourceLabel(entitlement.premiumSource)} ({events.length}/{maxQuota})
            </Badge>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            กำลังโหลดข้อมูลปฏิทิน...
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {/* Active Events List */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                กิจกรรมที่กำลังจะมาถึง ({events.length}/{maxQuota})
              </h4>
              {events.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border/60 bg-muted/20 p-4 text-center text-xs text-muted-foreground">
                  ยังไม่มีกิจกรรมในตาราง — เพิ่มกิจกรรมแรกเพื่อเปิดการมองเห็นให้เซิร์ฟเวอร์ของคุณได้เลย!
                </div>
              ) : (
                <div className="space-y-2">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${
                        ev.is_premium_event
                          ? 'border-amber-500/40 bg-amber-500/5'
                          : 'border-border/50 bg-background/60'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sm truncate">{ev.title}</span>
                          {ev.is_premium_event && (
                            <Badge className="bg-amber-500/20 text-amber-400 border-amber-400/30 text-[10px] px-1.5 py-0">
                              <Sparkles className="mr-1 h-2.5 w-2.5" />
                              Premium Spotlight
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span>
                            🕒{' '}
                            {new Date(ev.starts_at).toLocaleString('th-TH', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" /> {ev.interested_count} สนใจ
                          </span>
                        </div>
                        {ev.reward_summary && (
                          <div className="text-xs text-amber-500/90 flex items-center gap-1">
                            <Gift className="h-3 w-3 shrink-0" />
                            <span className="truncate">{ev.reward_summary}</span>
                          </div>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                        disabled={deletingId === ev.id}
                        onClick={() => handleDeleteEvent(ev.id)}
                      >
                        {deletingId === ev.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quota Upsell Banner */}
            {!canAddMore ? (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs sm:text-sm space-y-1.5">
                <div className="font-semibold text-amber-400 flex items-center gap-1.5">
                  <Crown className="h-4 w-4" />
                  ใช้โควตากิจกรรมครบแล้ว ({events.length}/{maxQuota} กิจกรรม)
                </div>
                {!entitlement?.isPremium ? (
                  <p className="text-muted-foreground">
                    ปลดล็อกเป็นสูงสุด <strong>3 กิจกรรม</strong> + <strong>ไฮไลต์ขึ้นด้านบนของปฏิทิน</strong> +{' '}
                    <strong>แจ้งเตือนสมาชิกก่อนเริ่ม 30 นาที</strong> ได้ฟรีเพียงจัดกิจกรรมมินิเกมบอทคุมะให้ครบ 5 คน / 30 ข้อต่อวัน หรืออัปเกรดเป็น Paid Premium!
                  </p>
                ) : (
                  <p className="text-muted-foreground">
                    คุณสามารถยกเลิกกิจกรรมเดิมด้านบนเพื่อสร้างกิจกรรมใหม่แทนได้ครับ
                  </p>
                )}
              </div>
            ) : (
              <form onSubmit={handleCreateEvent} className="space-y-3 rounded-xl border border-border/60 bg-background/40 p-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold flex items-center gap-1.5">
                    <Plus className="h-4 w-4 text-amber-500" />
                    เพิ่มกิจกรรมใหม่ลงปฏิทิน
                  </h4>
                  {entitlement?.isPremium && (
                    <span className="text-[11px] text-amber-400 flex items-center gap-1">
                      <Sparkles className="h-3 w-3" /> ได้รับ Spotlight & แจ้งเตือน 30 นาที
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium">ชื่อกิจกรรม *</label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="เช่น แข่งมินิเกมคุมะชิงยศ VIP ประจำสัปดาห์"
                    maxLength={100}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium">หมวดหมู่</label>
                    <Select value={category} onValueChange={(v: any) => setCategory(v)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EVENT_CATEGORIES.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium">ของรางวัล (ไม่บังคับ)</label>
                    <Input
                      value={rewardSummary}
                      onChange={(e) => setRewardSummary(e.target.value)}
                      placeholder="เช่น ยศพิเศษ + 500 แต้มร้านค้า"
                      maxLength={120}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium">วัน-เวลาเริ่มต้น *</label>
                    <Input
                      type="datetime-local"
                      value={startsAt}
                      onChange={(e) => setStartsAt(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium">วัน-เวลาสิ้นสุด (ไม่บังคับ)</label>
                    <Input
                      type="datetime-local"
                      value={endsAt}
                      onChange={(e) => setEndsAt(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium">รายละเอียดกิจกรรม</label>
                  <Textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="อธิบายกติกา วิธีเข้าร่วม หรือกิจกรรมที่จัดในเซิร์ฟเวอร์..."
                    rows={2}
                    maxLength={500}
                  />
                </div>

                {entitlement?.allowEventReminders && (
                  <div className="space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                    <label className="text-xs font-medium text-amber-400 flex items-center gap-1.5">
                      <Bell className="h-3.5 w-3.5" />
                      Channel ID ห้องประกาศแจ้งเตือนใน Discord (สิทธิ์ Premium)
                    </label>
                    <Input
                      value={notifyChannelId}
                      onChange={(e) => setNotifyChannelId(e.target.value)}
                      placeholder="วางเลข Channel ID เพื่อให้บอทคุมะประกาศก่อนเริ่ม 30 นาที (ไม่บังคับ)"
                      maxLength={32}
                    />
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      กำลังบันทึกกิจกรรม...
                    </>
                  ) : (
                    <>
                      <Calendar className="mr-2 h-4 w-4" />
                      บันทึกกิจกรรมลงปฏิทิน
                    </>
                  )}
                </Button>
              </form>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
