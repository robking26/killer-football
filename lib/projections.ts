// projections.ts — forward-looking forecasts for the dashboard's Projections
// tab. Fits a least-squares trend to the daily series we already store and
// extrapolates it, computes milestone ETAs at the current run-rate, and models
// virality (K-factor) from the share funnel. Deliberately conservative:
// linear (not exponential) trend, clamped to >= 0, and gated behind a minimum
// number of active days so we don't forecast off noise.

export interface Point { date: string; value: number }

// Least-squares line y = m·x + b over the series, plus R² (fit quality).
function fit(y: number[]): { m: number; b: number; r2: number } {
  const n = y.length;
  if (n < 2) return { m: 0, b: y[0] || 0, r2: 0 };
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sx += i; sy += y[i]; sxx += i * i; sxy += i * y[i]; }
  const denom = n * sxx - sx * sx;
  const m = denom ? (n * sxy - sx * sy) / denom : 0;
  const b = (sy - m * sx) / n;
  const mean = sy / n;
  let ssTot = 0, ssRes = 0;
  for (let i = 0; i < n; i++) { const f = m * i + b; ssTot += (y[i] - mean) ** 2; ssRes += (y[i] - f) ** 2; }
  const r2 = ssTot ? Math.max(0, 1 - ssRes / ssTot) : 0;
  return { m, b, r2 };
}

export interface Forecast {
  label: string;
  total: number;        // observed total over the window
  perDay: number;       // projected run-rate per day (next-day fit value, >=0)
  trendPct: number;     // last 7d vs prior 7d, %
  next7: number;        // projected sum, next 7 days
  next30: number;       // projected sum, next 30 days
  r2: number;           // 0..1 fit confidence
  history: number[];    // observed daily values
  projection: number[]; // projected daily values, next 14 days
}

export function forecast(label: string, series: Point[]): Forecast {
  const y = series.map((p) => p.value);
  const n = y.length;
  const { m, b, r2 } = fit(y);
  const at = (x: number) => Math.max(0, m * x + b);
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

  const projection: number[] = [];
  for (let i = 0; i < 14; i++) projection.push(at(n + i));
  let next7 = 0, next30 = 0;
  for (let i = 0; i < 30; i++) { const v = at(n + i); if (i < 7) next7 += v; next30 += v; }

  const last7 = sum(y.slice(-7));
  const prev7 = sum(y.slice(-14, -7));
  const trendPct = prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : last7 > 0 ? 100 : 0;

  return {
    label, total: sum(y), perDay: at(n), trendPct,
    next7: Math.round(next7), next30: Math.round(next30), r2,
    history: y, projection,
  };
}

// Days to reach each target at the current run-rate (only targets above the
// current total). Null ETA means the trend is flat/declining.
export interface Milestone { target: number; etaDays: number | null; date: string | null }

export function milestones(currentTotal: number, perDay: number, ladder: number[]): Milestone[] {
  return ladder.filter((t) => t > currentTotal).slice(0, 4).map((target) => {
    if (perDay <= 0.01) return { target, etaDays: null, date: null };
    const etaDays = Math.ceil((target - currentTotal) / perDay);
    const d = new Date(); d.setUTCDate(d.getUTCDate() + etaDays);
    return { target, etaDays, date: d.toISOString().slice(0, 10) };
  });
}

// A sensible "next round numbers" ladder above the current value.
export function ladderAbove(current: number): number[] {
  const steps = [50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
  return steps.filter((s) => s > current);
}

// Virality: how many new visits each completed share brings in. K >= 1 means
// each share more than replaces itself — self-sustaining growth.
export interface Virality { kFactor: number; sharesPerGame: number; status: "viral" | "growing" | "weak" | "none" }

export function virality(stats: Record<string, number>): Virality {
  const completed = stats.share_completed || 0;
  const clicks = stats.share_clicked || 0;
  const shareVisits = stats.share_visit || 0;
  const games = stats.games_completed || 0;
  // Use completed shares when we have them, else fall back to clicks so desktop
  // (where completion isn't observable) still yields a signal.
  const denom = completed || clicks;
  const kFactor = denom ? shareVisits / denom : 0;
  const sharesPerGame = games ? denom / games : 0;
  const status: Virality["status"] = denom === 0 ? "none" : kFactor >= 1 ? "viral" : kFactor >= 0.3 ? "growing" : "weak";
  return { kFactor, sharesPerGame, status };
}

// Gate: forecasts need a handful of active days or they're just noise.
export interface ProjReadiness { ready: boolean; activeDays: number; need: number }

export function projReadiness(series: Point[], need = 5): ProjReadiness {
  const activeDays = series.filter((p) => p.value > 0).length;
  return { ready: activeDays >= need, activeDays, need };
}
