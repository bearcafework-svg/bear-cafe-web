import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { useToast } from '@/hooks/use-toast';
import {
  Bell,
  Bot,
  CheckCircle2,
  ExternalLink,
  Hash,
  Loader2,
  Megaphone,
  RefreshCw,
  Send,
  Star,
  UserPlus,
  AlertTriangle,
} from 'lucide-react';

interface DiscordChannelOption {
  id: string;
  name: string;
  type: 'text' | 'announcement';
  category: string | null;
}

export interface KumaNotifyServerTarget {
  id: string;
  name: string;
  icon_url?: string | null;
  discord_id?: string | null;
  has_akari_bot?: boolean | null;
}

interface KumaNotifySettingsModalProps {
  server: KumaNotifyServerTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBotStatusSynced?: (serverId: string, hasBot: boolean) => void;
}

const KUMA_CLIENT_ID = '1538896195253178409';

export function KumaNotifySettingsModal({
  server,
  open,
  onOpenChange,
  onBotStatusSynced,
}: KumaNotifySettingsModalProps) {
  const { toast } = useToast();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingType, setTestingType] = useState<'join' | 'review' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [botInGuild, setBotInGuild] = useState<boolean | null>(null);
  const [channels, setChannels] = useState<DiscordChannelOption[]>([]);

  const [joinEnabled, setJoinEnabled] = useState(false);
  const [joinChannelId, setJoinChannelId] = useState('');
  const [joinChannelMissing, setJoinChannelMissing] = useState(false);
  const [guestClicksEnabled, setGuestClicksEnabled] = useState(false);

  const [reviewEnabled, setReviewEnabled] = useState(false);
  const [reviewChannelId, setReviewChannelId] = useState('');
  const [reviewChannelMissing, setReviewChannelMissing] = useState(false);

  const onBotStatusSyncedRef = useRef(onBotStatusSynced);
  onBotStatusSyncedRef.current = onBotStatusSynced;

  const inspectServer = useCallback(async () => {
    if (!server?.id) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase.functions.invoke('kuma-server-notify', {
        body: { action: 'inspect', server_id: server.id },
      });

      if (error || !data?.ok) {
        const msg = data?.error || (await getEdgeFunctionErrorMessage(error, 'ไม่สามารถโหลดข้อมูลบอทคุมะได้'));
        setErrorMsg(msg);
        setBotInGuild(null);
        return;
      }

      const inGuild = Boolean(data.bot_in_guild);
      setBotInGuild(inGuild);
      if (Boolean(server.has_akari_bot) !== inGuild) {
        onBotStatusSyncedRef.current?.(server.id, inGuild);
      }

      const fetchedChannels: DiscordChannelOption[] = Array.isArray(data.channels)
        ? data.channels
        : [];
      setChannels(fetchedChannels);

      const channelIdSet = new Set(fetchedChannels.map((c) => c.id));
      const settings = data.settings || {};
      const savedJoinCh = settings.notify_join_channel_id || '';
      const savedReviewCh = settings.notify_review_channel_id || '';

      const joinMissing = Boolean(savedJoinCh && !channelIdSet.has(savedJoinCh));
      const reviewMissing = Boolean(savedReviewCh && !channelIdSet.has(savedReviewCh));

      setJoinEnabled(Boolean(savedJoinCh));
      setJoinChannelId(joinMissing ? '' : savedJoinCh);
      setJoinChannelMissing(joinMissing);
      setGuestClicksEnabled(Boolean(settings.notify_join_guest_clicks));

      setReviewEnabled(Boolean(savedReviewCh));
      setReviewChannelId(reviewMissing ? '' : savedReviewCh);
      setReviewChannelMissing(reviewMissing);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเชื่อมต่อ');
    } finally {
      setLoading(false);
    }
  }, [server?.id, server?.has_akari_bot]);

  useEffect(() => {
    if (open && server?.id) {
      inspectServer();
    }
  }, [open, server?.id, inspectServer]);

  const handleTestSend = async (type: 'join' | 'review') => {
    if (!server?.id) return;
    const channelId = type === 'join' ? joinChannelId : reviewChannelId;
    if (!channelId) {
      toast({
        title: 'กรุณาเลือกห้องก่อน',
        description: 'เลือกห้องปลายทางที่ต้องการให้บอทคุมะส่งแจ้งเตือนก่อนกดทดสอบครับ',
        variant: 'destructive',
      });
      return;
    }

    setTestingType(type);
    try {
      const { data, error } = await supabase.functions.invoke('kuma-server-notify', {
        body: {
          action: 'test',
          server_id: server.id,
          channel_id: channelId,
          type,
        },
      });

      if (error || !data?.ok) {
        const msg = data?.error || (await getEdgeFunctionErrorMessage(error, 'ส่งข้อความทดสอบไม่สำเร็จ'));
        toast({
          title: 'ส่งทดสอบไม่สำเร็จ',
          description: msg,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: 'ส่งข้อความทดสอบแล้ว!',
        description: 'ลองตรวจสอบในห้อง Discord ที่เลือกได้เลยครับ',
      });
    } catch (err) {
      toast({
        title: 'เกิดข้อผิดพลาด',
        description: err instanceof Error ? err.message : 'ไม่สามารถส่งข้อความทดสอบได้',
        variant: 'destructive',
      });
    } finally {
      setTestingType(null);
    }
  };

  const handleSave = async () => {
    if (!server?.id) return;
    if (joinEnabled && !joinChannelId) {
      toast({
        title: 'ยังไม่ได้เลือกห้องแจ้งเตือนเข้าเซิร์ฟเวอร์',
        description: 'กรุณาเลือกห้องหรือปิดสวิตช์แจ้งเตือนเข้าเซิร์ฟเวอร์ก่อนบันทึกครับ',
        variant: 'destructive',
      });
      return;
    }
    if (reviewEnabled && !reviewChannelId) {
      toast({
        title: 'ยังไม่ได้เลือกห้องแจ้งเตือนรีวิว',
        description: 'กรุณาเลือกห้องหรือปิดสวิตช์แจ้งเตือนรีวิวก่อนบันทึกครับ',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke('kuma-server-notify', {
        body: {
          action: 'save',
          server_id: server.id,
          notify_join_channel_id: joinEnabled ? joinChannelId : null,
          notify_review_channel_id: reviewEnabled ? reviewChannelId : null,
          notify_join_guest_clicks: joinEnabled ? guestClicksEnabled : false,
        },
      });

      if (error || !data?.ok) {
        const msg = data?.error || (await getEdgeFunctionErrorMessage(error, 'บันทึกการตั้งค่าไม่สำเร็จ'));
        toast({
          title: 'บันทึกไม่สำเร็จ',
          description: msg,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: 'บันทึกการตั้งค่าแจ้งเตือนแล้ว',
        description: `อัปเดตห้องแจ้งเตือนของ ${server.name} เรียบร้อยครับ`,
      });
      onOpenChange(false);
    } catch (err) {
      toast({
        title: 'เกิดข้อผิดพลาด',
        description: err instanceof Error ? err.message : 'ไม่สามารถบันทึกการตั้งค่าได้',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const inviteUrl = `https://discord.com/oauth2/authorize?client_id=${KUMA_CLIENT_ID}&permissions=8&scope=bot%20applications.commands${
    server?.discord_id ? `&guild_id=${server.discord_id}` : ''
  }`;

  const renderChannelLabel = (ch: DiscordChannelOption) =>
    ch.category ? `${ch.category} / #${ch.name}` : `#${ch.name}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="
          max-w-lg w-[95vw] max-h-[90vh] overflow-y-auto p-0
          bg-[#FFFDF9] dark:bg-[#15110E]
          border border-[#EBDCD0] dark:border-[#2C221D]
          shadow-2xl rounded-3xl
        "
      >
        {/* Header */}
        <div className="p-5 sm:p-6 pb-4 bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-transparent border-b border-[#EBDCD0]/60 dark:border-[#2C221D]/60">
          <div className="flex items-start justify-between gap-3 pr-6">
            <div className="flex items-center gap-3 min-w-0">
              {server?.icon_url ? (
                <img
                  src={server.icon_url}
                  alt={server.name}
                  className="w-11 h-11 rounded-2xl object-cover border-2 border-white/80 dark:border-[#2C221D] shadow-md shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <DialogTitle className="text-base sm:text-lg font-bold text-foreground truncate">
                  ตั้งค่าแจ้งเตือนบอทคุมะ
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground truncate mt-0.5">
                  {server?.name || 'เซิร์ฟเวอร์ของคุณ'}
                </DialogDescription>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={inspectServer}
              disabled={loading}
              className="h-9 w-9 rounded-xl shrink-0 border-[#EBDCD0] dark:border-[#2C221D]"
              title="ตรวจสอบสถานะบอทและรีเฟรชรายชื่อห้อง"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>

          {/* Live Bot Status Pill */}
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            {loading ? (
              <Badge className="bg-muted text-muted-foreground border border-border text-xs font-medium px-2.5 py-0.5 rounded-full gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                กำลังตรวจสอบบอทคุมะในเซิร์ฟเวอร์...
              </Badge>
            ) : botInGuild === true ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-semibold px-2.5 py-0.5 rounded-full gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                บอทคุมะอยู่ในเซิร์ฟเวอร์แล้ว ({channels.length} ห้อง)
              </Badge>
            ) : botInGuild === false ? (
              <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35 text-xs font-semibold px-2.5 py-0.5 rounded-full gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                ยังไม่พบบอทคุมะในเซิร์ฟเวอร์นี้
              </Badge>
            ) : null}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4">
          {errorMsg && (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs sm:text-sm text-destructive flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">ไม่สามารถตรวจสอบข้อมูลได้</p>
                <p className="opacity-90">{errorMsg}</p>
              </div>
            </div>
          )}

          {loading && botInGuild === null ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-muted-foreground text-sm">
              <Loader2 className="w-7 h-7 animate-spin text-primary" />
              <span>กำลังเชื่อมต่อ Discord เพื่อตรวจสอบบอทคุมะและดึงรายชื่อห้อง...</span>
            </div>
          ) : botInGuild === false ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 sm:p-5 space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <Bot className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="font-semibold text-sm sm:text-base text-foreground">
                  เชิญบอทคุมะเข้าเซิร์ฟเวอร์ก่อนตั้งค่า
                </h4>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  ระบบต้องใช้บอทคุมะในการตรวจจับสมาชิกเข้าเซิร์ฟเวอร์จริงและส่งแจ้งเตือนลงห้อง Discord ของคุณ
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1">
                <Button
                  type="button"
                  onClick={() => window.open(inviteUrl, '_blank', 'noopener,noreferrer')}
                  className="w-full sm:w-auto rounded-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-1.5"
                >
                  <ExternalLink className="w-4 h-4" />
                  เชิญบอทคุมะเข้าเซิร์ฟเวอร์
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={inspectServer}
                  className="w-full sm:w-auto rounded-full gap-1.5"
                >
                  <RefreshCw className="w-4 h-4" />
                  เชิญแล้ว ตรวจสอบอีกครั้ง
                </Button>
              </div>
            </div>
          ) : botInGuild === true ? (
            <>
              {/* Card 1: Join Notification */}
              <div className="rounded-2xl border border-[#EBDCD0] dark:border-[#2C221D] bg-card/60 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <UserPlus className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        แจ้งเตือนสมาชิกเข้าเซิร์ฟเวอร์
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
                        แจ้งเตือนเมื่อสมาชิกกดเข้าร่วมจากหน้าเว็บและเข้าเซิร์ฟเวอร์จริง (ยืนยันผ่านบอทคุมะ)
                      </p>
                    </div>
                  </div>
                  <Switch checked={joinEnabled} onCheckedChange={setJoinEnabled} />
                </div>

                {joinEnabled && (
                  <div className="space-y-3 pt-2 border-t border-dashed border-border/70">
                    {joinChannelMissing && !joinChannelId && (
                      <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        ห้องเดิมที่ตั้งไว้ไม่พบหรือถูกลบแล้ว กรุณาเลือกห้องใหม่
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <Select
                        value={joinChannelId}
                        onValueChange={(val) => {
                          setJoinChannelId(val);
                          setJoinChannelMissing(false);
                        }}
                      >
                        <SelectTrigger className="flex-1 rounded-xl h-10 text-xs sm:text-sm">
                          <SelectValue placeholder="เลือกห้องสำหรับส่งแจ้งเตือนเข้าเซิร์ฟ..." />
                        </SelectTrigger>
                        <SelectContent className="max-h-64 rounded-xl">
                          {channels.map((ch) => (
                            <SelectItem key={ch.id} value={ch.id} className="text-xs sm:text-sm">
                              <span className="inline-flex items-center gap-1.5">
                                {ch.type === 'announcement' ? (
                                  <Megaphone className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                ) : (
                                  <Hash className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                )}
                                <span className="truncate">{renderChannelLabel(ch)}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleTestSend('join')}
                        disabled={!joinChannelId || testingType !== null}
                        className="h-10 px-3 rounded-xl shrink-0 gap-1.5 text-xs"
                      >
                        {testingType === 'join' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        ทดสอบ
                      </Button>
                    </div>

                    {/* Guest Click Optional Toggle (Option 2) */}
                    <div className="flex items-start justify-between gap-3 rounded-xl bg-muted/40 border border-border/50 p-3">
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-foreground">
                          แจ้งเตือนเมื่อผู้เยี่ยมชม (ไม่ได้ล็อกอิน) กดปุ่มเข้าดิสคอร์ดด้วย
                        </p>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          หากปิดไว้ ระบบจะแจ้งเตือนเฉพาะคนที่ล็อกอินและยืนยันว่าเข้าเซิร์ฟเวอร์จริงเท่านั้น (ไม่แจ้งเตือนหลอก)
                        </p>
                      </div>
                      <Switch
                        checked={guestClicksEnabled}
                        onCheckedChange={setGuestClicksEnabled}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground/90 leading-relaxed">
                      💡 หากต้องการทดสอบให้กดปุ่ม <strong>ทดสอบ</strong> ด้านบน (การกดปุ่มเข้าดิสคอร์ดด้วยบัญชีที่อยู่ในเซิร์ฟเวอร์อยู่แล้วจะไม่แจ้งเตือนซ้ำ)
                    </p>
                  </div>
                )}
              </div>

              {/* Card 2: Review Notification */}
              <div className="rounded-2xl border border-[#EBDCD0] dark:border-[#2C221D] bg-card/60 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Star className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        แจ้งเตือนรีวิวใหม่บนเว็บไซต์
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
                        ส่งแจ้งเตือนคะแนนดาวและข้อความรีวิวเข้าห้องทันทีที่มีคนรีวิวเซิร์ฟเวอร์ของคุณ
                      </p>
                    </div>
                  </div>
                  <Switch checked={reviewEnabled} onCheckedChange={setReviewEnabled} />
                </div>

                {reviewEnabled && (
                  <div className="space-y-2 pt-2 border-t border-dashed border-border/70">
                    {reviewChannelMissing && !reviewChannelId && (
                      <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        ห้องเดิมที่ตั้งไว้ไม่พบหรือถูกลบแล้ว กรุณาเลือกห้องใหม่
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <Select
                        value={reviewChannelId}
                        onValueChange={(val) => {
                          setReviewChannelId(val);
                          setReviewChannelMissing(false);
                        }}
                      >
                      <SelectTrigger className="flex-1 rounded-xl h-10 text-xs sm:text-sm">
                        <SelectValue placeholder="เลือกห้องสำหรับส่งแจ้งเตือนรีวิว..." />
                      </SelectTrigger>
                      <SelectContent className="max-h-64 rounded-xl">
                        {channels.map((ch) => (
                          <SelectItem key={ch.id} value={ch.id} className="text-xs sm:text-sm">
                            <span className="inline-flex items-center gap-1.5">
                              {ch.type === 'announcement' ? (
                                <Megaphone className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              ) : (
                                <Hash className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                              )}
                              <span className="truncate">{renderChannelLabel(ch)}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleTestSend('review')}
                      disabled={!reviewChannelId || testingType !== null}
                      className="h-10 px-3 rounded-xl shrink-0 gap-1.5 text-xs"
                    >
                      {testingType === 'review' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      ทดสอบ
                    </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Save Actions */}
              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={saving}
                  className="rounded-full"
                >
                  ยกเลิก
                </Button>
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="rounded-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-6 gap-1.5"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  บันทึกการตั้งค่า
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
