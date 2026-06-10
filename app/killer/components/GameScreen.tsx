"use client";
import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useKillerStore } from "@/lib/killerStore";
import { searchPlayers } from "@/lib/players";
import { validateAnswer, getSampleAnswers } from "@/lib/killerQuestions";
import PlayerCard from "./PlayerCard";
import TimerRing from "./TimerRing";
import ResultOverlay from "./ResultOverlay";
import { useLeaveIntercept, LeaveConfirmDialog, RejoinVoteOverlay } from "./LeaveConfirm";
import { EVENTS } from "@/lib/pusherClient";
import type { Channel } from "pusher-js";

interface Props {
  pusherChannel:      Channel | null;
  onBeginTurn:        (index: number, round: number) => void;
  onSubmitAnswer:     (playerId: string, answer: string) => void;
  onAttemptEightBall: (playerId: string, answer: string) => void;
  onLeave:            () => void;
  onVote:             (continueGame: boolean) => void;
  myVotedRef:         React.MutableRefObject<boolean>;
}

interface ResultState {
  show:           boolean;
  playerName:     string;
  correct:        boolean;
  answer?:        string;
  sampleAnswers?: string[];
  timedOut?:      boolean;
  remainingLives?: number;
  isEliminated?:  boolean;
}

export default function GameScreen({ pusherChannel, onSubmitAnswer, onLeave, onVote, myVotedRef }: Props) {
  const store          = useKillerStore();
  const [inputVal,     setInputVal]    = useState("");
  const [suggestions,  setSuggestions] = useState<{ id: string; name: string }[]>([]);
  const usedIds        = useRef<Set<string>>(new Set());
  const typingTimeout  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showLeave,    setShowLeave]   = useState(false);
  const [result, setResult] = useState<ResultState>({ show: false, playerName: "", correct: false });
  const [justLostLife,   setJustLostLife]   = useState<string | null>(null);
  const [justEliminated, setJustEliminated] = useState<string | null>(null);

  useLeaveIntercept(true, () => setShowLeave(true));

  const activePlayer  = store.getActivePlayer();
  const myPlayer      = store.getMyPlayer();
  const isMyTurn      = store.isMyTurn();
  const activePlayers = store.getActivePlayers();

  // Vote state
  const voteActive     = useKillerStore(s => s.voteActive);
  const votePlayerName = useKillerStore(s => s.votePlayerName);
  const votes          = useKillerStore(s => s.votes);
  const voteNeeded     = useKillerStore(s => s.voteNeeded);
  const votesFor       = Object.values(votes).filter(v => v === true).length;
  const hasVoted       = myVotedRef.current;

  // Non-host: receive result events
  useEffect(() => {
    if (!pusherChannel || store.isHost) return undefined;

    const onResult = (data: {
      playerId: string; playerName: string; correct: boolean; answer: string;
      remainingLives: number; isEliminated: boolean; sampleAnswers: string[]; timedOut?: boolean;
    }) => {
      if (!data.correct) setJustLostLife(data.playerId);
      if (data.isEliminated) setJustEliminated(data.playerId);
      setResult({
        show: true, playerName: data.playerName, correct: data.correct,
        answer: data.answer, sampleAnswers: data.sampleAnswers ?? [],
        timedOut: data.timedOut, remainingLives: data.remainingLives, isEliminated: data.isEliminated,
      });
      setTimeout(() => { setResult(r => ({ ...r, show: false })); setJustLostLife(null); setJustEliminated(null); }, 3500);
    };

    pusherChannel.bind(EVENTS.ANSWER_RESULT, onResult);
    return () => { pusherChannel.unbind(EVENTS.ANSWER_RESULT, onResult); };
  }, [pusherChannel, store.isHost]);

  // Typing broadcast
  const handleTyping = useCallback((val: string) => {
    setInputVal(val);
    setSuggestions(val.length >= 2 ? searchPlayers(val, usedIds.current).slice(0, 4) : []);
    if (!myPlayer?.id) return;
    const rc = store.roomCode;
    if (val.length > 0) {
      fetch("/api/pusher/trigger", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: `killer-${rc}`, event: EVENTS.TYPING_START, data: { playerId: myPlayer.id } }) });
    }
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      fetch("/api/pusher/trigger", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: `killer-${rc}`, event: EVENTS.TYPING_STOP, data: { playerId: myPlayer.id } }) });
    }, 1500);
  }, [myPlayer, store.roomCode]);

  // Submit answer
  const submit = useCallback((name: string) => {
    if (!isMyTurn || !store.turnActive || !myPlayer) return;
    setSuggestions([]);
    setInputVal("");
    usedIds.current.add(name.toLowerCase());

    if (store.isHost) {
      const correct  = validateAnswer(store.currentQuestion!, name);
      const player   = store.players.find(p => p.id === myPlayer.id)!;
      const newLives = correct ? player.lives : player.lives - 1;
      if (!correct) setJustLostLife(myPlayer.id);
      if (newLives <= 0) setJustEliminated(myPlayer.id);
      setResult({
        show: true, playerName: player.name, correct, answer: name,
        sampleAnswers: correct ? [] : getSampleAnswers(store.currentQuestion!, 5),
        remainingLives: Math.max(0, newLives), isEliminated: newLives <= 0,
      });
      setTimeout(() => { setResult(r => ({ ...r, show: false })); setJustLostLife(null); setJustEliminated(null); }, 3500);
      onSubmitAnswer(myPlayer.id, name);
    } else {
      fetch("/api/pusher/trigger", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: `killer-${store.roomCode}`, event: EVENTS.SUBMIT_ANSWER, data: { playerId: myPlayer.id, answer: name } }) });
    }
  }, [isMyTurn, store, myPlayer, onSubmitAnswer]);

  const turnOrderDisplay = store.turnOrder.map(id => store.players.find(p => p.id === id)).filter(Boolean);
  const activeIdx        = store.currentTurnIndex % Math.max(activePlayers.length, 1);

  return (
    <div className="flex flex-col" style={{ height: "100dvh" }}>

      {/* ── Sticky header ──────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 px-5"
        style={{ background: "#080A0F", borderBottom: "1px solid #1E2530", paddingTop: "env(safe-area-inset-top, 16px)" }}>
        <div className="flex items-center justify-between py-3">
          <div>
            <p className="font-body text-xs uppercase tracking-widest" style={{ color: "#4A5568" }}>Round {store.round}</p>
            <p className="font-display font-black text-xl uppercase text-white leading-tight">
              {activePlayer?.name ?? "—"}
              <span className="font-body font-normal text-sm ml-2" style={{ color: "#4A5568" }}>to answer</span>
            </p>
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
            <motion.div key={store.currentTurnIndex}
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
                      onChange={e => handleTyping(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && inputVal.trim() && submit(inputVal.trim())}
                      autoComplete="off" autoCorrect="off" spellCheck={false}
                    />
                    <AnimatePresence>
                      {suggestions.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
                          className="absolute bottom-full left-0 right-0 mb-1 rounded-xl overflow-hidden z-50"
                          style={{ background: "#1E2530", border: "1px solid #2A3340" }}>
                          {suggestions.map(s => (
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

        {/* Player list */}
        <div>
          <p className="font-body text-xs uppercase tracking-widest mb-3" style={{ color: "#4A5568" }}>Players</p>
          <div className="flex flex-col gap-2">
            {turnOrderDisplay.map((player, i) => {
              if (!player) return null;
              const isActive  = (i % Math.max(activePlayers.length, 1)) === activeIdx && !player.isEliminated;
              const globalIdx = store.players.findIndex(p => p.id === player.id);
              return (
                <PlayerCard key={player.id} player={player} isActive={isActive}
                  position={i + 1} avatarIndex={globalIdx >= 0 ? globalIdx : i}
                  justLostLife={justLostLife === player.id}
                  justEliminated={justEliminated === player.id} />
              );
            })}
          </div>
        </div>

        <div style={{ height: 120 }} />
      </div>

      {/* ── Leave confirm dialog ─────────────────────────────────────────────── */}
      <AnimatePresence>
        {showLeave && !voteActive && (
          <LeaveConfirmDialog
            onStay={() => setShowLeave(false)}
            onLeave={() => { setShowLeave(false); onLeave(); }}
          />
        )}
      </AnimatePresence>

      {/* ── Rejoin vote overlay ──────────────────────────────────────────────── */}
      {voteActive && (
        <RejoinVoteOverlay
          reconnectedName={votePlayerName}
          votesFor={votesFor}
          voteNeeded={voteNeeded}
          hasVoted={hasVoted}
          onVote={(continueGame) => { onVote(continueGame); }}
        />
      )}

      {/* ── Result overlay ───────────────────────────────────────────────────── */}
      <ResultOverlay
        show={result.show} playerName={result.playerName} correct={result.correct}
        answer={result.answer} sampleAnswers={result.sampleAnswers}
        timedOut={result.timedOut} remainingLives={result.remainingLives}
        isEliminated={result.isEliminated}
      />
    </div>
  );
}
