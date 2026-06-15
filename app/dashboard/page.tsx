import { listFeedback, kvConfigured, Feedback } from "@/lib/feedbackStore";
import { getStats, getActive, getSeries, getQuestions, getRetention, QStat } from "@/lib/statsStore";
import { aggregateFeedback, classify, computeInsights, healthScore, Insight } from "@/lib/insights";
import { dataReadiness, generatedIdeas, userIdeas, GeneratedIdea, UserIdea } from "@/lib/ideas";
import { forecast, milestones, ladderAbove, virality, projReadiness, Forecast, Milestone } from "@/lib/projections";
import { computeGrowth, GrowthTarget } from "@/lib/growth";
import RefreshButton from "./RefreshButton";

export const dynamic = "force-dynamic";

const C = { bg: "#0B0A14", card: "#15131F", card2: "#100E1A", line: "#272340", text: "#fff", muted: "#9b96b8", dim: "#6b6690",
  cyan: "#04F5FF", green: "#3DF59B", amber: "#FFC93C", red: "#FF5A74", violet: "#8B5CF6" };

const TYPE_META: Record<Feedback["type"], { emoji: string; label: string; color: string }> = {
  bug: { emoji: "🐞", label: "Bug", color: C.red },
  feedback: { emoji: "💬", label: "Feedback", color: C.cyan },
  other: { emoji: "✨", label: "Other", color: C.amber },
};
const SENT = { positive: C.green, negative: C.red, neutral: C.dim } as const;

function Gate({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ position: "fixed", inset: 0, overflowY: "auto", background: C.bg, color: C.text, fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <div style={{ maxWidth: 1040, margin: "0 auto", padding: "28px 22px 90px" }}>{children}</div>
    </div>
  );
}

