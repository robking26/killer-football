"use client";
import { useState, useMemo, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useKillerStore } from "@/lib/killerStore";
import { searchPlayers } from "@/lib/players";
import { sendAnswer, sendTyping, doLeaveGame, castVote, hasVoted, onResult, ResultDetail, requestEightBall } from "@/lib/gameLogic";
import PlayerTray from "./PlayerTray";
import TimerRing from "./TimerRing";
import ResultOverlay from "./ResultOverlay";
import EightBallCard from "./EightBallCard";
import { useLeaveIntercept, LeaveConfirmDialog, RejoinVoteOverlay } from "./LeaveConfirm";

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
  playerName: string;
  correct: boolean;
}

export default function GameScreen() {
  const store = useKillerStore();
  const [inputVal, setInputVal] = useState("");
  const [suggestions, setSuggestions] = useState<{ id: string; name: string }[]>([]);
  // Shared across devices — host broadcasts it in QUESTION_START / EIGHT_BALL_UPDATE.
  const excludeIds = useMemo(() => new Set(store.usedPlayerIds), [store.usedPlayerIds]);
  const [showLeave, setShowLeave] = useState(false);
  const [result, setResult] = useState<ResultState>({ show: false, playerName: "", correct: false });
  const [justLostLife, setJustLostLife] = useState<string | null>(null);

  useLeaveIntercept(true, () => setShowLeave(true));

  const activePlayer  = store.getActivePlayer();
  const myPlayer      = store.getMyPlayer();
  const isMyTurn      = store.isMyTurn();
  const nextPlayerId  = nextInOrder(store.turnOrder, store.players, store.activePlayerId);
  const nextPlayer    = store.players.find((p) => p.id === nextPlayerId) ?? null;

  // Vote state
  const voteActive     = useKillerStore((s) => s.voteActive);
  const votePlayerName = useKillerStore((s) => s.votePlayerName);
  const votes          = useKillerStore((s) => s.votes);
  const voteNeeded     = useKillerStore((s) => s.voteNeeded);
  const votesFor       = Object.values(votes).filter((v) => v === true).length;

  // Result overlay — fed by gameLogic emitter (host AND clients)
  useEffect(() => {
    const unsub = onResult((r: ResultDetail) => {
      if (!r.correct) setJustLostLife(r.playerId);
      setResult({ show: true, ...r });
      setTimeout(() => {
        setResult((prev) => ({ ...prev, show: false }));
        setJustLostLife(null);
      }, 3000);
    });
    return unsub;
  }, []);

  // Typing + autocomplete (filtered against shared used-player ids)
  const handleTyping = useCallback((val: string) => {
    setInputVal(val);
    setSuggestions(val.length >= 2 ? searchPlayers(val, excludeIds).slice(0, 4) : []);
    if (val.length > 0) sendTyping();
  }, [excludeIds]);

  // Submit
  const submit = useCallback((name: string) => {
    if (!isMyTurn || !store.turnActive) return;
    setSuggestions([]);
    setInputVal("");
    sendAnswer(name);
  }, [isMyTurn, store.turnActive]);

  // Ask the host for an 8-ball question once it's my turn and one's available.
  useEffect(() => {
    if (isMyTurn && store.turnActive && store.eightBallAvailable && !store.eightBallQuestion) {
      requestEightBall();
    }
  }, [isMyTurn, store.turnActive, store.eightBallAvailable, store.eightBallQuestion]);

  return (
    <div className="flex flex-col" style={{ height: "100dvh" }}>

      {/* ── Sticky header — focus on the player answering + who's next ───────── */}
      <div className="flex-shrink-0 px-5"
        style={{ background: "#080A0F", borderBottom: "1px solid #1E2530", paddingTop: "env(safe-area-inset-top, 16px)" }}>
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
            <TimerRing startedAt={store.timerStartedAt} duration={30000} size={64} />
          )}
        </div>
        {/* Difficulty strip */}
        <div className="flex items-center gap-2 pb-3">
          <div className="flex gap-1">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-1 rounded-full" style={{ width: 18,
                background: i < Math.min(Math.ceil(store.round / 2), 8)
                  ? store.round <= 4 ? "#00D4FF" : store.round <= 6 ? "#FFB800" : "#FF3B3B"
                  : "#1E2530" }} />
            ))}
          </div>
          <span className="font-body text-xs" style={{ color: "#4A5568" }}>
            {store.round <= 2 ? "Easy" : store.round <= 4 ? "Medium" : store.round <= 6 ? "Hard" : "Brutal"}
          </span>
        </div>
      </div>

      {/* ── Scrollable body ─────────────────────────────────────────────────── */}
      <div className="flex-1 scroll-area px-5 py-4 flex flex-col gap-4">

        {/* Question card */}
        <AnimatePresence mode="wait">
          {store.currentQuestion && store.turnActive && (
            <motion.div key={`${store.round}-${store.currentTurnIndex}`}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
              className="rounded-2xl overflow-hidden"
              style={{ background: "#161B23", border: "1px solid #1E2530" }}>

              <div className="px-5 pt-5 pb-4" style={{ borderBottom: "1px solid #1E2530" }}>
                <div className="flex items-center gap-2 mb-3">
                  <span className="font-body text-xs uppercase tracking-widest px-2 py-1 rounded-lg"
                    style={{ background: "rgba(0,212,255,0.1)", color: "#00D4FF" }}>
                    Round {store.round}
                  </span>
                  <span className="font-body text-xs" style={{ color: "#4A5568" }}>
                    ~{store.currentQuestion.answerCount} possible answers
                  </span>
                </div>
                <p className="font-body font-semibold text-base text-white leading-snug">
                  {store.currentQuestion.description}
                </p>
              </div>

              {/* My turn input */}
              {isMyTurn && !myPlayer?.isEliminated && (
                <div className="px-5 pb-5 pt-4 relative">
                  <p className="font-body text-xs mb-2" style={{ color: "#00D4FF" }}>⚽ Your turn — type a player name</p>
                  <div className="relative">
                    <input
                      className="w-full rounded-xl px-4 py-3.5 font-body text-white text-sm"
                      style={{ background: "#0F1318", border: "1px solid rgba(0,212,255,0.3)" }}
                      placeholder="Search player name…"
                      value={inputVal}
                      onChange={(e) => handleTyping(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && inputVal.trim() && submit(inputVal.trim())}
                      autoComplete="off" autoCorrect="off" spellCheck={false}
                    />
                    <AnimatePresence>
                      {suggestions.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
                          className="absolute bottom-full left-0 right-0 mb-1 rounded-xl overflow-hidden z-50"
                          style={{ background: "#1E2530", border: "1px solid #2A3340" }}>
                          {suggestions.map((s) => (
                            <button key={s.id}
                              className="w-full px-4 py-3.5 text-left font-body text-sm text-white border-b last:border-0"
                              style={{ borderColor: "#2A3340" }}
                              onPointerDown={() => submit(s.name)}>
                              {s.name}
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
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

        {/* 8-ball bonus card */}
        {store.eightBallAvailable && (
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

      {/* ── Compact player tray — pinned to the bottom, scrolls on its own ───── */}
      <PlayerTray
        players={store.players}
        turnOrder={store.turnOrder}
        activePlayerId={store.activePlayerId}
        nextPlayerId={nextPlayerId}
        myPlayerId={store.myPlayerId}
        justLostLife={justLostLife}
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

      {/* ── Result overlay ──────────────────────────────────────────────────── */}
      <ResultOverlay
        show={result.show} playerName={result.playerName} correct={result.correct}
        answer={result.answer} sampleAnswers={result.sampleAnswers}
        timedOut={result.timedOut} remainingLives={result.remainingLives}
        isEliminated={result.isEliminated}
      />
    </div>
  );
}
