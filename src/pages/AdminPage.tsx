import React, { useState, useEffect, useCallback, useMemo } from 'react';
import '@/styles/admin-tokens.css';
import { useNavigate, useParams } from 'react-router-dom';
import { useSeoMeta } from '@/lib/seo';
import { BearLogoText } from '@/components/bear-cafe/BearLogo';
import { DropdownNavigation } from '@/components/ui/dropdown-navigation';
import { AnimatedThemeToggler } from '@/components/ui/animated-theme-toggler';
import { AdminNotificationProvider, useAdminNotification } from '@/components/admin/AdminNotificationToast';
import { getAdminNavTree } from '@/lib/admin-navigation';
import { withRetry } from '@/lib/retry';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger,
} from '@/components/ui/dialog';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger,
} from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/integrations/supabase/client';
import { getEdgeFunctionErrorMessage } from '@/lib/edge-error';
import { useToast } from '@/hooks/use-toast';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  ArrowLeft, Users, User, FolderOpen, Flag, Search, Ban, Shield, ShieldCheck,
  Eye, CheckCircle, XCircle, Clock, Palette, Image as ImageIcon, Ticket, Heart, Home,
  ClipboardList, ClipboardCheck, AlertTriangle, ChevronRight, ChevronDown, Settings, LayoutDashboard, RefreshCw, ShoppingCart,
  Key, ArrowLeftRight, ShieldBan, Coffee, Send, CalendarCheck, Layers, Pin, Wrench, Menu,
  Copy, Target, Sparkles, Trash2, Bot, Gift,
  MessageSquareHeart, CalendarClock,
} from 'lucide-react';
import { SearchBar } from '@/components/admin/SearchBar';
import {
  AdminPageSection,
  AdminToolbar,
  AdminSearch,
  AdminFilterBar,
  AdminDataTable,
  AdminTable,
  AdminTableHeader,
  AdminTableBody,
  AdminTableRow,
  AdminTableHead,
  AdminTableCell,
  AdminStatusBadge,
  AdminPagination,
  AdminConfirmDialog,
  AdminEmptyState,
  AdminSkeletonRows,
} from '@/components/admin/ui';
import { ADMIN_PAGES } from '@/lib/admin-pages';
import { BannedWordsManagement } from '@/components/admin/BannedWordsManagement';
import { RedeemCodesManagement } from '@/components/admin/RedeemCodesManagement';
import { TagWarnLogsManagement } from '@/components/admin/TagWarnLogsManagement';
import { TradingHistoryManagement } from '@/components/admin/TradingHistoryManagement';
import { DiscordServersManagement } from '@/components/admin/DiscordServersManagement';
import { MaintenanceToggle } from '@/components/admin/MaintenanceToggle';
import { HealingMessagesManagement } from '@/components/admin/HealingMessagesManagement';
import { HealingBatchFloatingWidget } from '@/components/admin/HealingBatchFloatingWidget';
import { ContractsManagement } from '@/components/admin/ContractsManagement';
import { InstallmentsManagement } from '@/components/admin/InstallmentsManagement';
import { StaffNoteModal } from '@/components/admin/StaffNoteModal';
import { StickyMessagesManagement } from '@/components/admin/StickyMessagesManagement';
import { DiscordRolesHub } from '@/components/admin/DiscordRolesHub';
import { StaffAndPermissionsHub } from '@/components/admin/StaffAndPermissionsHub';
import { RoleMigrationManagement } from '@/components/admin/RoleMigrationManagement';
import { useMaintenanceMode } from '@/hooks/useMaintenanceMode';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { DatePicker } from '@/components/ui/date-picker';
import type { Tables } from '@/integrations/supabase/types';
import { Gamepad2 } from 'lucide-react';
import { MinigamesManagement } from '@/components/admin/MinigamesManagement';
import { MinigameRequestsManagement } from '@/components/admin/MinigameRequestsManagement';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AdminDashboardOverview } from '@/components/admin/AdminDashboardOverview';
import { CampaignsManagement } from '@/components/admin/CampaignsManagement';
import { ProductCatalogManagement } from '@/components/admin/ProductCatalogManagement';
import { DailyQuestsManagement } from '@/components/admin/DailyQuestsManagement';
import { GiftClaimsManagement } from '@/components/admin/GiftClaimsManagement';
import { AIAssistantManagement } from '@/components/admin/AIAssistantManagement';
import { KumaTenantsManagement } from '@/components/admin/KumaTenantsManagement';
import { CoinGachaManagement } from '@/components/admin/CoinGachaManagement';
import { ExamsManagement } from '@/components/admin/ExamsManagement';

type Profile = Tables<'profiles'>;
type Report = Tables<'reports'>;
type ReportStatus = Tables<'reports'>['status'];
type UserRole = Tables<'user_roles'>;
interface TagWarnCancelRequest {
  id: string;
  warn_timestamp: string;
  warn_sequence: string | null;
  member_id: string | null;
  requested_by: string;
  requested_by_name: string | null;
  status: 'pending' | 'approved' | 'rejected';
  approved_by: string | null;
  approved_at: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  external_sync_status: 'pending' | 'success' | 'failed';
  external_synced_at: string | null;
  external_sync_error: string | null;
  created_at: string;
}

/* ─── Nav item config ─── */
interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  ownerOnly?: boolean;
  group: string;
  groupLabel?: string;
}

const ICON_MAP: Record<string, React.ElementType> = {
  'overview': LayoutDashboard,
  'users': Users,
  'banned-name': AlertTriangle,
  'tag-warn': ClipboardList,
  'contracts': Home,
  'installments': CalendarClock,
  'healing-messages': Heart,
  'trading-history': ShoppingCart,
  'role-transfer': ArrowLeftRight,
  'role-migration': Layers,
  'reports': Flag,
  'redeem-codes': Ticket,
  'discord-servers': Settings,
  'campaigns': Send,
  'product-catalog': ShoppingCart,
  'manage-staff': Users,
  'sticky-messages': Pin,
  'minigames': Gamepad2,
  'daily-quests': Target,
  'gift': Gift,
  'gift-claims': CheckCircle,
  'kuma-tenants': Bot,
  'exams': ClipboardCheck,
};

const LEGACY_ROUTE_PARENT: Record<string, string> = {
  'bulk-role-manage': 'role-transfer',
  'non-transferable-roles': 'role-transfer',
  'roles-to-delete': 'role-transfer',
  'permissions': 'manage-staff',
};

const NAV_ITEMS: NavItem[] = ADMIN_PAGES.map(p => ({
  id: p.id,
  label: p.label,
  icon: ICON_MAP[p.id] || Settings,
  ownerOnly: p.ownerOnly,
  group: p.group,
  groupLabel: p.groupLabel,
}));

const GROUP_LABELS: Record<string, { label: string; icon: React.ElementType }> = {
  products: { label: 'สินค้าและบริการ', icon: ShoppingCart },
  community: { label: 'ดูแลชุมชน', icon: Shield },
  content: { label: 'สื่อและคอนเทนต์', icon: LayoutDashboard },
  system: { label: 'ระบบและการตั้งค่า', icon: Settings },
};
export default function AdminPage() {
  useSeoMeta({
    title: 'แผงควบคุมแอดมิน | Bear Café',
    description: 'ระบบจัดการหลังบ้าน Bear Café',
    path: '/admin',
    noindex: true,
  });
  return (
    <AdminNotificationProvider>
      <AdminPageContent />
    </AdminNotificationProvider>
  );
}

