'use client';

import { createContext, useContext, useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';

export interface UserProfile {
  id: string;
  username: string;
  employeeId: string;
  role: 'admin' | 'technician';
}

const PROFILE_CACHE_KEY = 'wc_profile_cache';

function saveProfileToCache(profile: UserProfile) {
  try {
    localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {}
}

function loadProfileFromCache(): UserProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

function clearProfileCache() {
  try {
    localStorage.removeItem(PROFILE_CACHE_KEY);
  } catch {}
}

interface AuthContextValue {
  user: any;
  profile: UserProfile | null;
  loading: boolean;
  /** True once the initial getSession() call has resolved — safe to render protected content */
  sessionReady: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  isAdmin: boolean;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  loading: true,
  sessionReady: false,
  signIn: async () => {},
  signOut: async () => {},
  isAdmin: false,
  refreshProfile: async () => {},
});

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

const INACTIVITY_TIMEOUT_MS = 3 * 60 * 60 * 1000; // 3 hours

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  // Seed profile from localStorage immediately so header never goes blank on refresh
  const [profile, setProfile] = useState<UserProfile | null>(() => loadProfileFromCache());
  const [loading, setLoading] = useState(true);
  const [sessionReady, setSessionReady] = useState(false);
  const inactivityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileFetchedForRef = useRef<string | null>(null);
  const explicitSignOutRef = useRef(false);
  const router = useRouter();
  const supabase = useMemo(() => {
    if (typeof window === 'undefined') return null;
    try {
      return createClient();
    } catch {
      return null;
    }
  }, []);

  const fetchProfile = useCallback(async (userId: string): Promise<UserProfile | null> => {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('id, username, employee_id, role')
        .eq('id', userId)
        .maybeSingle();
      if (error || !data) return null;
      return {
        id: data.id,
        username: data.username,
        employeeId: data.employee_id,
        role: data.role as 'admin' | 'technician',
      };
    } catch {
      return null;
    }
  }, [supabase]);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    const p = await fetchProfile(user.id);
    if (p) {
      setProfile(p);
      saveProfileToCache(p);
    }
  }, [user, fetchProfile]);

  const doSignOut = useCallback(async () => {
    explicitSignOutRef.current = true;
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    profileFetchedForRef.current = null;
    clearProfileCache();
    supabase?.auth.signOut().catch(() => {});
    setUser(null);
    setProfile(null);
    router.replace('/login');
  }, [supabase, router]);

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    inactivityTimer.current = setTimeout(() => {
      doSignOut();
    }, INACTIVITY_TIMEOUT_MS);
  }, [doSignOut]);

  // Activity listeners
  useEffect(() => {
    if (!user) return;
    const events = ['mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    const handler = () => resetInactivityTimer();
    events.forEach((e) => window.addEventListener(e, handler, { passive: true }));
    resetInactivityTimer();
    return () => {
      events.forEach((e) => window.removeEventListener(e, handler));
      if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    };
  }, [user, resetInactivityTimer]);

  // Auth state listener — only runs once on mount
  useEffect(() => {
    // Safety net: never leave the app stuck in a loading state if getSession() hangs
    if (!supabase) {
      setLoading(false);
      setSessionReady(true);
      return;
    }

    const readyFallback = setTimeout(() => {
      setLoading(false);
      setSessionReady(true);
    }, 6000);

    // Immediately read the persisted session from localStorage
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      clearTimeout(readyFallback);
      if (session?.user) {
        setUser(session.user);
        if (profileFetchedForRef.current !== session.user.id) {
          profileFetchedForRef.current = session.user.id;
          const p = await fetchProfile(session.user.id);
          if (p) {
            setProfile(p);
            saveProfileToCache(p);
          }
        }
      } else {
        // No session — clear any stale cached profile
        clearProfileCache();
        setProfile(null);
      }
      setLoading(false);
      setSessionReady(true);
    }).catch(() => {
      setLoading(false);
      setSessionReady(true);
    });

    // NOTE: This callback must NOT await any Supabase calls — doing so deadlocks
    // the auth client and makes sign-in hang. Defer follow-up work with setTimeout.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') {
        if (session?.user) {
          setUser((prev: any) => {
            if (prev?.id === session.user!.id) return prev;
            return session.user;
          });
        }
        return;
      }

      if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
        if (session?.user) {
          const sessionUser = session.user;
          setUser(sessionUser);
          if (profileFetchedForRef.current !== sessionUser.id) {
            profileFetchedForRef.current = sessionUser.id;
            setTimeout(async () => {
              const p = await fetchProfile(sessionUser.id);
              if (p) {
                setProfile(p);
                saveProfileToCache(p);
              } else {
                // Allow a later retry if the profile could not be loaded
                profileFetchedForRef.current = null;
              }
            }, 0);
          }
        }
        setLoading(false);
        setSessionReady(true);
        return;
      }

      if (event === 'SIGNED_OUT') {
        if (explicitSignOutRef.current) {
          explicitSignOutRef.current = false;
          setUser(null);
          setProfile(null);
          profileFetchedForRef.current = null;
          clearProfileCache();
        }
        setLoading(false);
        setSessionReady(true);
        return;
      }

      setLoading(false);
      setSessionReady(true);
    });

    return () => subscription.unsubscribe();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const withTimeout = <T,>(promise: PromiseLike<T>, ms: number, message: string): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(message)), ms);
      Promise.resolve(promise).then(
        (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        (e) => {
          clearTimeout(timer);
          reject(e);
        }
      );
    });

  const signIn = async (username: string, password: string) => {
    if (!supabase) {
      throw new Error('Sign in is temporarily unavailable. Please try again later.');
    }

    // Step 1: resolve username -> email. Retry on transient errors so a slow
    // or cold backend is not reported as "Username not found".
    let email: string | null = null;
    let lastError: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { data, error } = await withTimeout(
          supabase.rpc('get_email_by_username', { p_username: username.trim() }),
          8000,
          'Server is taking too long to respond. Please try again.'
        );
        if (error) {
          lastError = error;
        } else {
          lastError = null;
          email = (data as string | null) ?? null;
          break;
        }
      } catch (e: any) {
        lastError = e;
      }
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }

    if (lastError) {
      throw new Error(
        lastError?.message
          ? `Unable to reach the server (${lastError.message}). Please try again.`
          : 'Unable to reach the server. Please try again.'
      );
    }
    if (!email) {
      throw new Error('Username not found');
    }

    // Step 2: password sign-in
    let signInError: any = null;
    try {
      const { error } = await withTimeout(
        supabase.auth.signInWithPassword({ email, password }),
        15000,
        'Sign in is taking too long. Please try again.'
      );
      signInError = error;
    } catch (e: any) {
      throw new Error(e?.message || 'Sign in failed. Please try again.');
    }

    if (signInError) throw new Error('Invalid username or password');
  };

  const signOut = async () => {
    await doSignOut();
  };

  const isAdmin = profile?.role === 'admin';

  return (
    <AuthContext.Provider value={{ user, profile, loading, sessionReady, signIn, signOut, isAdmin, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};
