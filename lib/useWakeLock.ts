import { useEffect } from "react";

// Keep the screen awake while the game is on (so a spectator waiting for others
// doesn't have their phone dim/lock). Uses the Screen Wake Lock API where
// available (re-acquiring after the tab is hidden, since the OS releases it),
// and is a harmless no-op where it isn't (e.g. some older browsers).
type WakeLockSentinelLike = { release: () => Promise<void> };

export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof navigator === "undefined") return;
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLockSentinelLike> } }).wakeLock;
    if (!wl) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const s = await wl.request("screen");
        if (cancelled) { s.release().catch(() => {}); return; }
        sentinel = s;
      } catch { /* user gesture / permission — ignore */ }
    };

    acquire();
    const onVisible = () => { if (document.visibilityState === "visible") acquire(); };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      sentinel?.release().catch(() => {});
    };
  }, [active]);
}
