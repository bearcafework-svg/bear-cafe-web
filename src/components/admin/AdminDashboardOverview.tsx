import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import {
  Users, Flag, ShieldAlert, Settings, ChevronRight, RefreshCw, Coffee, AlertCircle, Eye, UserCheck, BarChart3
} from 'lucide-react';
import { AdminPageDef } from '@/lib/admin-pages';
import { cn } from '@/lib/utils';
import { useAdminNotification } from '@/components/admin/AdminNotificationToast';
import { fetchWithOfflineCache } from '@/lib/offline-cache';
import { fetchSiteTrafficSummary, type SiteTrafficSummary } from '@/lib/site-analytics';
import { useAuth } from '@/lib/auth-context';
import {
  AdminPageSection,
  AdminStatusBadge,
} from '@/components/admin/ui';

interface AdminDashboardOverviewProps {
  onNavigate: (tabId: string) => void;
  visibleItems: (AdminPageDef & { icon?: React.ElementType })[];
  username?: string | null;
}

const PAGE_DESCRIPTIONS: Record<string, string> = {
  // สินค้าและบริการ
  'product-catalog': 'จัดการสินค้า ไอเทม และราคาในคลังสินค้าคาเฟ่',
  'contracts': 'สัญญาเช่าห้องแชทและข้อตกลงการให้บริการของคาเฟ่',
  'trading-history': 'ประวัติการซื้อขาย แลกเปลี่ยนไอเทม และเหรียญรางวัล',
  'redeem-codes': 'สร้างโค้ดของรางวัลสำหรับสมาชิกนำไปแลกรับของ',
  'campaigns': 'โปรโมชัน จัดการโฆษณา และสิทธิพิเศษของร้าน',
  'gift': 'จัดการของรางวัล 4 ระดับ อัตราออก และสต็อกตู้โยนเหรียญ',
  'gift-claims': 'ตรวจสอบประวัติและยืนยันการส่งมอบของขวัญแก่สมาชิก',

  // ดูแลชุมชน
  'users': 'จัดการสมาชิก กำหนดสิทธิ์ และควบคุมสถานะการแบน',
  'tag-warn': 'ตรวจสอบและจัดการประวัติการแท็กเตือนสมาชิก',
  'banned-name': 'จัดการชื่อต้องห้าม คัดกรองความปลอดภัยของระบบ',
  'reports': 'รายงานความประพฤติและคำขอปลดแบนประวัติเตือน',
  'healing-messages': 'ตรวจสอบและอนุมัติข้อความบนกระดานให้กำลังใจ',
  'role-transfer': 'ศูนย์จัดการยศ Discord ครบวงจร (โอนย้าย, จัดการกลุ่ม, ยศห้ามโอน, ยศลบอัตโนมัติ)',
  'bulk-role-manage': 'จัดการกลุ่มยศของสมาชิกจำนวนมากพร้อมกัน',
  'daily-quests': 'จัดการภารกิจและเควสประจำวันของสมาชิก',

  // สื่อและคอนเทนต์
  'discord-servers': 'จัดการ ตรวจสอบ และอนุมัติเซิร์ฟเวอร์พาร์ทเนอร์',
  'sticky-messages': 'จัดการข้อความปักหมุดติดหนึบในช่องแชท',
  'minigames': 'จัดการมินิเกม ทายคำ และคำร้องขอแก้คลังเกม',
  'ai-assistant': 'จัดการคลังความรู้ กฎระเบียบร้าน และ Sticker Triggers ของ AI พี่หมี',
  'kuma-tenants': 'จัดการระบบบอท Kuma สำหรับเซิร์ฟเวอร์ลูกค้า',

  // ระบบและการตั้งค่า
  'overview': 'ภาพรวมแดชบอร์ด สถิติ และการเข้าถึงระบบ',
  'heal-jai': 'จัดการโปรเจกต์และแคมเปญฮีลใจของร้าน',
  'permissions': 'ควบคุมสิทธิ์การเข้าถึงหน้าต่างต่าง ๆ ของทีมงาน',
  'manage-staff': 'จัดการรายชื่อ บทบาท สถานะ และสิทธิ์การเข้าถึงหน้าต่างของทีมงาน',
  'non-transferable-roles': 'กำหนดบทบาทยศ Discord ที่ห้ามไม่ให้โอนย้าย',
  'roles-to-delete': 'ยศ Discord ที่จะถูกนำออกโดยอัตโนมัติเมื่อทำการย้าย',
};

