import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth-context';
import { AnimatedThemeToggler } from '@/components/ui/animated-theme-toggler';
import { CafeBgmControl } from './CafeBgmControl';
import { NoticeBellButton } from './NoticeBellButton';
import { BearLogo } from './BearLogo';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  CaffeLatteIcon,
  GreenTeaCupArtIcon,
} from '@/icon/outline';
import { Doodle } from '@/components/ui/Doodle';
import { ChristmasDoodle } from '@/components/christmas/ChristmasDoodle';
import { ChristmasTileStrip } from '@/components/christmas/ChristmasTileStrip';
import { CafeDoodle } from '@/components/cafe/CafeDoodle';
import { CafeTileStrip } from '@/components/cafe/CafeTileStrip';
import { useCafeDoodleTheme, useChristmasTheme } from '@/lib/seasonal-theme';
import { cn } from '@/lib/utils';
import { t } from '@/content';

interface NavLinkItem {
  label: string;
  href: string;
  icon?: React.ReactNode;
  requireAuth?: boolean;
}

export function CozyNavbar() {
  const { user, isAuthenticated, logout, openLoginModal } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isChristmas = useChristmasTheme();
  const isCafeDoodle = useCafeDoodleTheme();

  const hasAdminAccess =
    Boolean(user?.is_admin ||
    user?.is_owner ||
    (user?.allowed_pages?.length ?? 0) > 0);

  return (
    <header className="sticky top-0 z-50 w-full bg-background/85 dark:bg-[#14100E]/85 backdrop-blur-md border-b border-latte/30 dark:border-[#2A221E] transition-colors">
      <div className="w-full px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-4">
        {/* Left: Logo & Brand */}
        <Link to="/" className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 group focus-visible:outline-none">
          <span className="relative inline-flex shrink-0">
            <BearLogo size="sm" noFloat />
            {isChristmas ? (
              <ChristmasDoodle
                name="xmas-santa-hat"
                className="pointer-events-none select-none absolute -top-2 -left-1.5 w-[26px] h-[26px] sm:w-[30px] sm:h-[30px] -rotate-12 z-10"
              />
            ) : isCafeDoodle ? (
              <CafeDoodle
                name="cafe-bear-hat"
                className="pointer-events-none select-none absolute -top-2 -left-1.5 w-[26px] h-[26px] sm:w-[30px] sm:h-[30px] -rotate-12 z-10"
              />
            ) : null}
          </span>
          <span className="bear-h2-bold text-mocha dark:text-[#FFFFFF] text-base sm:text-xl font-black tracking-tight group-hover:text-primary transition-colors whitespace-nowrap">
            {t('layout.navbar.brand')}
          </span>
        </Link>

        {/* Right: BGM Control, Notice Bell, Theme Toggler & User Profile Menu */}
        <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
          <CafeBgmControl />
          <NoticeBellButton />

          <AnimatedThemeToggler
            className="group relative h-11 w-11 min-h-[44px] min-w-[44px] p-0 rounded-xl border-0 bg-transparent hover:bg-transparent shadow-none text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            iconClassName="w-[28px] h-[28px] sm:w-[30px] sm:h-[30px] transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6 group-active:scale-95"
            title={t('layout.navbar.toggleThemeTitle')}
            aria-label={t('layout.navbar.toggleThemeTitle')}
          />

          {!isAuthenticated ? (
            <Button
              type="button"
              size="sm"
              onClick={() => openLoginModal()}
              className="rounded-full bg-primary hover:bg-primary/90 text-primary-foreground shadow-md shadow-primary/20 text-xs sm:text-sm px-2.5 sm:px-4 h-9 sm:h-10 font-bold whitespace-nowrap"
            >
              <Doodle name="login-door" className="w-5 h-5 sm:w-6 sm:h-6 mr-1 sm:mr-1.5 shrink-0" />
              <span>{t('layout.navbar.login')}</span>
            </Button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 p-1 sm:px-2.5 sm:py-1 rounded-full border border-latte/40 dark:border-[#2A221E] bg-white/80 dark:bg-card/80 hover:bg-white dark:hover:bg-card transition-all shadow-xs group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  aria-label={t('layout.navbar.userMenuAria')}
                >
                  <div className="w-8 h-8 sm:w-8 sm:h-8 rounded-full overflow-hidden border border-primary/40 shadow-2xs shrink-0 bg-stone-100 dark:bg-stone-900">
                    {user?.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user.username}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-peach to-blush flex items-center justify-center text-sm">
                        <Doodle name="bear-avatar-fallback" className="w-6 h-6" />
                      </div>
                    )}
                  </div>
                  <span className="hidden sm:inline-block max-w-[100px] md:max-w-[130px] truncate text-xs sm:text-sm font-bold text-foreground">
                    {user?.discord_username || user?.username}
                  </span>
                  <Doodle name="chevron-down" className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-transform duration-200" />
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                className="w-80 sm:w-84 p-2 rounded-2xl border border-latte/40 dark:border-[#2A221E] bg-card/95 dark:bg-[#181412]/95 backdrop-blur-xl shadow-2xl space-y-2 z-50"
              >
                {/* User Header */}
                <div className="p-2.5 rounded-xl bg-latte/15 dark:bg-black/20 flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-primary/50 shadow-sm shrink-0 bg-stone-100 dark:bg-stone-900">
                    {user?.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user.username}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-peach to-blush flex items-center justify-center text-lg">
                        <Doodle name="bear-avatar-fallback" className="w-7 h-7" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-bold text-sm text-foreground truncate">
                        {user?.discord_username || user?.username}
                      </p>
                      {user?.is_owner && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                          <Doodle name="crown-vip" className="w-[18px] h-[18px]" />
                          Owner
                        </span>
                      )}
                      {!user?.is_owner && user?.is_admin && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                          <Doodle name="verified-shield" className="w-[18px] h-[18px]" />
                          Admin
                        </span>
                      )}
                    </div>
                    {user?.discord_username && user.discord_username !== user.username && (
                      <p className="text-xs text-muted-foreground truncate">{user.username}</p>
                    )}
                  </div>
                </div>

                <DropdownMenuSeparator className="bg-latte/20 dark:bg-[#2A221E]" />

                {/* Navigation Links */}
                <div className="space-y-0.5">
                  <DropdownMenuItem
                    onClick={() => navigate('/exam')}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium cursor-pointer"
                  >
                    <CafeDoodle name="cafe-exam-clipboard" className="w-6 h-6 shrink-0" />
                    <span className="flex-1">ทำแบบทดสอบ</span>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    onClick={() => navigate('/terms')}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium cursor-pointer"
                  >
                    <CafeDoodle name="cafe-menu-books" className="w-6 h-6 shrink-0" />
                    <span className="flex-1">{t('layout.navbar.termsLink')}</span>
                  </DropdownMenuItem>

                  {hasAdminAccess && (
                    <DropdownMenuItem
                      onClick={() => navigate('/admin/overview')}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-amber-600 dark:text-amber-400 cursor-pointer bg-amber-500/10 hover:bg-amber-500/15"
                    >
                      <Doodle name="gear-settings" className="w-7 h-7" />
                      <span className="flex-1">{t('layout.navbar.adminPanel')}</span>
                    </DropdownMenuItem>
                  )}
                </div>

                <DropdownMenuSeparator className="bg-latte/20 dark:bg-[#2A221E]" />

                {/* Logout Button */}
                <DropdownMenuItem
                  variant="destructive"
                  onClick={logout}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 dark:hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 focus:bg-red-500/10 focus:text-red-600 dark:focus:text-red-400 cursor-pointer transition-colors"
                >
                  <Doodle name="logout-door" className="w-7 h-7 text-red-600 dark:text-red-400" />
                  <span>{t('layout.navbar.logout')}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      {isChristmas ? (
        <ChristmasTileStrip
          name="xmas-fairy-lights"
          desktopHeight={22}
          mobileHeight={18}
          className="xmas-fairy-lights-strip absolute left-0 right-0 -bottom-[16px] sm:-bottom-[20px] z-10"
        />
      ) : isCafeDoodle ? (
        <CafeTileStrip
          name="cafe-bunting-strip"
          desktopHeight={22}
          mobileHeight={18}
          className="cafe-bunting-strip absolute left-0 right-0 -bottom-[16px] sm:-bottom-[20px] z-10"
        />
      ) : null}
    </header>
  );
}
