import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Session, User as SupabaseUser } from '@supabase/supabase-js';
import { useLocation, useNavigate } from 'react-router-dom';

interface User {
  id: string;
  username: string;
  discord_username: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  discord_id: string;
  is_admin: boolean;
  is_owner: boolean;
  is_banned: boolean;
  ban_reason: string | null;
  allowed_pages: string[];
  is_bear_member: boolean;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (turnstileToken: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  checkBearMembership: () => Promise<boolean>;
  isLoginModalOpen: boolean;
  loginModalError: string | null;
  openLoginModal: (options?: { error?: string | null }) => void;
  closeLoginModal: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const PROFILE_FETCH_TIMEOUT_MS = 15000;
const OAUTH_STATE_STORAGE_KEY = 'bear_oauth_state';
const authLog = (...args: unknown[]) => {
  if (import.meta.env.DEV) {
    console.log(...args);
  }
};

function generateOAuthState(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function isJwtExpired(token?: string | null): boolean {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return true;
    const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = atob(payloadBase64);
    const decoded = JSON.parse(jsonPayload);
    if (typeof decoded.exp === 'number') {
      return decoded.exp * 1000 <= Date.now() + 10000;
    }
  } catch (e) {
    console.warn('[Auth] Failed to parse JWT exp:', e);
  }
  return false;
}

type UserRoleRow = { role: string | null };
type PermissionIdRow = { permission_id: string | null };
type CustomPermissionRow = { allowed_pages: string[] | null };
type ProfileRow = {
  id: string;
  username: string;
  discord_username: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  discord_id: string;
  is_banned: boolean | null;
  ban_reason: string | null;
  is_bear_member?: boolean | null;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginModalError, setLoginModalError] = useState<string | null>(null);

  // Operation version counter to ensure LOGOUT MUST WIN and stale promises are ignored
  const authOpVersionRef = useRef<number>(1);
  // Track loaded user ID to prevent duplicate initialization fetches
  const loadedUserIdRef = useRef<string | null>(null);
  // Keep latest user & session user in refs to avoid stale closures and unnecessary Realtime re-subscriptions
  const userRef = useRef<User | null>(null);
  const sessionUserRef = useRef<SupabaseUser | null>(null);
  const lastProfileFetchAtRef = useRef<number>(0);
  // Circuit-breaker if get_my_allowed_pages RPC is missing (404 / PGRST202)
  const rpcAllowedPagesUnavailableRef = useRef<boolean>(false);
  // Prevent infinite 401 session recovery loops
  const authRecoveryOpVersionRef = useRef<number>(-1);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    sessionUserRef.current = session?.user ?? null;
  }, [session?.user]);

  const buildFallbackUser = useCallback((sessionUser: SupabaseUser): User => {
    const metadata = sessionUser.user_metadata || {};
    return {
      id: sessionUser.id,
      username: metadata.username || metadata.full_name || metadata.name || 'ผู้ใช้',
      discord_username: metadata.discord_username || null,
      avatar_url: metadata.avatar_url || metadata.picture || null,
      banner_url: null,
      discord_id: metadata.discord_id || metadata.sub || sessionUser.id,
      is_admin: false,
      is_owner: false,
      is_banned: false,
      ban_reason: null,
      allowed_pages: [],
      is_bear_member: true,
    };
  }, []);

  const fetchUserProfile = useCallback(async (sessionUser: SupabaseUser): Promise<User | null> => {
    authLog('[Auth] Fetching profile for user:', sessionUser.id);

    let profileResult = await supabase
      .from('profiles')
      .select('id, username, discord_username, avatar_url, banner_url, discord_id, is_banned, ban_reason, role, is_bear_member')
      .eq('id', sessionUser.id)
      .maybeSingle();

    const isProfileAuthError =
      profileResult.status === 401 ||
      profileResult.error?.code === 'PGRST303' ||
      profileResult.error?.code === 'PGRST301' ||
      profileResult.error?.message?.includes('JWT expired');

    if (profileResult.error && isProfileAuthError) {
      console.error('[Auth] Profile fetch auth error (401):', profileResult.error);
      const authErr = Object.assign(new Error(profileResult.error.message || 'Unauthorized'), profileResult.error, {
        status: profileResult.status || 401,
      });
      throw authErr;
    }

    const discordId = sessionUser.user_metadata?.discord_id;
    if (!profileResult.data && discordId) {
      console.warn('[Auth] Profile not found by session id, trying discord_id:', discordId);
      profileResult = await supabase
        .from('profiles')
        .select('id, username, discord_username, avatar_url, banner_url, discord_id, is_banned, ban_reason, role, is_bear_member')
        .eq('discord_id', discordId)
        .maybeSingle();
    }

    if (profileResult.error) {
      console.error('[Auth] Profile fetch error:', profileResult.error);
      const errWithStatus = Object.assign(new Error(profileResult.error.message || 'Profile fetch error'), profileResult.error, {
        status: profileResult.status,
      });
      throw errWithStatus;
    }

    const profile = profileResult.data as (ProfileRow & { role?: string | null }) | null;
    if (!profile) {
      console.warn('[Auth] Profile not found for user:', sessionUser.id);
      return null;
    }

    const targetUserIds = Array.from(new Set([sessionUser.id, profile.id]));
    const [rolesResult, permResult] = await Promise.all([
      supabase
        .from('user_roles')
        .select('role')
        .in('user_id', targetUserIds),
      supabase
        .from('user_custom_permissions')
        .select('permission_id, custom_permissions(allowed_pages)')
        .in('user_id', targetUserIds),
    ]);

    if (permResult.error) {
      console.warn('[Auth] user_custom_permissions fetch error:', permResult.error);
      const isAuthError =
        permResult.error.code === 'PGRST303' ||
        permResult.error.message?.includes('JWT expired') ||
        (permResult.error as any)?.status === 401;
      if (isAuthError) {
        throw permResult.error;
      }
    }

    const roleRows = (rolesResult.data ?? []) as UserRoleRow[];
    const roleSet = new Set(roleRows.map((r) => r.role).filter(Boolean));
    const is_owner = profile.role === 'owner';
    const is_admin = roleSet.has('admin');

    const allPages = new Set<string>();
    const permRows = (permResult.data ?? []) as any[];
    permRows.forEach((row) => {
      const cp = row.custom_permissions;
      if (cp && Array.isArray(cp.allowed_pages)) {
        cp.allowed_pages.forEach((p: string) => allPages.add(p));
      }
    });

    // Fallback: If joined query returned permission_ids but custom_permissions wasn't embedded
    if (allPages.size === 0 && permRows.length > 0) {
      const permIds = permRows.map((r) => r.permission_id).filter((id): id is string => Boolean(id));
      if (permIds.length > 0) {
        const { data: cpData, error: cpError } = await supabase
          .from('custom_permissions')
          .select('allowed_pages')
          .in('id', permIds);
        if (cpError) {
          console.warn('[Auth] custom_permissions fallback error:', cpError);
        } else if (cpData) {
          const customPermissions = cpData as CustomPermissionRow[];
          customPermissions.forEach((cp) => {
            if (Array.isArray(cp.allowed_pages)) {
              cp.allowed_pages.forEach((p: string) => allPages.add(p));
            }
          });
        }
      }
    }

    // Fallback 2: Atomic SECURITY DEFINER RPC (handles auth.uid() vs profiles.id or RLS discrepancies)
    if (allPages.size === 0 && !rpcAllowedPagesUnavailableRef.current) {
      try {
        const { data: rpcPages, error: rpcError } = await (supabase.rpc('get_my_allowed_pages' as any) as any);
        if (rpcError) {
          const errCode = (rpcError as any)?.code;
          const errStatus = (rpcError as any)?.status;
          const errMsg = String((rpcError as any)?.message || '');
          if (errCode === 'PGRST202' || errStatus === 404 || errMsg.includes('Could not find the function')) {
            rpcAllowedPagesUnavailableRef.current = true;
            console.warn('[Auth] get_my_allowed_pages RPC not found (404) — disabling fallback for this session');
          } else {
            console.warn('[Auth] get_my_allowed_pages fallback error:', rpcError);
          }
        } else if (Array.isArray(rpcPages)) {
          rpcPages.forEach((p: string) => {
            if (typeof p === 'string' && p) allPages.add(p);
          });
        }
      } catch (e) {
        console.warn('[Auth] get_my_allowed_pages fallback error:', e);
      }
    }

    lastProfileFetchAtRef.current = Date.now();
    console.log('[Auth] Profile loaded:', profile.username, 'Allowed pages:', Array.from(allPages));

    return {
      id: profile.id,
      username: profile.username,
      discord_username: profile.discord_username || null,
      avatar_url: profile.avatar_url,
      banner_url: profile.banner_url,
      discord_id: profile.discord_id,
      is_admin,
      is_owner,
      is_banned: profile.is_banned || false,
      ban_reason: profile.ban_reason,
      allowed_pages: Array.from(allPages),
      is_bear_member: true,
    };
  }, []);

  const fetchUserProfileWithTimeout = useCallback(async (sessionUser: SupabaseUser): Promise<User> => {
    const timeoutPromise = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), PROFILE_FETCH_TIMEOUT_MS);
    });
    const profile = await Promise.race([fetchUserProfile(sessionUser), timeoutPromise]);
    if (!profile) {
      console.warn('[Auth] Profile fetch timed out — using fallback WITHOUT resetting roles');
      return buildFallbackUser(sessionUser);
    }
    return profile;
  }, [buildFallbackUser, fetchUserProfile]);

  const loadUserProfile = useCallback((sessionUser: SupabaseUser, isMounted: boolean, setLoading: boolean, opVersion: number) => {
    if (opVersion !== authOpVersionRef.current) {
      console.log('[Auth] Skipping loadUserProfile — stale operation version:', opVersion);
      return;
    }
    fetchUserProfile(sessionUser)
      .then((profile) => {
        if (!isMounted || opVersion !== authOpVersionRef.current) return;
        if (profile) {
          setUser(profile);
        } else {
          setUser(prev => prev ?? buildFallbackUser(sessionUser));
        }
        if (setLoading) setIsLoading(false);
      })
      .catch((error: any) => {
        console.error('[Auth] Failed to fetch user profile:', error);
        if (!isMounted || opVersion !== authOpVersionRef.current) return;
        // Do NOT create fallback user if failure was caused by expired JWT / 401 Unauthorized
        const isAuthError =
          error?.code === 'PGRST303' ||
          error?.code === 'PGRST301' ||
          error?.message?.includes('JWT expired') ||
          error?.status === 401;
        if (isAuthError) {
          if (authRecoveryOpVersionRef.current !== opVersion) {
            authRecoveryOpVersionRef.current = opVersion;
            console.warn('[Auth] 401/JWT error while loading profile — attempting session refresh...');
            supabase.auth
              .refreshSession()
              .then(({ data, error: refreshError }) => {
                if (!isMounted || opVersion !== authOpVersionRef.current) return;
                if (!refreshError && data.session?.user) {
                  setSession(data.session);
                  loadedUserIdRef.current = data.session.user.id;
                  fetchUserProfile(data.session.user)
                    .then((retryProfile) => {
                      if (!isMounted || opVersion !== authOpVersionRef.current) return;
                      if (retryProfile) setUser(retryProfile);
                      if (setLoading) setIsLoading(false);
                    })
                    .catch(() => {
                      if (!isMounted || opVersion !== authOpVersionRef.current) return;
                      if (setLoading) setIsLoading(false);
                    });
                } else {
                  console.warn('[Auth] Session refresh failed after 401 — clearing stale local session so public data works.');
                  supabase.auth.signOut({ scope: 'local' }).catch(() => {});
                  Object.keys(localStorage).forEach((key) => {
                    if (key.startsWith('sb-')) localStorage.removeItem(key);
                  });
                  loadedUserIdRef.current = null;
                  setUser(null);
                  setSession(null);
                  if (setLoading) setIsLoading(false);
                }
              })
              .catch(() => {
                if (!isMounted || opVersion !== authOpVersionRef.current) return;
                if (setLoading) setIsLoading(false);
              });
            return;
          }
        } else {
          setUser(prev => prev ?? buildFallbackUser(sessionUser));
        }
        if (setLoading) setIsLoading(false);
      });
  }, [buildFallbackUser, fetchUserProfile]);

  const syncDiscordProfile = useCallback(async (opVersion: number, userId?: string) => {
    try {
      if (opVersion !== authOpVersionRef.current) return;

      // Throttling: ซิงก์ไม่เกิน 1 ครั้งทุกๆ 6 ชั่วโมงต่อผู้ใช้ เพื่อประหยัด Edge Function Invocations
      if (userId) {
        const cacheKey = `last_profile_sync_${userId}`;
        const lastSync = localStorage.getItem(cacheKey);
        const sixHours = 6 * 60 * 60 * 1000;
        if (lastSync && Date.now() - Number(lastSync) < sixHours) {
          return;
        }
      }

      const { data, error } = await supabase.functions.invoke('sync-discord-profile');
      if (opVersion !== authOpVersionRef.current) return;
      if (error) { console.warn('[Auth] Profile sync failed:', error.message); return; }

      if (userId) {
        localStorage.setItem(`last_profile_sync_${userId}`, Date.now().toString());
      }

      if (data?.updated) {
        console.log('[Auth] Discord profile synced:', data.username);
        setUser(prev => (prev && opVersion === authOpVersionRef.current) ? { ...prev, username: data.username, avatar_url: data.avatar_url, banner_url: data.banner_url } : prev);
      }
    } catch (e) {
      console.warn('[Auth] Profile sync error:', e);
    }
  }, []);

  const sessionUserId = session?.user?.id ?? null;
  const hasValidSession = Boolean(session?.access_token && !isJwtExpired(session.access_token));

  useEffect(() => {
    if (!user?.id || !sessionUserId || !hasValidSession) return;
    const currentOpVersion = authOpVersionRef.current;

    console.log('[Auth] Setting up real-time profile & permissions watch for user:', user.id);
    syncDiscordProfile(currentOpVersion, user.id);

    const targetUserIds = Array.from(new Set([sessionUserId, user.id]));
    const channel = supabase
      .channel(`profile-and-perms-watch-${user.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${user.id}` }, (payload) => {
        if (currentOpVersion !== authOpVersionRef.current) return;
        const p = payload.new as { is_banned: boolean; ban_reason: string | null; username: string; avatar_url: string | null; banner_url: string | null; role?: string | null };
        console.log('[Auth] Profile update received');
        setUser(prev => (prev && currentOpVersion === authOpVersionRef.current) ? {
          ...prev,
          is_banned: p.is_banned,
          ban_reason: p.ban_reason,
          username: p.username,
          avatar_url: p.avatar_url,
          banner_url: p.banner_url,
          is_owner: p.role === 'owner',
        } : null);
      });

    // Instant Realtime sync when permissions are granted/revoked OR edited in /admin/manage-staff
    const reloadPermissions = async (source: string) => {
      console.log(`[Auth] ${source} change detected via Realtime. Re-fetching profile...`);
      const activeSessionUser = sessionUserRef.current;
      if (currentOpVersion !== authOpVersionRef.current || !activeSessionUser) return;
      try {
        const updatedProfile = await fetchUserProfile(activeSessionUser);
        if (updatedProfile && currentOpVersion === authOpVersionRef.current) {
          setUser(updatedProfile);
        }
      } catch (e) {
        console.warn('[Auth] Failed to reload profile on permission change:', e);
      }
    };

    targetUserIds.forEach((uid) => {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_custom_permissions', filter: `user_id=eq.${uid}` },
        () => reloadPermissions('user_custom_permissions')
      );
    });

    channel.on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'custom_permissions' },
      () => reloadPermissions('custom_permissions')
    );

    channel.subscribe((status) => { console.log('[Auth] Realtime subscription status:', status); });

    return () => {
      console.log('[Auth] Cleaning up real-time profile & permissions subscription');
      supabase.removeChannel(channel);
    };
  }, [hasValidSession, sessionUserId, syncDiscordProfile, fetchUserProfile, user?.id]);

  // Tab visibility change handler to refresh session & restore profile if missing perms
  useEffect(() => {
    let lastVisibilityCheck = 0;
    const handleVisibilityChange = async () => {
      const currentOpVersion = authOpVersionRef.current;
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastVisibilityCheck < 15000) return; // Throttle 15s
        lastVisibilityCheck = now;

        if (currentOpVersion !== authOpVersionRef.current) return;

        console.log('[Auth] Tab became visible. Verifying session freshness...');
        try {
          const { data: { session: currentSession } } = await supabase.auth.getSession();
          if (currentOpVersion !== authOpVersionRef.current) return;

          if (currentSession?.user && !isJwtExpired(currentSession.access_token)) {
            // Only update session state when access_token actually changed to avoid unnecessary re-renders
            setSession(prev => (prev?.access_token === currentSession.access_token ? prev : currentSession));

            const currentUser = userRef.current;
            const isStalePerms = now - lastProfileFetchAtRef.current >= 60000;
            const shouldRefreshPerms = !currentUser || (!currentUser.is_owner && isStalePerms);
            if (shouldRefreshPerms) {
              console.log('[Auth] Tab visible — refreshing profile & permissions...');
              loadUserProfile(currentSession.user, true, false, currentOpVersion);
            }
          }
        } catch (e) {
          console.warn('[Auth] Visibility change session check error:', e);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadUserProfile]);

  useEffect(() => {
    let isMounted = true;
    console.log('[Auth] Initializing auth context single listener');

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, newSession) => {
      const currentOpVersion = authOpVersionRef.current;
      console.log('[Auth] State change:', event, 'user:', newSession?.user?.id);
      if (!isMounted || currentOpVersion !== authOpVersionRef.current) return;

      if (event === 'SIGNED_OUT' || !newSession?.user || !newSession?.access_token) {
        authOpVersionRef.current += 1;
        loadedUserIdRef.current = null;
        setUser(null);
        setSession(null);
        setIsLoading(false);
        // Clear potential supabase auth data from localStorage on manual signout
        Object.keys(localStorage).forEach(key => {
          if (key.startsWith('sb-')) localStorage.removeItem(key);
        });
        return;
      }

      // Check if session JWT token payload exp claim is expired
      if (isJwtExpired(newSession.access_token)) {
        console.warn('[Auth] Session access_token JWT is expired! Waiting for Supabase SDK token refresh...');
        // If refresh_token exists, proactively trigger session refresh
        if (newSession.refresh_token) {
          supabase.auth.refreshSession({ refresh_token: newSession.refresh_token }).then(({ data, error }) => {
            if (error || !data.session) {
              console.warn('[Auth] Refresh session failed during init:', error?.message);
              // Only sign out if the refresh token is genuinely invalid or revoked by the server
              // Do NOT sign out if it's a temporary network hiccup, 5xx server error, or timeout
              const errStr = (error?.message || '').toLowerCase();
              const isPermanentAuthFailure =
                errStr.includes('invalid_grant') ||
                errStr.includes('invalid refresh token') ||
                errStr.includes('token expired') ||
                errStr.includes('revoked') ||
                errStr.includes('user not found');

              if (isPermanentAuthFailure) {
                console.warn('[Auth] Permanent auth failure detected — signing out.');
                authOpVersionRef.current += 1;
                loadedUserIdRef.current = null;
                setUser(null);
                setSession(null);
                setIsLoading(false);
              } else {
                console.warn('[Auth] Transient refresh failure (network/timeout) — keeping session to prevent unexpected logout.');
                setIsLoading(false);
              }
            }
          }).catch(err => {
            console.warn('[Auth] Refresh session exception — keeping session:', err);
            setIsLoading(false);
          });
        }
        return;
      }

      setSession(prev => (prev?.access_token === newSession.access_token ? prev : newSession));

      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        // Single initialization flow: avoid duplicate fetches for the same user ID if profile is valid
        if (loadedUserIdRef.current === newSession.user.id && userRef.current) {
          console.log('[Auth] Profile already loaded and valid for user:', newSession.user.id);
          setIsLoading(false);
          return;
        }

        console.log('[Auth] Loading profile for session event:', event, 'user:', newSession.user.id);
        loadedUserIdRef.current = newSession.user.id;
        setTimeout(() => {
          if (!isMounted || currentOpVersion !== authOpVersionRef.current) return;
          loadUserProfile(newSession.user, isMounted, true, currentOpVersion);
        }, 0);
        return;
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserProfile]);

  const isInIframe = useCallback(() => { try { return window.self !== window.top; } catch (e) { return true; } }, []);

  const login = useCallback(async (turnstileToken: string) => {
    if (isRedirecting) { authLog('[Auth] Login already in progress'); return; }
    authLog('[Auth] Starting login flow');
    setIsRedirecting(true);
    try {
      const oauthState = generateOAuthState();
      try {
        sessionStorage.setItem(OAUTH_STATE_STORAGE_KEY, oauthState);
        localStorage.setItem(OAUTH_STATE_STORAGE_KEY, oauthState);
      } catch {
        // ignore storage errors
      }
      const response = await supabase.functions.invoke('discord-auth', {
        body: {
          turnstileToken,
          state: oauthState,
          redirectUrl: `${window.location.origin}/auth/callback`,
        },
      });
      authLog('[Auth] Discord auth response:', response.data ? 'success' : 'failed');
      if (response.error) { console.error('[Auth] Discord auth error:', response.error); setIsRedirecting(false); throw new Error(response.error.message); }
      if (response.data?.authUrl) {
        if (isInIframe()) { authLog('[Auth] Opening Discord auth in new window (iframe detected)'); window.open(response.data.authUrl, '_blank', 'noopener,noreferrer'); setIsRedirecting(false); }
        else { authLog('[Auth] Redirecting to Discord auth'); window.location.href = response.data.authUrl; }
      } else { console.error('[Auth] Failed to get OAuth URL:', response); setIsRedirecting(false); throw new Error('Failed to get OAuth URL'); }
    } catch (error) { console.error('[Auth] Login error:', error); setIsRedirecting(false); throw error; }
  }, [isInIframe, isRedirecting]);

  const logout = useCallback(async () => {
    authLog('[Auth] Logging out (LOGOUT MUST WIN)');
    authOpVersionRef.current += 1;
    loadedUserIdRef.current = null;
    setUser(null);
    setSession(null);
    setIsLoading(false);
    try {
      await supabase.auth.signOut();
    } catch (error) {
      console.error('[Auth] Logout error:', error);
    } finally {
      try {
        Object.keys(localStorage).forEach(key => {
          if (key.startsWith('sb-')) localStorage.removeItem(key);
        });
      } catch (e) {
        console.warn('[Auth] Error clearing storage:', e);
      }
      window.location.href = '/';
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!session?.user) return;
    const currentOpVersion = authOpVersionRef.current;
    authLog('[Auth] Refreshing user profile');
    try {
      const profile = await fetchUserProfileWithTimeout(session.user);
      if (currentOpVersion === authOpVersionRef.current && profile) {
        setUser(profile);
      }
    } catch (error) {
      console.error('[Auth] Failed to refresh user profile:', error);
    }
  }, [fetchUserProfileWithTimeout, session?.user]);

  const checkBearMembership = useCallback(async (): Promise<boolean> => {
    return true;
  }, []);

  const location = useLocation();
  const navigate = useNavigate();
  const devBypassActive = import.meta.env.DEV && location.pathname.startsWith('/admin') && !session?.user;

  const openLoginModal = useCallback(
    (options?: { error?: string | null }) => {
      if (
        location.pathname !== '/auth/callback' &&
        location.pathname !== '/login'
      ) {
        try {
          const params = new URLSearchParams(location.search);
          params.delete('login');
          params.delete('error');
          const cleanSearch = params.toString();
          const returnPath = `${location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`;
          localStorage.setItem('redirect_after_login', returnPath);
        } catch {
          // ignore storage errors
        }
      }
      setLoginModalError(options?.error ?? null);
      setIsLoginModalOpen(true);
    },
    [location.pathname, location.search],
  );

  const closeLoginModal = useCallback(() => {
    setIsLoginModalOpen(false);
    setLoginModalError(null);
  }, []);

  // Open login modal automatically when redirected with ?login=1
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('login') === '1') {
      if (!session?.user) {
        setLoginModalError(params.get('error'));
        setIsLoginModalOpen(true);
      }
      params.delete('login');
      params.delete('error');
      const nextSearch = params.toString();
      navigate(
        `${location.pathname}${nextSearch ? `?${nextSearch}` : ''}`,
        { replace: true },
      );
    }
  }, [location.pathname, location.search, navigate, session?.user]);

  const value = useMemo(() => {
    if (devBypassActive) {
      const mockAdminUser: User = {
        id: 'mock-admin-id',
        username: 'Mock Administrator (Local Dev)',
        discord_username: 'mock_admin',
        avatar_url: null,
        banner_url: null,
        discord_id: '123456789012345678',
        is_admin: true,
        is_owner: true,
        is_banned: false,
        ban_reason: null,
        allowed_pages: ['users', 'banned-name', 'tag-warn', 'contracts', 'healing-messages', 'trading-history', 'role-transfer', 'bulk-role-manage', 'reports', 'banners', 'checkin-rewards', 'campaigns', 'product-catalog', 'discord-servers', 'redeem-codes', 'non-transferable-roles', 'roles-to-delete', 'permissions'],
        is_bear_member: true,
      };
      return {
        user: mockAdminUser,
        session: {
          access_token: 'mock-token',
          token_type: 'bearer',
          expires_in: 3600,
          refresh_token: 'mock-refresh',
          user: { id: 'mock-admin-id', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' }
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any,
        isLoading: false,
        isAuthenticated: true,
        login: async () => { },
        logout: () => { window.location.href = '/'; },
        refreshUser: async () => { },
        checkBearMembership: async () => true,
        isLoginModalOpen: false,
        loginModalError: null,
        openLoginModal: () => { },
        closeLoginModal: () => { },
      };
    }

    return {
      user,
      session,
      isLoading,
      isAuthenticated: !!session && !!user,
      login,
      logout,
      refreshUser,
      checkBearMembership,
      isLoginModalOpen,
      loginModalError,
      openLoginModal,
      closeLoginModal,
    };
  }, [
    isLoading,
    login,
    logout,
    refreshUser,
    checkBearMembership,
    session,
    user,
    devBypassActive,
    isLoginModalOpen,
    loginModalError,
    openLoginModal,
    closeLoginModal,
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