// ── tiny inline charts ────────────────────────────────────────────────────────
function Sparkline({ data, color = C.cyan }: { data: number[]; color?: string }) {
  const max = Math.max(1, ...data); const w = 130, h = 30;
  const pts = data.map((v, i) => `${(i / (data.length - 1 || 1)) * w},${h - (v / max) * (h - 3) - 1.5}`).join(" ");
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: "block", marginTop: 10, height: 30 }}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function Delta({ pct }: { pct: number }) {
  const up = pct >= 0; const col = pct === 0 ? C.dim : up ? C.green : C.red;
  return <span style={{ fontSize: 12, fontWeight: 700, color: col }}>{up ? "▲" : "▼"} {Math.abs(pct)}%</span>;
}
function Kpi({ label, value, delta, series, accent }: { label: string; value: string; delta?: number; series?: number[]; accent?: string }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: 16 }}>
      <div style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.08em" }}>{label}</div>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
        <div style={{ fontSize: 28, fontWeight: 900, color: accent ?? C.text, letterSpacing: "-0.02em" }}>{value}</div>
        {delta !== undefined && <Delta pct={delta} />}
      </div>
      {series && <Sparkline data={series} color={accent ?? C.cyan} />}
    </div>
  );
}
function H2({ children }: { children: React.ReactNode }) {
  return <h2 style={{ fontWeight: 800, fontSize: 13, textTransform: "uppercase", letterSpacing: "0.12em", color: C.muted, margin: "30px 0 12px" }}>{children}</h2>;
}
function Panel({ children }: { children: React.ReactNode }) {
  return <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: 18 }}>{children}</div>;
}
function BarRow({ label, value, max, color = C.cyan }: { label: string; value: number; max: number; color?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
      <div style={{ width: 110, fontSize: 13, color: C.muted, flexShrink: 0 }}>{label}</div>
      <div style={{ flex: 1, height: 10, background: C.card2, borderRadius: 6, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${max ? (value / max) * 100 : 0}%`, background: color, borderRadius: 6 }} />
      </div>
      <div style={{ width: 44, textAlign: "right", fontSize: 13, fontWeight: 700 }}>{value}</div>
    </div>
  );
}
function Tab({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <a href={href} style={{ textDecoration: "none", padding: "10px 14px", fontSize: 14, fontWeight: 800,
      color: active ? C.text : C.muted, borderBottom: `2px solid ${active ? C.cyan : "transparent"}`, marginBottom: -1 }}>{label}</a>
  );
}

function TargetRow({ t, last }: { t: GrowthTarget; last: boolean }) {
  const col = t.ratio === null ? C.dim : t.ok ? C.green : t.close ? C.amber : C.red;
  return (
    <div style={{ padding: "10px 0", borderBottom: last ? "none" : `1px solid ${C.line}` }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
        <span style={{ fontSize: 13.5, color: C.text }}>{t.label}</span>
        <span style={{ fontSize: 13, fontWeight: 800, color: col, whiteSpace: "nowrap" }}>
          {t.current} <span style={{ color: C.dim, fontWeight: 600 }}>/ {t.targetText}</span>
        </span>
      </div>
      <div style={{ height: 6, background: C.card2, borderRadius: 4, overflow: "hidden", marginTop: 7 }}>
        <div style={{ height: "100%", width: `${t.pct}%`, background: col }} />
      </div>
    </div>
  );
}

const IE_COL = { 3: C.green, 2: C.amber, 1: C.dim } as const;
function Pill({ label, level, lowGood }: { label: string; level: 1 | 2 | 3; lowGood?: boolean }) {
  const col = lowGood ? IE_COL[(4 - level) as 1 | 2 | 3] : IE_COL[level];
  const word = level === 3 ? "High" : level === 2 ? "Med" : "Low";
  return <span style={{ fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em", color: col, border: `1px solid ${col}`, borderRadius: 6, padding: "2px 7px" }}>{label} {word}</span>;
}

function IdeaCard({ idea }: { idea: GeneratedIdea }) {
  const Field = ({ k, v, c }: { k: string; v: string; c: string }) => (
    <div style={{ marginTop: 8 }}>
      <div style={{ fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: c }}>{k}</div>
      <div style={{ fontSize: 13, color: C.text, lineHeight: 1.45, marginTop: 2 }}>{v}</div>
    </div>
  );
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: C.text, lineHeight: 1.3 }}>{idea.title}</div>
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
        <Pill label="Impact" level={idea.impact} />
        <Pill label="Effort" level={idea.effort} lowGood />
        <span style={{ fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em", color: C.muted, border: `1px solid ${C.line}`, borderRadius: 6, padding: "2px 7px" }}>{idea.confidence}% conf</span>
      </div>
      <Field k="Signal" v={idea.signal} c={C.cyan} />
      <Field k="Hypothesis" v={idea.hypothesis} c={C.violet} />
      <Field k="Experiment (A/B)" v={idea.experiment} c={C.amber} />
      <Field k="Success metric" v={idea.metric} c={C.green} />
    </div>
  );
}

function UserIdeaRow({ idea }: { idea: UserIdea }) {
  return (
    <div style={{ background: C.card2, border: `1px solid ${C.line}`, borderRadius: 12, padding: 12 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6, flexWrap: "wrap" }}>
        <span style={{ fontSize: 10, fontWeight: 800, color: C.violet, textTransform: "uppercase", letterSpacing: "0.05em" }}>💡 {idea.category}</span>
        <span style={{ fontSize: 11, color: C.dim, marginLeft: "auto" }}>{new Date(idea.ts).toLocaleDateString()}</span>
      </div>
      <div style={{ fontSize: 14, color: C.text, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{idea.text}</div>
      {(idea.name || idea.email) && <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>👤 {idea.name || idea.email}</div>}
    </div>
  );
}

function ForecastChart({ history, projection }: { history: number[]; projection: number[] }) {
  const all = [...history, ...projection];
  const max = Math.max(1, ...all);
  const w = 280, h = 64, n = all.length;
  const X = (i: number) => (n <= 1 ? 0 : (i / (n - 1)) * w);
  const Y = (v: number) => h - (v / max) * (h - 4) - 2;
  const histPts = history.map((v, i) => `${X(i)},${Y(v)}`).join(" ");
  // Bridge from the last observed point into the projection so the dashed line connects.
  const projStartIdx = history.length - 1;
  const projPts = [history[history.length - 1], ...projection].map((v, k) => `${X(projStartIdx + k)},${Y(v)}`).join(" ");
  const divX = X(history.length - 1);
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: "block", height: 64, marginTop: 4 }}>
      <line x1={divX} y1={0} x2={divX} y2={h} stroke={C.line} strokeWidth={1} strokeDasharray="2 3" />
      {history.length > 1 && <polyline points={histPts} fill="none" stroke={C.cyan} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />}
      <polyline points={projPts} fill="none" stroke={C.violet} strokeWidth={1.8} strokeDasharray="4 3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ForecastCard({ f }: { f: Forecast }) {
  const conf = f.r2 >= 0.6 ? { c: C.green, l: "high" } : f.r2 >= 0.3 ? { c: C.amber, l: "moderate" } : { c: C.dim, l: "low" };
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: C.text }}>{f.label}</div>
        <Delta pct={f.trendPct} />
      </div>
      <div style={{ display: "flex", gap: 18, marginTop: 10 }}>
        <div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.violet, lineHeight: 1 }}>{f.next7.toLocaleString()}</div>
          <div style={{ fontSize: 10, color: C.muted, textTransform: "uppercase", letterSpacing: "0.07em", marginTop: 3 }}>next 7 days</div>
        </div>
        <div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.text, lineHeight: 1 }}>{f.next30.toLocaleString()}</div>
          <div style={{ fontSize: 10, color: C.muted, textTransform: "uppercase", letterSpacing: "0.07em", marginTop: 3 }}>next 30 days</div>
        </div>
      </div>
      <ForecastChart history={f.history} projection={f.projection} />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.dim, marginTop: 6 }}>
        <span>~{f.perDay.toFixed(1)}/day projected</span>
        <span style={{ color: conf.c }}>● {conf.l} confidence</span>
      </div>
    </div>
  );
}

function MilestoneList({ rows }: { rows: Milestone[] }) {
  if (!rows.length) return <div style={{ color: C.dim, fontSize: 13 }}>No further milestones to project.</div>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {rows.map((m) => (
        <div key={m.target} style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 80, fontSize: 14, fontWeight: 800, color: C.text }}>{m.target.toLocaleString()}</div>
          <div style={{ flex: 1, fontSize: 13, color: m.etaDays == null ? C.dim : C.muted }}>
            {m.etaDays == null ? "trend flat — no ETA" : m.etaDays === 0 ? "today" : `in ~${m.etaDays} day${m.etaDays === 1 ? "" : "s"}`}
          </div>
          {m.date && <div style={{ fontSize: 12, color: C.dim }}>{m.date}</div>}
        </div>
      ))}
    </div>
  );
}

function QTable({ title, rows, qColor, qAnswered }: { title: string; rows: QStat[]; qColor: (p: number) => string; qAnswered: (q: QStat) => number }) {
  return (
    <div>
      <div style={{ fontSize: 12, color: C.dim, marginBottom: 8 }}>{title}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rows.map((q) => (
          <div key={q.id} style={{ background: C.card2, border: `1px solid ${C.line}`, borderRadius: 10, padding: "8px 10px" }}>
            <div style={{ fontSize: 12.5, color: C.text, lineHeight: 1.35, marginBottom: 5 }}>{q.text}</div>
            <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 11, color: C.muted, flexWrap: "wrap" }}>
              <span style={{ fontWeight: 800, color: qColor(q.correctPct) }}>● {q.correctPct}% correct</span>
              <span>⏱ {(q.avgMs / 1000).toFixed(1)}s avg</span>
              <span>☠️ {q.elim} elim</span>
              <span>· {q.variant.toUpperCase()}</span>
              <span style={{ marginLeft: "auto" }}>{qAnswered(q)} answers</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
const SEV: Record<Insight["severity"], { c: string; i: string }> = {
  good: { c: C.green, i: "✓" }, info: { c: C.cyan, i: "ℹ" }, warn: { c: C.amber, i: "!" }, crit: { c: C.red, i: "▲" },
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ key?: string; tab?: string }> }) {
  const { key, tab } = await searchParams;
  const secret = process.env.DASHBOARD_KEY;
  if (!secret) return <Gate><h1 style={{ fontWeight: 900, fontSize: 24 }}>Dashboard not configured</h1><p style={{ color: C.muted, marginTop: 10 }}>Set <code>DASHBOARD_KEY</code> in Vercel, then open <code>/dashboard?key=…</code>.</p></Gate>;
  if (key !== secret) return <Gate><h1 style={{ fontWeight: 900, fontSize: 24 }}>🔒 Private</h1><p style={{ color: C.muted, marginTop: 10 }}>Append your access key: <code>/dashboard?key=…</code></p></Gate>;

  const [stats, active, ssSeries, scSeries, items, questions, visit30, gs30, sv30, retention] = await Promise.all([
    getStats(), getActive(), getSeries("games_started", 14), getSeries("games_completed", 14), listFeedback(), getQuestions(),
    getSeries("visit", 30), getSeries("games_started", 30), getSeries("share_visit", 30), getRetention(),
  ]);
  const fb = aggregateFeedback(items);
  const insights = computeInsights(stats, fb);
  const health = healthScore(stats, fb);
  const n = (k: string) => stats[k] || 0;

  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const ssV = ssSeries.map((d) => d.value), scV = scSeries.map((d) => d.value);
  const delta = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : cur > 0 ? 100 : 0);

  const started = n("games_started"), completed = n("games_completed");
  const completionPct = started ? Math.round((completed / started) * 100) : 0;
  const correct = n("answers_correct"), wrong = n("answers_wrong"), timeouts = n("answers_timeout");
  const answered = correct + wrong + timeouts;
  const accuracyPct = answered ? Math.round((correct / answered) * 100) : 0;
  const avgQ = started ? (answered / started).toFixed(1) : "0";

  // eliminations by round
  const elims: { round: number; count: number }[] = [];
  for (let r = 1; r <= 15; r++) { const c = n(`elim_round:${r}`); if (c) elims.push({ round: r, count: c }); }
  const elimTotal = sum(elims.map((e) => e.count));
  const elimMax = Math.max(1, ...elims.map((e) => e.count));
  const avgRound = elimTotal ? (sum(elims.map((e) => e.round * e.count)) / elimTotal).toFixed(1) : "0";

  const emails = Array.from(new Set(items.filter((f) => f.emailConsent && f.email).map((f) => f.email))) as string[];
  const hColor = health.score == null ? C.dim : health.score >= 70 ? C.green : health.score >= 45 ? C.amber : C.red;

  // Question quality — only questions with enough answers to be meaningful.
  const qAnswered = (q: QStat) => q.correct + q.wrong + q.timeout;
  const qRated = questions.filter((q) => qAnswered(q) >= 3).sort((a, b) => qAnswered(b) - qAnswered(a));
  const hardest = [...qRated].sort((a, b) => a.correctPct - b.correctPct).slice(0, 8);
  const easiest = [...qRated].sort((a, b) => b.correctPct - a.correctPct).slice(0, 8);
  // <20% red (too hard), 40–70% green (ideal), >85% amber (too easy).
  const qColor = (pct: number) => (pct < 20 ? C.red : pct > 85 ? C.amber : pct >= 40 && pct <= 70 ? C.green : C.muted);

  // Audience — server-derived dimensions stored as `prefix:value` counters.
  const group = (prefix: string): [string, number][] =>
    Object.entries(stats).filter(([k]) => k.startsWith(prefix + ":")).map(([k, v]) => [k.slice(prefix.length + 1), v] as [string, number]).sort((a, b) => b[1] - a[1]);
  const COUNTRY: Record<string, string> = { GB: "🇬🇧 UK", US: "🇺🇸 USA", IE: "🇮🇪 Ireland", IN: "🇮🇳 India", AU: "🇦🇺 Australia", CA: "🇨🇦 Canada", NG: "🇳🇬 Nigeria", DE: "🇩🇪 Germany", FR: "🇫🇷 France", ES: "🇪🇸 Spain", NL: "🇳🇱 Netherlands", ZA: "🇿🇦 S. Africa", ZZ: "Unknown" };
  const countries = group("country").slice(0, 12);
  const devices = group("device");
  const browsers = group("browser");
  const sources = group("src");
  const audienceMax = (g: [string, number][]) => Math.max(1, ...g.map((x) => x[1]));

  // Share funnel: clicks → completed shares → visits that arrived from a share.
  const shareClicks = n("share_clicked");
  const shareDone = n("share_completed");
  const shareVisits = n("share_visit");
  const shareCompletePct = shareClicks ? Math.round((shareDone / shareClicks) * 100) : 0;
  const shareSurfaces = group("share_in"); // which surface drove landing visits

  // Ship-next backlog: user wishes + analytics-generated hypotheses.
  const isIdeas = tab === "ideas";
  const isForecast = tab === "forecast";
  const isGrowth = tab === "growth";
  const readiness = dataReadiness(stats, items.length);
  const genIdeas = generatedIdeas(stats, fb, questions);
  const usrIdeas = userIdeas(items);
  const tabHref = (t?: string) => `/dashboard?key=${encodeURIComponent(key as string)}${t ? `&tab=${t}` : ""}`;

  // Projections: fit the daily trend and extrapolate forward.
  const projReady = projReadiness(gs30);
  const fVisits = forecast("Visits", visit30);
  const fGames = forecast("Games started", gs30);
  const fShareVisits = forecast("Share-driven visits", sv30);
  const forecasts = [fVisits, fGames, fShareVisits];
  const gamesMilestones = milestones(started, fGames.perDay, ladderAbove(started));
  const visitTotal = n("visit");
  const visitMilestones = milestones(visitTotal, fVisits.perDay, ladderAbove(visitTotal));
  const viral = virality(stats);
  const growth = computeGrowth(stats, retention, viral.kFactor);

  return (
    <Gate>
      {/* Header + health score */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontWeight: 900, fontSize: 26, letterSpacing: "-0.02em" }}>⚽ Football Killer · Analytics</h1>
          <span style={{ fontSize: 12, color: kvConfigured() ? C.green : C.amber }}>{kvConfigured() ? "● live data" : "● in-memory (set up KV to persist)"}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <RefreshButton />
          <div style={{ display: "flex", alignItems: "center", gap: 16, background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: "12px 18px" }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 34, fontWeight: 900, color: hColor, lineHeight: 1 }}>{health.score ?? "—"}</div>
              <div style={{ fontSize: 10, color: C.muted, textTransform: "uppercase", letterSpacing: "0.1em", marginTop: 2 }}>Health</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {health.factors.map((f) => (
                <div key={f.label} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: C.muted }}>
                  <span style={{ width: 96 }}>{f.label}</span>
                  <div style={{ width: 70, height: 5, background: C.card2, borderRadius: 3, overflow: "hidden" }}><div style={{ height: "100%", width: `${f.value}%`, background: hColor }} /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 8, marginTop: 22, borderBottom: `1px solid ${C.line}` }}>
        <Tab href={tabHref()} label="Overview" active={!isIdeas && !isForecast && !isGrowth} />
        <Tab href={tabHref("growth")} label="🎯 Growth targets" active={isGrowth} />
        <Tab href={tabHref("forecast")} label="📈 Projections" active={isForecast} />
        <Tab href={tabHref("ideas")} label={`🚀 Ship next${genIdeas.length + usrIdeas.length ? ` · ${genIdeas.length + usrIdeas.length}` : ""}`} active={isIdeas} />
      </div>

      {!isIdeas && !isForecast && !isGrowth && <>
      {/* KPI grid */}
      <H2>Key metrics</H2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
        <Kpi label="Daily active users" value={String(active.dau)} delta={delta(active.dau, active.dauPrev)} accent={C.cyan} />
        <Kpi label="Weekly active users" value={String(active.wau)} />
        <Kpi label="Monthly active users" value={String(active.mau)} />
        <Kpi label="Games started" value={String(started)} delta={delta(sum(ssV.slice(-7)), sum(ssV.slice(0, 7)))} series={ssV} accent={C.cyan} />
        <Kpi label="Completed" value={String(completed)} delta={delta(sum(scV.slice(-7)), sum(scV.slice(0, 7)))} series={scV} accent={C.green} />
        <Kpi label="Completion" value={`${completionPct}%`} accent={completionPct >= 45 ? C.green : C.amber} />
        <Kpi label="Avg round reached" value={avgRound} />
        <Kpi label="Answers / game" value={avgQ} />
        <Kpi label="Accuracy" value={`${accuracyPct}%`} accent={C.amber} />
        <Kpi label="☠️ Killer taken" value={String(n("killer_taken"))} accent={C.red} />
        <Kpi label="⚔️ Killer won" value={String(n("killer_won"))} accent={C.amber} />
        <Kpi label="Share clicks" value={String(shareClicks)} accent={C.violet} />
        <Kpi label="Shares completed" value={shareDone ? `${shareDone} (${shareCompletePct}%)` : "0"} accent={C.violet} />
        <Kpi label="Visits from shares" value={String(shareVisits)} accent={C.cyan} />
        <Kpi label="Feedback" value={String(fb.total)} />
        <Kpi label="Positive sentiment" value={`${fb.positivePct}%`} accent={C.green} />
      </div>

      {/* Automated insights */}
      <H2>🤖 Automated insights</H2>
      <Panel>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {insights.map((ins, i) => (
            <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <span style={{ flexShrink: 0, width: 22, height: 22, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 900, color: "#08121f", background: SEV[ins.severity].c }}>{SEV[ins.severity].i}</span>
              <div>
                <div style={{ fontSize: 14, color: C.text }}>{ins.title}</div>
                {ins.action && <div style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>→ {ins.action}</div>}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Two-up: engagement splits + drop-off */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14, marginTop: 12 }}>
        <div>
          <H2>Engagement</H2>
          <Panel>
            <div style={{ fontSize: 12, color: C.dim, marginBottom: 6 }}>By mode</div>
            <BarRow label="Vs bots" value={n("mode:bots")} max={Math.max(1, n("mode:bots"), n("mode:local"), n("mode:network"))} color={C.cyan} />
            <BarRow label="Local" value={n("mode:local")} max={Math.max(1, n("mode:bots"), n("mode:local"), n("mode:network"))} color={C.cyan} />
            <BarRow label="Network" value={n("mode:network")} max={Math.max(1, n("mode:bots"), n("mode:local"), n("mode:network"))} color={C.cyan} />
            <div style={{ fontSize: 12, color: C.dim, margin: "12px 0 6px" }}>By competition</div>
            <BarRow label="Prem" value={n("variant:pl")} max={Math.max(1, n("variant:pl"), n("variant:wc"))} color={C.green} />
            <BarRow label="World Cup" value={n("variant:wc")} max={Math.max(1, n("variant:pl"), n("variant:wc"))} color={C.green} />
            <div style={{ fontSize: 12, color: C.dim, margin: "12px 0 6px" }}>By difficulty</div>
            <BarRow label="Rookie" value={n("diff:rookie")} max={Math.max(1, n("diff:rookie"), n("diff:decent"), n("diff:brutal"))} color={C.amber} />
            <BarRow label="Decent" value={n("diff:decent")} max={Math.max(1, n("diff:rookie"), n("diff:decent"), n("diff:brutal"))} color={C.amber} />
            <BarRow label="Brutal" value={n("diff:brutal")} max={Math.max(1, n("diff:rookie"), n("diff:decent"), n("diff:brutal"))} color={C.amber} />
            <div style={{ fontSize: 12, color: C.dim, margin: "12px 0 6px" }}>After being knocked out (vs bots)</div>
            <BarRow label="Play again" value={n("elim_play_again")} max={Math.max(1, n("elim_play_again"), n("elim_play_on"))} color={C.green} />
            <BarRow label="Play on" value={n("elim_play_on")} max={Math.max(1, n("elim_play_again"), n("elim_play_on"))} color={C.violet} />
          </Panel>
        </div>
        <div>
          <H2>Difficulty &amp; drop-off</H2>
          <Panel>
            <div style={{ fontSize: 12, color: C.dim, marginBottom: 8 }}>Eliminations by round {elimTotal ? `(${elimTotal} total)` : ""}</div>
            {elims.length ? elims.map((e) => {
              const pct = elimTotal ? Math.round((e.count / elimTotal) * 100) : 0;
              const hot = e.count / elimMax > 0.66;
              return <BarRow key={e.round} label={`Round ${e.round}`} value={e.count} max={elimMax} color={hot ? C.red : C.violet} />;
            }) : <div style={{ color: C.dim, fontSize: 13 }}>No eliminations recorded yet.</div>}
            <div style={{ fontSize: 12, color: C.muted, marginTop: 8 }}>Tall red bars are difficulty bottlenecks. Avg elimination round: <b style={{ color: C.text }}>{avgRound}</b>.</div>
          </Panel>
        </div>
      </div>

      {/* Retention & return visits */}
      <H2>🔁 Retention &amp; return visits</H2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
        <Panel>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div><div style={{ fontSize: 26, fontWeight: 900, color: C.cyan, lineHeight: 1 }}>{retention.newToday}</div><div style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>New today</div></div>
            <div><div style={{ fontSize: 26, fontWeight: 900, color: C.green, lineHeight: 1 }}>{retention.returningToday}</div><div style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>Returning today</div></div>
            <div><div style={{ fontSize: 26, fontWeight: 900, color: C.text, lineHeight: 1 }}>{retention.totalUsers}</div><div style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>Total users (ever)</div></div>
            <div><div style={{ fontSize: 26, fontWeight: 900, color: retention.returnRate >= 25 ? C.green : C.amber, lineHeight: 1 }}>{retention.returnRate}%</div><div style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>Return rate ({retention.returnedUsers} came back)</div></div>
          </div>
          <div style={{ fontSize: 11, color: C.dim, marginTop: 12, lineHeight: 1.5 }}>Return rate = share of all-time devices that came back on a later day. New vs returning splits today&apos;s active users by whether they&apos;ve visited before.</div>
        </Panel>
        <Panel>
          <div style={{ fontSize: 12, color: C.dim, marginBottom: 10 }}>Daily cohorts — % back on day 1 / day 7</div>
          {retention.cohorts.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", fontSize: 10, color: C.dim, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                <span style={{ flex: 1 }}>Joined</span><span style={{ width: 54, textAlign: "right" }}>Size</span><span style={{ width: 54, textAlign: "right" }}>D1</span><span style={{ width: 54, textAlign: "right" }}>D7</span>
              </div>
              {retention.cohorts.map((c) => (
                <div key={c.date} style={{ display: "flex", alignItems: "center", fontSize: 13, color: C.text }}>
                  <span style={{ flex: 1, color: C.muted }}>{c.date.slice(5)}</span>
                  <span style={{ width: 54, textAlign: "right" }}>{c.size}</span>
                  <span style={{ width: 54, textAlign: "right", color: c.d1 >= 30 ? C.green : c.d1 > 0 ? C.amber : C.dim }}>{c.d1}%</span>
                  <span style={{ width: 54, textAlign: "right", color: c.d7 == null ? C.dim : c.d7 >= 20 ? C.green : C.amber }}>{c.d7 == null ? "—" : `${c.d7}%`}</span>
                </div>
              ))}
            </div>
          ) : <div style={{ color: C.dim, fontSize: 13 }}>No cohorts yet — a cohort appears the day after its first users visit. Check back tomorrow.</div>}
        </Panel>
      </div>

      {/* Feedback & sentiment */}
      <H2>Feedback &amp; sentiment</H2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
        <Panel>
          <div style={{ fontSize: 12, color: C.dim, marginBottom: 10 }}>Sentiment ({fb.total} comments)</div>
          <div style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", background: C.card2 }}>
            <div style={{ width: `${fb.positivePct}%`, background: C.green }} />
            <div style={{ width: `${fb.neutralPct}%`, background: C.dim }} />
            <div style={{ width: `${fb.negativePct}%`, background: C.red }} />
          </div>
          <div style={{ display: "flex", gap: 14, marginTop: 8, fontSize: 12, color: C.muted }}>
            <span style={{ color: C.green }}>● {fb.positivePct}% positive</span>
            <span>● {fb.neutralPct}% neutral</span>
            <span style={{ color: C.red }}>● {fb.negativePct}% negative</span>
          </div>
          <div style={{ fontSize: 12, color: C.dim, margin: "16px 0 6px" }}>Categories</div>
          {Object.entries(fb.categories).sort((a, b) => b[1] - a[1]).map(([cat, v]) => (
            <BarRow key={cat} label={cat} value={v} max={Math.max(1, ...Object.values(fb.categories))} color={C.violet} />
          ))}
          {emails.length > 0 && (
            <>
              <div style={{ fontSize: 12, color: C.dim, margin: "16px 0 6px" }}>📧 Marketing list ({emails.length}) — tap to copy</div>
              <div style={{ fontSize: 12.5, color: C.text, userSelect: "all", wordBreak: "break-all", lineHeight: 1.7 }}>{emails.join(", ")}</div>
            </>
          )}
        </Panel>
        <Panel>
          <div style={{ fontSize: 12, color: C.dim, marginBottom: 10 }}>Recent comments</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 460, overflowY: "auto" }}>
            {items.length === 0 && <div style={{ color: C.dim, fontSize: 13 }}>No feedback yet.</div>}
            {items.slice(0, 40).map((f) => {
              const s = classify(f); const m = TYPE_META[f.type];
              return (
                <div key={f.id} style={{ background: C.card2, border: `1px solid ${C.line}`, borderRadius: 12, padding: 12 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 800, color: m.color, textTransform: "uppercase", letterSpacing: "0.05em" }}>{m.emoji} {m.label}</span>
                    <span style={{ fontSize: 10, fontWeight: 800, color: "#08121f", background: SENT[s.sentiment], borderRadius: 5, padding: "1px 6px", textTransform: "uppercase" }}>{s.sentiment}</span>
                    <span style={{ fontSize: 11, color: C.dim }}>· {s.category}</span>
                    {f.variant && <span style={{ fontSize: 11, color: C.dim }}>· {f.variant}</span>}
                    <span style={{ fontSize: 11, color: C.dim, marginLeft: "auto" }}>{new Date(f.ts).toLocaleDateString()}</span>
                  </div>
                  <div style={{ fontSize: 14, color: C.text, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{f.message}</div>
                  <div style={{ display: "flex", gap: 12, marginTop: 6, fontSize: 12, color: C.muted, flexWrap: "wrap" }}>
                    {(f.name || f.contact) && <span>👤 {f.name || f.contact}</span>}
                    {f.email && <span>✉️ {f.email}{f.emailConsent ? <span style={{ color: C.green }}> ✓</span> : ""}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      {/* Question quality */}
      <H2>🎯 Question quality</H2>
      <Panel>
        <div style={{ fontSize: 12, color: C.muted, marginBottom: 12 }}>
          {qRated.length
            ? <>Each recurring question keyed by its text. <span style={{ color: C.red }}>● &lt;20% = too hard</span> · <span style={{ color: C.green }}>● 40–70% = ideal</span> · <span style={{ color: C.amber }}>● &gt;85% = too easy</span>. Showing questions answered ≥3 times.</>
            : "Not enough question data yet — needs at least 3 answers per question. Keep playing."}
        </div>
        {qRated.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 18 }}>
            <QTable title="Hardest (lowest correct %)" rows={hardest} qColor={qColor} qAnswered={qAnswered} />
            <QTable title="Easiest (highest correct %)" rows={easiest} qColor={qColor} qAnswered={qAnswered} />
          </div>
        )}
      </Panel>

      {/* Share & virality */}
      <H2>🔗 Share &amp; virality</H2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
        <Panel>
          <div style={{ fontSize: 12, color: C.dim, marginBottom: 12 }}>Share funnel</div>
          <BarRow label="Clicks" value={shareClicks} max={Math.max(1, shareClicks)} color={C.violet} />
          <BarRow label="Completed" value={shareDone} max={Math.max(1, shareClicks)} color={C.green} />
          <BarRow label="Visits in" value={shareVisits} max={Math.max(1, shareClicks, shareVisits)} color={C.cyan} />
          <div style={{ display: "flex", gap: 18, marginTop: 10, fontSize: 12.5, color: C.muted, flexWrap: "wrap" }}>
            <span>Completion rate: <b style={{ color: C.text }}>{shareCompletePct}%</b></span>
            <span>Visits per completed share: <b style={{ color: C.text }}>{shareDone ? (shareVisits / shareDone).toFixed(1) : "—"}</b></span>
          </div>
          <div style={{ fontSize: 11, color: C.dim, marginTop: 10, lineHeight: 1.5 }}>Completed shares are only observable when the native share sheet confirms it (mobile). Desktop WhatsApp shares count as clicks. &ldquo;Visits in&rdquo; counts landings on a tagged share link.</div>
        </Panel>
        <Panel>
          <div style={{ fontSize: 12, color: C.dim, marginBottom: 10 }}>Shares by surface (visits driven)</div>
          {shareSurfaces.length ? shareSurfaces.map(([s, v]) => (
            <BarRow key={s} label={s === "home" ? "Home page" : s === "inv" ? "Lobby invite" : s} value={v} max={audienceMax(shareSurfaces)} color={C.violet} />
          )) : <div style={{ color: C.dim, fontSize: 13 }}>No share-driven visits yet.</div>}
        </Panel>
      </div>

      {/* Audience */}
      <H2>🌍 Audience</H2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
        <Panel>
          <div style={{ fontSize: 12, color: C.dim, marginBottom: 10 }}>Top countries</div>
          {countries.length ? countries.map(([cc, v]) => (
            <BarRow key={cc} label={COUNTRY[cc] || cc} value={v} max={audienceMax(countries)} color={C.cyan} />
          )) : <div style={{ color: C.dim, fontSize: 13 }}>No data yet.</div>}
        </Panel>
        <Panel>
          <div style={{ fontSize: 12, color: C.dim, marginBottom: 10 }}>Devices</div>
          {devices.length ? devices.map(([d, v]) => (
            <BarRow key={d} label={d} value={v} max={audienceMax(devices)} color={C.green} />
          )) : <div style={{ color: C.dim, fontSize: 13 }}>No data yet.</div>}
          <div style={{ fontSize: 12, color: C.dim, margin: "14px 0 10px" }}>Browsers</div>
          {browsers.length ? browsers.map(([b, v]) => (
            <BarRow key={b} label={b} value={v} max={audienceMax(browsers)} color={C.violet} />
          )) : <div style={{ color: C.dim, fontSize: 13 }}>No data yet.</div>}
        </Panel>
        <Panel>
          <div style={{ fontSize: 12, color: C.dim, marginBottom: 10 }}>Traffic source</div>
          {sources.length ? sources.map(([sName, v]) => (
            <BarRow key={sName} label={sName} value={v} max={audienceMax(sources)} color={C.amber} />
          )) : <div style={{ color: C.dim, fontSize: 13 }}>No data yet.</div>}
          <div style={{ fontSize: 11, color: C.dim, marginTop: 12, lineHeight: 1.5 }}>Country &amp; device are read server-side from request headers on each visit — works on Vercel Hobby without the Analytics API. Vercel&apos;s own Web Analytics also runs (enable in the Vercel dashboard) for the full geo/UTM breakdown.</div>
        </Panel>
      </div>
      </>}

      {isGrowth && <>
        {/* North Star */}
        <H2>⭐ North Star metric</H2>
        <Panel>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: C.text }}>{growth.northStar.label}</div>
              <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>Target {growth.northStar.targetText}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 40, fontWeight: 900, lineHeight: 1, color: growth.northStar.ok ? C.green : growth.northStar.close ? C.amber : growth.northStar.ratio === null ? C.dim : C.red }}>{growth.northStar.current}</div>
            </div>
          </div>
          <div style={{ height: 8, background: C.card2, borderRadius: 5, overflow: "hidden", marginTop: 12 }}>
            <div style={{ height: "100%", width: `${growth.northStar.pct}%`, background: growth.northStar.ok ? C.green : growth.northStar.close ? C.amber : C.red }} />
          </div>
        </Panel>

        {growth.groups.map((g) => (
          <div key={g.title}>
            <H2>{g.title}</H2>
            <Panel>
              {g.targets.map((t, i) => <TargetRow key={t.label} t={t} last={i === g.targets.length - 1} />)}
            </Panel>
          </div>
        ))}

        <p style={{ marginTop: 22, fontSize: 11, color: C.dim, lineHeight: 1.6 }}>
          ● green = on/above target · ● amber = within 80% · ● red = below · — = not enough data yet.
          Conversion metrics (bot/winner/killer/joiner → room) use anonymous per-device journeys and will sharpen once accounts ship. Bounce rate is a proxy (visitors who didn&apos;t start a game).
        </p>
      </>}

      {isForecast && <>
        <H2>📈 Trend forecasts</H2>
        {!projReady.ready ? (
          <Panel>
            <div style={{ fontSize: 14, color: C.text, marginBottom: 4 }}>Not enough history to project yet.</div>
            <div style={{ fontSize: 13, color: C.muted }}>Forecasts need at least {projReady.need} days with activity to fit a reliable trend — currently {projReady.activeDays}. Keep the game live and check back.</div>
          </Panel>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 14 }}>
            {forecasts.map((f) => <ForecastCard key={f.label} f={f} />)}
          </div>
        )}

        {projReady.ready && <>
          <H2>🎯 Milestone ETAs (at current run-rate)</H2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
            <Panel>
              <div style={{ fontSize: 12, color: C.dim, marginBottom: 10 }}>Total games started ({started.toLocaleString()} so far)</div>
              <MilestoneList rows={gamesMilestones} />
            </Panel>
            <Panel>
              <div style={{ fontSize: 12, color: C.dim, marginBottom: 10 }}>Total visits ({visitTotal.toLocaleString()} so far)</div>
              <MilestoneList rows={visitMilestones} />
            </Panel>
          </div>

          <H2>🦠 Virality model</H2>
          <Panel>
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "baseline" }}>
              <div>
                <div style={{ fontSize: 40, fontWeight: 900, color: viral.kFactor >= 1 ? C.green : viral.kFactor >= 0.3 ? C.amber : C.red, lineHeight: 1 }}>{viral.kFactor.toFixed(2)}</div>
                <div style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.08em", marginTop: 4 }}>K-factor</div>
              </div>
              <div style={{ flex: 1, minWidth: 220, fontSize: 13.5, color: C.muted, lineHeight: 1.55 }}>
                Each completed share brings in <b style={{ color: C.text }}>{viral.kFactor.toFixed(2)}</b> new visits.
                {viral.status === "viral" && <span style={{ color: C.green }}> Above 1.0 — growth is self-sustaining.</span>}
                {viral.status === "growing" && <span style={{ color: C.amber }}> Below 1.0 — shares help, but paid/organic acquisition still does the heavy lifting.</span>}
                {viral.status === "weak" && <span style={{ color: C.red }}> Low — shares aren&apos;t converting to visits. Strengthen the share moment and landing.</span>}
                {viral.status === "none" && <span> No shares yet to model from.</span>}
                <br />Players share <b style={{ color: C.text }}>{viral.sharesPerGame.toFixed(2)}</b> times per completed game.
              </div>
            </div>
            <div style={{ fontSize: 11, color: C.dim, marginTop: 12, lineHeight: 1.5 }}>K-factor uses completed shares where available, else clicks. Linear trend fits — treat as directional, not exact; confidence (R²) is shown per metric above.</div>
          </Panel>
        </>}
      </>}

      {isIdeas && <>
        <H2>🧪 Generated hypotheses (from the analytics)</H2>
        {!readiness.ready ? (
          <Panel>
            <div style={{ fontSize: 14, color: C.text, marginBottom: 4 }}>Gathering data before generating ideas.</div>
            <div style={{ fontSize: 13, color: C.muted, marginBottom: 14 }}>To keep the product cycle honest, the engine waits for a meaningful sample before proposing experiments — no chasing noise.</div>
            <div style={{ display: "flex", height: 8, borderRadius: 5, overflow: "hidden", background: C.card2, marginBottom: 14 }}>
              <div style={{ width: `${readiness.pct}%`, background: C.cyan }} />
            </div>
            {readiness.checks.map((c) => (
              <div key={c.label} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: C.muted, marginBottom: 6 }}>
                <span style={{ color: c.ok ? C.green : C.dim }}>{c.ok ? "✓" : "○"}</span>
                <span style={{ flex: 1 }}>{c.label}</span>
                <span style={{ color: c.ok ? C.green : C.text }}>{c.have} / {c.need}</span>
              </div>
            ))}
          </Panel>
        ) : genIdeas.length ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))", gap: 14 }}>
            {genIdeas.map((idea) => <IdeaCard key={idea.id} idea={idea} />)}
          </div>
        ) : (
          <Panel><div style={{ fontSize: 13, color: C.muted }}>No experiments to suggest right now — the core metrics are in healthy ranges. New ideas appear automatically as the numbers shift.</div></Panel>
        )}

        <H2>💬 From your players (comments &amp; requests)</H2>
        {usrIdeas.length ? (
          <Panel>
            <div style={{ fontSize: 12, color: C.dim, marginBottom: 12 }}>Feature requests and suggestions mined from the feedback form. Validate these against the hypotheses above before committing build time.</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {usrIdeas.map((idea) => <UserIdeaRow key={idea.id} idea={idea} />)}
            </div>
          </Panel>
        ) : (
          <Panel><div style={{ fontSize: 13, color: C.muted }}>No suggestions in the comments yet. Requests and feature ideas players leave on the feedback form will surface here.</div></Panel>
        )}
      </>}

      <p style={{ marginTop: 28, fontSize: 11, color: C.dim }}>
        Phase 1 (live). Retention cohorts, Elo and LLM sentiment are designed in <code>docs/ANALYTICS.md</code> and need an event warehouse / accounts.
      </p>
    </Gate>
  );
}
