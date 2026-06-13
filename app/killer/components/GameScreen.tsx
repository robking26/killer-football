"use client";
import { useState, useMemo, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useKillerStore } from "@/lib/killerStore";
import { searchPlayers } from "@/lib/players";
import { sendAnswer, sendTyping, doLeaveGame, castVote, hasVoted, onResult, ResultDetail, requestEightBall, chooseKiller, onKillerDecision, KillerDecision } from "@/lib/gameLogic";
import { hapticSuccess, hapticWrong, hapticEliminated, hapticKillerWin, hapticKillerIntro } from "@/lib/haptics";
import { useWakeLock } from "@/lib/useWakeLock";
import PlayerTray from "./PlayerTray";
import TimerRing from "./TimerRing";
import ResultOverlay from "./ResultOverlay";
import EightBallCard from "./EightBallCard";
import KillerIntro from "./KillerIntro";
import KillerChoice from "./KillerChoice";
import CustomKeyboard from "./CustomKeyboard";
import { useLeaveIntercept, LeaveConfirmDialog, RejoinVoteOverlay } from "./LeaveConfirm";

// 8-ball is disabled for now — never requested, never displayed (player or spectator).
const EIGHT_BALL_ENABLED = false;

// Next non-eliminated player after `activeId` in the round-robin (turn order).
function nextInOrder(turnOrder: string[], players: { id: string; isEliminated: boolean }[], activeId: string): string {
  const n = turnOrder.length;
  const idx = turnOrder.indexOf(activeId);
  if (idx < 0 || n === 0) return "";
  const elim = new Set(players.filter((p) => p.isEliminated).map((p) => p.id));
  for (let k = 1; k <= n; k++) {
    const id = turnOrder[(idx + k) % n];
    if (id !== activeId && !elim.has(id)) return id;
  }
  return "";
}

interface ResultState extends Partial<ResultDetail> {
  show: boolean;
  phase: "result" | "next";
  playerName: string;
  correct: boolean;
  nextName?: string;
}

