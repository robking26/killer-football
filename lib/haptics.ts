// haptics.ts — cross-platform haptic feedback for the game.
//
// Android / desktop Chrome expose the Vibration API, which lets us play rich
// patterns. iOS Safari has no Vibration API, so we lean on the `ios-haptics`
// package, which toggles a hidden <input type="checkbox" switch> to fire the
// system tap (works on iOS 17.4+). All calls are SSR-safe no-ops on the server.
import { haptic as iosHaptic } from "ios-haptics";

let enabled = true;
export function setHapticsEnabled(v: boolean) { enabled = v; }

function canVibrate(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

// Fire a Vibration-API pattern on Android, else the iOS tap fallback.
function buzz(pattern: number | number[], iosTaps = 1) {
  if (!enabled || typeof window === "undefined") return;
  try {
    if (canVibrate()) { navigator.vibrate(pattern); return; }
    // iOS: approximate the pattern with N spaced system taps.
    iosHaptic();
    for (let i = 1; i < iosTaps; i++) setTimeout(() => iosHaptic(), i * 110);
  } catch { /* ignore */ }
}

// Many browsers need a user gesture before the first vibrate "sticks" — call
// this from a tap (e.g. starting a game) to unlock subsequent haptics.
export function primeHaptics() {
  if (typeof window === "undefined") return;
  try { if (canVibrate()) navigator.vibrate(1); else iosHaptic(); } catch { /* ignore */ }
}

// ── Semantic events ───────────────────────────────────────────────────────────

/** Final-10-seconds countdown tick — escalates as the clock runs down. */
export function countdownTick(secondsLeft: number) {
  const s = Math.max(1, Math.min(10, secondsLeft));
  if (canVibrate()) {
    if (s <= 3) buzz([0, 30 + (4 - s) * 28]); // 3s:58 · 2s:86 · 1s:114
    else buzz(7 + (10 - s) * 3);              // 10s:7 … 4s:25
  } else {
    iosHaptic();
    if (s === 1) setTimeout(() => iosHaptic(), 90); // a heavier final beat
  }
}

/** Correct answer — a light, satisfying double. */
export function hapticSuccess() { buzz([0, 35, 55, 45], 2); }

/** Wrong answer — a sharp buzz. */
export function hapticWrong() { buzz([0, 90, 50, 90], 2); }

/** Elimination — a heavy, final triple thud. */
export function hapticEliminated() { buzz([0, 130, 60, 160, 60, 220], 3); }

/** Killer Question conquered — a triumphant rising burst. */
export function hapticKillerWin() { buzz([0, 30, 40, 35, 40, 60, 50, 180], 2); }

/** Killer Question intro — an ominous, building rumble. */
export function hapticKillerIntro() { buzz([0, 60, 80, 70, 80, 90, 100, 220], 3); }
