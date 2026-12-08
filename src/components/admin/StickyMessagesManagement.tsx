import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AdminPageSection,
  AdminToolbar,
  AdminSearch,
  AdminDataTable,
  AdminTable,
  AdminTableHeader,
  AdminTableBody,
  AdminTableRow,
  AdminTableHead,
  AdminTableCell,
  AdminStatusBadge,
  AdminConfirmDialog,
  AdminSkeletonTable,
  AdminEmptyState,
} from '@/components/admin/ui';
import {
  Pin,
  Plus,
  Trash2,
  Edit,
  Search,
  RefreshCw,
  Loader2,
  FileCode,
  Copy,
  Sparkles,
  Server,
  Hash,
  Clock,
  Send,
  Sliders,
  CheckCircle2,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface StickyChannel {
  channel_id: string;
  delay_ms: number;
  payload: any;
  refresh_trigger: number;
  created_at: string;
  updated_at: string;
}

interface DiscordChannel {
  id: string;
  name: string;
  parent_id: string | null;
  position: number;
  topic: string | null;
  nsfw: boolean;
  guild_id?: string;
}

interface GuildInfo {
  id: string;
  name: string;
  badge: string;
  badgeColor: string;
  iconEmoji: string;
}

// ─── Known Guilds Configuration ───────────────────────────────────────────────

const SUPPORTED_GUILDS: GuildInfo[] = [
  {
    id: '1144251788493602848',
    name: '♡ ⸝⸝ 𝓑𝓮𝓪𝓻 𝓬𝓪𝓯𝓮 🐻𐙚',
    badge: 'เซิร์ฟเวอร์หลัก (Main)',
    badgeColor: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
    iconEmoji: '🐻',
  },
  {
    id: '1536199707922141254',
    name: 'ห้องฮีลใจ (HealJai)',
    badge: 'ฮีลใจ & บริการ',
    badgeColor: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
    iconEmoji: '🌿',
  },
];

const AI_PROMPT_TEXT = `คุณเป็น AI ผู้เชี่ยวชาญด้าน Discord API และโครงสร้าง Discord Components v2 
หน้าที่ของคุณคือรับข้อความ JSON ดิบของ Discord Component v2 ที่ส่งมาให้ แล้วทำการจัดรูปแบบ (Format) และแก้ไขข้อบกพร่องให้ได้โครงสร้าง JSON ที่ถูกต้องตามมาตรฐาน เพื่อสามารถใช้งานร่วมกับคำสั่ง \`channel.send()\` ของบอทได้ทันทีโดยไม่มีข้อผิดพลาด (Error)

กรุณาแปลงข้อมูลตามกฎด้านล่างนี้อย่างเคร่งครัด:

1. **ลบส่วนห่อหุ้มที่ไม่เกี่ยวข้อง (Wrapper & Metadata)**:
   - ดึงคีย์ \`flags\` และ \`components\` ออกมาจากภายใต้คีย์ \`"data"\` หรือคีย์อื่น ๆ ขึ้นมาอยู่ที่ระดับสูงสุด (Root Level)
   - ลบคีย์ \`"_id"\` หรือคีย์อื่น ๆ ที่ไม่ได้เป็นค่ามาตรฐานของ Discord Message Payload ออกไป

2. **แก้ไขข้อผิดพลาดทางเทคนิคของปุ่มลิงก์ (Link Button - Style 5)**:
   - ตรวจสอบปุ่มใดก็ตามที่มี \`"type": 2\` และ \`"style": 5\` (Link Button)
   - **ต้องทำการลบคีย์ \`"custom_id"\` ออกจากปุ่มเหล่านั้นเสมอ** (เนื่องจาก Discord API จะไม่อนุญาตให้ระบุ custom_id ในปุ่มลิงก์ และจะเกิด Error ทันทีถ้าส่งไป)

3. **ตรวจสอบความสมบูรณ์ของ JSON**:
   - ตรวจสอบว่าอักขระพิเศษในเนื้อหาข้อความ เช่น เครื่องหมายอัญประกาศคู่ (\`"\`), การเว้นวรรค, การขึ้นบรรทัดใหม่ (\`\\n\`), หรือสัญลักษณ์ต่าง ๆ ได้รับการ Escape ไว้อย่างถูกต้องจนส่งผลให้ JSON นั้นสมบูรณ์ 100% (Valid JSON)

4. **คงรูปแบบตัวแปรและข้อมูลเฉพาะตัวเอาไว้**:
   - ห้ามดัดแปลงหรือลบตัวแปร เช่น \`<@0>\`, \`x เม็ด\`, หรือเครื่องหมายอีโมจิของ Discord (เช่น \`<:bee20000:1256669436350562355>\`) ให้อยู่ในตำแหน่งเดิมเหมือนต้นฉบับทุกประการ

เมื่อเข้าใจกติกาแล้ว กรุณาแปลงข้อมูล JSON ต่อไปนี้ให้เสร็จสิ้นและให้ผลลัพธ์เฉพาะโค้ด JSON ที่ถูกต้องเท่านั้น:

[ใส่ข้อความ JSON ดิบของคุณตรงนี้]`;

const DELAY_PRESETS = [
  { label: '3 วินาที', value: 3000 },
  { label: '6 วินาที (แนะนำ)', value: 6000 },
  { label: '10 วินาที', value: 10000 },
  { label: '15 วินาที', value: 15000 },
  { label: '30 วินาที', value: 30000 },
];

export function StickyMessagesManagement() {
  const { toast } = useToast();

  // State
  const [stickyList, setStickyList] = useState<StickyChannel[]>([]);
  const [channelsByGuild, setChannelsByGuild] = useState<Record<string, DiscordChannel[]>>({
    '1144251788493602848': [],
    '1536199707922141254': [],
  });
  const [loading, setLoading] = useState(true);
  const [loadingChannels, setLoadingChannels] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<string>('1144251788493602848');

  // Dialog controls
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StickyChannel | null>(null);
  const [previewTarget, setPreviewTarget] = useState<StickyChannel | null>(null);

  // Form states
  const [formGuildId, setFormGuildId] = useState<string>('1144251788493602848');
  const [formChannelId, setFormChannelId] = useState('');
  const [formDelayMs, setFormDelayMs] = useState(6000);
  const [formPayloadStr, setFormPayloadStr] = useState('');
  const [editingTarget, setEditingTarget] = useState<StickyChannel | null>(null);
  const [channelSearch, setChannelSearch] = useState('');

  // Flattened channel list for easy lookup
  const allChannelsMap = useMemo(() => {
    const map = new Map<string, { channel: DiscordChannel; guildId: string }>();
    Object.entries(channelsByGuild).forEach(([guildId, list]) => {
      list.forEach((ch) => {
        map.set(ch.id, { channel: ch, guildId });
      });
    });
    return map;
  }, [channelsByGuild]);

  // Fetch sticky messages from Supabase DB
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('sticky_channels' as any)
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setStickyList((data as any) || []);
    } catch (err: any) {
      console.error('Error fetching sticky list:', err);
      toast({
        title: 'เกิดข้อผิดพลาด',
        description: 'ไม่สามารถโหลดข้อมูลข้อความติดหนึบได้',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Sync channels for a specific guild via Edge Function
  const syncGuildChannels = useCallback(async (guildId: string, silent = false) => {
    try {
      if (!silent) {
        setLoadingChannels((prev) => ({ ...prev, [guildId]: true }));
      }
      const requestBody: Record<string, any> = { guild_id: guildId };
      const { data, error } = await supabase.functions.invoke('sync-discord-channels', {
        body: requestBody,
      });
      if (error) throw error;
      if (data?.channels) {
        const mappedChannels: DiscordChannel[] = data.channels.map((ch: any) => ({
          ...ch,
          guild_id: guildId,
        }));
        setChannelsByGuild((prev) => ({
          ...prev,
          [guildId]: mappedChannels,
        }));
        if (!silent) {
          const gInfo = SUPPORTED_GUILDS.find((g) => g.id === guildId);
          toast({
            title: 'ซิงค์สำเร็จ',
            description: `ดึงข้อมูลช่องแชทจาก ${gInfo?.name || guildId} จำนวน ${data.channels.length} ช่องเรียบร้อยแล้วค่ะ`,
          });
        }
      }
    } catch (error: unknown) {
      console.error(`Error syncing channels for guild ${guildId}:`, error);
      if (!silent) {
        toast({
          title: 'เกิดข้อผิดพลาดในการซิงค์',
          description: await getEdgeFunctionErrorMessage(error, 'ไม่สามารถดึงข้อมูลแชนเนล Discord ได้'),
          variant: 'destructive',
        });
      }
    } finally {
      if (!silent) {
        setLoadingChannels((prev) => ({ ...prev, [guildId]: false }));
      }
    }
  }, [toast]);

  // Initial load
  useEffect(() => {
    fetchData();
    // Sync all supported guilds in parallel on startup
    SUPPORTED_GUILDS.forEach((g) => {
      syncGuildChannels(g.id, true);
    });
  }, [fetchData, syncGuildChannels]);

  // Helper to resolve guild info from channel ID
  const getChannelGuildInfo = (channelId: string): { guild: GuildInfo | null; channelName: string } => {
    const lookup = allChannelsMap.get(channelId);
    if (lookup) {
      const g = SUPPORTED_GUILDS.find((sg) => sg.id === lookup.guildId) || null;
      return { guild: g, channelName: lookup.channel.name };
    }
    // Fallback heuristic: check if any guild has it or guess
    return { guild: null, channelName: channelId };
  };

  // Filter sticky list by active tab and search query
  const filteredStickyList = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    return stickyList.filter((item) => {
      const { guild, channelName } = getChannelGuildInfo(item.channel_id);

      // Server Tab filter
      if (selectedTab !== 'all') {
        const itemGuildId = guild?.id;
        // If channel is found in active tab guild, include it
        if (itemGuildId) {
          if (itemGuildId !== selectedTab) return false;
        } else {
          // If not synced yet, keep in 'all' or show under fallback
          if (selectedTab !== '1144251788493602848' && selectedTab !== '1536199707922141254') {
            return false;
          }
        }
      }

      // Search query filter
      if (!q) return true;

      const payloadStr = JSON.stringify(item.payload || {}).toLowerCase();
      return (
        item.channel_id.includes(q) ||
        channelName.toLowerCase().includes(q) ||
        (guild?.name.toLowerCase().includes(q) ?? false) ||
        payloadStr.includes(q)
      );
    });
  }, [stickyList, selectedTab, searchQuery, allChannelsMap]);

  // Counts per guild
  const countsByGuild = useMemo(() => {
    const counts: Record<string, number> = {
      all: stickyList.length,
      '1144251788493602848': 0,
      '1536199707922141254': 0,
    };

    stickyList.forEach((item) => {
      const { guild } = getChannelGuildInfo(item.channel_id);
      if (guild && counts[guild.id] !== undefined) {
        counts[guild.id]++;
      } else {
        // Default to Bear Cafe if unsure or not yet indexed
        counts['1144251788493602848']++;
      }
    });

    return counts;
  }, [stickyList, allChannelsMap]);

  // Form filtered channels for creating dialog
  const formAvailableChannels = useMemo(() => {
    const list = channelsByGuild[formGuildId] || [];
    const q = channelSearch.toLowerCase().trim();
    if (!q) return list;
    return list.filter((ch) => ch.name.toLowerCase().includes(q) || ch.id.includes(q));
  }, [channelsByGuild, formGuildId, channelSearch]);

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(AI_PROMPT_TEXT);
    toast({
      title: 'คัดลอกคำสั่งเรียบร้อย',
      description: 'สามารถนำ Prompt นี้ไปวางใน ChatGPT/Gemini เพื่อจัดฟอร์แมต JSON ได้เลยค่ะ',
    });
  };

  const validateForm = (): { payloadObj: any } | null => {
    if (!formChannelId.trim()) {
      toast({ title: 'กรุณาเลือกช่องแชทเป้าหมาย', variant: 'destructive' });
      return null;
    }
    if (formDelayMs < 500 || formDelayMs > 300000) {
      toast({ title: 'ดีเลย์ต้องอยู่ระหว่าง 500ms - 300,000ms', variant: 'destructive' });
      return null;
    }
    try {
      const parsed = JSON.parse(formPayloadStr);
      if (!parsed.components || !Array.isArray(parsed.components)) {
        toast({
          title: 'JSON รูปแบบไม่ถูกต้อง',
          description: "จำเป็นต้องมีฟิลด์ 'components' ที่ระดับสูงสุดและต้องเป็น Array ค่ะ",
          variant: 'destructive',
        });
        return null;
      }
      return { payloadObj: parsed };
    } catch (err: any) {
      toast({
        title: 'ไวยากรณ์ JSON ไม่ถูกต้อง',
        description: `Error: ${err.message}`,
        variant: 'destructive',
      });
      return null;
    }
  };

  const handleCreate = async () => {
    const valid = validateForm();
    if (!valid) return;

    try {
      const { error } = await supabase
        .from('sticky_channels' as any)
        .insert({
          channel_id: formChannelId.trim(),
          delay_ms: formDelayMs,
          payload: valid.payloadObj,
        });

      if (error) {
        if (error.code === '23505') {
          toast({
            title: 'ห้องนี้ได้รับการตั้งค่าไปแล้ว',
            description: 'กรุณาเลือกห้องอื่นหรือทำการแก้ไขแผ่นป้ายเดิมแทนค่ะ',
            variant: 'destructive',
          });
        } else {
          throw error;
        }
        return;
      }

      toast({ title: 'สำเร็จ', description: 'สร้างการตั้งค่าข้อความติดหนึบเรียบร้อยแล้วค่ะ' });
      setCreateDialogOpen(false);
      resetForm();
      fetchData();
    } catch (error: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    }
  };

  const handleEdit = async () => {
    if (!editingTarget) return;
    const valid = validateForm();
    if (!valid) return;

    try {
      const { error } = await supabase
        .from('sticky_channels' as any)
        .update({
          delay_ms: formDelayMs,
          payload: valid.payloadObj,
          updated_at: new Date().toISOString(),
        })
        .eq('channel_id', editingTarget.channel_id);

      if (error) throw error;

      toast({ title: 'สำเร็จ', description: 'อัปเดตการตั้งค่าข้อความติดหนึบเรียบร้อยแล้วค่ะ' });
      setEditDialogOpen(false);
      resetForm();
      fetchData();
    } catch (error: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const { error } = await supabase
        .from('sticky_channels' as any)
        .delete()
        .eq('channel_id', deleteTarget.channel_id);

      if (error) throw error;
      toast({ title: 'ลบสำเร็จ', description: 'ลบแผงป้ายติดหนึบเรียบร้อยแล้วค่ะ' });
      setDeleteTarget(null);
      fetchData();
    } catch (err: any) {
      toast({ title: 'เกิดข้อผิดพลาด', description: err.message, variant: 'destructive' });
    }
  };

  const openEditDialog = (item: StickyChannel) => {
    const { guild } = getChannelGuildInfo(item.channel_id);
    setEditingTarget(item);
    setFormGuildId(guild?.id || '1144251788493602848');
    setFormChannelId(item.channel_id);
    setFormDelayMs(item.delay_ms);
    setFormPayloadStr(JSON.stringify(item.payload, null, 2));
    setEditDialogOpen(true);
  };

  const handleForceRefresh = async (item: StickyChannel) => {
    try {
      const nextTrigger = (item.refresh_trigger || 0) + 1;
      const { error } = await supabase
        .from('sticky_channels' as any)
        .update({
          refresh_trigger: nextTrigger,
          updated_at: new Date().toISOString(),
        })
        .eq('channel_id', item.channel_id);

      if (error) throw error;
      const { channelName } = getChannelGuildInfo(item.channel_id);
      toast({
        title: 'ส่งสัญญาณรีเฟรชบอร์ดแล้ว',
        description: `บอทกำลังลบป้ายเก่าและสร้างบอร์ดใหม่ในช่อง #${channelName} ทันทีค่ะ`,
      });
      fetchData();
    } catch (err: any) {
      toast({
        title: 'เกิดข้อผิดพลาด',
        description: err.message,
        variant: 'destructive',
      });
    }
  };

  const resetForm = () => {
    setFormGuildId(selectedTab !== 'all' ? selectedTab : '1144251788493602848');
    setFormChannelId('');
    setFormDelayMs(6000);
    setFormPayloadStr('');
    setEditingTarget(null);
    setChannelSearch('');
  };

  const openCreateDialogWithCurrentGuild = () => {
    resetForm();
    if (selectedTab !== 'all') {
      setFormGuildId(selectedTab);
    }
    setCreateDialogOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* ─── Header Section ─── */}
      <div className="rounded-[var(--admin-radius-section)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-5 sm:p-6 shadow-sm">
        <AdminToolbar
          title={
            <span className="flex items-center gap-2 flex-wrap">
              <Pin className="w-5 h-5 text-[var(--admin-accent-primary)] rotate-45" />
              <span>จัดการข้อความติดหนึบ (Sticky Messages)</span>
              <AdminStatusBadge variant="warning">
                {stickyList.length} แผงที่ตั้งค่า
              </AdminStatusBadge>
            </span>
          }
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  fetchData();
                  SUPPORTED_GUILDS.forEach((g) => syncGuildChannels(g.id, false));
                }}
                disabled={loading || Object.values(loadingChannels).some(Boolean)}
                className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] text-[var(--admin-text-secondary)] cursor-pointer"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', (loading || Object.values(loadingChannels).some(Boolean)) && 'animate-spin')} />
                ซิงค์ข้อมูลทั้งหมด
              </Button>
              <Button
                onClick={openCreateDialogWithCurrentGuild}
                size="sm"
                className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] font-semibold cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                เพิ่มแผงติดหนึบใหม่
              </Button>
            </div>
          }
        />
        <p className="text-xs text-[var(--admin-text-muted)] mt-2">
          ระบบปักหมุดข้อความแผงควบคุม (Component v2) อัตโนมัติท้ายช่องแชท รองรับทั้งเซิร์ฟเวอร์ Bear Cafe (1144251788493602848) และ HealJai (1536199707922141254)
        </p>
      </div>

      {/* ─── Server Tabs Navigation ─── */}
      <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--admin-surface-subtle)] p-2 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)]">
          <TabsList className="bg-[var(--admin-surface-card)] p-1 rounded-[var(--admin-radius-control)] h-auto border border-[var(--admin-border-default)] flex-wrap">
            <TabsTrigger
              value="1144251788493602848"
              className="gap-2 h-8 px-3.5 rounded-[var(--admin-radius-control)] text-xs font-semibold data-[state=active]:bg-[var(--admin-accent-primary)] data-[state=active]:text-white transition-all cursor-pointer"
            >
              <span>🐻</span>
              <span>Bear Cafe (เซิร์ฟเวอร์หลัก)</span>
              <Badge variant="secondary" className="text-xs px-1.5 py-0 h-5 font-semibold bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)]">
                {countsByGuild['1144251788493602848'] ?? 0}
              </Badge>
            </TabsTrigger>

            <TabsTrigger
              value="1536199707922141254"
              className="gap-2 h-8 px-3.5 rounded-[var(--admin-radius-control)] text-xs font-semibold data-[state=active]:bg-[var(--admin-status-danger-text)] data-[state=active]:text-white transition-all cursor-pointer"
            >
              <span>🌿</span>
              <span>ห้องฮีลใจ (HealJai)</span>
              <Badge variant="secondary" className="text-xs px-1.5 py-0 h-5 font-semibold bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger-text)]">
                {countsByGuild['1536199707922141254'] ?? 0}
              </Badge>
            </TabsTrigger>

            <TabsTrigger
              value="all"
              className="gap-2 h-8 px-3.5 rounded-[var(--admin-radius-control)] text-xs font-semibold data-[state=active]:bg-[var(--admin-text-primary)] data-[state=active]:text-[var(--admin-surface-card)] transition-all cursor-pointer"
            >
              <span>🌐</span>
              <span>ทั้งหมด</span>
              <Badge variant="secondary" className="text-xs px-1.5 py-0 h-5 font-semibold bg-[var(--admin-surface-subtle)] text-[var(--admin-text-primary)]">
                {countsByGuild.all}
              </Badge>
            </TabsTrigger>
          </TabsList>

          {/* Search bar inside toolbar */}
          <AdminSearch
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="ค้นหาชื่อห้อง, Channel ID, เนื้อหา..."
            className="w-full sm:w-72"
          />
        </div>

        {/* ─── Content Table / List ─── */}
        <div className="mt-4">
          <AdminPageSection className="overflow-hidden">
            {loading ? (
              <AdminSkeletonTable rows={4} cols={4} />
            ) : filteredStickyList.length === 0 ? (
              <AdminEmptyState
                icon={Pin}
                title="ไม่พบข้อความติดหนึบในเซิร์ฟเวอร์นี้"
                description="ยังไม่มีการตั้งค่าแผงติดหนึบสำหรับเซิร์ฟเวอร์นี้ คลิกปุ่มด้านล่างเพื่อเริ่มสร้างได้ทันทีค่ะ"
                action={
                  <Button
                    onClick={openCreateDialogWithCurrentGuild}
                    size="sm"
                    className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    เพิ่มแผงติดหนึบในเซิร์ฟเวอร์นี้
                  </Button>
                }
              />
            ) : (
              <AdminDataTable>
                <AdminTable>
                  <AdminTableHeader>
                    <AdminTableRow>
                      <AdminTableHead className="font-semibold text-xs py-3.5 pl-6">
                        เซิร์ฟเวอร์ & ช่องแชท Discord
                      </AdminTableHead>
                      <AdminTableHead className="font-semibold text-xs text-center w-40">
                        เวลารอปักใหม่ (Delay)
                      </AdminTableHead>
                      <AdminTableHead className="font-semibold text-xs text-center w-40">
                        โครงสร้าง JSON
                      </AdminTableHead>
                      <AdminTableHead className="font-semibold text-xs text-right pr-6 w-36">
                        จัดการ
                      </AdminTableHead>
                    </AdminTableRow>
                  </AdminTableHeader>
                  <AdminTableBody>
                    {filteredStickyList.map((item) => {
                      const { guild, channelName } = getChannelGuildInfo(item.channel_id);

                      return (
                        <AdminTableRow key={item.channel_id}>
                          {/* Server & Channel info */}
                          <AdminTableCell className="pl-6 py-4">
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    'text-xs font-semibold px-2.5 py-0.5 rounded-full border',
                                    guild?.badgeColor || 'bg-[var(--admin-surface-subtle)] text-[var(--admin-text-secondary)] border-[var(--admin-border-default)]'
                                  )}
                                >
                                  <span className="mr-1">{guild?.iconEmoji || '🌐'}</span>
                                  {guild?.name || 'ไม่ทราบเซิร์ฟเวอร์'}
                                </Badge>

                                <div className="flex items-center gap-1 font-semibold text-sm text-[var(--admin-text-primary)]">
                                  <Hash className="w-4 h-4 text-[var(--admin-accent-primary)] shrink-0" />
                                  <span>{channelName}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 text-xs font-mono text-[var(--admin-text-muted)]">
                                <span>ID: {item.channel_id}</span>
                                {item.refresh_trigger > 0 && (
                                  <span className="text-xs text-[var(--admin-status-warning-text)] font-sans">
                                    (ส่งใหม่แล้ว {item.refresh_trigger} ครั้ง)
                                  </span>
                                )}
                              </div>
                            </div>
                          </AdminTableCell>

                          {/* Delay */}
                          <AdminTableCell className="text-center py-4">
                            <div className="inline-flex flex-col items-center bg-[var(--admin-surface-subtle)] px-3 py-1.5 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)]">
                              <span className="font-semibold text-xs text-[var(--admin-text-primary)]">
                                {(item.delay_ms / 1000).toFixed(1)} วินาที
                              </span>
                              <span className="text-xs font-mono text-[var(--admin-text-muted)]">
                                {item.delay_ms} ms
                              </span>
                            </div>
                          </AdminTableCell>

                          {/* JSON Payload preview button */}
                          <AdminTableCell className="text-center py-4">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setPreviewTarget(item)}
                              className="h-8 gap-1.5 text-xs font-semibold text-[var(--admin-accent-primary)] border-[var(--admin-border-default)] hover:bg-[var(--admin-surface-hover)] rounded-[var(--admin-radius-control)] cursor-pointer"
                            >
                              <FileCode className="w-3.5 h-3.5" />
                              ดู JSON Payload
                            </Button>
                          </AdminTableCell>

                          {/* Actions */}
                          <AdminTableCell className="pr-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleForceRefresh(item)}
                                className="w-8 h-8 rounded-[var(--admin-radius-control)] text-[var(--admin-status-warning-text)] hover:bg-[var(--admin-status-warning-bg)] cursor-pointer"
                                title="ส่งบอร์ดใหม่เข้าช่องแชททันที (Force Resend)"
                              >
                                <Sparkles className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openEditDialog(item)}
                                className="w-8 h-8 rounded-[var(--admin-radius-control)] text-[var(--admin-accent-primary)] hover:bg-[var(--admin-surface-hover)] cursor-pointer"
                                title="แก้ไขการตั้งค่า"
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setDeleteTarget(item)}
                                className="w-8 h-8 rounded-[var(--admin-radius-control)] text-[var(--admin-status-danger-text)] hover:bg-[var(--admin-status-danger-bg)] cursor-pointer"
                                title="ลบแผงป้ายนี้"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </AdminTableCell>
                        </AdminTableRow>
                      );
                    })}
                  </AdminTableBody>
                </AdminTable>
              </AdminDataTable>
            )}
          </AdminPageSection>
        </div>
      </Tabs>

      {/* ─── Create Dialog ─── */}
      <Dialog
        open={createDialogOpen}
        onOpenChange={(open) => {
          if (!open) resetForm();
          setCreateDialogOpen(open);
        }}
      >
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-[var(--admin-radius-modal)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] text-[var(--admin-text-primary)] p-6 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[var(--admin-text-primary)] flex items-center gap-2">
              <Plus className="w-5 h-5 text-[var(--admin-accent-primary)]" />
              เพิ่มแผงข้อความติดหนึบใหม่
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              เลือกเซิร์ฟเวอร์ Discord และระบุห้องแชทเป้าหมาย พร้อมตั้งค่าโครงสร้าง Component v2 (JSON Payload)
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* 1. Server Selector */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-[var(--admin-text-secondary)]">
                1. เลือกเซิร์ฟเวอร์ Discord *
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUPPORTED_GUILDS.map((guild) => {
                  const isSelected = formGuildId === guild.id;
                  return (
                    <button
                      key={guild.id}
                      type="button"
                      onClick={() => {
                        setFormGuildId(guild.id);
                        setFormChannelId('');
                        if (!channelsByGuild[guild.id]?.length) {
                          syncGuildChannels(guild.id, false);
                        }
                      }}
                      className={cn(
                        'flex items-center gap-3 p-3 rounded-[var(--admin-radius-card)] border-2 text-left transition-all cursor-pointer',
                        isSelected
                          ? 'border-[var(--admin-accent-primary)] bg-[var(--admin-accent-primary)]/10 shadow-xs'
                          : 'border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] hover:border-[var(--admin-accent-primary)]/40'
                      )}
                    >
                      <div className="w-10 h-10 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] flex items-center justify-center text-lg border border-[var(--admin-border-default)] shrink-0 shadow-xs">
                        {guild.iconEmoji}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={cn('text-xs font-bold truncate', isSelected ? 'text-[var(--admin-accent-primary)]' : 'text-[var(--admin-text-primary)]')}>
                          {guild.name}
                        </p>
                        <p className="text-xs font-mono text-[var(--admin-text-muted)] truncate">
                          ID: {guild.id}
                        </p>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[var(--admin-accent-primary)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Channel Selector */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-[var(--admin-text-secondary)]">
                  2. เลือกช่องแชทเป้าหมาย (Discord Channel) *
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => syncGuildChannels(formGuildId, false)}
                  disabled={loadingChannels[formGuildId]}
                  className="gap-1.5 text-xs h-8 px-3 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] text-[var(--admin-text-secondary)] cursor-pointer font-semibold"
                >
                  <RefreshCw className={cn('w-3.5 h-3.5', loadingChannels[formGuildId] && 'animate-spin')} />
                  ซิงค์แชนเนลเซิร์ฟเวอร์นี้
                </Button>
              </div>

              {/* Channel List Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--admin-text-muted)] absolute left-3 top-2.5" />
                <Input
                  value={channelSearch}
                  onChange={(e) => setChannelSearch(e.target.value)}
                  placeholder="พิมพ์ค้นหาชื่อห้องหรือ ID..."
                  className="pl-9 h-9 text-xs rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
                />
              </div>

              <div className="border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] p-2 max-h-44 overflow-y-auto space-y-1 bg-[var(--admin-surface-subtle)]">
                {formAvailableChannels.length === 0 ? (
                  <div className="text-center py-6 text-xs text-[var(--admin-text-muted)]">
                    {channelsByGuild[formGuildId]?.length === 0
                      ? 'ยังไม่มีข้อมูลห้องแชท กรุณากด "ซิงค์แชนเนลเซิร์ฟเวอร์นี้" ด้านบน'
                      : 'ไม่พบช่องแชทที่ตรงกับคำค้นหา'}
                  </div>
                ) : (
                  formAvailableChannels.map((chan) => {
                    const isSelected = formChannelId === chan.id;
                    return (
                      <button
                        key={chan.id}
                        type="button"
                        onClick={() => setFormChannelId(chan.id)}
                        className={cn(
                          'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--admin-radius-control)] text-xs text-left transition-all cursor-pointer',
                          isSelected
                            ? 'bg-[var(--admin-accent-primary)] text-white font-semibold shadow-xs'
                            : 'hover:bg-[var(--admin-surface-hover)] text-[var(--admin-text-primary)]'
                        )}
                      >
                        <div className="flex items-center gap-1.5 truncate">
                          <Hash className={cn('w-3.5 h-3.5 shrink-0', isSelected ? 'text-white' : 'text-[var(--admin-accent-primary)]')} />
                          <span className="truncate">{chan.name}</span>
                        </div>
                        <span className={cn('text-xs font-mono shrink-0', isSelected ? 'text-white/80' : 'text-[var(--admin-text-muted)]')}>
                          {chan.id}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* 3. Delay ms & Presets */}
            <div className="space-y-2 pt-1">
              <Label htmlFor="create_delay" className="text-xs font-semibold text-[var(--admin-text-secondary)]">
                3. ระยะเวลารอก่อนปักข้อความใหม่ (Delay) *
              </Label>
              <div className="flex items-center gap-2 flex-wrap">
                <Input
                  id="create_delay"
                  type="number"
                  min="500"
                  max="300000"
                  value={formDelayMs}
                  onChange={(e) => setFormDelayMs(parseInt(e.target.value) || 0)}
                  className="rounded-[var(--admin-radius-control)] w-32 h-9 text-xs font-semibold bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
                />
                <span className="text-xs text-[var(--admin-text-muted)] font-medium">
                  มิลลิวินาที (ms) — เช่น 6,000 ms = 6 วินาที
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {DELAY_PRESETS.map((p) => (
                  <Button
                    key={p.value}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFormDelayMs(p.value)}
                    className={cn(
                      'h-8 px-3 text-xs font-semibold rounded-[var(--admin-radius-control)] cursor-pointer border-[var(--admin-border-default)]',
                      formDelayMs === p.value ? 'bg-[var(--admin-accent-primary)] text-white border-[var(--admin-accent-primary)]' : ''
                    )}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* 4. JSON Payload */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <Label htmlFor="create_payload" className="text-xs font-semibold text-[var(--admin-text-secondary)]">
                  4. ข้อความ Component v2 (JSON Payload) *
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyPrompt}
                  className="gap-1.5 text-xs h-8 px-3 border-[var(--admin-status-warning-border)] bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)] hover:opacity-90 font-semibold rounded-[var(--admin-radius-control)] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  💡 คัดลอก Prompt แปลง JSON สำหรับ AI
                </Button>
              </div>
              <Textarea
                id="create_payload"
                value={formPayloadStr}
                onChange={(e) => setFormPayloadStr(e.target.value)}
                placeholder='{\n  "flags": 32768,\n  "components": [\n    {\n      "type": 17,\n      "components": [\n        {\n          "type": 10,\n          "content": "## <:bee20000:1256669436350562355>︲__` ข้อความตัวอย่าง `__\\nยินดีต้อนรับสู่คาเฟ่หมี!"\n        }\n      ]\n    }\n  ]\n}'
                rows={9}
                className="font-mono text-xs rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
              />
            </div>
          </div>

          <DialogFooter className="mt-4 gap-2">
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)} className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] cursor-pointer">
              ยกเลิก
            </Button>
            <Button onClick={handleCreate} className="h-9 rounded-[var(--admin-radius-control)] font-semibold cursor-pointer">
              บันทึกการตั้งค่า
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Edit Dialog ─── */}
      <Dialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          if (!open) resetForm();
          setEditDialogOpen(open);
        }}
      >
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-[var(--admin-radius-modal)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] text-[var(--admin-text-primary)] p-6 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[var(--admin-text-primary)] flex items-center gap-2">
              <Edit className="w-5 h-5 text-[var(--admin-accent-primary)]" />
              แก้ไขข้อความติดหนึบ
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              ปรับปรุงระยะเวลาหน่วง หรือโครงสร้างข้อความ Component v2 สำหรับห้องนี้
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Target Channel Info (Locked) */}
            <div className="bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-default)] p-3.5 rounded-[var(--admin-radius-card)] flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-[var(--admin-text-muted)] block">
                  ช่องแชทเป้าหมาย (แก้ไขไม่ได้)
                </span>
                <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--admin-text-primary)] mt-0.5">
                  <Hash className="w-4 h-4 text-[var(--admin-accent-primary)]" />
                  <span>{getChannelGuildInfo(formChannelId).channelName}</span>
                </div>
              </div>
              <Badge variant="outline" className="font-mono text-xs border-[var(--admin-border-default)]">
                ID: {formChannelId}
              </Badge>
            </div>

            {/* Delay ms & Presets */}
            <div className="space-y-2 pt-1">
              <Label htmlFor="edit_delay" className="text-xs font-semibold text-[var(--admin-text-secondary)]">
                ระยะเวลารอก่อนปักข้อความใหม่ (Delay) *
              </Label>
              <div className="flex items-center gap-2 flex-wrap">
                <Input
                  id="edit_delay"
                  type="number"
                  min="500"
                  max="300000"
                  value={formDelayMs}
                  onChange={(e) => setFormDelayMs(parseInt(e.target.value) || 0)}
                  className="rounded-[var(--admin-radius-control)] w-32 h-9 text-xs font-semibold bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
                />
                <span className="text-xs text-[var(--admin-text-muted)] font-medium">
                  มิลลิวินาที (ms)
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {DELAY_PRESETS.map((p) => (
                  <Button
                    key={p.value}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFormDelayMs(p.value)}
                    className={cn(
                      'h-8 px-3 text-xs font-semibold rounded-[var(--admin-radius-control)] cursor-pointer border-[var(--admin-border-default)]',
                      formDelayMs === p.value ? 'bg-[var(--admin-accent-primary)] text-white border-[var(--admin-accent-primary)]' : ''
                    )}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* JSON Payload */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <Label htmlFor="edit_payload" className="text-xs font-semibold text-[var(--admin-text-secondary)]">
                  ข้อความ Component v2 (JSON Payload) *
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyPrompt}
                  className="gap-1.5 text-xs h-8 px-3 border-[var(--admin-status-warning-border)] bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)] hover:opacity-90 font-semibold rounded-[var(--admin-radius-control)] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  💡 คัดลอก Prompt แปลง JSON สำหรับ AI
                </Button>
              </div>
              <Textarea
                id="edit_payload"
                value={formPayloadStr}
                onChange={(e) => setFormPayloadStr(e.target.value)}
                rows={10}
                className="font-mono text-xs rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-input)] border-[var(--admin-border-default)]"
              />
            </div>
          </div>

          <DialogFooter className="mt-4 gap-2">
            <Button variant="outline" onClick={() => setEditDialogOpen(false)} className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] cursor-pointer">
              ยกเลิก
            </Button>
            <Button onClick={handleEdit} className="h-9 rounded-[var(--admin-radius-control)] font-semibold cursor-pointer">
              บันทึกการแก้ไข
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Preview Dialog ─── */}
      <Dialog open={!!previewTarget} onOpenChange={() => setPreviewTarget(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-[var(--admin-radius-modal)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] text-[var(--admin-text-primary)] p-6 font-mono text-xs">
          <DialogHeader className="font-sans">
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--admin-text-primary)]">
              <FileCode className="w-5 h-5 text-[var(--admin-accent-primary)]" />
              โครงสร้างข้อความติดหนึบ (JSON Payload)
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--admin-text-muted)]">
              ช่อง: #{getChannelGuildInfo(previewTarget?.channel_id || '').channelName} ({previewTarget?.channel_id})
            </DialogDescription>
          </DialogHeader>

          {previewTarget && (
            <pre className="bg-[var(--admin-surface-subtle)] p-4 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] overflow-x-auto select-all max-h-[50vh] text-xs font-mono leading-relaxed">
              {JSON.stringify(previewTarget.payload, null, 2)}
            </pre>
          )}

          <DialogFooter className="font-sans pt-2 gap-2">
            <Button
              onClick={() => {
                if (previewTarget) {
                  navigator.clipboard.writeText(JSON.stringify(previewTarget.payload, null, 2));
                  toast({ title: 'คัดลอก JSON แล้วค่ะ' });
                }
              }}
              size="sm"
              className="gap-1.5 h-9 rounded-[var(--admin-radius-control)] font-semibold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              คัดลอก JSON
            </Button>
            <Button variant="outline" onClick={() => setPreviewTarget(null)} size="sm" className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] cursor-pointer">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Delete Confirm Dialog ─── */}
      <AdminConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="ยืนยันการลบการตั้งค่าข้อความติดหนึบ"
        description={`คุณต้องการลบแผงติดหนึบในช่องแชท #${getChannelGuildInfo(deleteTarget?.channel_id || '').channelName} (${deleteTarget?.channel_id ?? ''}) ใช่หรือไม่? บอทจะไม่ทำการส่งและปักหมุดในช่องนี้อีกต่อไป`}
        confirmLabel="ยืนยันการลบ"
        cancelLabel="ยกเลิก"
        variant="destructive"
        onConfirm={handleDelete}
      />
    </div>
  );
}
