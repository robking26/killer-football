// growth.ts — turns the raw stat counters into the Growth Targets dashboard:
// each metric's current value vs. its target, with progress + status. Metrics
// with no data yet show "—". See lib/track.ts for the events these read.
import { Retention } from "./statsStore";

export interface GrowthTarget {
  label: string;
  targetText: string;   // e.g. "70%+" or "3+"
  current: string;      // e.g. "42%" or "2.1" or "—"
  ratio: number | null; // numeric current (fraction for %, absolute otherwise)
  ok: boolean;
  close: boolean;       // within 80% of target but not met
  pct: number;          // 0–100 progress toward target (for the bar)
  northStar?: boolean;
}
export interface GrowthGroup { title: string; targets: GrowthTarget[] }

const rate = (num: number, den: number): number | null => (den > 0 ? num / den : null);

// Percentage metric (ratio + target both fractions of 1).
function mkPct(label: string, r: number | null, targetPct: number, lowerBetter = false): GrowthTarget {
  const target = targetPct / 100;
  const targetText = `${lowerBetter ? "<" : ""}${targetPct}%`;
  if (r === null) return { label, targetText, current: "—", ratio: null, ok: false, close: false, pct: 0 };
  const ok = lowerBetter ? r <= target : r >= target;
  const pct = lowerBetter
    ? Math.min(100, Math.round((target / Math.max(r, 0.0001)) * 100))
    : Math.min(100, Math.round((r / target) * 100));
  return { label, targetText, current: `${Math.round(r * 1000) / 10}%`, ratio: r, ok, close: !ok && pct >= 80, pct };
}

// Absolute metric (e.g. 3+ games, 5+ mins).
function mkNum(label: string, val: number | null, target: number, unit = ""): GrowthTarget {
  const targetText = `${target}${unit}+`;
  if (val === null) return { label, targetText, current: "—", ratio: null, ok: false, close: false, pct: 0 };
  const ok = val >= target;
  const pct = Math.min(100, Math.round((val / target) * 100));
  return { label, targetText, current: `${Math.round(val * 100) / 100}${unit}`, ratio: val, ok, close: !ok && pct >= 80, pct };
}

export interface Growth { northStar: GrowthTarget; groups: GrowthGroup[] }

export function computeGrowth(stats: Record<string, number>, retention: Retention, kFactor: number): Growth {
  const n = (k: string) => stats[k] || 0;
  const visits = n("visit"), gs = n("games_started"), gc = n("games_completed"), net = n("mode:network");
  const rooms = n("room_created");

  // Average players per (network) room — from the room_size:N histogram.
  let rsSum = 0, rsCnt = 0;
  for (let i = 1; i <= 8; i++) { const c = n(`room_size:${i}`); rsSum += i * c; rsCnt += c; }
  const avgRoom = rsCnt ? rsSum / rsCnt : null;

  // Average session length (mins) — from the sess:<bucket> histogram (midpoints).
  const SB: Record<string, number> = { u1: 0.5, "1_3": 2, "3_5": 4, "5_10": 7, "10p": 12 };
  let ssSum = 0, ssCnt = 0;
  for (const [k, m] of Object.entries(SB)) { const c = n(`sess:${k}`); ssSum += m * c; ssCnt += c; }
  const avgSess = ssCnt ? ssSum / ssCnt : null;

  // Retention cohorts (averaged over the recorded cohorts).
  const d1v = retention.cohorts.map((c) => c.d1);
  const d1 = d1v.length ? d1v.reduce((a, b) => a + b, 0) / d1v.length / 100 : null;
  const d7v = retention.cohorts.filter((c) => c.d7 != null).map((c) => c.d7 as number);
  const d7 = d7v.length ? d7v.reduce((a, b) => a + b, 0) / d7v.length / 100 : null;
  const gamesPerUser = retention.totalUsers ? gs / retention.totalUsers : null;

  const bounce = visits ? 1 - Math.min(1, gs / visits) : null;

  const northStar = { ...mkPct("Visitors who start a multiplayer game", rate(net, visits), 5), northStar: true };

  const groups: GrowthGroup[] = [
    {
      title: "Acquisition & activation",
      targets: [
        mkPct("Visitor → Game start", rate(gs, visits), 70),
        mkPct("Visitor → First answer submitted", rate(n("first_answer"), visits), 60),
        mkPct("Bounce rate", bounce, 30, true),
      ],
    },
    {
      title: "Retention & engagement",
      targets: [
        mkPct("Day 1 return", d1, 15),
        mkPct("Day 7 return", d7, 8),
        mkNum("Average games per user", gamesPerUser, 3),
        mkNum("Average session length", avgSess, 5, "m"),
      ],
    },
    {
      title: "Conversion to creating a room",
      targets: [
        mkPct("Bot player → Room created", rate(n("g_bot_room"), n("g_botplayer")), 10),
        mkPct("Winner → Room created", rate(n("g_winner_room"), n("g_winner")), 20),
        mkPct("Killer win → Room created", rate(n("g_killer_room"), n("g_killerwin")), 25),
      ],
    },
    {
      title: "Room funnel",
      targets: [
        mkPct("Room created → At least 1 join", rate(n("room_joined"), rooms), 60),
        mkPct("Room created → Game started", rate(net, rooms), 50),
        mkNum("Average players per room", avgRoom, 3),
      ],
    },
    {
      title: "Virality & loops",
      targets: [
        mkPct("Joiner → Creates own room later", rate(n("g_joiner_room"), n("g_joiner")), 15),
        mkNum("Shares per winner", gc ? n("share_clicked") / gc : null, 0.3),
        mkNum("Viral coefficient", kFactor || null, 0.2),
      ],
    },
  ];

  return { northStar, groups };
}
