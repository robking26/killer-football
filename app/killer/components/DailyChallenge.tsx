"use client";
// DailyChallenge — the whole game, stripped to one thing: today's puzzle.
// Same 10-clue Premier League ladder for everyone, every day. 3 lives, one
// shot. Built to be shared. Branding (Prem Killer) is untouched.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import { useKillerStore } from "@/lib/killerStore";
import { setVariant } from "@/lib/gameVariant";
import { searchPlayers } from "@/lib/players";
import { matchAnswer, getSampleAnswers } from "@/lib/killerQuestions";
import { hapticSuccess, hapticWrong } from "@/lib/haptics";
import TimerRing from "./TimerRing";
import CustomKeyboard from "./CustomKeyboard";
import {
  buildDailySet,
  dailyNumber,
  dailyDateKey,
  hasPlayedToday,
  getTodayResult,
  recordDailyResult,
  currentStreak,
  getProgress,
  buildShareText,
  msUntilNextDaily,
  DailySet,
  DailyResult,
  DAILY_RUNGS,
  DAILY_LIVES,
  DAILY_TIMER_MS,
} from "@/lib/daily";

type Stage = "loading" | "intro" | "playing" | "done";
type Cell = "hit" | "miss" | "none";

export default function DailyChallenge() {
  const setInput = useKillerStore((s) => s.setInput);
  const inputValue = useKillerStore((s) => s.inputValue);

  const [stage, setStage] = useState<Stage>("loading");
  const [data, setData] = useState<DailySet | null>(null);
  const [dayNum] = useState(() => dailyNumber());

  // run state
  const [rung, setRung] = useState(0);
  const [lives, setLives] = useState(DAILY_LIVES);
  const [grid, setGrid] = useState<Cell[]>(() => Array(DAILY_RUNGS).fill("none"));
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ correct: boolean; name: string; timedOut?: boolean } | null>(null);

  const [result, setResult] = useState<DailyResult | null>(null);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState({ streak: 0, score: 0 });
  const [toast, setToast] = useState<string | null>(null);

  // refs to dodge stale-closure bugs in the timed resolve step
  const rungRef = useRef(0);
  const livesRef = useRef(DAILY_LIVES);
  const gridRef = useRef<Cell[]>(grid);
  const resolving = useRef(false);

  const EMPTY_IDS = useMemo(() => new Set<string>(), []);

  // One-time setup: Prem variant, friendly autocomplete, build today's puzzle.
  useEffect(() => {
    setVariant("pl");
    useKillerStore.setState({ gameVariant: "pl", difficulty: "rookie" });
    setInput("");

    const prog = getProgress();
    setStreak(currentStreak());
    setBest({ streak: prog.bestStreak, score: prog.bestScore });

    if (hasPlayedToday()) {
      setResult(getTodayResult());
      setStage("done");
      return;
    }

    let live = true;
    buildDailySet()
      .then((set) => {
        if (!live) return;
        setData(set);
        setStage("intro");
      })
      .catch(() => live && setStage("intro"));
    return () => {
      live = false;
    };
  }, [setInput]);

  const finish = useCallback(
    (finalGrid: Cell[], finalLives: number) => {
      const score = finalGrid.filter((c) => c === "hit").length;
      const perfect = score === DAILY_RUNGS;
      const res: DailyResult = { score, livesLeft: Math.max(0, finalLives), grid: finalGrid, perfect };
      recordDailyResult(res);
      const prog = getProgress();
      setResult(res);
      setStreak(currentStreak());
      setBest({ streak: prog.bestStreak, score: prog.bestScore });
      setStage("done");
      if (score >= 7) {
        confetti({
          particleCount: perfect ? 180 : 120,
          spread: 95,
          startVelocity: 46,
          origin: { y: 0.5 },
          colors: ["#04F5FF", "#00FF85", "#2D9CFF", "#8B5CF6", "#ffffff"],
          scalar: 1.05,
        });
      }
    },
    [],
  );

  // Resolve the current rung, flash the outcome, then advance or finish.
  const resolve = useCallback(
    (correct: boolean, reveal: string, timedOut = false) => {
      if (resolving.current) return;
      resolving.current = true;

      const idx = rungRef.current;
      const nextGrid = gridRef.current.slice();
      nextGrid[idx] = correct ? "hit" : "miss";
      const nextLives = correct ? livesRef.current : livesRef.current - 1;

      gridRef.current = nextGrid;
      livesRef.current = nextLives;
      setGrid(nextGrid);
      setLives(nextLives);
      setStartedAt(null);
      setFeedback({ correct, name: reveal, timedOut });
      setInput("");
      if (correct) hapticSuccess();
      else hapticWrong();

      const over = nextLives <= 0 || idx + 1 >= DAILY_RUNGS;
      window.setTimeout(
        () => {
          resolving.current = false;
          setFeedback(null);
          if (over) {
            finish(nextGrid, nextLives);
          } else {
            const ni = idx + 1;
            rungRef.current = ni;
            setRung(ni);
            setStartedAt(Date.now());
          }
        },
        correct ? 1050 : 1500,
      );
    },
    [finish, setInput],
  );

  const guess = useCallback(
    (name: string) => {
      if (resolving.current || stage !== "playing" || !data) return;
      const q = data.questions[rungRef.current];
      const m = matchAnswer(q, name);
      if (m) resolve(true, m.name);
      else resolve(false, getSampleAnswers(q, 1)[0] ?? "—");
    },
    [data, resolve, stage],
  );

  const onTimeout = useCallback(() => {
    if (resolving.current || stage !== "playing" || !data) return;
    const q = data.questions[rungRef.current];
    resolve(false, getSampleAnswers(q, 1)[0] ?? "—", true);
  }, [data, resolve, stage]);

  const start = useCallback(() => {
    if (!data) return;
    rungRef.current = 0;
    livesRef.current = DAILY_LIVES;
    gridRef.current = Array(DAILY_RUNGS).fill("none");
    setRung(0);
    setLives(DAILY_LIVES);
    setGrid(gridRef.current);
    setInput("");
    setStage("playing");
    setStartedAt(Date.now());
  }, [data, setInput]);

  const suggestions = useMemo(
    () => (stage === "playing" ? searchPlayers(inputValue, EMPTY_IDS) : []),
    [inputValue, stage, EMPTY_IDS],
  );

  const share = useCallback(async () => {
    if (!result) return;
    const text = buildShareText(dayNum, result);
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ text });
        return;
      }
    } catch {
      /* user dismissed the sheet — fall through to copy */
    }
    try {
      await navigator.clipboard.writeText(text);
      setToast("Copied — paste it to your mates!");
      window.setTimeout(() => setToast(null), 2200);
    } catch {
      setToast("Couldn't copy automatically");
      window.setTimeout(() => setToast(null), 2200);
    }
  }, [result, dayNum]);

  return (
    <div
      style={{
        height: "100dvh",
        overflow: "hidden",
        background: "var(--app-bg)",
        position: "relative",
        color: "var(--text)",
      }}
    >
      {/* Brand glows — identical treatment to the live Prem homepage */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          background:
            "radial-gradient(620px circle at 88% 2%, rgba(4,245,255,0.16), transparent 56%), radial-gradient(580px circle at 4% 96%, rgba(139,92,246,0.22), transparent 60%), radial-gradient(520px circle at 52% 118%, rgba(0,255,133,0.10), transparent 60%)",
        }}
      />

      <AnimatePresence mode="wait">
        {stage === "loading" && <LoadingView key="loading" />}
        {stage === "intro" && (
          <IntroView key="intro" num={dayNum} streak={streak} best={best} onPlay={start} ready={!!data} />
        )}
        {stage === "playing" && data && (
          <PlayView
            key="playing"
            num={dayNum}
            rung={rung}
            lives={lives}
            grid={grid}
            startedAt={startedAt}
            question={data.questions[rung]?.description ?? ""}
            feedback={feedback}
          />
        )}
        {stage === "done" && result && (
          <DoneView key="done" num={dayNum} result={result} streak={streak} best={best} onShare={share} />
        )}
      </AnimatePresence>

      {stage === "playing" && (
        <CustomKeyboard
          visible
          onClose={() => {}}
          onSubmit={guess}
          onPickSuggestion={guess}
          suggestions={suggestions}
          usedIds={EMPTY_IDS}
        />
      )}

      {/* invisible timer driver (the ring is rendered inside PlayView) */}
      {stage === "playing" && startedAt && (
        <TimerDriver startedAt={startedAt} onExpire={onTimeout} />
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            style={{
              position: "fixed",
              bottom: 28,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 200,
              background: "var(--surface3)",
              border: "1px solid var(--border2)",
              color: "var(--text)",
              padding: "10px 18px",
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 600,
              whiteSpace: "nowrap",
              boxShadow: "0 8px 30px rgba(0,0,0,0.5)",
            }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// A headless timer that fires onExpire once (the visible ring lives in PlayView).
function TimerDriver({ startedAt, onExpire }: { startedAt: number; onExpire: () => void }) {
  useEffect(() => {
    const id = window.setInterval(() => {
      if (Date.now() - startedAt >= DAILY_TIMER_MS) {
        window.clearInterval(id);
        onExpire();
      }
    }, 120);
    return () => window.clearInterval(id);
  }, [startedAt, onExpire]);
  return null;
}

// ─── Shared brand bits ───────────────────────────────────────────────────────
function Wordmark({ size = 60 }: { size?: number }) {
  return (
    <h1 className="font-display font-black uppercase leading-none" style={{ fontSize: size, letterSpacing: "-0.02em" }}>
      <span className="pl-hero">Prem</span>
      <br />
      <span style={{ color: "#fff" }}>Killer</span>
    </h1>
  );
}

function Hearts({ lives }: { lives: number }) {
  return (
    <div style={{ display: "flex", gap: 4 }}>
      {Array.from({ length: DAILY_LIVES }).map((_, i) => (
        <span key={i} style={{ fontSize: 18, opacity: i < lives ? 1 : 0.25, filter: i < lives ? "none" : "grayscale(1)" }}>
          {i < lives ? "❤️" : "🤍"}
        </span>
      ))}
    </div>
  );
}

function Footer() {
  return (
    <div className="flex justify-center gap-5 font-body" style={{ fontSize: 12, color: "var(--text3)" }}>
      <a href="/howtoplay?from=daily" style={{ color: "var(--text3)" }}>
        How to play
      </a>
      <a href="https://ko-fi.com/borkylabs" target="_blank" rel="noopener noreferrer" style={{ color: "var(--text3)" }}>
        ☕ Support
      </a>
    </div>
  );
}

// ─── Views ───────────────────────────────────────────────────────────────────
function LoadingView() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 flex flex-col items-center justify-center"
    >
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
        style={{ fontSize: 44 }}
      >
        ⚽
      </motion.div>
      <p className="font-body mt-4" style={{ color: "var(--text3)", fontSize: 13, letterSpacing: "0.05em" }}>
        Loading today&apos;s challenge…
      </p>
    </motion.div>
  );
}

function IntroView({
  num,
  streak,
  best,
  onPlay,
  ready,
}: {
  num: number;
  streak: number;
  best: { streak: number; score: number };
  onPlay: () => void;
  ready: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="relative h-full flex flex-col items-center justify-center px-6 text-center"
    >
      <p className="font-body uppercase mb-4" style={{ fontSize: 12, letterSpacing: "0.28em", color: "var(--brand)" }}>
        Daily Challenge · #{num}
      </p>
      <Wordmark />
      <p className="font-body mt-4" style={{ fontSize: 14, color: "var(--text2)", maxWidth: 300 }}>
        The same 10 Premier League clues for everyone, every day. 3 lives. One shot.
      </p>

      <div className="flex gap-2 mt-6">
        {["10 clues", "3 lives", "⏱ 30s each"].map((t) => (
          <span
            key={t}
            className="font-body"
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--text2)",
              padding: "7px 13px",
              borderRadius: 999,
              background: "var(--surface2)",
              border: "1px solid var(--border)",
            }}
          >
            {t}
          </span>
        ))}
      </div>

      <button
        onClick={onPlay}
        disabled={!ready}
        className="btn-press w-full py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide mt-8"
        style={{
          maxWidth: 360,
          background: ready ? "linear-gradient(135deg,var(--brand),var(--brand-2))" : "var(--surface3)",
          color: ready ? "var(--brand-ink)" : "var(--text3)",
          boxShadow: ready ? "0 0 40px rgba(4,245,255,0.25)" : "none",
        }}
      >
        {ready ? "Play" : "Loading…"}
      </button>

      {streak > 0 && (
        <p className="font-body mt-5" style={{ fontSize: 13, color: "var(--text2)" }}>
          🔥 {streak}-day streak{best.streak > streak ? ` · best ${best.streak}` : ""}
        </p>
      )}

      <div className="absolute left-0 right-0" style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)" }}>
        <Footer />
      </div>
    </motion.div>
  );
}