function AdminPageContent() {
  const navigate = useNavigate();
  const { section } = useParams<{ section?: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const [isTabletOrMobile, setIsTabletOrMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsTabletOrMobile(window.innerWidth < 1024);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [activeTab, setActiveTab] = useState(
    () => section || localStorage.getItem('admin_active_tab') || 'overview'
  );

  useEffect(() => {
    if (section && section !== activeTab) {
      setActiveTab(section);
    }
  }, [section, activeTab]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [maintenanceOpen, setMaintenanceOpen] = useState(false);
  const [staffNoteOpen, setStaffNoteOpen] = useState(false);

  // Admin role allowed pages from site_settings
  const [adminRolePages, setAdminRolePages] = useState<string[]>([]);
  const [isStaff, setIsStaff] = useState(false);
  const [isStaffLoading, setIsStaffLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setIsStaffLoading(false);
      return;
    }
    const discordId = user.discord_id;
    if (!discordId) {
      setIsStaffLoading(false);
      return;
    }
    let cancelled = false;
    setIsStaffLoading(true);
    supabase
      .from('staff_members' as any)
      .select('id, status')
      .eq('discord_id', discordId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) {
          setIsStaff(Boolean(data && data.status !== 'Resigned'));
          setIsStaffLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsStaffLoading(false);
      });
    return () => { cancelled = true; };
  }, [user]);

  const isMaintenanceModeObj = useMaintenanceMode();
  const { isMaintenanceMode, maintenanceMessage, enabledStaff, toggleMaintenanceMode, updateMaintenanceMode } = isMaintenanceModeObj;
  const hasAdminAccess = user?.is_admin || user?.is_owner || (user?.allowed_pages && user.allowed_pages.length > 0) || isStaff;
  const isOwner = user?.is_owner;
  const userAllowedPages = user?.allowed_pages || [];

  // Scope `.admin-theme` on document.body while mounted in /admin so Radix Portals
  // (Dialog, AlertDialog, Select, DropdownMenu, Sheet, Popover) resolve --admin-* tokens
  // in both Light and Dark modes, and always clean up when leaving /admin.
  useEffect(() => {
    if (!hasAdminAccess) {
      document.body.classList.remove('admin-theme');
      return;
    }
    document.body.classList.add('admin-theme');
    return () => {
      document.body.classList.remove('admin-theme');
    };
  }, [hasAdminAccess]);

  // Fetch admin_allowed_pages from site_settings
  useEffect(() => {
    if (!user?.is_admin || user?.is_owner) return;
    supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'admin_allowed_pages')
      .maybeSingle()
      .then(({ data }) => {
        const value = data?.value as { pages?: string[] } | null;
        const pages = value?.pages;
        if (Array.isArray(pages)) setAdminRolePages(pages);
      });
  }, [user?.is_admin, user?.is_owner]);

  useEffect(() => {
    if (user && !isStaffLoading && !hasAdminAccess) {
      toast({ title: 'ไม่มีสิทธิ์เข้าถึง', description: 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้', variant: 'destructive' });
      navigate('/');
    }
  }, [user, isStaffLoading, hasAdminAccess, navigate, toast]);

  // Check permission for a specific page ID (100% compatible with custom permissions)
  const canAccessPage = useCallback((pageId: string) => {
    if (pageId === 'overview') return true;
    if (isOwner) return true;
    if (pageId === 'permissions') return false;
    const canonicalId = LEGACY_ROUTE_PARENT[pageId] || pageId;
    const pageDef = ADMIN_PAGES.find(p => p.id === canonicalId);
    const matchingIds = canonicalId === 'role-transfer'
      ? ['role-transfer', 'bulk-role-manage', 'non-transferable-roles', 'roles-to-delete']
      : [canonicalId];
    const fromAdmin = user?.is_admin
      ? (adminRolePages.length > 0
          ? matchingIds.some(id => adminRolePages.includes(id))
          : !pageDef?.ownerOnly)
      : false;
    const fromCustom = matchingIds.some(id => userAllowedPages.includes(id));
    return fromAdmin || fromCustom;
  }, [isOwner, user?.is_admin, adminRolePages, userAllowedPages]);

  // Dropdown Mega-Menu navigation tree with Thai categories
  const dropdownNavTree = useMemo(() => {
    return getAdminNavTree(canAccessPage);
  }, [canAccessPage]);

  // Filter nav items based on role + custom permissions (merged, not overridden)
  const visibleItems = useMemo(() => {
    return NAV_ITEMS.filter(item => canAccessPage(item.id));
  }, [canAccessPage]);

  const canonicalActiveTab = LEGACY_ROUTE_PARENT[activeTab] || activeTab;
  const activeItem = visibleItems.find(i => i.id === canonicalActiveTab);

  const handleNavClick = (id: string) => {
    setActiveTab(id);
    localStorage.setItem('admin_active_tab', id);
    navigate(`/admin/${id}`, { replace: true });
    setSidebarOpen(false);
  };



  /* ─── Content area ─── */
  const renderContent = () => {
    try {
      switch (activeTab) {
        case 'overview': return <AdminDashboardOverview onNavigate={handleNavClick} visibleItems={visibleItems} username={user?.username} />;
        case 'users': return canAccessPage('users') ? <UsersManagement currentUser={user} isOwner={isOwner} /> : null;
        case 'banned-name': return canAccessPage('banned-name') ? <BannedWordsManagement /> : null;
        case 'tag-warn': return canAccessPage('tag-warn') ? <TagWarnLogsManagement /> : null;
        case 'contracts': return canAccessPage('contracts') ? <ContractsManagement /> : null;
        case 'installments': return canAccessPage('installments') ? <InstallmentsManagement /> : null;
        case 'healing-messages': return canAccessPage('healing-messages') ? <HealingMessagesManagement /> : null;
        case 'trading-history': return canAccessPage('trading-history') ? <TradingHistoryManagement /> : null;
        case 'role-transfer': return canAccessPage('role-transfer') ? <DiscordRolesHub defaultTab="transfer" /> : null;
        case 'bulk-role-manage': return canAccessPage('role-transfer') ? <DiscordRolesHub defaultTab="bulk" /> : null;
        case 'non-transferable-roles': return canAccessPage('role-transfer') ? <DiscordRolesHub defaultTab="non-transferable" /> : null;
        case 'roles-to-delete': return canAccessPage('role-transfer') ? <DiscordRolesHub defaultTab="delete-on-transfer" /> : null;
        case 'role-migration': return canAccessPage('role-migration') ? <RoleMigrationManagement /> : null;
        case 'reports': return canAccessPage('reports') ? <ReportsManagement /> : null;
        case 'redeem-codes': return canAccessPage('redeem-codes') ? <RedeemCodesManagement /> : null;
        case 'discord-servers': return canAccessPage('discord-servers') ? <DiscordServersManagement /> : null;
        case 'permissions': return isOwner ? <StaffAndPermissionsHub currentUser={user} isOwner={Boolean(isOwner)} defaultTab="permissions" /> : null;
        case 'campaigns': return canAccessPage('campaigns') ? <CampaignsManagement /> : null;
        case 'product-catalog': return canAccessPage('product-catalog') ? <ProductCatalogManagement /> : null;
        case 'manage-staff': return canAccessPage('manage-staff') ? <StaffAndPermissionsHub currentUser={user} isOwner={Boolean(isOwner)} defaultTab="staff" /> : null;
        case 'sticky-messages': return canAccessPage('sticky-messages') ? <StickyMessagesManagement /> : null;
        case 'minigames': return canAccessPage('minigames') ? <MinigamesManagement /> : null;
        case 'daily-quests': return canAccessPage('daily-quests') ? <DailyQuestsManagement /> : null;
        case 'gift': return canAccessPage('gift') ? <CoinGachaManagement /> : null;
        case 'gift-claims': return canAccessPage('gift-claims') ? <GiftClaimsManagement /> : null;
        case 'ai-assistant': return canAccessPage('ai-assistant') ? <AIAssistantManagement /> : null;
        case 'kuma-tenants': return canAccessPage('kuma-tenants') ? <KumaTenantsManagement /> : null;
        case 'exams': return canAccessPage('exams') ? <ExamsManagement /> : null;

        default: return null;
      }
    } catch (error) {
      console.error('Error rendering admin content:', error);
      return (
        <Card>
          <CardContent className="p-6 text-center">
            <p className="text-destructive">เกิดข้อผิดพลาดในการโหลดหน้านี้</p>
            <Button onClick={() => window.location.reload()} className="mt-4">รีโหลดหน้า</Button>
          </CardContent>
        </Card>
      );
    }
  };

  // Sync URL section → activeTab and ensure accessibility
  useEffect(() => {
    if (visibleItems.length === 0) return;

    const currentSection = section || activeTab;
    const canonicalSection = LEGACY_ROUTE_PARENT[currentSection] || currentSection;
    const isAccessible =
      currentSection === 'permissions'
        ? Boolean(isOwner)
        : visibleItems.some(i => i.id === canonicalSection);

    if (isAccessible) {
      if (currentSection !== activeTab) {
        setActiveTab(currentSection);
        localStorage.setItem('admin_active_tab', currentSection);
      }
    } else {
      const firstId = visibleItems[0].id;
      setActiveTab(firstId);
      localStorage.setItem('admin_active_tab', firstId);
      if (section !== firstId) {
        navigate(`/admin/${firstId}`, { replace: true });
      }
    }
  }, [section, activeTab, visibleItems, isOwner, navigate]);

  if (!hasAdminAccess) return null;

  return (
    <div className="min-h-screen bg-[var(--admin-bg-canvas)] text-[var(--admin-text-body)]">
      {/* ─── Header ─── */}
      <header className="border-b border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] shadow-sm sticky top-0 z-50">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-4 lg:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate('/')}
              className="rounded-[var(--admin-radius-control)] bg-[var(--admin-surface-card)] border border-[var(--admin-border-subtle)] text-[var(--admin-text-body)] shadow-xs shrink-0 w-9 h-9"
              title="กลับหน้าหลัก"
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <BearLogoText />
            <AdminStatusBadge variant="owner" icon={<Shield className="w-3.5 h-3.5 shrink-0" />} size="sm" className="hidden sm:inline-flex">
              Admin Panel
            </AdminStatusBadge>
          </div>

          {/* 🐻☕ Dropdown Mega-Menu Navigation (Desktop) */}
          <div className="hidden lg:flex items-center mx-2">
            <DropdownNavigation
              navItems={dropdownNavTree}
              activeId={canonicalActiveTab}
              onItemClick={handleNavClick}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Owner Maintenance Toggle Button (Header Top-Right) */}
            {isOwner && (
              <Dialog open={maintenanceOpen} onOpenChange={setMaintenanceOpen}>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn(
                      "h-9 px-3 rounded-[var(--admin-radius-control)] gap-2 text-xs font-semibold transition-colors duration-150 border",
                      isMaintenanceMode
                        ? "bg-[var(--admin-status-warning-bg)] border-[var(--admin-status-warning-border)] text-[var(--admin-status-warning)]"
                        : "bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] hover:bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-body)]"
                    )}
                    title="ตั้งค่าโหมดปิดปรับปรุงระบบ"
                  >
                    <Wrench className="w-3.5 h-3.5 text-[var(--admin-accent-amber)]" />
                    <span className="hidden sm:inline">ปิดปรับปรุง</span>
                    <span
                      className={cn(
                        "w-2 h-2 rounded-full",
                        isMaintenanceMode
                          ? "bg-[var(--admin-status-warning)] animate-pulse"
                          : "bg-[var(--admin-status-success)]"
                      )}
                    />
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-6">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--admin-text-heading)]">
                      <Wrench className="w-4 h-4 text-[var(--admin-accent-amber)]" />
                      จัดการโหมดปิดปรับปรุงระบบ
                    </DialogTitle>
                  </DialogHeader>
                  <div className="pt-2">
                    <MaintenanceToggle
                      isEnabled={isMaintenanceMode}
                      enabledStaff={enabledStaff}
                      message={maintenanceMessage}
                      onToggle={toggleMaintenanceMode}
                      onUpdateMaintenance={updateMaintenanceMode}
                    />
                  </div>
                </DialogContent>
              </Dialog>
            )}

            {/* Theme Toggler (Dark/Light mode switch) */}
            <AnimatedThemeToggler
              className="h-9 w-9 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-body)] transition-colors duration-150 shadow-xs shrink-0"
              title="สลับธีม (โหมดมืด / สว่าง)"
            />

            {/* User Profile Avatar with Dropdown Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="rounded-full ring-2 ring-[var(--admin-accent-amber)]/25 hover:ring-[var(--admin-accent-amber)]/60 transition-all duration-150 hover:scale-105 active:scale-95 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-accent-amber)] p-0.5 shrink-0"
                  title="เมนูบัญชีทีมงาน"
                >
                  <Avatar
                    className="w-8 h-8 rounded-full border border-[var(--admin-border-default)] shadow-xs shrink-0 overflow-hidden"
                  >
                    {user?.avatar_url && (
                      <AvatarImage
                        src={user.avatar_url}
                        alt={user.username || 'User Profile'}
                        className="object-cover w-full h-full"
                      />
                    )}
                    <AvatarFallback className="w-full h-full bg-[var(--admin-accent-amber-soft)] flex items-center justify-center text-[var(--admin-accent-amber)] font-bold">
                      <User className="w-4 h-4" />
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-56 p-1.5 rounded-[var(--admin-radius-card)] shadow-xl border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] text-[var(--admin-text-body)] z-50"
              >
                <DropdownMenuLabel className="px-3 py-2 text-xs font-semibold text-[var(--admin-text-muted)] flex items-center justify-between gap-2">
                  <span className="truncate text-[var(--admin-text-body)]">{user?.discord_username || user?.username || 'ทีมงาน'}</span>
                  <AdminStatusBadge variant="owner" size="sm">Staff</AdminStatusBadge>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-1 bg-[var(--admin-border-subtle)]" />
                <DropdownMenuItem
                  onClick={() => setStaffNoteOpen(true)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-[var(--admin-radius-control)] text-xs sm:text-sm font-medium cursor-pointer text-[var(--admin-text-body)] hover:bg-[var(--admin-surface-subtle)] focus:bg-[var(--admin-surface-subtle)]"
                >
                  <MessageSquareHeart className="w-4 h-4 text-[var(--admin-accent-amber)] shrink-0" />
                  <span className="flex-1">แก้ไขข้อความต้อนรับ</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Staff Note Modal */}
            <StaffNoteModal
              open={staffNoteOpen}
              onOpenChange={setStaffNoteOpen}
              currentUser={user}
            />

            {/* Mobile / Tablet Navigation Sheet */}
            <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="lg:hidden gap-1.5 text-xs h-9 px-2.5 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)]"
                >
                  <Menu className="w-4 h-4 text-[var(--admin-accent-amber)]" />
                  <span className="max-w-[70px] truncate font-medium">{activeItem?.label}</span>
                  <ChevronDown className={cn('w-3.5 h-3.5 transition-transform text-[var(--admin-text-muted)]', sidebarOpen && 'rotate-180')} />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[85vw] sm:max-w-md p-0 flex flex-col bg-[var(--admin-surface-section)] text-[var(--admin-text-body)] border-r border-[var(--admin-border-default)]">
                <SheetHeader className="p-4 pb-3 border-b border-[var(--admin-border-subtle)] text-left">
                  <SheetTitle className="flex items-center gap-2">
                    <BearLogoText />
                    <AdminStatusBadge variant="owner" size="sm">
                      เมนูจัดการ
                    </AdminStatusBadge>
                  </SheetTitle>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                  {dropdownNavTree.map((cat) => (
                    <div key={cat.id} className="space-y-3">
                      <div className="flex items-center gap-2 pb-1 border-b border-[var(--admin-border-subtle)]">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--admin-accent-amber)]">
                          {cat.label}
                        </span>
                      </div>
                      {cat.subMenus?.map((sub, sIdx) => (
                        <div key={sIdx} className="space-y-1.5 pl-1">
                          <p className="text-xs font-semibold text-[var(--admin-text-muted)]">{sub.title}</p>
                          <div className="space-y-1">
                            {sub.items.map((item) => {
                              const Icon = item.icon;
                              const isActive = canonicalActiveTab === item.id;
                              return (
                                <button
                                  key={item.id}
                                  onClick={() => {
                                    if (item.id) handleNavClick(item.id);
                                    setSidebarOpen(false);
                                  }}
                                  className={cn(
                                    "w-full flex items-center gap-3 p-2.5 rounded-[var(--admin-radius-card)] text-left transition-colors duration-150",
                                    isActive
                                      ? "bg-[var(--admin-accent-amber-soft)] border border-[var(--admin-status-warning-border)] text-[var(--admin-text-heading)] font-semibold"
                                      : "hover:bg-[var(--admin-surface-subtle)] text-[var(--admin-text-body)]"
                                  )}
                                >
                                  <div className={cn(
                                    "w-8 h-8 rounded-[var(--admin-radius-control)] flex items-center justify-center shrink-0",
                                    isActive
                                      ? "bg-[var(--admin-accent-amber)] text-white shadow-xs"
                                      : "bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)]"
                                  )}>
                                    <Icon className="w-4 h-4" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-semibold truncate">{item.label}</p>
                                    <p className="text-xs text-[var(--admin-text-muted)] truncate">{item.description}</p>
                                  </div>
                                  {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[var(--admin-accent-amber)] shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>

                {/* Mobile Sheet Footer: Theme Switcher */}
                <div className="p-3.5 border-t border-[var(--admin-border-subtle)] flex items-center justify-between bg-[var(--admin-surface-subtle)] shrink-0">
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold text-[var(--admin-text-body)]">สลับธีม</span>
                    <span className="text-xs text-[var(--admin-text-muted)]">โหมดมืด / สว่าง</span>
                  </div>
                  <AnimatedThemeToggler
                    className="h-9 w-9 rounded-[var(--admin-radius-control)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:bg-[var(--admin-surface-subtle)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-body)] transition-colors duration-150 shadow-xs"
                    title="สลับธีม"
                  />
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      {/* ─── Main content layout (Full width, No sidebar) ─── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Page title hierarchy & Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--admin-border-subtle)]">
          {activeItem && (
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[var(--admin-radius-card)] bg-[var(--admin-accent-amber-soft)] border border-[var(--admin-status-warning-border)] text-[var(--admin-accent-amber)] flex items-center justify-center shrink-0">
                <activeItem.icon className="w-5 h-5 admin-icon" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-[var(--admin-text-muted)] mb-0.5">
                  <button
                    type="button"
                    onClick={() => handleNavClick('overview')}
                    className="hover:text-[var(--admin-accent-amber)] transition-colors duration-150 cursor-pointer"
                  >
                    แดชบอร์ด
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
                  <span className="truncate">
                    {activeItem.groupLabel || GROUP_LABELS[activeItem.group]?.label}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-[var(--admin-text-heading)] leading-tight tracking-tight flex items-center gap-2 flex-wrap">
                  <span className="truncate">{activeItem.label}</span>
                  {activeItem.ownerOnly && (
                    <AdminStatusBadge variant="owner" showDefaultIcon size="sm">
                      เฉพาะ Owner
                    </AdminStatusBadge>
                  )}
                </h1>
              </div>
            </div>
          )}
        </div>

        <div className="animate-fade-in">
          {renderContent()}
        </div>
      </main>

      {/* Floating Background Task Progress Widget */}
      <HealingBatchFloatingWidget />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   Users Management Component
   ═══════════════════════════════════════════════════════ */
interface UsersManagementProps {
  currentUser: { id: string; is_owner?: boolean } | null;
  isOwner?: boolean;
}

const USERS_PER_PAGE = 15;

interface CustomPermission { id: string; name: string; color: string | null; }

function UsersManagement({ currentUser, isOwner }: UsersManagementProps) {
  const navigate = useNavigate();
  const [users, setUsers] = useState<(Profile & { roles?: UserRole[] })[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const { toast } = useToast();

  // Custom permissions dialog
  const [customPermissions, setCustomPermissions] = useState<CustomPermission[]>([]);
  const [permDialogUser, setPermDialogUser] = useState<(Profile & { roles?: UserRole[] }) | null>(null);
  const [userCustomPerms, setUserCustomPerms] = useState<string[]>([]); // permission_ids
  const [loadingPerms, setLoadingPerms] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);

  // Confirm dialog for ban/unban and Owner toggle
  const [confirmAction, setConfirmAction] = useState<{
    type: 'ban' | 'role';
    user: Profile & { roles?: UserRole[] };
    currentlyActive: boolean;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const fetchUsers = useCallback(async () => {
    try {
      const [profiles, roles] = await withRetry(async () => {
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles').select('*').order('created_at', { ascending: false });
        if (profilesError) throw profilesError;

        const { data: roles, error: rolesError } = await supabase.from('user_roles').select('*');
        if (rolesError) throw rolesError;

        return [profiles, roles] as const;
      });

      const usersWithRoles = (profiles || []).map(profile => ({
        ...profile,
        roles: (roles || []).filter(r => r.user_id === profile.id),
      }));
      setUsers(usersWithRoles);
    } catch (error) {
      console.error('Error fetching users:', error);
      toast({ title: 'เกิดข้อผิดพลาด', description: 'ไม่สามารถโหลดข้อมูลผู้ใช้ได้', variant: 'destructive' });
      setUsers([]); // Set empty array on error to prevent undefined
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  async function openPermDialog(u: Profile & { roles?: UserRole[] }) {
    setPermDialogUser(u);
    setLoadingPerms(true);
    try {
      const [{ data: allPerms }, { data: userPerms }] = await Promise.all([
        supabase.from('custom_permissions').select('id, name, color').order('name'),
        supabase.from('user_custom_permissions').select('permission_id').eq('user_id', u.id),
      ]);
      setCustomPermissions((allPerms || []) as CustomPermission[]);
      setUserCustomPerms((userPerms || []).map((p) => p.permission_id));
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingPerms(false);
    }
  }

  async function saveUserPerms() {
    if (!permDialogUser) return;
    setSavingPerms(true);
    try {
      // Delete all existing
      await supabase.from('user_custom_permissions').delete().eq('user_id', permDialogUser.id);
      // Insert selected
      if (userCustomPerms.length > 0) {
        await supabase.from('user_custom_permissions').insert(
          userCustomPerms.map(pid => ({ user_id: permDialogUser.id, permission_id: pid, assigned_by: currentUser?.id }))
        );
      }
      toast({ title: 'บันทึกสิทธิ์แล้ว' });
      setPermDialogUser(null);
    } catch (e) {
      const error = e as Error;
      toast({ title: 'เกิดข้อผิดพลาด', description: error.message, variant: 'destructive' });
    } finally {
      setSavingPerms(false);
    }
  }

  function toggleCustomPerm(permId: string) {
    setUserCustomPerms(prev =>
      prev.includes(permId) ? prev.filter(p => p !== permId) : [...prev, permId]
    );
  }

  async function toggleBan(userId: string, currentlyBanned: boolean) {
    if (userId === currentUser?.id) {
      toast({ title: 'ไม่สามารถดำเนินการได้', description: 'คุณไม่สามารถแบนตัวเองได้', variant: 'destructive' });
      return;
    }
    const targetUser = users.find(u => u.id === userId);
    const targetIsOwner = targetUser?.roles?.some(r => r.role === 'owner');
    if (targetIsOwner && !isOwner) {
      toast({ title: 'ไม่มีสิทธิ์', description: 'คุณไม่สามารถแบน Owner ได้', variant: 'destructive' });
      return;
    }
    try {
      const { data, error } = await supabase.from('profiles').update({ is_banned: !currentlyBanned }).eq('id', userId).select().single();
      if (error || !data) { toast({ title: 'เกิดข้อผิดพลาด', description: 'ไม่สามารถอัปเดตสถานะการแบนได้', variant: 'destructive' }); return; }
      setUsers(users.map(u => u.id === userId ? { ...u, is_banned: !currentlyBanned } : u));
      toast({ title: currentlyBanned ? 'ปลดแบนแล้ว' : 'แบนแล้ว', description: currentlyBanned ? 'ผู้ใช้ถูกปลดแบนแล้ว' : 'ผู้ใช้ถูกแบนแล้ว' });
    } catch (error) {
      console.error('Error toggling ban:', error);
      toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
    }
  }

  async function toggleRole(userId: string, role: 'moderator', hasRole: boolean) {
    if (!isOwner) { toast({ title: 'ไม่มีสิทธิ์', description: 'เฉพาะ Owner เท่านั้นที่สามารถจัดการสิทธิ์ Owner ได้', variant: 'destructive' }); return; }
    if (userId === currentUser?.id) { toast({ title: 'ไม่สามารถดำเนินการได้', description: 'คุณไม่สามารถถอดสิทธิ์ของตัวเองได้', variant: 'destructive' }); return; }
    try {
      if (hasRole) {
        const { error } = await supabase.from('user_roles').delete().eq('user_id', userId).eq('role', role);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('user_roles').insert({ user_id: userId, role });
        if (error) throw error;
      }
      fetchUsers();
      toast({ title: 'อัปเดตสิทธิ์แล้ว', description: hasRole ? 'ลบสิทธิ์ Owner แล้ว' : 'เพิ่มสิทธิ์ Owner แล้ว' });
    } catch (error) {
      console.error('Error toggling role:', error);
      toast({ title: 'เกิดข้อผิดพลาด', variant: 'destructive' });
    }
  }

  const filteredUsers = (users || []).filter(u => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      (u.username || '').toLowerCase().includes(q) ||
      (u.discord_id || '').includes(q) ||
      (u.discord_username ?? '').toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedUsers = filteredUsers.slice((safeCurrentPage - 1) * USERS_PER_PAGE, safeCurrentPage * USERS_PER_PAGE);

  // Reset to page 1 when search changes
  useEffect(() => { setCurrentPage(1); }, [searchQuery]);



  return (
    <div className="space-y-4">
      <AdminPageSection
        icon={Users}
        title="จัดการผู้ใช้"
        badge={<AdminStatusBadge variant="neutral">{filteredUsers.length} คน</AdminStatusBadge>}
        actions={
          <div className="w-full sm:w-72">
            <AdminSearch
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="ค้นหาผู้ใช้, Discord ID, username..."
            />
          </div>
        }
      >
        <AdminDataTable
          loading={loading}
          skeletonRows={8}
          isEmpty={filteredUsers.length === 0}
          emptyState={
            <AdminEmptyState
              icon={Users}
              title="ไม่พบข้อมูลผู้ใช้"
              description="ลองค้นหาด้วยชื่อผู้ใช้, Discord username หรือ Discord ID อีกครั้ง"
            />
          }
          pagination={
            <AdminPagination
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              totalItems={filteredUsers.length}
              itemLabel="คน"
            />
          }
        >
          <AdminTable>
            <AdminTableHeader>
              <AdminTableRow>
                <AdminTableHead>ผู้ใช้</AdminTableHead>
                <AdminTableHead className="hidden md:table-cell">Discord ID</AdminTableHead>
                <AdminTableHead>สิทธิ์</AdminTableHead>
                <AdminTableHead>สถานะ</AdminTableHead>
                <AdminTableHead className="text-right">จัดการ</AdminTableHead>
              </AdminTableRow>
            </AdminTableHeader>
            <AdminTableBody>
              {paginatedUsers.map((u) => (
                <AdminTableRow key={u.id} clickable>
                  <AdminTableCell className="py-3 px-3 sm:px-4">
                    <div className="flex items-center gap-2.5">
                      {u.avatar_url ? (
                        <img src={u.avatar_url} className="w-8 h-8 rounded-full shrink-0 border border-[var(--admin-border-subtle)]" alt="" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[var(--admin-surface-subtle)] flex items-center justify-center shrink-0 text-[var(--admin-text-muted)]">
                          <User className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-[var(--admin-text-body)] truncate max-w-[120px] sm:max-w-[180px]">
                          {u.username}
                        </p>
                        {u.discord_username && (
                          <p className="text-xs text-[var(--admin-text-muted)] truncate max-w-[120px] sm:max-w-[180px]">
                            @{u.discord_username}
                          </p>
                        )}
                      </div>
                    </div>
                  </AdminTableCell>
                  <AdminTableCell className="hidden md:table-cell py-3 px-3 sm:px-4">
                    <div className="space-y-0.5">
                      <p className="font-mono text-xs text-[var(--admin-text-body)]">{u.discord_id}</p>
                      {u.discord_username && (
                        <p className="text-xs text-[var(--admin-text-muted)]">@{u.discord_username}</p>
                      )}
                    </div>
                  </AdminTableCell>
                  <AdminTableCell className="py-3 px-3 sm:px-4">
                    {u.roles?.find(r => r.role === 'moderator') ? (
                      <AdminStatusBadge variant="owner" showDefaultIcon size="sm">Owner</AdminStatusBadge>
                    ) : (
                      <AdminStatusBadge variant="neutral" size="sm">User</AdminStatusBadge>
                    )}
                  </AdminTableCell>
                  <AdminTableCell className="py-3 px-3 sm:px-4">
                    {u.is_banned ? (
                      <AdminStatusBadge variant="danger" icon={<Ban className="w-3.5 h-3.5 shrink-0" />} size="sm">
                        แบน
                      </AdminStatusBadge>
                    ) : (
                      <AdminStatusBadge variant="success" showDefaultIcon size="sm">
                        ปกติ
                      </AdminStatusBadge>
                    )}
                  </AdminTableCell>
                  <AdminTableCell className="text-right py-3 px-3 sm:px-4">
                    <div className="flex justify-end">
                      <DropdownMenu
                        options={[
                          ...(u.discord_id ? [{
                            label: 'คัดลอก Discord ID',
                            Icon: <Copy className="h-4 w-4" />,
                            onClick: () => {
                              navigator.clipboard.writeText(u.discord_id);
                              toast({ title: 'คัดลอก Discord ID แล้ว' });
                            },
                          }] : []),
                          ...(isOwner ? [{
                            label: 'จัดการสิทธิ์กำหนดเอง',
                            Icon: <Key className="h-4 w-4" />,
                            onClick: () => openPermDialog(u),
                          }] : []),
                          ...(isOwner && u.id !== currentUser?.id ? [{
                            label: u.roles?.some(r => r.role === 'moderator') ? 'ถอดสิทธิ์ Owner' : 'มอบสิทธิ์ Owner',
                            Icon: <Shield className="h-4 w-4" />,
                            onClick: () => setConfirmAction({
                              type: 'role',
                              user: u,
                              currentlyActive: !!u.roles?.some(r => r.role === 'moderator'),
                            }),
                          }] : []),
                          ...(u.id !== currentUser?.id ? [{
                            label: u.is_banned ? 'ปลดแบนผู้ใช้' : 'แบนผู้ใช้',
                            Icon: <Ban className="h-4 w-4" />,
                            onClick: () => setConfirmAction({
                              type: 'ban',
                              user: u,
                              currentlyActive: u.is_banned,
                            }),
                            variant: (!u.is_banned ? 'destructive' : 'default') as 'destructive' | 'default',
                          }] : []),
                        ]}
                      />
                    </div>
                  </AdminTableCell>
                </AdminTableRow>
              ))}
            </AdminTableBody>
          </AdminTable>
        </AdminDataTable>
      </AdminPageSection>

      {/* ─── Custom Permissions Dialog ─── */}
      <Dialog open={!!permDialogUser} onOpenChange={(open) => { if (!open) setPermDialogUser(null); }}>
        <DialogContent className="max-w-md rounded-[var(--admin-radius-modal)] border-[var(--admin-border-default)] bg-[var(--admin-surface-section)]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--admin-text-heading)]">
              <Key className="w-4 h-4 text-[var(--admin-accent-amber)]" />
              สิทธิ์กำหนดเอง — {permDialogUser?.username}
            </DialogTitle>
          </DialogHeader>
          {loadingPerms ? (
            <AdminSkeletonRows count={4} />
          ) : customPermissions.length === 0 ? (
            <AdminEmptyState
              icon={Key}
              title="ยังไม่มีสิทธิ์กำหนดเองในระบบ"
              description="สามารถสร้างสิทธิ์กำหนดเองได้ที่หน้า จัดการสิทธิ์"
              className="py-8"
            />
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {customPermissions.map(perm => (
                <label key={perm.id} className="flex items-center gap-3 p-2.5 rounded-[var(--admin-radius-control)] hover:bg-[var(--admin-surface-subtle)] cursor-pointer transition-colors duration-150">
                  <Checkbox
                    checked={userCustomPerms.includes(perm.id)}
                    onCheckedChange={() => toggleCustomPerm(perm.id)}
                  />
                  <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: perm.color || '#6366f1' }} />
                  <span className="text-sm font-medium text-[var(--admin-text-body)]">{perm.name}</span>
                </label>
              ))}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setPermDialogUser(null)}
              className="h-9 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]"
            >
              ยกเลิก
            </Button>
            <Button
              onClick={saveUserPerms}
              disabled={savingPerms}
              className="h-9 rounded-[var(--admin-radius-control)]"
            >
              {savingPerms ? 'กำลังบันทึก...' : 'บันทึก'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Ban / Owner Role Confirm Dialog ─── */}
      <AdminConfirmDialog
        open={!!confirmAction}
        onOpenChange={(open) => { if (!open && !confirmLoading) setConfirmAction(null); }}
        title={
          confirmAction?.type === 'ban'
            ? (confirmAction.currentlyActive ? 'ยืนยันการปลดแบนผู้ใช้' : 'ยืนยันการแบนผู้ใช้')
            : (confirmAction?.currentlyActive ? 'ยืนยันการถอดสิทธิ์ Owner' : 'ยืนยันการมอบสิทธิ์ Owner')
        }
        description={
          confirmAction?.type === 'ban'
            ? (confirmAction.currentlyActive
                ? `ต้องการปลดแบน "${confirmAction.user.username}" เพื่อให้กลับมาใช้งานระบบได้ตามปกติใช่หรือไม่?`
                : `ต้องการแบน "${confirmAction.user.username}" ออกจากระบบใช่หรือไม่? ผู้ใช้จะไม่สามารถเข้าใช้งานได้จนกว่าจะปลดแบน`)
            : (confirmAction?.currentlyActive
                ? `ต้องการถอดสิทธิ์ Owner ออกจาก "${confirmAction.user.username}" ใช่หรือไม่?`
                : `ต้องการมอบสิทธิ์ Owner ให้แก่ "${confirmAction?.user.username}" ใช่หรือไม่? ผู้ใช้จะสามารถเข้าถึงและจัดการระบบทั้งหมดได้`)
        }
        confirmLabel={
          confirmAction?.type === 'ban'
            ? (confirmAction.currentlyActive ? 'ปลดแบน' : 'แบนผู้ใช้')
            : (confirmAction?.currentlyActive ? 'ถอดสิทธิ์ Owner' : 'มอบสิทธิ์ Owner')
        }
        cancelLabel="ยกเลิก"
        variant={
          confirmAction?.type === 'ban'
            ? (confirmAction.currentlyActive ? 'warning' : 'destructive')
            : (confirmAction?.currentlyActive ? 'destructive' : 'warning')
        }
        loading={confirmLoading}
        onConfirm={async () => {
          if (!confirmAction) return;
          setConfirmLoading(true);
          try {
            if (confirmAction.type === 'ban') {
              await toggleBan(confirmAction.user.id, confirmAction.currentlyActive);
            } else {
              await toggleRole(confirmAction.user.id, 'moderator', confirmAction.currentlyActive);
            }
            setConfirmAction(null);
          } finally {
            setConfirmLoading(false);
          }
        }}
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   Reports Management Component
   ═══════════════════════════════════════════════════════ */
function ReportsManagement() {
  const [reports, setReports] = useState<(Report & { reporter?: Profile; reported_user?: Profile })[]>([]);
  const [cancelRequests, setCancelRequests] = useState<(TagWarnCancelRequest & { requester?: Profile; approver?: Profile })[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [caseQuery, setCaseQuery] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [baristaQuery, setBaristaQuery] = useState('');
  const [dateQuery, setDateQuery] = useState('');
  const [minigamePendingCount, setMinigamePendingCount] = useState(0);
  const { toast } = useToast();
  const { notify } = useAdminNotification();
  const { user } = useAuth();

  const cancelPendingCount = useMemo(() => {
    return cancelRequests.filter((r) => r.status === 'pending').length;
  }, [cancelRequests]);

  const userReportsPendingCount = useMemo(() => {
    return reports.filter((r) => r.status === 'open' || r.status === 'investigating').length;
  }, [reports]);

  const normalizeUserLabel = (value?: string | null) => {
    if (!value) return 'Unknown';
    const matched = value.match(/^User-(\d+)$/i);
    return matched?.[1] || value;
  };

  const fetchReports = useCallback(async () => {
    try {
      const data = await withRetry(async () => {
        const { data, error } = await supabase.from('reports').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return data;
      });
      const userIds = new Set<string>();
      (data || []).forEach(r => { 
        if (r.reporter_id) userIds.add(r.reporter_id); 
        if (r.reported_user_id) userIds.add(r.reported_user_id); 
      });
      const { data: profiles } = await supabase.from('profiles').select('*').in('id', Array.from(userIds));
      const profileMap = new Map((profiles || []).map(p => [p.id, p]));
      const reportsWithUsers = (data || []).map(r => ({ ...r, reporter: profileMap.get(r.reporter_id), reported_user: profileMap.get(r.reported_user_id) }));
      setReports(reportsWithUsers);

      const { data: cancelData, error: cancelError } = await supabase
        .from('tag_warn_cancel_requests')
        .select('*')
        .order('created_at', { ascending: false });

      if (cancelError) throw cancelError;

      const typedCancelData = (cancelData || []) as unknown as TagWarnCancelRequest[];

      const requestUserIds = new Set<string>();
      typedCancelData.forEach((req) => {
        if (req.requested_by) requestUserIds.add(req.requested_by);
        if (req.approved_by) requestUserIds.add(req.approved_by);
      });

      let requestProfileMap = new Map<string, Profile>();
      if (requestUserIds.size > 0) {
        const { data: requestProfiles } = await supabase
          .from('profiles')
          .select('*')
          .in('id', Array.from(requestUserIds));
        requestProfileMap = new Map((requestProfiles || []).map((p) => [p.id, p]));
      }

      setCancelRequests(
        typedCancelData.map((req) => ({
          ...req,
          requester: requestProfileMap.get(req.requested_by),
          approver: req.approved_by ? requestProfileMap.get(req.approved_by) : undefined,
        })),
      );
    } catch (error) {
      console.error('Error fetching reports:', error);
      toast({ title: 'เกิดข้อผิดพลาด', description: 'ไม่สามารถโหลดรายงานได้', variant: 'destructive' });
      setReports([]); // Set empty array on error
      setCancelRequests([]); // Set empty array on error
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { fetchReports(); }, [fetchReports]);

  async function updateReportStatus(reportId: string, status: ReportStatus) {
    try {
      const { error } = await supabase.from('reports').update({ status, handled_at: status !== 'open' ? new Date().toISOString() : null }).eq('id', reportId);
      if (error) throw error;
      setReports(reports.map(r => r.id === reportId ? { ...r, status } : r));
      notify.info(
        'อัปเดตเคสรายงานแล้ว',
        `เคสรายงานได้รับการเปลี่ยนสถานะเป็น "${statusConfig[status]?.label || status}" เรียบร้อย`
      );
    } catch (error) {
      console.error('Error updating report:', error);
      notify.error('เกิดข้อผิดพลาด', 'ไม่สามารถอัปเดตสถานะรายงานได้');
    }
  }

  async function updateCancelRequestStatus(req: TagWarnCancelRequest, status: 'approved' | 'rejected') {
    if (!user?.id) {
      toast({ title: 'ไม่พบข้อมูลผู้ใช้', description: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง', variant: 'destructive' });
      return;
    }

    setApprovingId(req.id);

    const nowIso = new Date().toISOString();
    const payload =
      status === 'approved'
        ? {
            status,
            approved_by: user.id,
            approved_at: nowIso,
            rejected_by: null,
            rejected_at: null,
          }
        : {
            status,
            rejected_by: user.id,
            rejected_at: nowIso,
            approved_by: null,
            approved_at: null,
            external_sync_status: req.external_sync_status,
            external_synced_at: req.external_synced_at,
            external_sync_error: req.external_sync_error,
          };

    try {
      let updatedPayload = payload;

      if (status === 'approved') {
        const { data, error } = await supabase.functions.invoke('tag-warn-cancel-sync', {
          body: {
            request_id: req.id,
            approved_by: user.id,
          },
        });

        if (error) throw error;

        const requestData = data?.request;
        if (!requestData) {
          throw new Error('ไม่พบข้อมูลคำขอหลังอนุมัติ');
        }

        updatedPayload = {
          status: requestData.status,
          approved_by: requestData.approved_by,
          approved_at: requestData.approved_at,
          rejected_by: requestData.rejected_by,
          rejected_at: requestData.rejected_at,
          external_sync_status: requestData.external_sync_status,
          external_synced_at: requestData.external_synced_at,
          external_sync_error: requestData.external_sync_error,
        };

        if (data?.sync_success === false) {
          notify.error(
            'Discord API Sync ล้มเหลว',
            'สถานะคำขอถูกอัปเดตแล้ว แต่ส่งข้อมูล cancel ไป TagWarn ไม่สำเร็จ กรุณากด Retry'
          );
        }
      } else {
        const { error } = await supabase
          .from('tag_warn_cancel_requests')
          .update(payload)
          .eq('id', req.id)
          .eq('status', 'pending');

        if (error) throw error;
      }

      setCancelRequests((prev) =>
        prev.map((item) => {
          if (item.id !== req.id) return item;
          return {
            ...item,
            ...updatedPayload,
            approver: status === 'approved' ? ({ id: user.id, username: user.username ?? null } as Profile) : undefined,
          };
        }),
      );

      if (!(status === 'approved' && updatedPayload.external_sync_status === 'failed')) {
        if (status === 'approved') {
          notify.success(
            'อนุมัติคำขอยกเลิกสำเร็จ',
            `เคส #${req.warn_sequence ?? '-'} ได้รับการอนุมัติยกเลิกประวัติเรียบร้อยแล้ว`
          );
        } else {
          notify.warning(
            'ปฏิเสธคำขอยกเลิกเคส',
            `เคส #${req.warn_sequence ?? '-'} คำขอยกเลิกถูกปฏิเสธแล้ว`
          );
        }
      }
    } catch (error: unknown) {
      console.error('Error updating cancel request:', error);
      notify.error(
        'Discord API Error',
        await getEdgeFunctionErrorMessage(error, 'ไม่สามารถอัปเดตคำขอได้')
      );
    } finally {
      setApprovingId(null);
    }
  }

  async function approveCancelRequest(req: TagWarnCancelRequest) {
    await updateCancelRequestStatus(req, 'approved');
  }

  async function rejectCancelRequest(req: TagWarnCancelRequest) {
    await updateCancelRequestStatus(req, 'rejected');
  }

  const filteredReports = reports
    .slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .filter((r) => {
      const statusMatched = filterStatus === 'all' || r.status === filterStatus;
      const caseMatched = !caseQuery.trim() || r.id.toLowerCase().includes(caseQuery.trim().toLowerCase());

      const memberLabel = normalizeUserLabel(r.reported_user?.username);
      const memberMatched =
        !memberQuery.trim() ||
        r.reported_user_id.toLowerCase().includes(memberQuery.trim().toLowerCase()) ||
        memberLabel.toLowerCase().includes(memberQuery.trim().toLowerCase());

      const baristaLabel = normalizeUserLabel(r.reporter?.username);
      const baristaMatched =
        !baristaQuery.trim() ||
        r.reporter_id.toLowerCase().includes(baristaQuery.trim().toLowerCase()) ||
        baristaLabel.toLowerCase().includes(baristaQuery.trim().toLowerCase());

      const reportDate = new Date(r.created_at).toISOString().slice(0, 10);
      const dateMatched = !dateQuery || reportDate === dateQuery;

      return statusMatched && caseMatched && memberMatched && baristaMatched && dateMatched;
    });

  const statusConfig: Record<string, { label: string; icon: typeof CheckCircle; className: string }> = {
    open: { label: 'รอดำเนินการ', icon: Clock, className: 'text-warning border-warning' },
    investigating: { label: 'กำลังตรวจสอบ', icon: Eye, className: 'text-info border-info' },
    resolved: { label: 'แก้ไขแล้ว', icon: CheckCircle, className: 'text-success border-success' },
    dismissed: { label: 'ยกเลิก', icon: XCircle, className: 'text-muted-foreground' },
  };

  const typeLabels: Record<string, string> = {
    inappropriate_behavior: 'พฤติกรรมไม่เหมาะสม',
    adult_content: 'เนื้อหาผู้ใหญ่',
    spam: 'สแปม',
    harassment: 'คุกคาม',
    other: 'อื่นๆ',
  };

  const totalPendingAll = minigamePendingCount + cancelPendingCount + userReportsPendingCount;

  const statusBadgeVariant: Record<string, 'open' | 'investigating' | 'resolved' | 'neutral'> = {
    open: 'open',
    investigating: 'investigating',
    resolved: 'resolved',
    dismissed: 'neutral',
  };

  const hasReportFilters = Boolean(
    filterStatus !== 'all' || caseQuery.trim() || memberQuery.trim() || baristaQuery.trim() || dateQuery
  );

  const resetReportFilters = () => {
    setFilterStatus('all');
    setCaseQuery('');
    setMemberQuery('');
    setBaristaQuery('');
    setDateQuery('');
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="rounded-[var(--admin-radius-section)] border border-[var(--admin-border-default)] bg-[var(--admin-surface-section)] p-5 shadow-sm">
        <AdminToolbar
          title={
            <span className="flex items-center gap-2.5 text-lg sm:text-xl font-bold text-[var(--admin-text-heading)]">
              <Flag className="w-5 h-5 text-[var(--admin-status-danger)] shrink-0" />
              ศูนย์จัดการรายงานและคำขออนุมัติ (Reports & Approvals Hub)
            </span>
          }
          left={
            <p className="text-xs sm:text-sm text-[var(--admin-text-muted)] w-full">
              ศูนย์รวมคำขอแก้ไขคลังมินิเกมจากทีมงาน, คำขอยกเลิกประวัติเตือน TagWarn, และรายงานพฤติกรรมผู้ใช้จากห้องบาร์
            </p>
          }
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              {totalPendingAll > 0 ? (
                <AdminStatusBadge variant="warning" size="md">
                  {totalPendingAll} รายการรอดำเนินการ
                </AdminStatusBadge>
              ) : (
                <AdminStatusBadge variant="success" size="md">
                  ไม่มีคำขอค้าง
                </AdminStatusBadge>
              )}
              <Button
                size="sm"
                variant="outline"
                className="h-9 rounded-[var(--admin-radius-control)] text-xs gap-1.5 border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] hover:bg-[var(--admin-surface-subtle)]"
                onClick={() => fetchReports()}
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> ดึงข้อมูลสด
              </Button>
            </div>
          }
        />
      </div>

      {/* 3 Main Tabs */}
      <Tabs defaultValue="minigame_requests" className="w-full space-y-6">
        <TabsList className="bg-[var(--admin-surface-subtle)] p-1.5 rounded-[var(--admin-radius-card)] border border-[var(--admin-border-default)] grid grid-cols-1 sm:grid-cols-3 h-auto gap-1">
          <TabsTrigger value="minigame_requests" className="rounded-[var(--admin-radius-control)] py-2.5 text-xs sm:text-sm font-bold gap-2 data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs">
            <Gamepad2 className="w-4 h-4 text-[var(--admin-accent-amber)]" />
            <span>คำขอมินิเกม</span>
            {minigamePendingCount > 0 && (
              <AdminStatusBadge variant="warning" size="sm">
                {minigamePendingCount}
              </AdminStatusBadge>
            )}
          </TabsTrigger>

          <TabsTrigger value="tagwarn_cancel" className="rounded-[var(--admin-radius-control)] py-2.5 text-xs sm:text-sm font-bold gap-2 data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs">
            <AlertTriangle className="w-4 h-4 text-[var(--admin-status-warning)]" />
            <span>คำขอยกเลิก TagWarn</span>
            {cancelPendingCount > 0 && (
              <AdminStatusBadge variant="warning" size="sm">
                {cancelPendingCount}
              </AdminStatusBadge>
            )}
          </TabsTrigger>

          <TabsTrigger value="user_reports" className="rounded-[var(--admin-radius-control)] py-2.5 text-xs sm:text-sm font-bold gap-2 data-[state=active]:bg-[var(--admin-surface-card)] data-[state=active]:text-[var(--admin-text-heading)] data-[state=active]:shadow-xs">
            <Flag className="w-4 h-4 text-[var(--admin-status-danger)]" />
            <span>รายงานผู้ใช้</span>
            {userReportsPendingCount > 0 && (
              <AdminStatusBadge variant="danger" size="sm">
                {userReportsPendingCount}
              </AdminStatusBadge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: MINIGAME CHANGE REQUESTS HUB */}
        <TabsContent value="minigame_requests" className="space-y-4">
          <MinigameRequestsManagement onPendingCountChange={setMinigamePendingCount} />
        </TabsContent>

        {/* TAB 2: TAGWARN CANCEL REQUESTS */}
        <TabsContent value="tagwarn_cancel" className="space-y-4">
          <AdminPageSection
            icon={AlertTriangle}
            title="คำขอยกเลิกประวัติเตือน TagWarn"
            description="คำขอจากบาริสต้า/ทีมงาน เพื่อขอยกเลิกการเตือนผู้ใช้ (ต้องได้รับอนุมัติโดย Owner)"
            badge={<AdminStatusBadge variant="neutral" size="sm">{cancelRequests.length} คำขอ</AdminStatusBadge>}
          >
            {cancelRequests.length === 0 ? (
              <AdminEmptyState
                icon={AlertTriangle}
                title="ยังไม่มีคำขอยกเลิกในระบบ"
                description="เมื่อทีมงานส่งคำขอยกเลิกประวัติเตือน TagWarn รายการจะปรากฏที่นี่"
              />
            ) : (
              <div className="space-y-3">
                {cancelRequests.map((req) => (
                  <Card key={req.id} className="bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] border-l-4 border-l-[var(--admin-status-warning)] rounded-[var(--admin-radius-card)] shadow-xs overflow-hidden">
                    <CardContent className="p-4 flex flex-wrap items-center gap-3 justify-between">
                      <div className="space-y-1 text-sm">
                        <div className="flex items-center gap-2 flex-wrap">
                          <AdminStatusBadge variant="neutral" size="sm">
                            เคส #{req.warn_sequence ?? '-'}
                          </AdminStatusBadge>
                          <AdminStatusBadge
                            variant={req.status === 'pending' ? 'pending' : req.status === 'approved' ? 'approved' : 'rejected'}
                            size="sm"
                          >
                            {req.status === 'pending' ? 'รออนุมัติ' : req.status === 'approved' ? 'อนุมัติแล้ว' : 'ปฏิเสธ'}
                          </AdminStatusBadge>
                          <span className="text-xs text-[var(--admin-text-muted)]">{new Date(req.created_at).toLocaleString('th-TH')}</span>
                        </div>
                        <p className="text-xs text-[var(--admin-text-muted)] mt-1">
                          สมาชิก: <strong className="text-[var(--admin-text-heading)]">{req.member_id ?? '-'}</strong> • ผู้ส่งคำขอ:{' '}
                          <strong className="text-[var(--admin-text-heading)]">{req.requested_by_name || req.requester?.username || 'Unknown'}</strong>
                          {req.approved_at && (
                            <> • อนุมัติเมื่อ {new Date(req.approved_at).toLocaleString('th-TH')}</>
                          )}
                        </p>
                      </div>

                      {req.status === 'pending' && user?.is_owner && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => rejectCancelRequest(req)}
                            disabled={approvingId === req.id}
                            className="gap-1.5 rounded-[var(--admin-radius-control)] text-xs h-8"
                          >
                            <XCircle className="w-3.5 h-3.5" /> ปฏิเสธ
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => approveCancelRequest(req)}
                            disabled={approvingId === req.id}
                            className="gap-1.5 rounded-[var(--admin-radius-control)] bg-[var(--admin-status-success)] hover:opacity-90 text-white text-xs h-8"
                          >
                            {approvingId === req.id && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                            <CheckCircle className="w-3.5 h-3.5" /> อนุมัติ
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </AdminPageSection>
        </TabsContent>

        {/* TAB 3: USER REPORTS */}
        <TabsContent value="user_reports" className="space-y-4">
          <AdminPageSection
            icon={Flag}
            title="รายงานพฤติกรรมผู้ใช้ (User Reports)"
            description="รายการรายงานพฤติกรรมจากห้องแชทลับและระบบดูแลความปลอดภัย"
            badge={<AdminStatusBadge variant="neutral" size="sm">{filteredReports.length} รายการ</AdminStatusBadge>}
            actions={
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-40 h-9 text-xs border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)] rounded-[var(--admin-radius-control)]">
                  <SelectValue placeholder="กรองสถานะ" />
                </SelectTrigger>
                <SelectContent className="rounded-[var(--admin-radius-card)]">
                  <SelectItem value="all">ทั้งหมด</SelectItem>
                  <SelectItem value="open">รอดำเนินการ</SelectItem>
                  <SelectItem value="investigating">กำลังตรวจสอบ</SelectItem>
                  <SelectItem value="resolved">แก้ไขแล้ว</SelectItem>
                  <SelectItem value="dismissed">ยกเลิก</SelectItem>
                </SelectContent>
              </Select>
            }
          >
            <div className="space-y-4">
              <AdminFilterBar
                title="ค้นหารายงาน"
                hasActiveFilters={hasReportFilters}
                onReset={resetReportFilters}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                  <Input
                    value={caseQuery}
                    onChange={(e) => setCaseQuery(e.target.value)}
                    placeholder="ค้นหาเลขเคส"
                    className="h-9 text-xs border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)] rounded-[var(--admin-radius-control)]"
                  />
                  <Input
                    value={memberQuery}
                    onChange={(e) => setMemberQuery(e.target.value)}
                    placeholder="ค้นหา Member ID"
                    className="h-9 text-xs border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)] rounded-[var(--admin-radius-control)]"
                  />
                  <Input
                    value={baristaQuery}
                    onChange={(e) => setBaristaQuery(e.target.value)}
                    placeholder="ค้นหา Barista ID"
                    className="h-9 text-xs border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)] rounded-[var(--admin-radius-control)]"
                  />
                  <DatePicker
                    value={dateQuery}
                    onChange={setDateQuery}
                    placeholder="เลือกวันที่"
                    className="h-9 text-xs border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)] rounded-[var(--admin-radius-control)]"
                  />
                </div>
              </AdminFilterBar>

              {loading ? (
                <AdminSkeletonRows rows={3} />
              ) : filteredReports.length === 0 ? (
                <AdminEmptyState
                  icon={Flag}
                  title="ไม่มีรายงานในขณะนี้"
                  description={hasReportFilters ? 'ลองปรับคำค้นหาหรือตัวกรองสถานะ' : 'ยังไม่มีรายการแจ้งปัญหาจากห้องบาร์'}
                  action={
                    hasReportFilters ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={resetReportFilters}
                        className="h-8 rounded-[var(--admin-radius-control)] border-[var(--admin-border-default)]"
                      >
                        ล้างตัวกรอง
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="space-y-3">
                  {filteredReports.map((report) => {
                    const config = statusConfig[report.status];
                    const StatusIcon = config.icon;
                    const statusBorderColor =
                      report.status === 'open' ? 'border-l-[var(--admin-status-warning)]' :
                      report.status === 'investigating' ? 'border-l-[var(--admin-status-info)]' :
                      report.status === 'resolved' ? 'border-l-[var(--admin-status-success)]' :
                      'border-l-[var(--admin-border-default)]';

                    return (
                      <Card key={report.id} className={cn("bg-[var(--admin-surface-card)] border border-[var(--admin-border-default)] border-l-4 rounded-[var(--admin-radius-card)] shadow-xs overflow-hidden", statusBorderColor)}>
                        <CardContent className="p-4 sm:p-5">
                          <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                            <div className="flex-1 space-y-3 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <AdminStatusBadge
                                  variant={statusBadgeVariant[report.status] || 'neutral'}
                                  size="sm"
                                  icon={<StatusIcon className="w-3 h-3" />}
                                >
                                  {config.label}
                                </AdminStatusBadge>
                                <AdminStatusBadge variant="neutral" size="sm">
                                  {typeLabels[report.report_type] || report.report_type}
                                </AdminStatusBadge>
                                <span className="text-xs text-[var(--admin-text-muted)]">{new Date(report.created_at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                              </div>
                              <div className="text-xs sm:text-sm bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-subtle)] p-3.5 rounded-[var(--admin-radius-card)] text-[var(--admin-text-body)] whitespace-pre-wrap break-words max-h-32 overflow-y-auto pr-2">
                                {report.description}
                              </div>
                              <div className="flex flex-wrap items-center gap-3.5 text-xs text-[var(--admin-text-muted)] pt-1">
                                <span className="flex items-center gap-1.5">
                                  <User className="w-3.5 h-3.5 text-[var(--admin-accent-amber)]" />
                                  <span>ผู้แจ้ง (Barista ID):</span>
                                  <span className="font-semibold text-[var(--admin-text-heading)] bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-subtle)] px-2 py-0.5 rounded-[var(--admin-radius-control)] font-mono">
                                    {normalizeUserLabel(report.reporter?.username)}
                                  </span>
                                </span>
                                <span className="flex items-center gap-1.5">
                                  <Users className="w-3.5 h-3.5 text-[var(--admin-accent-amber)]" />
                                  <span>ผู้ถูกแจ้ง (Member ID):</span>
                                  <span className="font-semibold text-[var(--admin-text-heading)] bg-[var(--admin-surface-subtle)] border border-[var(--admin-border-subtle)] px-2 py-0.5 rounded-[var(--admin-radius-control)] font-mono">
                                    {normalizeUserLabel(report.reported_user?.username)}
                                  </span>
                                </span>
                              </div>
                            </div>
                            <Select value={report.status} onValueChange={(value: ReportStatus) => updateReportStatus(report.id, value)}>
                              <SelectTrigger className="w-36 h-9 text-xs border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] text-[var(--admin-text-body)] rounded-[var(--admin-radius-control)] self-start sm:self-auto">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="rounded-[var(--admin-radius-card)]">
                                <SelectItem value="open">รอดำเนินการ</SelectItem>
                                <SelectItem value="investigating">กำลังตรวจสอบ</SelectItem>
                                <SelectItem value="resolved">แก้ไขแล้ว</SelectItem>
                                <SelectItem value="dismissed">ยกเลิก</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </AdminPageSection>
        </TabsContent>
      </Tabs>
    </div>
  );
}
