'use client';

import type { User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { createClient } from './supabase/client';
import { hasActivePremium } from './premium';

type OAuthProvider = 'google' | 'apple';
/** Which sign-in dialog is open: the provider chooser, or the email-code form. */
export type SignInDialogMode = 'choose' | 'email';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  isPremium: boolean;
  hasBillingPremium: boolean;
  signIn: (provider?: OAuthProvider) => Promise<void>;
  signOut: () => Promise<void>;
  signInDialog: SignInDialogMode | null;
  openSignIn: (mode?: SignInDialogMode) => void;
  closeSignIn: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  isAdmin: false,
  isPremium: false,
  hasBillingPremium: false,
  signIn: async () => { },
  signOut: async () => { },
  signInDialog: null,
  openSignIn: () => { },
  closeSignIn: () => { },
});

/** Cap on how long the premium/admin checks can hold the app in its loading state. */
const STATUS_TIMEOUT_MS = 8000;

interface AccountStatus {
  userId: string;
  premium: boolean;
  admin: boolean;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  // Keyed by user id so a previous account's status is never applied to the current one.
  const [status, setStatus] = useState<AccountStatus | null>(null);
  const [statusVersion, setStatusVersion] = useState(0);
  const [signInDialog, setSignInDialog] = useState<SignInDialogMode | null>(null);
  const openSignIn = useCallback((mode: SignInDialogMode = 'choose') => setSignInDialog(mode), []);
  const closeSignIn = useCallback(() => setSignInDialog(null), []);
  const userId = user?.id ?? null;

  useEffect(() => {
    const supabase = createClient();
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref) {
      document.cookie = `qurator-ref=${encodeURIComponent(ref)}; path=/; max-age=2592000; SameSite=Lax`;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setSessionLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      setSessionLoading(false);
      // A sign-in from anywhere (incl. another tab) dismisses the sign-in dialog,
      // so it can't reappear later on sign-out.
      if (event === 'SIGNED_IN') setSignInDialog(null);
      // Re-check premium in the background (e.g. after checkout) without
      // flipping back to loading, since the current status stays valid meanwhile.
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') setStatusVersion((v) => v + 1);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const supabase = createClient();
    const premiumCheck = supabase
      .from('profiles')
      .select('subscription_tier, has_lifetime_premium, subscription_expires_at')
      .eq('id', userId)
      .abortSignal(AbortSignal.timeout(STATUS_TIMEOUT_MS))
      .single()
      .then(({ data }) => hasActivePremium(data ?? {}), () => false);
    const adminCheck = fetch('/api/me', { signal: AbortSignal.timeout(STATUS_TIMEOUT_MS) })
      .then((r) => r.json())
      .then((data) => !!data?.isAdmin)
      .catch(() => false);

    void Promise.all([premiumCheck, adminCheck]).then(([premium, admin]) => {
      if (!cancelled) setStatus({ userId, premium, admin });
    });
    return () => {
      cancelled = true;
    };
  }, [userId, statusVersion]);

  const signIn = useCallback(async (provider: OAuthProvider = 'google') => {
    const supabase = createClient();
    const returnTo = window.location.pathname + window.location.search;
    document.cookie = `qurator-auth-return=${encodeURIComponent(returnTo)}; path=/; max-age=600; SameSite=Lax`;
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref) {
      document.cookie = `qurator-ref=${encodeURIComponent(ref)}; path=/; max-age=2592000; SameSite=Lax`;
    }
    await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
  }, []);

  const signOut = useCallback(async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUser(null);
    setStatus(null);
  }, []);

  // Stay loading until the signed-in user's premium/admin status is known, so
  // premium gates and nudges don't act on a provisional "not premium".
  const currentStatus = userId && status?.userId === userId ? status : null;
  const loading = sessionLoading || (userId !== null && currentStatus === null);
  const premium = currentStatus?.premium ?? false;
  const isAdmin = currentStatus?.admin ?? false;
  const isPremium = premium || isAdmin;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdmin,
        isPremium,
        hasBillingPremium: premium,
        signIn,
        signOut,
        signInDialog,
        openSignIn,
        closeSignIn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