function PlayView({
  num,
  rung,
  lives,
  grid,
  startedAt,
  question,
  feedback,
}: {
  num: number;
  rung: number;
  lives: number;
  grid: Cell[];
  startedAt: number | null;
  question: string;
  feedback: { correct: boolean; name: string; timedOut?: boolean } | null;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="relative h-full flex flex-col px-5"
      style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 16px)" }}
    >
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="font-body uppercase" style={{ fontSize: 10, letterSpacing: "0.22em", color: "var(--brand)" }}>
            Daily #{num}
          </p>
          <p className="font-display font-black uppercase" style={{ fontSize: 18, lineHeight: 1 }}>
            Clue {rung + 1}/{DAILY_RUNGS}
          </p>
        </div>
        <Hearts lives={lives} />
        <div style={{ width: 56, height: 56 }}>
          <TimerRing key={rung} startedAt={startedAt} duration={DAILY_TIMER_MS} haptics size={56} />
        </div>
      </div>

      {/* progress pips */}
      <div className="flex gap-1.5 mt-4" style={{ justifyContent: "center" }}>
        {grid.map((c, i) => (
          <span
            key={i}
            style={{
              width: 20,
              height: 7,
              borderRadius: 4,
              background:
                c === "hit"
                  ? "var(--brand)"
                  : c === "miss"
                    ? "#FF3B6B"
                    : i === rung
                      ? "var(--text3)"
                      : "var(--surface3)",
              boxShadow: i === rung && c === "none" ? "0 0 8px var(--text3)" : "none",
              transition: "background 0.2s",
            }}
          />
        ))}
      </div>

      {/* question */}
      <div className="flex-1 flex items-center justify-center" style={{ paddingBottom: 300 }}>
        <div className="text-center" style={{ maxWidth: 420 }}>
          <p
            className="font-body uppercase"
            style={{ fontSize: 11, letterSpacing: "0.18em", color: "var(--text3)", marginBottom: 14 }}
          >
            Name one
          </p>
          <p className="font-display font-black" style={{ fontSize: "clamp(24px, 6.5vw, 34px)", lineHeight: 1.12 }}>
            {question}
          </p>
        </div>
      </div>

      {/* feedback flash */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="absolute left-0 right-0 flex justify-center"
            style={{ top: "42%", pointerEvents: "none", zIndex: 150 }}
          >
            <div
              className="text-center px-6 py-4 rounded-2xl"
              style={{
                background: feedback.correct ? "rgba(0,255,133,0.12)" : "rgba(255,59,107,0.12)",
                border: `1px solid ${feedback.correct ? "rgba(0,255,133,0.4)" : "rgba(255,59,107,0.4)"}`,
                backdropFilter: "blur(6px)",
              }}
            >
              <p
                className="font-display font-black uppercase"
                style={{ fontSize: 22, color: feedback.correct ? "var(--brand-2)" : "#FF3B6B" }}
              >
                {feedback.correct ? "Survived" : feedback.timedOut ? "Time!" : "Out of options"}
              </p>
              <p className="font-body mt-1" style={{ fontSize: 14, color: "var(--text)" }}>
                {feedback.correct ? feedback.name : `e.g. ${feedback.name}`}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function DoneView({
  num,
  result,
  streak,
  best,
  onShare,
}: {
  num: number;
  result: DailyResult;
  streak: number;
  best: { streak: number; score: number };
  onShare: () => void;
}) {
  const [countdown, setCountdown] = useState("");
  useEffect(() => {
    const tick = () => {
      const ms = Math.max(0, msUntilNextDaily());
      const h = Math.floor(ms / 3_600_000);
      const m = Math.floor((ms % 3_600_000) / 60_000);
      const s = Math.floor((ms % 60_000) / 1000);
      setCountdown(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const headline = result.perfect
    ? "Perfect."
    : result.score >= 7
      ? "Strong."
      : result.score >= 4
        ? "Not bad."
        : "Brutal day.";

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="relative h-full flex flex-col items-center justify-center px-6 text-center"
      style={{ overflowY: "auto" }}
    >
      <p className="font-body uppercase mb-2" style={{ fontSize: 12, letterSpacing: "0.26em", color: "var(--brand)" }}>
        Daily #{num} · {dailyDateKey()}
      </p>
      <h1 className="font-display font-black uppercase" style={{ fontSize: 40, lineHeight: 1 }}>
        {headline}
      </h1>
      <p className="font-display font-black mt-3" style={{ fontSize: 64, lineHeight: 1 }}>
        <span className="pl-hero">{result.score}</span>
        <span style={{ color: "var(--text3)", fontSize: 30 }}>/{DAILY_RUNGS}</span>
      </p>
      <p className="font-body" style={{ fontSize: 13, color: "var(--text2)", marginTop: 2 }}>
        {result.perfect ? "flawless run 🏆" : `survived with ${result.livesLeft} ${result.livesLeft === 1 ? "life" : "lives"} to spare`}
      </p>

      {/* grid */}
      <div className="flex gap-1.5 mt-6" style={{ flexWrap: "wrap", justifyContent: "center", maxWidth: 260 }}>
        {result.grid.map((c, i) => (
          <span
            key={i}
            style={{
              width: 26,
              height: 26,
              borderRadius: 7,
              background: c === "hit" ? "var(--brand)" : c === "miss" ? "#FF3B6B" : "var(--surface3)",
            }}
          />
        ))}
      </div>

      {streak > 0 && (
        <p className="font-body mt-6" style={{ fontSize: 14, color: "var(--text)" }}>
          🔥 {streak}-day streak{best.streak > streak ? ` · best ${best.streak}` : ""}
        </p>
      )}
      {best.score > 0 && (
        <p className="font-body mt-1" style={{ fontSize: 12, color: "var(--text3)" }}>
          best score {best.score}/{DAILY_RUNGS}
        </p>
      )}

      <button
        onClick={onShare}
        className="btn-press w-full py-4 rounded-2xl font-display font-black uppercase text-lg tracking-wide mt-7"
        style={{
          maxWidth: 360,
          background: "linear-gradient(135deg,var(--brand),var(--brand-2))",
          color: "var(--brand-ink)",
          boxShadow: "0 0 36px rgba(4,245,255,0.22)",
        }}
      >
        Share result
      </button>

      <p className="font-body mt-6" style={{ fontSize: 13, color: "var(--text2)" }}>
        Next challenge in <span style={{ color: "var(--text)", fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{countdown}</span>
      </p>

      <div style={{ marginTop: 22 }}>
        <Footer />
      </div>
    </motion.div>
  );
}
