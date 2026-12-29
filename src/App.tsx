import { Suspense, lazy, useEffect } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, Outlet } from "react-router-dom";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { trackSitePageView } from "@/lib/site-analytics";
import { isCafeDoodleThemeActive, isChristmasThemeActive } from "@/lib/seasonal-theme";
import { ThemeProvider } from "next-themes";
import { LoadingPage } from "@/components/bear-cafe/LoadingBear";
import { CozyAppShell } from "@/components/bear-cafe/CozyAppShell";
import { DiscordServersSkeleton } from "@/components/bear-cafe/PageSkeletons";
import { useMaintenanceMode } from "@/hooks/useMaintenanceMode";
import DiscordServersPage from "./pages/DiscordServersPage";
import { LoginDialog } from "@/components/auth/LoginDialog";

// Lazy-load non-home pages so initial mobile bundle & Core Web Vitals stay fast
const LandingPage = lazy(() => import("./pages/LandingPage"));
const AuthCallbackPage = lazy(() => import("./pages/AuthCallbackPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const BannedPage = lazy(() => import("./pages/BannedPage"));
const RoleBannedPage = lazy(() => import("./pages/RoleBannedPage"));
const MaintenancePage = lazy(() => import("./pages/MaintenancePage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const ServerDetailPage = lazy(() => import("./pages/ServerDetailPage"));
const TermsPage = lazy(() => import("./pages/TermsPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const KumaTermsPage = lazy(() => import("./pages/KumaTermsPage"));
const KumaPrivacyPage = lazy(() => import("./pages/KumaPrivacyPage"));
const TarotPage = lazy(() => import("./pages/TarotPage"));
const ExamPage = lazy(() => import("./pages/ExamPage"));

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { enabledUsers, enabledStaff, maintenanceMessage, loading: maintenanceLoading } = useMaintenanceMode();

  if (isLoading || maintenanceLoading) return <LoadingPage />;
  if (!isAuthenticated) return <Navigate to="/?login=1" replace />;

  if (user?.is_banned) {
    return <BannedPage reason={user.ban_reason} isBannedRole={false} />;
  }

  if (enabledUsers) {
    const isOwner = user?.is_owner;
    const hasStaffAccess = (user?.allowed_pages?.length ?? 0) > 0;

    if (isOwner) {
      // Owner bypasses all maintenance
    } else if (enabledStaff) {
      return <MaintenancePage message={maintenanceMessage} />;
    } else if (!hasStaffAccess) {
      return <MaintenancePage message={maintenanceMessage} />;
    }
  }

  return <>{children}</>;
}

function OwnerRoute({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <LoadingPage />;
  if (!isAuthenticated) return <Navigate to="/?login=1" replace />;
  if (!user?.is_owner) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function isDiscoveryShellPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname.startsWith("/servers/category/") ||
    pathname.startsWith("/servers/")
  );
}

/**
 * Keeps one CozyAppShell mounted across auth-loading → page content so the
 * shell chrome does not remount (prevents skeleton flicker and preserves LCP).
 */
function CozyGateLayout() {
  const { isLoading } = useAuth();
  const location = useLocation();
  const showHomeSkeleton =
    isLoading && (location.pathname === "/" || location.pathname.startsWith("/servers/category/"));

  return (
    <CozyAppShell
      contentClassName={
        location.pathname === "/" || location.pathname.startsWith("/servers/category/")
          ? "min-h-screen"
          : undefined
      }
    >
      {showHomeSkeleton ? (
        <DiscordServersSkeleton />
      ) : (
        <Suspense fallback={<LoadingPage />}>
          <Outlet />
        </Suspense>
      )}
    </CozyAppShell>
  );
}

function SeasonalThemeController() {
  const location = useLocation();
  const isChristmas = isChristmasThemeActive();
  const isCafeDoodle = isCafeDoodleThemeActive();

  useEffect(() => {
    const root = document.documentElement;
    const isAdminPath = location.pathname.startsWith('/admin');

    root.classList.remove('theme-christmas', 'theme-cafe');

    if (!isAdminPath) {
      if (isChristmas) {
        import('@/styles/doodle-christmas.css');
        root.classList.add('theme-christmas');
      } else if (isCafeDoodle) {
        import('@/styles/doodle-cafe.css');
        root.classList.add('theme-cafe');
      }
    }

    return () => {
      root.classList.remove('theme-christmas', 'theme-cafe');
    };
  }, [isChristmas, isCafeDoodle, location.pathname]);

  return null;
}

function SiteTrafficTracker() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (isLoading) return;
    trackSitePageView(location.pathname, user);
  }, [isLoading, location.pathname, user?.discord_id, user?.is_admin, user?.is_owner]);

  return null;
}

function LoginRouteRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  params.set("login", "1");
  return <Navigate to={`/?${params.toString()}`} replace />;
}

export function AppRoutes() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  const usesShell = isDiscoveryShellPath(location.pathname);

  // Non-shell paths still use the full-page loader while auth boots.
  // Shell paths always enter Routes so the layout can keep the shell stable.
  if (isLoading && !usesShell) {
    return <LoadingPage />;
  }

  return (
    <Suspense fallback={<LoadingPage />}>
      <Routes>
        <Route path="/welcome" element={<LandingPage />} />
        <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <LoginRouteRedirect />} />

        {/* Bear Café Community Legal Pages */}
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/privacy/permissions" element={<Navigate to="/privacy#discord-permissions" replace />} />
        <Route path="/rules" element={<Navigate to="/terms" replace />} />

        {/* Kuma Bot Legal Pages */}
        <Route path="/term-of-service" element={<KumaTermsPage />} />
        <Route path="/terms-of-service" element={<Navigate to="/term-of-service" replace />} />
        <Route path="/privacy-policy" element={<KumaPrivacyPage />} />
        <Route path="/kuma/terms" element={<Navigate to="/term-of-service" replace />} />
        <Route path="/kuma/term-of-service" element={<Navigate to="/term-of-service" replace />} />
        <Route path="/kuma/privacy" element={<Navigate to="/privacy-policy" replace />} />
        <Route path="/kuma/privacy-policy" element={<Navigate to="/privacy-policy" replace />} />

        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/banned-role" element={<RoleBannedPage />} />

        <Route element={<CozyGateLayout />}>
          <Route path="/" element={<DiscordServersPage />} />
          <Route path="/servers/category/:categoryId" element={<DiscordServersPage />} />
          <Route path="/servers/:slug" element={<ServerDetailPage />} />
          {/* Temporarily hidden: /calendar */}
          <Route path="/calendar" element={<Navigate to="/" replace />} />
        </Route>

        <Route path="/discord-servers" element={<Navigate to="/" replace />} />
        <Route path="/discord-server" element={<Navigate to="/" replace />} />
        <Route path="/admin" element={<ProtectedRoute><Navigate to="/admin/overview" replace /></ProtectedRoute>} />
        <Route path="/admin/:section" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
        <Route path="/exam" element={<ProtectedRoute><ExamPage /></ProtectedRoute>} />
        <Route path="/tarot" element={<OwnerRoute><TarotPage /></OwnerRoute>} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        attribute="class"
        defaultTheme="light"
        storageKey="bear-cafe-theme"
        enableSystem={false}
      >
        <BrowserRouter
          future={{
            v7_startTransition: true,
            v7_relativeSplatPath: true,
          }}
        >
          <AuthProvider>
            <TooltipProvider>
              <Sonner />
              <SeasonalThemeController />
              <SiteTrafficTracker />
              <AppRoutes />
              <LoginDialog />
            </TooltipProvider>
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
