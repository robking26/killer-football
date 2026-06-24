// unlocks.ts — which question packs are unlocked. Premier League is always open;
// Champions League & World Cup unlock via Road To Glory (built in a later phase),
// so for now they stay locked. Cloud-backed via profiles.unlocks when signed in,
// with a device-local fallback.
import { getSupabase } from "./supabase";

export type Unlocks = Record<string, boolean>;
const ALWAYS_OPEN = new Set(["prem"]);
const LS_KEY = "fk:unlocks";

export function isUnlocked(packId: string, unlocks: Unlocks): boolean {
  return ALWAYS_OPEN.has(packId) || !!unlocks[packId];
}

export async function getUnlocks(): Promise<Unlocks> {
  const sb = getSupabase();
  if (sb) {
    const { data: u } = await sb.auth.getUser();
    if (u.user) {
      const { data } = await sb.from("profiles").select("unlocks").eq("id", u.user.id).maybeSingle();
      return (data?.unlocks as Unlocks) || {};
    }
  }
  try { return JSON.parse(localStorage.getItem(LS_KEY) || "{}"); } catch { return {}; }
}
