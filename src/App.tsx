import { useEffect } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, Outlet } from "react-router-dom";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { trackSitePageView } from "@/lib/site-analytics";
import { isChristmasThemeActive } from "@/lib/seasonal-theme";
import { ThemeProvider } from "next-themes";
import { LoadingPage } from "@/components/bear-cafe/LoadingBear";
import { CozyAppShell } from "@/components/bear-cafe/CozyAppShell";
import { HomePageSkeleton } from "@/components/bear-cafe/HomePageSkeleton";
import { DiscordServersSkeleton } from "@/components/bear-cafe/PageSkeletons";
import { useMaintenanceMode } from "@/hooks/useMaintenanceMode";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import AuthCallbackPage from "./pages/AuthCallbackPage";
import AdminPage from "./pages/AdminPage";
import BannedPage from "./pages/BannedPage";
import RoleBannedPage from "./pages/RoleBannedPage";
import MaintenancePage from "./pages/MaintenancePage";
import NotFound from "./pages/NotFound";
import DiscordServersPage from "./pages/DiscordServersPage";
import TermsPage from "./pages/TermsPage";
import PrivacyPage from "./pages/PrivacyPage";
import PrivacyPermissionsPage from "./pages/PrivacyPermissionsPage";
import KumaTermsPage from "./pages/KumaTermsPage";
import KumaPrivacyPage from "./pages/KumaPrivacyPage";
import TarotPage from "./pages/TarotPage";

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { enabledUsers, enabledStaff, maintenanceMessage, loading: maintenanceLoading } = useMaintenanceMode();

  if (isLoading || maintenanceLoading) return <LoadingPage />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;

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
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!user?.is_owner) return <Navigate to="/" replace />;
  return <>{children}</>;
}

// Routes with a content-shaped skeleton during the auth gate. Only the content
// section is skeletonized — the real CozySidebar renders next to it via
// CozyAppShell. Every other pathname keeps the generic LoadingPage.
const GATE_CONTENT_SKELETONS: Record<string, () => JSX.Element> = {
  '/': DiscordServersSkeleton,
};

/**
 * Keeps one CozyAppShell mounted across auth-loading → page content so the
 * sidebar and shell chrome do not remount (that remount caused skeleton flicker).
 */
function CozyGateLayout() {
  const { isLoading } = useAuth();
  const location = useLocation();
  const ContentSkeleton = GATE_CONTENT_SKELETONS[location.pathname];

  return (
    <CozyAppShell
      contentClassName={
        location.pathname === '/'
          ? 'min-h-screen'
          : undefined
      }
    >
      {isLoading && ContentSkeleton ? <ContentSkeleton /> : <Outlet />}
    </CozyAppShell>
  );
}

function SeasonalThemeController() {
  const location = useLocation();
  const isChristmas = isChristmasThemeActive();

  useEffect(() => {
    const root = document.documentElement;
    const isAdminPath = location.pathname.startsWith('/admin');

    if (isChristmas && !isAdminPath) {
      import('@/styles/doodle-christmas.css');
      root.classList.add('theme-christmas');
    } else {
      root.classList.remove('theme-christmas');
    }

    return () => {
      root.classList.remove('theme-christmas');
    };
  }, [isChristmas, location.pathname]);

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

export function AppRoutes() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  const ContentSkeleton = GATE_CONTENT_SKELETONS[location.pathname];

  // Non-shell paths still use the full-page loader while auth boots.
  // Shell paths always enter Routes so the layout can keep the shell stable.
  if (isLoading && !ContentSkeleton) {
    return <LoadingPage />;
  }

  return (
    <Routes>
      <Route path="/welcome" element={<LandingPage />} />
      <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />} />
      
      {/* Bear Café Community Legal Pages */}
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/privacy/permissions" element={<PrivacyPermissionsPage />} />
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
      </Route>
      <Route path="/discord-servers" element={<Navigate to="/" replace />} />
      <Route path="/discord-server" element={<Navigate to="/" replace />} />
      <Route path="/admin" element={<ProtectedRoute><Navigate to="/admin/overview" replace /></ProtectedRoute>} />
      <Route path="/admin/:section" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
      <Route path="/tarot" element={<OwnerRoute><TarotPage /></OwnerRoute>} />

      <Route path="*" element={<NotFound />} />
    </Routes>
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
            </TooltipProvider>
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