export default function GameScreen() {
  const store = useKillerStore();
  // Shared across devices — host broadcasts it in QUESTION_START / EIGHT_BALL_UPDATE.
  const excludeIds = useMemo(() => new Set(store.usedPlayerIds), [store.usedPlayerIds]);
  const [kbOpen, setKbOpen] = useState(true);
  const suggestions = useMemo(
    () => (store.inputValue.trim().length >= 2 ? searchPlayers(store.inputValue, excludeIds) : []),
    [store.inputValue, excludeIds],
  );
  const [showLeave, setShowLeave] = useState(false);
  const [result, setResult] = useState<ResultState>({ show: false, phase: "result", playerName: "", correct: false });
  const [justLostLife, setJustLostLife] = useState<string | null>(null);
  const [urgent, setUrgent] = useState(false);
  const [showKillerIntro, setShowKillerIntro] = useState(false);
  const [killerDecision, setKillerDecision] = useState<KillerDecision | null>(null);

  useLeaveIntercept(true, () => setShowLeave(true));
  useWakeLock(true); // keep the screen awake while the game is on (incl. spectating)

  // The active player's Killer choice, confirmed to everyone with a brief beat.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const unsub = onKillerDecision((d) => {
      if (d.took) hapticKillerIntro();
      setKillerDecision(d);
      clearTimeout(t);
      t = setTimeout(() => setKillerDecision(null), 1700);
    });
    return () => { unsub(); clearTimeout(t); };
  }, []);

  // The dramatic Killer-Question reveal — fires once, on every device.
  useEffect(() => {
    if (!store.killerJustArmed) return;
    setShowKillerIntro(true);
    hapticKillerIntro();
    const t = setTimeout(() => {
      setShowKillerIntro(false);
      useKillerStore.setState({ killerJustArmed: false });
    }, 4000);
    return () => clearTimeout(t);
  }, [store.killerJustArmed]);

  const activePlayer  = store.getActivePlayer();
  const myPlayer      = store.getMyPlayer();
  // Local pass-and-play: the device always represents the active player.
  const isMyTurn      = store.localMode ? store.turnActive : store.isMyTurn();
  // Killer-Question offer: the active player chooses; everyone else watches.
  const offering      = store.turnPhase === "offer";
  const iAmActive     = store.localMode ? true : store.isMyTurn();
  const showKillerChoice = offering && iAmActive && !!activePlayer && !activePlayer.isEliminated;
  const nextPlayerId  = nextInOrder(store.turnOrder, store.players, store.activePlayerId);
  const nextPlayer    = store.players.find((p) => p.id === nextPlayerId) ?? null;
  const myTurnActive  = store.localMode
    ? (store.turnActive && !!activePlayer && !activePlayer.isEliminated)
    : (isMyTurn && store.turnActive && !!myPlayer && !myPlayer.isEliminated);

  // Reset urgency at the start of each turn.
  useEffect(() => { setUrgent(false); }, [store.timerStartedAt]);

  // Vote state
  const voteActive     = useKillerStore((s) => s.voteActive);
  const votePlayerName = useKillerStore((s) => s.votePlayerName);
  const votes          = useKillerStore((s) => s.votes);
  const voteNeeded     = useKillerStore((s) => s.voteNeeded);
  const votesFor       = Object.values(votes).filter((v) => v === true).length;

  // Result overlay — fed by gameLogic emitter (host AND clients). Two beats:
  // (A) the result for the player who just answered, then (B) tee up the next.
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const unsub = onResult((r: ResultDetail) => {
      if (!r.correct) setJustLostLife(r.playerId);
      // Haptic punctuation for the outcome (felt on every device watching).
      if (r.isKiller && r.correct) hapticKillerWin();
      else if (r.isEliminated) hapticEliminated();
      else if (r.correct) hapticSuccess();
      else hapticWrong();
      const s = useKillerStore.getState();
      const nextId = nextInOrder(s.turnOrder, s.players, s.activePlayerId);
      const nextName = s.players.find((p) => p.id === nextId)?.name ?? "";
      setResult({ show: true, phase: "result", nextName, ...r });
      timers.forEach(clearTimeout);
      timers.length = 0;
      // Killer results linger longer — they're the emotional peak of the game.
      const toNext = r.isKiller ? 4400 : 3300;
      const toHide = r.isKiller ? 6600 : 5500;
      if (nextName) timers.push(setTimeout(() => setResult((prev) => ({ ...prev, phase: "next" })), toNext));
      timers.push(setTimeout(() => {
        setResult((prev) => ({ ...prev, show: false }));
        setJustLostLife(null);
      }, toHide));
    });
    return () => { unsub(); timers.forEach(clearTimeout); };
  }, []);

  // Drain the colour from the game UI on a dramatic elimination reveal.
  const draining = result.show && !!result.isEliminated && result.phase === "result";

  // Submit an answer (free text or a tapped suggestion).
  const submit = useCallback((name: string) => {
    if (!isMyTurn || !store.turnActive || !name.trim()) return;
    store.setInput("");
    sendAnswer(name.trim());
  }, [isMyTurn, store.turnActive]);

  // Re-open the keyboard at the start of each of my turns; broadcast typing.
  useEffect(() => { if (myTurnActive) setKbOpen(true); }, [myTurnActive, store.timerStartedAt]);
  useEffect(() => { if (myTurnActive && store.inputValue) sendTyping(); }, [store.inputValue, myTurnActive]);

  // Ask the host for an 8-ball question once it's my turn and one's available.
  useEffect(() => {
    if (EIGHT_BALL_ENABLED && isMyTurn && store.turnActive && store.eightBallAvailable && !store.eightBallQuestion) {
      requestEightBall();
    }
  }, [isMyTurn, store.turnActive, store.eightBallAvailable, store.eightBallQuestion]);

  return (
    <div className="flex flex-col" style={{ height: "100dvh" }}>

      {/* Game content — colour drains out on a dramatic elimination ─────────── */}
      <div className="flex flex-col flex-1 min-h-0"
        style={{ filter: draining ? "grayscale(1) brightness(0.5)" : "none", transition: "filter 0.7s ease" }}>

      {/* ── Sticky header — focus on the player answering + who's next ───────── */}
      <div className="flex-shrink-0 px-5"
        style={{ background: "var(--app-bg)", borderBottom: "1px solid var(--line)", paddingTop: "env(safe-area-inset-top, 16px)" }}>
        <div className="flex items-center justify-between py-3 gap-3">
          <div className="min-w-0">
            <p className="font-body text-xs uppercase tracking-widest" style={{ color: "#4A5568" }}>Round {store.round}</p>
            <p className="font-display font-black text-xl uppercase text-white leading-tight truncate">
              {activePlayer?.name ?? "—"}
              <span className="font-body font-normal text-sm ml-2" style={{ color: "#4A5568" }}>to answer</span>
            </p>
            {nextPlayer && (
              <p className="font-body text-xs mt-0.5 truncate" style={{ color: "#4A5568" }}>
                Up next: <span style={{ color: "#8A93A2" }}>{nextPlayer.name}</span>
              </p>
            )}
          </div>
          {store.turnActive && store.timerStartedAt && (
            <TimerRing startedAt={store.timerStartedAt} duration={30000} size={64} onUrgentChange={setUrgent} haptics={isMyTurn} />
          )}
        </div>
        {/* Difficulty strip — reflects the actual question hardness */}
        {(() => { const qd = store.currentQuestion?.difficulty ?? 1; return (
        <div className="flex items-center gap-2 pb-3">
          <div className="flex gap-1">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-1 rounded-full" style={{ width: 18,
                background: i < qd
                  ? qd <= 3 ? "var(--accent)" : qd <= 5 ? "#FFB800" : "#FF3B3B"
                  : "var(--line)" }} />
            ))}
          </div>
          <span className="font-body text-xs" style={{ color: "#4A5568" }}>
            {qd <= 2 ? "Easy" : qd <= 4 ? "Medium" : qd <= 6 ? "Hard" : "Brutal"}
          </span>
        </div>
        ); })()}
      </div>

      {/* ── Scrollable body ─────────────────────────────────────────────────── */}
      <div className="flex-1 scroll-area px-5 py-4 flex flex-col gap-4">

        {/* Killer-Question offer — the active player's gamble */}
        {showKillerChoice && (
          <KillerChoice onTake={() => chooseKiller(true)} onSafe={() => chooseKiller(false)} />
        )}
        {offering && !showKillerChoice && (
          <div className="rounded-2xl px-5 py-6 text-center"
            style={{ background: "linear-gradient(160deg, #2A0610, #160410)", border: "1px solid rgba(255,59,90,0.4)" }}>
            <motion.div animate={{ scale: [1, 1.16, 1], rotate: [0, -7, 7, 0] }} transition={{ duration: 1.6, repeat: Infinity }} style={{ fontSize: 38, lineHeight: 1 }}>☠️</motion.div>
            <p className="font-display font-black uppercase text-lg mt-2" style={{ color: "#fff" }}>{activePlayer?.name}</p>
            <p className="font-body text-xs mt-1" style={{ color: "#FFB3BF" }}>is deciding whether to take the Killer Question</p>
            <div className="flex justify-center gap-1.5 mt-3">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.18 }}
                  style={{ width: 6, height: 6, borderRadius: 3, background: "#FF5A74", display: "inline-block" }} />
              ))}
            </div>
          </div>
        )}

        {/* Question card */}
        <AnimatePresence mode="wait">
          {store.currentQuestion && store.turnActive && (
            <motion.div key={`${store.round}-${store.currentTurnIndex}`}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
              className="rounded-2xl overflow-hidden"
              style={store.killerTurn
                ? { background: "linear-gradient(160deg, #260712, var(--card))", border: "1px solid rgba(255,59,90,0.5)", boxShadow: "0 12px 36px rgba(255,40,70,0.15)" }
                : { background: "var(--card)", border: "1px solid var(--line)" }}>

              <div className="px-5 pt-5 pb-4" style={{ borderBottom: store.killerTurn ? "1px solid rgba(255,59,90,0.3)" : "1px solid var(--line)" }}>
                <div className="flex items-center gap-2 mb-3">
                  {store.killerTurn ? (
                    <span className="font-display font-black text-xs uppercase tracking-widest px-2 py-1 rounded-lg flex items-center gap-1"
                      style={{ background: "rgba(255,59,90,0.15)", color: "#FF5A74" }}>
                      ☠️ Killer Question
                    </span>
                  ) : (
                    <>
                      <span className="font-body text-xs uppercase tracking-widest px-2 py-1 rounded-lg"
                        style={{ background: "rgba(var(--accent-rgb),0.1)", color: "var(--accent)" }}>
                        Round {store.round}
                      </span>
                      <span className="font-body text-xs" style={{ color: "#4A5568" }}>
                        ~{store.currentQuestion.answerCount} possible answers
                      </span>
                    </>
                  )}
                </div>
                <p className="font-body font-semibold text-base text-white leading-snug">
                  {store.currentQuestion.description}
                </p>
              </div>

              {/* My turn — display field (the custom keyboard at the bottom drives it) */}
              {myTurnActive && (
                <div className="px-5 pb-5 pt-4">
                  <p className="font-body text-xs mb-2" style={{ color: urgent ? "#FF3B3B" : "var(--accent)" }}>
                    {urgent
                      ? "⏳ Hurry — type a player name"
                      : store.localMode
                      ? `⚽ ${activePlayer?.name ?? ""} — pass the phone & answer`
                      : "⚽ Your turn — type a player name"}
                  </p>
                  <div className="w-full rounded-xl px-4 py-3.5 flex items-center"
                    onClick={() => setKbOpen(true)}
                    style={{
                      background: "var(--card-2)", minHeight: 50, cursor: "pointer",
                      border: `1px solid ${urgent ? "rgba(255,59,59,0.6)" : "rgba(var(--accent-rgb),0.3)"}`,
                      transition: "border-color 0.3s ease",
                    }}>
                    {store.inputValue
                      ? <span className="font-body text-white text-base">{store.inputValue}</span>
                      : kbOpen
                      ? null
                      : <span className="font-body text-base" style={{ color: "#4A5568" }}>Search player name…</span>}
                    {kbOpen && <span className="answer-caret ml-0.5" />}
                  </div>
                </div>
              )}

              {/* Waiting for other player */}
              {!isMyTurn && store.turnActive && (
                <div className="px-5 pb-4 pt-3 flex items-center gap-2">
                  <div className="flex gap-1">
                    <div className="typing-dot" style={{ background: "#4A5568" }} />
                    <div className="typing-dot" style={{ background: "#4A5568" }} />
                    <div className="typing-dot" style={{ background: "#4A5568" }} />
                  </div>
                  <span className="font-body text-xs" style={{ color: "#4A5568" }}>
                    Waiting for {activePlayer?.name}…
                  </span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* 8-ball bonus card (disabled) */}
        {EIGHT_BALL_ENABLED && store.eightBallAvailable && (
          <EightBallCard
            question={store.eightBallQuestion}
            available={store.eightBallAvailable}
            isMyTurn={isMyTurn && !!myPlayer && !myPlayer.isEliminated && store.turnActive}
            usedPlayerIds={excludeIds}
            outcome={store.eightBallResult}
            onAttempt={(name) => requestEightBall(name)}
          />
        )}

      </div>

      {/* Player tray (hidden on your own turn — the keyboard takes the bottom) */}
      {!myTurnActive && (
        <PlayerTray
          players={store.players}
          turnOrder={store.turnOrder}
          activePlayerId={store.activePlayerId}
          nextPlayerId={nextPlayerId}
          myPlayerId={store.localMode ? "" : store.myPlayerId}
          justLostLife={justLostLife}
        />
      )}

      </div>{/* end drainable game content */}

      {/* ── Custom keyboard — slides up on your turn (fixed, outside the drain) ─ */}
      <CustomKeyboard
        visible={myTurnActive && kbOpen}
        onClose={() => setKbOpen(false)}
        onSubmit={(v) => submit(v)}
        suggestions={suggestions}
        usedIds={excludeIds}
        onPickSuggestion={(name) => submit(name)}
      />

      {/* ── Leave confirm ───────────────────────────────────────────────────── */}
      <AnimatePresence>
        {showLeave && !voteActive && (
          <LeaveConfirmDialog
            onStay={() => setShowLeave(false)}
            onLeave={() => { setShowLeave(false); doLeaveGame(); }}
          />
        )}
      </AnimatePresence>

      {/* ── Rejoin vote overlay ──────────────────────────────────────────────── */}
      {voteActive && (
        <RejoinVoteOverlay
          reconnectedName={votePlayerName}
          votesFor={votesFor}
          voteNeeded={voteNeeded}
          hasVoted={hasVoted()}
          onVote={castVote}
        />
      )}

      {/* ── Killer Question intro ───────────────────────────────────────────── */}
      <AnimatePresence>{showKillerIntro && <KillerIntro />}</AnimatePresence>

      {/* ── Killer decision confirmation (took it / played safe) ─────────────── */}
      <AnimatePresence>
        {killerDecision && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[55] flex flex-col items-center justify-center px-8 text-center"
            style={{ background: killerDecision.took ? "rgba(20,2,8,0.93)" : "rgba(8,10,15,0.9)", backdropFilter: "blur(8px)" }}
          >
            <motion.div
              initial={{ scale: 0.3, rotate: killerDecision.took ? -25 : 0, opacity: 0 }}
              animate={{ scale: [0.3, 1.3, 1], rotate: [killerDecision.took ? -25 : 0, killerDecision.took ? 12 : 0, 0], opacity: 1 }}
              transition={{ duration: 0.6 }}
              style={{ fontSize: 88, lineHeight: 1, filter: killerDecision.took ? "drop-shadow(0 0 30px rgba(255,40,70,0.6))" : "none" }}
            >
              {killerDecision.took ? "☠️" : "😅"}
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}
              className="font-display font-black uppercase leading-none mt-3"
              style={{ fontSize: 36, color: killerDecision.took ? "#FF5A74" : "#fff", letterSpacing: "-0.02em", textShadow: killerDecision.took ? "0 0 26px rgba(255,40,70,0.5)" : "none" }}
            >
              {killerDecision.took ? "Takes the Killer!" : "Plays it safe"}
            </motion.h1>
            <p className="font-body text-sm mt-2" style={{ color: "#8A93A2" }}>
              {killerDecision.playerName} {killerDecision.took ? "is rolling the dice…" : "passed on the gamble"}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Result overlay ──────────────────────────────────────────────────── */}
      <ResultOverlay
        show={result.show} phase={result.phase} playerName={result.playerName} correct={result.correct}
        answer={result.answer} question={result.question} sampleAnswers={result.sampleAnswers}
        timedOut={result.timedOut} remainingLives={result.remainingLives}
        isEliminated={result.isEliminated} nextName={result.nextName} isKiller={result.isKiller}
      />
    </div>
  );
}
