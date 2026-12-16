import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/auth-context';
import { FileTextIcon, LogIn, Settings, Sun, Moon, ExternalLink, Calendar } from 'lucide-react';
import { useAnimatedThemeToggle } from '@/components/ui/animated-theme-toggler';
import { BearLogo } from './BearLogo';
import {
  CaffeLatteIcon,
  TeaInfuserColorIcon,
} from '@/icon/outline';
import { ChristmasDoodle } from '@/components/christmas/ChristmasDoodle';
import { cn } from '@/lib/utils';
import { t } from '@/content';

const NOTION_RULES_URL =
  'https://www.notion.so/2f4fa9ff914e80b29e13e5225887e07d';

export const COZY_SIDEBAR_WIDTH = 272;

interface NavItemConfig {
  label: string;
  href?: string;
  external?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  matchPath?: string;
  requireAuth?: boolean;
  icon?: React.ReactNode;
}

interface NavItemProps extends NavItemConfig {
  isActive?: boolean;
  icon?: React.ReactNode;
  rightElement?: React.ReactNode;
  className?: string;
}

function NavItem({ label, href, external, onClick, isActive, icon, rightElement, className }: NavItemProps) {
  const base = cn(
    'group flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200',
    isActive
      ? 'bg-[hsl(var(--honey)/0.18)] text-[hsl(var(--bear-brown))] dark:bg-[hsl(var(--honey)/0.12)] dark:text-[hsl(var(--honey))]'
      : 'text-[hsl(var(--sidebar-foreground))] hover:bg-[hsl(var(--sidebar-accent))] hover:text-[hsl(var(--sidebar-accent-foreground))]',
    className,
  );

  const iconEl = (
    <span className="w-5 h-5 flex items-center justify-center shrink-0">
      {icon ?? <CaffeLatteIcon size={20} />}
    </span>
  );

  if (href && external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={base}>
        {iconEl}
        <span>{label}</span>
      </a>
    );
  }

  if (href) {
    return (
      <Link to={href} className={base}>
        {iconEl}
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={base}>
      {iconEl}
      <span>{label}</span>
      {rightElement}
    </button>
  );
}

function NavSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground/70">
        {title}
      </p>
      {children}
    </div>
  );
}

function SidebarProfile() {
  const { user, isAuthenticated } = useAuth();

  return (
    <div className="px-4 py-3 flex items-center gap-3 shrink-0">
      <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-[hsl(var(--honey)/0.6)] shadow-sm shrink-0">
        {isAuthenticated && user?.avatar_url ? (
          <img src={user.avatar_url} alt={user.username} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-peach to-blush flex items-center justify-center text-xl">
            🐻
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        {isAuthenticated && user ? (
          <>
            <p className="font-bold text-sm text-foreground truncate">
              {user.discord_username ?? user.username}
            </p>
            {user.discord_username && user.discord_username !== user.username && (
              <p className="text-xs text-muted-foreground truncate">{user.username}</p>
            )}
          </>
        ) : (
          <p className="text-sm font-medium text-muted-foreground">{t('layout.sidebar.notLoggedIn')}</p>
        )}
      </div>
    </div>
  );
}

export function CozySidebar() {
  const { user, logout, isAuthenticated, openLoginModal } = useAuth();
  const { isDark, toggleTheme } = useAnimatedThemeToggle({ variant: 'circle' });
  const location = useLocation();

  const hasAdminAccess =
    user?.is_admin ||
    user?.is_owner ||
    (user?.allowed_pages?.length ?? 0) > 0;

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  // Unauthenticated users are sent to login modal for protected routes
  const authHref = (path: string) => (isAuthenticated ? path : '/?login=1');

  const serviceItems: NavItemConfig[] = [
    { label: t('layout.sidebar.home'), href: '/', matchPath: '/', icon: <CaffeLatteIcon size={20} /> },
    // Temporarily hidden: /calendar
    // { label: 'ปฏิทินกิจกรรม', href: '/calendar', matchPath: '/calendar', icon: <Calendar className="w-5 h-5" /> },
  ];

  const usageItems: NavItemConfig[] = [
    { label: t('layout.sidebar.terms'), href: '/terms', matchPath: '/terms', icon: <ChristmasDoodle name="xmas-books" className="w-5 h-5 shrink-0" /> },
  ];

  return (
    <aside
      style={{ width: COZY_SIDEBAR_WIDTH }}
      className={cn(
        'shrink-0 flex flex-col h-[100dvh] overflow-hidden',
        'bg-[hsl(var(--sidebar-background))]',
        'border-r border-[hsl(var(--sidebar-border))]',
      )}
    >
      <div className="px-4 pt-4 pb-2 flex items-center gap-2.5 shrink-0">
        <BearLogo size="sm" noFloat />
        <span className="bear-h2-bold text-mocha dark:text-[#FFFFFF]">{t('layout.sidebar.brand')}</span>
      </div>

      <SidebarProfile />

      <nav className="flex-1 overflow-y-auto px-2 py-1 min-h-0 space-y-1">
        <NavSection title={t('layout.sidebar.sectionServices')}>
          {serviceItems.map((item) => (
            <NavItem
              key={item.label}
              {...item}
              isActive={item.matchPath ? isActive(item.matchPath) : false}
              icon={item.icon}
            />
          ))}
        </NavSection>

        <NavSection title={t('layout.sidebar.sectionUsage')}>
          {usageItems.map((item) => (
            <NavItem
              key={item.label}
              {...item}
              isActive={item.matchPath ? isActive(item.matchPath) : false}
            />
          ))}
          <NavItem
            label={t('layout.sidebar.toggleTheme')}
            onClick={(e) => toggleTheme(e.currentTarget)}
            icon={
              isDark ? (
                <Sun className="w-5 h-5 text-amber-400 transition-transform duration-300 hover:rotate-45" />
              ) : (
                <Moon className="w-5 h-5 text-slate-600 dark:text-slate-300 transition-transform duration-300 hover:-rotate-12" />
              )
            }
            rightElement={
              <span className="ml-auto text-[11px] px-2 py-0.5 rounded-full bg-muted/60 text-muted-foreground/80 font-normal">
                {isDark ? t('layout.sidebar.themeDark') : t('layout.sidebar.themeLight')}
              </span>
            }
          />
        </NavSection>
      </nav>

      <div className="shrink-0 px-2 pb-4 pt-1">
        <div className="mx-1 mb-2 h-px bg-[hsl(var(--sidebar-border))]" />
        {/* Admin panel visible to owners, admins, or users with any allowed page */}
        {hasAdminAccess && (
          <NavItem
            label={t('layout.sidebar.admin')}
            href="/admin"
            isActive={isActive('/admin')}
            icon={<Settings className="w-4 h-4" />}
          />
        )}
        {isAuthenticated ? (
          <NavItem
            label={t('layout.sidebar.logout')}
            onClick={logout}
            icon={<TeaInfuserColorIcon size={20} />}
            className="text-red-600 dark:text-red-400 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
          />
        ) : (
          <button
            type="button"
            onClick={() => openLoginModal()}
            className="group flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-[hsl(var(--primary))] hover:bg-[hsl(var(--accent)/0.12)] transition-all duration-200"
          >
            <span className="w-5 h-5 flex items-center justify-center shrink-0">
              <LogIn className="w-4 h-4" />
            </span>
            <span>{t('layout.sidebar.login')}</span>
          </button>
        )}
      </div>
    </aside>
  );
}