const GROUP_LABELS: Record<string, string> = {
  products: 'สินค้าและบริการ (Products & Services)',
  community: 'ดูแลชุมชนและความสงบเรียบร้อย (Community & Moderation)',
  content: 'สื่อ คอนเทนต์ และกิจกรรม (Content & Activities)',
  system: 'ระบบและการตั้งค่า (System & Settings)',
};

export function AdminDashboardOverview({ onNavigate, visibleItems, username }: AdminDashboardOverviewProps) {
  const { notify } = useAdminNotification();
  const { user } = useAuth();
  const canViewTraffic = Boolean(
    user?.is_owner || user?.is_admin || user?.allowed_pages?.includes('overview')
  );
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeReports: 0,
    pendingWarnings: 0,
    pendingServers: 0,
  });
  const [traffic, setTraffic] = useState<SiteTrafficSummary | null>(null);
  const [trafficUnavailable, setTrafficUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [cachedTime, setCachedTime] = useState<string | null>(null);

  const fetchStats = async () => {
    try {
      const result = await fetchWithOfflineCache('admin_overview_stats', async () => {
        const [
          { count: usersCount },
          { count: reportsCount },
          { count: warningsCount },
          { count: serversCount }
        ] = await Promise.all([
          supabase.from('profiles').select('*', { count: 'exact', head: true }),
          supabase.from('reports').select('*', { count: 'exact', head: true }).eq('status', 'open'),
          supabase.from('tag_warn_cancel_requests').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          supabase.from('discord_servers' as any).select('*', { count: 'exact', head: true }).eq('status', 'pending'),
        ]);

        return {
          totalUsers: usersCount || 0,
          activeReports: reportsCount || 0,
          pendingWarnings: warningsCount || 0,
          pendingServers: serversCount || 0,
        };
      });

      if (result.data) {
        setStats(result.data);
      }
      setIsOffline(result.isOffline);
      if (result.cachedAt) {
        setCachedTime(new Date(result.cachedAt).toLocaleTimeString('th-TH'));
      }

      if (canViewTraffic) {
        try {
          const trafficData = await fetchSiteTrafficSummary(30);
          setTraffic(trafficData);
          setTrafficUnavailable(false);
        } catch (trafficErr) {
          console.debug('Site traffic summary unavailable:', trafficErr);
          setTrafficUnavailable(true);
        }
      } else {
        setTraffic(null);
        setTrafficUnavailable(true);
      }
    } catch (err) {
      console.error('Error fetching admin dashboard stats:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchStats().then(() => {
      notify.info('อัปเดตข้อมูลสถิติแล้ว', 'ดึงข้อมูลสถิติล่าสุดจากฐานข้อมูลสำเร็จ');
    });
  };

  // Group pages by category (excluding overview itself)
  const menuGroups = visibleItems
    .filter(item => item.id !== 'overview')
    .reduce<Record<string, AdminPageDef[]>>((acc, item) => {
      if (!acc[item.group]) {
        acc[item.group] = [];
      }
      acc[item.group].push(item);
      return acc;
    }, {});

  return (
    <div className="space-y-6">
      {isOffline && (
        <div className="bg-[var(--admin-status-warning-bg)] border border-[var(--admin-status-warning-border)] text-[var(--admin-status-warning-text)] px-4 py-3 rounded-[var(--admin-radius-card)] flex items-center justify-between gap-3 text-xs shadow-sm">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              <strong>โหมดสำรองออฟไลน์ (Offline Snapshot):</strong> กำลังแสดงข้อมูลล่าสุดที่บันทึกไว้ในแคช {cachedTime ? `(อัปเดตล่าสุด ${cachedTime})` : ''} เนื่องจากฐานข้อมูล Supabase กำลังมีโหลดสูงหรือจำกัดการเชื่อมต่อ
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRefresh}
            className="h-8 px-3 text-xs hover:bg-[var(--admin-surface-hover)] rounded-[var(--admin-radius-control)] shrink-0"
          >
            ลองเชื่อมต่อใหม่
          </Button>
        </div>
      )}

      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-[var(--admin-radius-section)] bg-[var(--admin-surface-section)] border border-[var(--admin-border-default)] p-6 md:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-sm">
        <div className="space-y-1.5 z-10">
          <h2 className="text-xl md:text-2xl font-bold text-[var(--admin-text-primary)] flex items-center gap-2">
            สวัสดีคุณ {username || 'Barista'}!
          </h2>
          <p className="text-sm text-[var(--admin-text-muted)] max-w-xl">
            ยินดีต้อนรับกลับสู่ร้าน Bear Cafe วันนี้ต้องการปรับแต่งข้อมูลส่วนใด หรือมีรายงานชิ้นใหม่ที่ต้องให้ดูแลจัดการไหมคะ?
          </p>
        </div>
        <div className="flex items-center gap-3 self-start md:self-center z-10">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={refreshing}
            className="h-9 rounded-[var(--admin-radius-control)] gap-2 border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:bg-[var(--admin-surface-hover)] text-xs"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin")} />
            อัปเดตข้อมูล
          </Button>
          <div className="text-[var(--admin-accent-primary)]/70 hidden md:block">
            <Coffee className="w-8 h-8" />
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Users (Neutral metric) */}
        <div className="border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] p-4 md:p-5 flex items-center justify-between gap-2 shadow-xs">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--admin-text-muted)]">สมาชิกทั้งหมด</span>
            <p className="text-xl md:text-2xl font-bold text-[var(--admin-text-primary)]">
              {loading ? '...' : stats.totalUsers.toLocaleString()}
            </p>
          </div>
          <div className="w-10 h-10 md:w-11 md:h-11 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-subtle)] text-[var(--admin-accent-primary)] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        {/* Active Reports */}
        <div className="border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] p-4 md:p-5 flex items-center justify-between gap-2 shadow-xs">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--admin-text-muted)] flex items-center gap-1.5 flex-wrap">
              <span>รายงานความประพฤติ</span>
              {!loading && stats.activeReports > 0 && (
                <AdminStatusBadge variant="danger">ใหม่</AdminStatusBadge>
              )}
            </span>
            <p className="text-xl md:text-2xl font-bold text-[var(--admin-text-primary)]">
              {loading ? '...' : stats.activeReports}
            </p>
          </div>
          <div className={cn(
            "w-10 h-10 md:w-11 md:h-11 rounded-[var(--admin-radius-control)] flex items-center justify-center shrink-0 transition-colors",
            stats.activeReports > 0
              ? "bg-[var(--admin-status-danger-bg)] text-[var(--admin-status-danger-text)]"
              : "bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)]"
          )}>
            <Flag className="w-5 h-5" />
          </div>
        </div>

        {/* Pending TagWarn Cancels */}
        <div className="border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] p-4 md:p-5 flex items-center justify-between gap-2 shadow-xs">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--admin-text-muted)]">คำขอยกเลิก TagWarn</span>
            <p className="text-xl md:text-2xl font-bold text-[var(--admin-text-primary)]">
              {loading ? '...' : stats.pendingWarnings}
            </p>
          </div>
          <div className={cn(
            "w-10 h-10 md:w-11 md:h-11 rounded-[var(--admin-radius-control)] flex items-center justify-center shrink-0 transition-colors",
            stats.pendingWarnings > 0
              ? "bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)]"
              : "bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)]"
          )}>
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>

        {/* Pending Discord Servers */}
        <div className="border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-card)] p-4 md:p-5 flex items-center justify-between gap-2 shadow-xs">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--admin-text-muted)]">เซิร์ฟเวอร์รออนุมัติ</span>
            <p className="text-xl md:text-2xl font-bold text-[var(--admin-text-primary)]">
              {loading ? '...' : stats.pendingServers}
            </p>
          </div>
          <div className={cn(
            "w-10 h-10 md:w-11 md:h-11 rounded-[var(--admin-radius-control)] flex items-center justify-center shrink-0 transition-colors",
            stats.pendingServers > 0
              ? "bg-[var(--admin-status-info-bg)] text-[var(--admin-status-info-text)]"
              : "bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)]"
          )}>
            <Settings className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Website Traffic Section (Excludes Staff / /admin) */}
      <AdminPageSection
        title="สถิติผู้เข้าชมเว็บไซต์ (ไม่รวมทีมงาน)"
        actions={
          <AdminStatusBadge variant="info">
            14 วันล่าสุด • ตัดสิทธิ์ /admin ออกแล้ว
          </AdminStatusBadge>
        }
      >
        {trafficUnavailable && !traffic ? (
          <div className="border border-dashed border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] p-4 text-xs text-[var(--admin-text-muted)]">
            ยังไม่ได้ติดตั้งตารางสถิติผู้เข้าชมในฐานข้อมูล Supabase — กรุณารัน migration{' '}
            <code className="font-mono text-[var(--admin-text-primary)]">
              20261203213000_add_site_page_views.sql
            </code>{' '}
            เพื่อเริ่มเก็บสถิติ
          </div>
        ) : (
          <div className="space-y-4">
            {/* Traffic Summary Pills */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] p-4 flex items-center justify-between gap-2">
                <div className="space-y-1">
                  <span className="text-xs font-medium text-[var(--admin-text-muted)]">เข้าชมวันนี้</span>
                  <p className="text-xl font-bold text-[var(--admin-text-primary)]">
                    {loading || !traffic ? '...' : traffic.today_visits.toLocaleString()}
                    <span className="text-xs font-normal text-[var(--admin-text-muted)] ml-1.5">ครั้ง</span>
                  </p>
                  <p className="text-[11px] text-[var(--admin-text-muted)]">
                    คนไม่ซ้ำ {loading || !traffic ? '...' : traffic.today_unique_visitors.toLocaleString()} คน
                  </p>
                </div>
                <div className="w-10 h-10 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] text-[var(--admin-accent-primary)] flex items-center justify-center shrink-0">
                  <Eye className="w-5 h-5" />
                </div>
              </div>

              <div className="border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] p-4 flex items-center justify-between gap-2">
                <div className="space-y-1">
                  <span className="text-xs font-medium text-[var(--admin-text-muted)]">30 วันล่าสุด</span>
                  <p className="text-xl font-bold text-[var(--admin-text-primary)]">
                    {loading || !traffic ? '...' : traffic.period_visits.toLocaleString()}
                    <span className="text-xs font-normal text-[var(--admin-text-muted)] ml-1.5">ครั้ง</span>
                  </p>
                  <p className="text-[11px] text-[var(--admin-text-muted)]">
                    คนไม่ซ้ำ {loading || !traffic ? '...' : traffic.period_unique_visitors.toLocaleString()} คน
                  </p>
                </div>
                <div className="w-10 h-10 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] text-[var(--admin-accent-primary)] flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
              </div>

              <div className="border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] p-4 flex items-center justify-between gap-2">
                <div className="space-y-1">
                  <span className="text-xs font-medium text-[var(--admin-text-muted)]">สะสมทั้งหมด</span>
                  <p className="text-xl font-bold text-[var(--admin-text-primary)]">
                    {loading || !traffic ? '...' : traffic.total_visits.toLocaleString()}
                    <span className="text-xs font-normal text-[var(--admin-text-muted)] ml-1.5">ครั้ง</span>
                  </p>
                  <p className="text-[11px] text-[var(--admin-text-muted)]">
                    คนไม่ซ้ำ {loading || !traffic ? '...' : traffic.unique_visitors.toLocaleString()} คน
                  </p>
                </div>
                <div className="w-10 h-10 rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] text-[var(--admin-accent-primary)] flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
              </div>
            </div>

            {/* 14-Day Trend + Top Paths */}
            {traffic && traffic.daily.length > 0 && (() => {
              const maxVisits = Math.max(...traffic.daily.map((d) => d.visits), 1);
              return (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--admin-text-primary)]">แนวโน้มผู้เข้าชมรายวัน (14 วัน)</span>
                      <span className="text-[11px] text-[var(--admin-text-muted)]">เวลาประเทศไทย</span>
                    </div>
                    <div className="h-32 flex items-end gap-1.5 pt-2">
                      {traffic.daily.map((day) => {
                        const pct = day.visits > 0 ? Math.max((day.visits / maxVisits) * 100, 8) : 3;
                        const labelDate = day.date.slice(5).replace('-', '/');
                        return (
                          <div
                            key={day.date}
                            className="flex-1 h-full flex flex-col items-center justify-end gap-1 group"
                            title={`${day.date}: เข้าชม ${day.visits.toLocaleString()} ครั้ง (${day.unique_visitors.toLocaleString()} คน)`}
                          >
                            <span className="text-[10px] font-mono text-[var(--admin-text-muted)] opacity-0 group-hover:opacity-100 transition-opacity">
                              {day.visits}
                            </span>
                            <div
                              className={cn(
                                'w-full rounded-t-md transition-all',
                                day.visits > 0
                                  ? 'bg-[var(--admin-accent-primary)]/80 group-hover:bg-[var(--admin-accent-primary)]'
                                  : 'bg-[var(--admin-border-default)]/60'
                              )}
                              style={{ height: `${pct}%` }}
                            />
                            <span className="text-[10px] font-mono text-[var(--admin-text-muted)]">
                              {labelDate}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] p-4 space-y-2.5">
                    <span className="text-xs font-semibold text-[var(--admin-text-primary)] block">
                      หน้ายอดนิยม (30 วัน)
                    </span>
                    {traffic.top_paths.length === 0 ? (
                      <p className="text-xs text-[var(--admin-text-muted)] py-4 text-center">
                        ยังไม่มีข้อมูลการเข้าชม
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {traffic.top_paths.map((item) => (
                          <div
                            key={item.path}
                            className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)]"
                          >
                            <span className="font-mono text-[var(--admin-text-primary)] truncate">
                              {item.path === '/' ? '/ (หน้าหลัก)' : item.path}
                            </span>
                            <span className="text-[11px] text-[var(--admin-text-muted)] shrink-0 font-mono">
                              {item.visits.toLocaleString()} ครั้ง • {item.unique_visitors.toLocaleString()} คน
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </AdminPageSection>

      {/* Menu Categories Panel */}
      <div className="space-y-6">
        {(Object.keys(GROUP_LABELS) as Array<keyof typeof GROUP_LABELS>).map((groupKey) => {
          const items = menuGroups[groupKey];
          if (!items || items.length === 0) return null;

          return (
            <AdminPageSection
              key={groupKey}
              title={GROUP_LABELS[groupKey]}
              actions={<AdminStatusBadge variant="neutral">{items.length} รายการ</AdminStatusBadge>}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                {items.map((item) => {
                  const desc = PAGE_DESCRIPTIONS[item.id] || 'ระบบบริการส่วนข้อมูลร้านกาแฟ';
                  const ItemIcon = item.icon || Settings;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className="group text-left border border-[var(--admin-border-default)] rounded-[var(--admin-radius-card)] bg-[var(--admin-surface-subtle)] p-4 hover:bg-[var(--admin-surface-card)] hover:-translate-y-0.5 hover:shadow-md hover:border-[var(--admin-accent-primary)]/50 transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-accent-primary)]/50 cursor-pointer flex flex-col justify-between min-h-[8.5rem]"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-warning-bg)] text-[var(--admin-status-warning-text)] flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-[var(--admin-accent-primary)] group-hover:text-white transition-all duration-200">
                              <ItemIcon className="w-4 h-4" />
                            </div>
                            <span className="text-sm font-semibold text-[var(--admin-text-primary)] group-hover:text-[var(--admin-accent-primary)] transition-colors truncate">
                              {item.label}
                            </span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--admin-text-muted)] group-hover:translate-x-0.5 group-hover:text-[var(--admin-accent-primary)] transition-all shrink-0 mt-1.5" />
                        </div>
                        <p className="text-xs text-[var(--admin-text-muted)] line-clamp-2 leading-relaxed pl-0.5">
                          {desc}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2.5 border-t border-[var(--admin-border-subtle)] mt-2.5">
                        <span className="text-xs font-mono font-medium text-[var(--admin-text-muted)] bg-[var(--admin-surface-card)] group-hover:text-[var(--admin-accent-primary)] rounded-md px-2 py-0.5 transition-colors">
                          {item.id}
                        </span>
                        {item.ownerOnly && (
                          <AdminStatusBadge variant="warning">Owner</AdminStatusBadge>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </AdminPageSection>
          );
        })}
      </div>
    </div>
  );
}
