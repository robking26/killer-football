"use client";
// auth.tsx — Google + Apple sign-in via Supabase, exposed as a context. Apple is
// required by the App Store (guideline 4.8) once Google is offered, so both ship
// together. Degrades to a "signed-out, not configured" state when Supabase env
// vars are absent, so the app works without accounts (stats fall back to local).
import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { getSupabase, supabaseConfigured } from "./supabase";
import { mergeAnonStats } from "./userStats";

export interface FKUser { id: string; name: string; email?: string; avatar?: string }

type Provider = "google" | "apple";

interface AuthState {
  user: FKUser | null;
  loading: boolean;
  configured: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState>({
  user: null, loading: true, configured: false,
  signInWithGoogle: async () => {}, signInWithApple: async () => {}, signOut: async () => {},
});

export const useAuth = () => useContext(Ctx);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toUser(u: any): FKUser | null {
  if (!u) return null;
  const m = u.user_metadata || {};
  return { id: u.id, name: m.name || m.full_name || (u.email || "Player").split("@")[0], email: u.email, avatar: m.avatar_url || m.picture };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<FKUser | null>(null);
  const [loading, setLoading] = useState(true);
  const configured = supabaseConfigured();

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) { setLoading(false); return; }
    sb.auth.getSession().then(({ data }) => { setUser(toUser(data.session?.user)); setLoading(false); });
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      const u = toUser(session?.user);
      setUser(u);
      if (event === "SIGNED_IN" && u) mergeAnonStats().catch(() => {});
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async (provider: Provider) => {
    const sb = getSupabase();
    if (!sb) return;
    await sb.auth.signInWithOAuth({
      provider,
      options: { redirectTo: typeof window !== "undefined" ? window.location.href : undefined },
    });
  }, []);
  const signInWithGoogle = useCallback(() => signIn("google"), [signIn]);
  const signInWithApple = useCallback(() => signIn("apple"), [signIn]);

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    setUser(null);
  }, []);

  return <Ctx.Provider value={{ user, loading, configured, signInWithGoogle, signInWithApple, signOut }}>{children}</Ctx.Provider>;
}
