// Login state for the whole app. In mock mode there is no login: the app behaves as signed in.
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { USE_MOCK_API } from '@/config';
import { getSupabase } from '@/lib/supabase';

type AuthState = {
  loading: boolean;
  signedIn: boolean;
  email: string;
  userId: string;
  signIn: (email: string, password: string) => Promise<string | null>; // returns an error message or null
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!USE_MOCK_API);

  useEffect(() => {
    if (USE_MOCK_API) return;
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (USE_MOCK_API) return null;
    const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
    return error ? error.message : null;
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (USE_MOCK_API) return null;
    const { data, error } = await getSupabase().auth.signUp({ email: email.trim(), password });
    if (error) return error.message;
    // When "Confirm email" is on in Supabase there is no session yet.
    return data.session ? null : 'CONFIRM_EMAIL';
  }, []);

  const signOut = useCallback(async () => {
    if (!USE_MOCK_API) await getSupabase().auth.signOut();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      loading,
      signedIn: USE_MOCK_API || session !== null,
      email: USE_MOCK_API ? 'demo@mock.app' : (session?.user.email ?? ''),
      userId: USE_MOCK_API ? 'mock' : (session?.user.id ?? ''),
      signIn,
      signUp,
      signOut,
    }),
    [loading, session, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
