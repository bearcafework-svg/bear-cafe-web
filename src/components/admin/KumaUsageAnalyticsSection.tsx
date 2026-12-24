import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import {
  AdminPageSection,
  AdminStatusBadge,
  AdminDataTable,
  AdminTable,
  AdminTableHeader,
  AdminTableBody,
  AdminTableHead,
  AdminTableRow,
  AdminTableCell,
  AdminEmptyState,
} from '@/components/admin/ui';
import { supabase } from '@/integrations/supabase/client';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import {
  RefreshCw,
  Terminal,
  Gamepad2,
  ShoppingBag,
  Crown,
  AlertTriangle,
  Activity,
  Server,
  LogIn,
  LogOut,
  CheckCircle2,
  TrendingUp,
} from 'lucide-react';

interface DailyMetricRow {
  stat_date: string;
  metric_type: string;
  metric_key: string;
  total_count: number;
}

interface GuildDailyStatRow {
  stat_date: string;
  guild_id: string;
  guild_name: string | null;
  commands_used: number;
  games_played: number;
  items_redeemed: number;
  active_users_count: number;
}

interface LifecycleEventRow {
  id: number;
  event_type: 'guild_join' | 'guild_leave' | 'setup_completed' | string;
  guild_id: string;
  guild_name: string | null;
  member_count: number | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

const KUMA_GAME_LABELS: Record<string, string> = {
  game_1: 'เติมคำภาษาไทย',
  game_2: 'เติมคำภาษาอังกฤษ',
  game_3: 'สุ่มโจทย์คณิตศาสตร์',
  game_4: 'ทายคำจากคำใบ้',
  game_5: 'ฟังเสียงตอบ (อังกฤษ)',
  game_6: 'พิมพ์ตามคำ (ไทย)',
  game_7: 'พิมพ์ตามคำ (อังกฤษ)',
  game_8: 'ทายคำแปล (อังกฤษ)',
  game_9: 'ทายคำแปล (ไทย)',
  game_10: 'เกมต่อคำ',
  game_11: 'ฟังเสียงตอบ (ไทย)',
  game_12: 'จริงหรือเท็จ (OX)',
  game_13: 'เรียงประโยค (อังกฤษ)',
  game_15: 'ทายธงประเทศ',
  game_16: 'นับจำนวนอีโมจิ',
  game_17: 'แก้สมการ & ลำดับคณิต',
  game_18: 'สำนวนไทย & สุภาษิต',
  game_19: 'ทายจังหวัดไทย',
  game_20: 'ทายสีจากการผสม',
};

function formatShortDate(dateStr: string) {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${Number(parts[2])}/${Number(parts[1])}`;
}

export function KumaUsageAnalyticsSection() {
  const [days, setDays] = useState<7 | 30>(7);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<DailyMetricRow[]>([]);
  const [guildStats, setGuildStats] = useState<GuildDailyStatRow[]>([]);
  const [events, setEvents] = useState<LifecycleEventRow[]>([]);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const since = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sb = supabase as any;
      const [mRes, gRes, eRes] = await Promise.all([
        sb
          .from('kuma_daily_metrics')
          .select('stat_date, metric_type, metric_key, total_count')
          .gte('stat_date', since)
          .order('stat_date', { ascending: true }),
        sb
          .from('kuma_guild_daily_stats')
          .select('stat_date, guild_id, guild_name, commands_used, games_played, items_redeemed, active_users_count')
          .gte('stat_date', since)
          .order('games_played', { ascending: false })
          .limit(300),
        sb
          .from('kuma_lifecycle_events')
          .select('id, event_type, guild_id, guild_name, member_count, metadata, created_at')
          .order('created_at', { ascending: false })
          .limit(25),
      ]);

      if (mRes.error) throw new Error(mRes.error.message);
      if (gRes.error) throw new Error(gRes.error.message);
      if (eRes.error) throw new Error(eRes.error.message);

      setMetrics((mRes.data || []) as DailyMetricRow[]);
      setGuildStats((gRes.data || []) as GuildDailyStatRow[]);
      setEvents((eRes.data || []) as LifecycleEventRow[]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const summary = useMemo(() => {
    let totalCommands = 0;
    let totalGameWins = 0;
    let totalGameWrong = 0;
    let totalRedeems = 0;
    let totalPremiumViews = 0;
    let totalErrors = 0;

    const commandMap = new Map<string, number>();
    const gameMap = new Map<string, { wins: number; wrong: number }>();
    const dailyMap = new Map<string, { date: string; label: string; commands: number; games: number }>();

    // Pre-fill every day in the selected range so the chart has zero-filled points
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const iso = new Date(d.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
      dailyMap.set(iso, { date: iso, label: formatShortDate(iso), commands: 0, games: 0 });
    }

    for (const row of metrics) {
      const cnt = Number(row.total_count) || 0;
      const dayBucket =
        dailyMap.get(row.stat_date) ||
        (() => {
          const created = {
            date: row.stat_date,
            label: formatShortDate(row.stat_date),
            commands: 0,
            games: 0,
          };
          dailyMap.set(row.stat_date, created);
          return created;
        })();

      if (row.metric_type === 'command') {
        totalCommands += cnt;
        dayBucket.commands += cnt;
        commandMap.set(row.metric_key, (commandMap.get(row.metric_key) || 0) + cnt);
      } else if (row.metric_type === 'game_win') {
        totalGameWins += cnt;
        dayBucket.games += cnt;
        const g = gameMap.get(row.metric_key) || { wins: 0, wrong: 0 };
        g.wins += cnt;
        gameMap.set(row.metric_key, g);
      } else if (row.metric_type === 'game_wrong') {
        totalGameWrong += cnt;
        dayBucket.games += cnt;
        const g = gameMap.get(row.metric_key) || { wins: 0, wrong: 0 };
        g.wrong += cnt;
        gameMap.set(row.metric_key, g);
      } else if (row.metric_type === 'store_redeem') {
        totalRedeems += cnt;
      } else if (row.metric_type === 'premium_view') {
        totalPremiumViews += cnt;
      } else if (row.metric_type === 'error') {
        totalErrors += cnt;
      }
    }

    const dailySeries = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date));

    const topCommands = [...commandMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);

    const topGames = [...gameMap.entries()]
      .map(([key, v]) => ({
        key,
        label: KUMA_GAME_LABELS[key] || key,
        wins: v.wins,
        wrong: v.wrong,
        total: v.wins + v.wrong,
        winRate: v.wins + v.wrong > 0 ? Math.round((v.wins / (v.wins + v.wrong)) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    const guildAgg = new Map<
      string,
      { guild_id: string; guild_name: string; commands: number; games: number; redeems: number; peakUsers: number }
    >();
    for (const r of guildStats) {
      const cur = guildAgg.get(r.guild_id) || {
        guild_id: r.guild_id,
        guild_name: r.guild_name || r.guild_id,
        commands: 0,
        games: 0,
        redeems: 0,
        peakUsers: 0,
      };
      if (r.guild_name) cur.guild_name = r.guild_name;
      cur.commands += Number(r.commands_used) || 0;
      cur.games += Number(r.games_played) || 0;
      cur.redeems += Number(r.items_redeemed) || 0;
      cur.peakUsers = Math.max(cur.peakUsers, Number(r.active_users_count) || 0);
      guildAgg.set(r.guild_id, cur);
    }

    const topGuilds = [...guildAgg.values()]
      .sort((a, b) => b.games + b.commands - (a.games + a.commands))
      .slice(0, 10);

    const totalGames = totalGameWins + totalGameWrong;
    const overallWinRate = totalGames > 0 ? Math.round((totalGameWins / totalGames) * 100) : 0;

    return {
      totalCommands,
      totalGameWins,
      totalGameWrong,
      totalGames,
      overallWinRate,
      totalRedeems,
      totalPremiumViews,
      totalErrors,
      dailySeries,
      topCommands,
      topGames,
      topGuilds,
    };
  }, [metrics, guildStats, days]);

  const maxCommandCount = summary.topCommands[0]?.[1] || 1;
  const maxGameCount = summary.topGames[0]?.total || 1;

  return (
    <div className="space-y-4">
      {/* Range Selector & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--admin-text-primary)] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--admin-accent-primary)]" />
            สถิติการใช้งานบอทคุมะรายวัน
          </h3>
          <p className="text-xs text-[var(--admin-text-muted)]">
            อัปเดตอัตโนมัติจาก RAM Buffer ทุก 5 นาที (คำสั่ง, มินิเกม, ร้านค้า และกิลด์เข้า/ออก)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-subtle)] p-0.5">
            <Button
              size="sm"
              variant={days === 7 ? 'secondary' : 'ghost'}
              className="h-7 px-3 text-xs rounded-[calc(var(--admin-radius-control)-4px)]"
              onClick={() => setDays(7)}
            >
              7 วันล่าสุด
            </Button>
            <Button
              size="sm"
              variant={days === 30 ? 'secondary' : 'ghost'}
              className="h-7 px-3 text-xs rounded-[calc(var(--admin-radius-control)-4px)]"
              onClick={() => setDays(30)}
            >
              30 วันล่าสุด
            </Button>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs rounded-[var(--admin-radius-control)]"
            onClick={fetchAnalytics}
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            รีเฟรช
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-status-warning-border)] bg-[var(--admin-status-warning-bg)] p-3 text-xs text-[var(--admin-status-warning-text)] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>ยังไม่สามารถดึงข้อมูลสถิติได้ ({errorMsg})</span>
        </div>
      )}

      {summary.totalErrors > 0 && (
        <div className="rounded-[var(--admin-radius-card)] border border-[var(--admin-status-danger-border)] bg-[var(--admin-status-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--admin-status-danger-text)] flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            ตรวจพบ Error ในช่วง {days} วันล่าสุดทั้งหมด {summary.totalErrors.toLocaleString()} ครั้ง
          </span>
          <AdminStatusBadge variant="danger">ต้องตรวจสอบ Log</AdminStatusBadge>
        </div>
      )}

      {/* Compact 4-Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] p-3.5 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--admin-text-muted)] font-medium">เรียกใช้คำสั่ง</div>
            <div className="text-xl font-bold tracking-tight text-[var(--admin-text-primary)] mt-0.5">
              {summary.totalCommands.toLocaleString()}
            </div>
          </div>
          <div className="w-8 h-8 rounded-[var(--admin-radius-control)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent-primary)] flex items-center justify-center shrink-0">
            <Terminal className="w-4 h-4" />
          </div>
        </div>

        <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] p-3.5 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--admin-text-muted)] font-medium">รอบเล่นมินิเกม</div>
            <div className="text-xl font-bold tracking-tight text-[var(--admin-status-success-text)] mt-0.5">
              {summary.totalGames.toLocaleString()}
            </div>
            <div className="text-xs text-[var(--admin-text-muted)]">
              ตอบถูก {summary.overallWinRate}%
            </div>
          </div>
          <div className="w-8 h-8 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-success-bg)] text-[var(--admin-status-success-text)] flex items-center justify-center shrink-0">
            <Gamepad2 className="w-4 h-4" />
          </div>
        </div>

        <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] p-3.5 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--admin-text-muted)] font-medium">แลกไอเทมร้านค้า</div>
            <div className="text-xl font-bold tracking-tight text-[var(--admin-status-warning-text)] mt-0.5">
              {summary.totalRedeems.toLocaleString()}
            </div>
          </div>
          <div className="w-8 h-8 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)] flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
        </div>

        <div className="rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] p-3.5 flex items-center justify-between">
          <div>
            <div className="text-xs text-[var(--admin-text-muted)] font-medium">กดดูแผน Premium</div>
            <div className="text-xl font-bold tracking-tight text-[var(--admin-text-primary)] mt-0.5">
              {summary.totalPremiumViews.toLocaleString()}
            </div>
          </div>
          <div className="w-8 h-8 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-info-bg)] text-[var(--admin-status-info-text)] flex items-center justify-center shrink-0">
            <Crown className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Daily Trend Chart (Recharts) */}
      <AdminPageSection
        title={`แนวโน้มการใช้งานรายวัน (${days} วันล่าสุด)`}
        description="เปรียบเทียบจำนวนรอบเล่นมินิเกมกับการเรียกใช้คำสั่ง Slash Command"
      >
        {loading ? (
          <div className="h-[240px] flex items-center justify-center text-xs text-[var(--admin-text-muted)] gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" />
            กำลังโหลดกราฟแนวโน้ม...
          </div>
        ) : (
          <div className="h-[250px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.dailySeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="kumaGamesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="kumaCmdsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d97706" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--admin-border-subtle)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: 'var(--admin-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--admin-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: 'var(--admin-surface-card)',
                    border: '1px solid var(--admin-border-default)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: 'var(--admin-text-primary)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="games"
                  name="รอบเล่นมินิเกม"
                  stroke="#10b981"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#kumaGamesFill)"
                />
                <Area
                  type="monotone"
                  dataKey="commands"
                  name="คำสั่ง Slash"
                  stroke="#d97706"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#kumaCmdsFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </AdminPageSection>

      {/* Horizontal Progress Bars: Top Commands & Top Minigames */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AdminPageSection title="Top 10 คำสั่งยอดนิยม" description={`ช่วง ${days} วันล่าสุด`}>
          {summary.topCommands.length === 0 ? (
            <AdminEmptyState icon={Terminal} title="ยังไม่มีข้อมูลการใช้คำสั่งในช่วงนี้" />
          ) : (
            <div className="space-y-2.5">
              {summary.topCommands.map(([cmd, count], idx) => {
                const pct = Math.max(4, Math.round((count / maxCommandCount) * 100));
                return (
                  <div key={cmd} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-mono font-medium text-[var(--admin-text-primary)] truncate">
                        <span className="text-[var(--admin-text-muted)] mr-1.5">#{idx + 1}</span>
                        /{cmd}
                      </span>
                      <span className="font-mono font-semibold text-[var(--admin-accent-primary)] shrink-0">
                        {count.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--admin-surface-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--admin-accent-primary)] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </AdminPageSection>

        <AdminPageSection title="มินิเกมยอดนิยม" description="จำนวนรอบเล่นและอัตราตอบถูก">
          {summary.topGames.length === 0 ? (
            <AdminEmptyState icon={Gamepad2} title="ยังไม่มีข้อมูลการเล่นมินิเกมในช่วงนี้" />
          ) : (
            <div className="space-y-2.5">
              {summary.topGames.map((g, idx) => {
                const pct = Math.max(4, Math.round((g.total / maxGameCount) * 100));
                return (
                  <div key={g.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-[var(--admin-text-primary)] truncate">
                        <span className="text-[var(--admin-text-muted)] font-mono mr-1.5">#{idx + 1}</span>
                        {g.label}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-[var(--admin-status-success-text)] font-mono">
                          ถูก {g.winRate}%
                        </span>
                        <span className="font-mono font-semibold text-[var(--admin-text-primary)]">
                          {g.total.toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--admin-surface-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--admin-status-success)] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </AdminPageSection>
      </div>

      {/* Bottom 2 Columns: Top Active Guilds & Lifecycle Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AdminPageSection title="เซิร์ฟเวอร์ที่ใช้งานบอทสูงสุด" description={`ช่วง ${days} วันล่าสุด`}>
          {summary.topGuilds.length === 0 ? (
            <AdminEmptyState icon={Server} title="ยังไม่มีข้อมูลการใช้งานรายเซิร์ฟเวอร์" />
          ) : (
            <AdminDataTable>
              <AdminTable>
                <AdminTableHeader>
                  <AdminTableRow>
                    <AdminTableHead>เซิร์ฟเวอร์</AdminTableHead>
                    <AdminTableHead className="text-right">คำสั่ง</AdminTableHead>
                    <AdminTableHead className="text-right">เล่นเกม</AdminTableHead>
                    <AdminTableHead className="text-right">Active</AdminTableHead>
                  </AdminTableRow>
                </AdminTableHeader>
                <AdminTableBody>
                  {summary.topGuilds.map((g) => (
                    <AdminTableRow key={g.guild_id}>
                      <AdminTableCell className="font-medium text-xs text-[var(--admin-text-primary)] truncate max-w-[160px]">
                        {g.guild_name}
                      </AdminTableCell>
                      <AdminTableCell className="text-right font-mono text-xs text-[var(--admin-text-muted)]">
                        {g.commands.toLocaleString()}
                      </AdminTableCell>
                      <AdminTableCell className="text-right font-mono text-xs font-semibold text-[var(--admin-status-success-text)]">
                        {g.games.toLocaleString()}
                      </AdminTableCell>
                      <AdminTableCell className="text-right font-mono text-xs text-[var(--admin-text-primary)]">
                        {g.peakUsers.toLocaleString()}
                      </AdminTableCell>
                    </AdminTableRow>
                  ))}
                </AdminTableBody>
              </AdminTable>
            </AdminDataTable>
          )}
        </AdminPageSection>

        <AdminPageSection title="ประวัติการเข้า-ออกเซิร์ฟเวอร์ล่าสุด" description="25 เหตุการณ์ล่าสุด">
          {events.length === 0 ? (
            <AdminEmptyState icon={TrendingUp} title="ยังไม่มีประวัติเหตุการณ์ล่าสุด" />
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {events.map((ev) => {
                const isJoin = ev.event_type === 'guild_join';
                const isLeave = ev.event_type === 'guild_leave';
                return (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AdminStatusBadge
                        variant={isJoin ? 'success' : isLeave ? 'danger' : 'info'}
                        icon={
                          isJoin ? (
                            <LogIn className="w-3 h-3" />
                          ) : isLeave ? (
                            <LogOut className="w-3 h-3" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" />
                          )
                        }
                      >
                        {isJoin ? 'เชิญบอท' : isLeave ? 'เตะบอท' : 'ตั้งค่าสำเร็จ'}
                      </AdminStatusBadge>
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--admin-text-primary)] truncate">
                          {ev.guild_name || ev.guild_id}
                        </div>
                        {typeof ev.member_count === 'number' && ev.member_count > 0 && (
                          <div className="text-xs text-[var(--admin-text-muted)]">
                            {ev.member_count.toLocaleString()} สมาชิก
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="text-xs text-[var(--admin-text-muted)] font-mono shrink-0">
                      {new Date(ev.created_at).toLocaleDateString('th-TH', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </AdminPageSection>
      </div>
    </div>
  );
}
