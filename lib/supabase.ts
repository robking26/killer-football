// supabase.ts — single browser Supabase client (auth + cloud stats). Returns null
// when the env vars aren't set, so the app still builds/runs locally without it
// (auth + stats fall back to device-local). Set in Vercel:
//   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
import { createClient, SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let _client: SupabaseClient | null | undefined;

export function supabaseConfigured(): boolean {
  return !!(URL && ANON);
}

export function getSupabase(): SupabaseClient | null {
  if (_client !== undefined) return _client;
  _client = supabaseConfigured()
    ? createClient(URL as string, ANON as string, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null;
  return _client;
}
