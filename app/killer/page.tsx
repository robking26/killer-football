"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { useKillerStore } from "@/lib/killerStore";
import { isPusherConfigured, getPusherClient, EVENTS } from "@/lib/pusherClient";
import { generateQuestion, validateAnswer, getSampleAnswers } from "@/lib/killerQuestions";
import { loadPlayers } from "@/lib/players";
import type { Channel } from "pusher-js";

import LobbyScreen  from "./components/LobbyScreen";
import OrderReveal  from "./components/OrderReveal";
import GameScreen   from "./components/GameScreen";
import WinnerScreen from "./components/WinnerScreen";

// ── Broadcast helper — always reads roomCode fresh ────────────────────────────
async function pushEvent(event: string, data: unknown) {
  const { roomCode } = useKillerStore.getState();
  if (!roomCode) return;
  await fetch("/api/pusher/trigger", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ channel: `killer-${roomCode}`, event, data }),
  }).catch(e => console.error("[push]", event, e));
}

// ── Timer handle — module-level so never stale ────────────────────────────────
let timerHandle: ReturnType<typeof setTimeout> | null = null;

// ── Core game functions (module-level = no stale closures) ────────────────────

function doBeginTurn(turnIndex: number, round: number) {
  const { players, roomCode } = useKillerStore.getState();
  const active   = players.filter(p => !p.isEliminated);
  if (active.length < 2) { console.warn("[beginTurn] need 2+ active"); return; }

  const idx        = turnIndex % active.length;
  const activeId   = active[idx].id;
  const difficulty = Math.min(Math.ceil(round / 2), 8);
  const question   = generateQuestion(difficulty);

  console.log("[beginTurn]", { idx, round, difficulty, q: question.description, n: question.answerCount });

  const timerStartedAt = Date.now();
  useKillerStore.setState({ currentQuestion: question, currentTurnIndex: idx, turnActive: true, timerStartedAt, myAnswer: "" });

  pushEvent(EVENTS.QUESTION_START, {
    activePlayerId: activeId,
    question: { description: question.description, answerCount: question.answerCount, difficulty: question.difficulty },
    turnIndex: idx, round, timerStartedAt, timerDuration: 30000,
  });

  if (timerHandle) clearTimeout(timerHandle);
  timerHandle = setTimeout(() => doHandleResult(activeId, "", false, true, question), 30500);
}

function doHandleResult(
  playerId: string,
  answer: string,
  correct: boolean,
  timedOut = false,
  qOverride?: ReturnType<typeof generateQuestion>,
) {
  if (timerHandle) clearTimeout(timerHandle);
  const s = useKillerStore.getState();
  if (!s.turnActive) { console.warn("[result] turnActive=false, skip"); return; }

  const question   = qOverride ?? s.currentQuestion!;
  const sampleAns  = correct ? [] : getSampleAnswers(question, 5);
  const updPlayers = s.players.map(p => {
    if (p.id !== playerId) return p;
    const lives      = correct ? p.lives : p.lives - 1;
    const eliminated = lives <= 0;
    return { ...p, lives: Math.max(0, lives), isEliminated: eliminated, isSpectating: eliminated };
  });
  const player = updPlayers.find(p => p.id === playerId)!;

  console.log("[result]", { playerId, correct, timedOut, lives: player.lives, out: player.isEliminated });

  useKillerStore.setState({ turnActive: false, players: updPlayers });

  pushEvent(EVENTS.ANSWER_RESULT, {
    playerId, playerName: player.name, correct, answer,
    remainingLives: player.lives, isEliminated: player.isEliminated,
    sampleAnswers: sampleAns, timedOut, lifeChange: correct ? 0 : -1,
  });

  const remaining = updPlayers.filter(p => !p.isEliminated);
  if (remaining.length === 1) {
    useKillerStore.setState({ winner: remaining[0], phase: "game_over" });
    pushEvent(EVENTS.GAME_OVER, { winner: remaining[0] });
    return;
  }

  setTimeout(() => {
    const fresh      = useKillerStore.getState();
    const stillActive = updPlayers.filter(p => !p.isEliminated);
    const curIdx     = stillActive.findIndex(p => p.id === playerId);
    const nextIdx    = (curIdx + 1) % stillActive.length;
    const totalTurns = fresh.currentTurnIndex + 1;
    const newRound   = totalTurns > 0 && totalTurns % stillActive.length === 0
      ? fresh.round + 1 : fresh.round;
    if (newRound !== fresh.round) useKillerStore.setState({ round: newRound });
    doBeginTurn(nextIdx, newRound);
  }, 3500);
}

// ── React component ───────────────────────────────────────────────────────────
export default function KillerPage() {
  const [dbReady, setDbReady]             = useState(false);
  const [pusherChannel, setPusherChannel] = useState<Channel | null>(null);
  const myVotedRef = useRef(false); // track if THIS client has voted

  // Load DB on mount
  useEffect(() => {
    useKillerStore.getState().setPusherConfigured(isPusherConfigured());
    loadPlayers()
      .then(ps => { console.log("[DB]", ps.length, "players"); setDbReady(true); })
      .catch(e  => console.error("[DB] failed", e));
  }, []);

  // Subscribe Pusher when roomCode set
  const roomCode = useKillerStore(s => s.roomCode);
  useEffect(() => {
    if (!roomCode) return;
    const pusher = getPusherClient();
    if (!pusher) return;
    const ch = pusher.subscribe(`killer-${roomCode}`);
    setPusherChannel(ch);
    console.log("[Pusher] subscribed killer-" + roomCode);
    return () => { pusher.unsubscribe(`killer-${roomCode}`); setPusherChannel(null); };
  }, [roomCode]);

  // ── Start game ──────────────────────────────────────────────────────────
  const handleStartGame = useCallback(() => {
    const s      = useKillerStore.getState();
    const active = s.players.filter(p => !p.isEliminated);
    const order  = [...active].sort(() => Math.random() - 0.5).map(p => p.id);
    useKillerStore.setState({ turnOrder: order, round: 1, currentTurnIndex: 0, phase: "order_reveal" });
    pushEvent(EVENTS.ORDER_REVEAL, { order, players: s.players });
  }, []);

  // ── Order reveal done ───────────────────────────────────────────────────
  const handleOrderDone = useCallback(() => {
    const { isHost } = useKillerStore.getState();
    useKillerStore.setState({ phase: "playing" });
    console.log("[OrderDone] isHost:", isHost);
    if (isHost) setTimeout(() => doBeginTurn(0, 1), 600);
  }, []);

  // ── Host validates answer ───────────────────────────────────────────────
  const handleSubmitAnswer = useCallback((playerId: string, answer: string) => {
    const s = useKillerStore.getState();
    if (!s.isHost || !s.turnActive || !s.currentQuestion) return;
    const correct = validateAnswer(s.currentQuestion, answer);
    doHandleResult(playerId, answer, correct);
  }, []);

  // ── Vote: this client votes to continue or end ─────────────────────────
  const handleVote = useCallback((continueGame: boolean) => {
    const { myPlayerId, roomCode: rc } = useKillerStore.getState();
    if (myVotedRef.current || !rc) return;
    myVotedRef.current = true;
    fetch("/api/pusher/trigger", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: `killer-${rc}`, event: EVENTS.VOTE_CONTINUE, data: { playerId: myPlayerId, continueGame } }),
    });
  }, []);

  // ── Non-host event listeners ────────────────────────────────────────────
  useEffect(() => {
    if (!pusherChannel) return;
    if (useKillerStore.getState().isHost) return;

    pusherChannel.bind(EVENTS.QUESTION_START, (data: {
      question: { description: string; answerCount: number; difficulty: number };
      turnIndex: number; round: number; timerStartedAt: number;
    }) => {
      console.log("[client] QUESTION_START", data.question.description);
      useKillerStore.setState({
        currentQuestion: { description: data.question.description, answers: [], difficulty: data.question.difficulty, answerCount: data.question.answerCount },
        currentTurnIndex: data.turnIndex, round: data.round,
        turnActive: true, timerStartedAt: data.timerStartedAt, myAnswer: "",
      });
    });

    pusherChannel.bind(EVENTS.ANSWER_RESULT, (data: {
      playerId: string; playerName: string; correct: boolean; answer: string;
      remainingLives: number; isEliminated: boolean; lifeChange: number;
    }) => {
      useKillerStore.setState(prev => ({
        turnActive: false,
        players: prev.players.map(p =>
          p.id === data.playerId
            ? { ...p, lives: data.remainingLives, isEliminated: data.isEliminated, isSpectating: data.isEliminated }
            : p
        ),
        lastResult: { playerId: data.playerId, playerName: data.playerName, correct: data.correct, answer: data.answer, lifeChange: data.lifeChange },
      }));
    });

    pusherChannel.bind(EVENTS.GAME_STATE, (data: { players?: ReturnType<typeof useKillerStore.getState>["players"] }) => {
      if (data.players) useKillerStore.setState({ players: data.players });
    });

    pusherChannel.bind(EVENTS.ORDER_REVEAL, (data: { order: string[]; players: ReturnType<typeof useKillerStore.getState>["players"] }) => {
      useKillerStore.setState({ turnOrder: data.order, players: data.players, phase: "order_reveal" });
    });

    pusherChannel.bind(EVENTS.GAME_OVER, (data: { winner: ReturnType<typeof useKillerStore.getState>["winner"] }) => {
      useKillerStore.setState({ winner: data.winner, phase: "game_over" });
    });

    // Vote broadcast from host to all clients
    pusherChannel.bind(EVENTS.VOTE_RESULT, (data: { votes: Record<string, boolean>; needed: number; resolved: boolean; continueGame?: boolean }) => {
      useKillerStore.setState({ votes: data.votes, voteNeeded: data.needed });
      if (data.resolved) {
        if (data.continueGame) {
          // Resume — host will fire next beginTurn
          useKillerStore.setState({ voteActive: false, votes: {}, votePlayerName: "" });
          myVotedRef.current = false;
        } else {
          // Game ends — all go back to lobby
          useKillerStore.setState({ voteActive: false, phase: "lobby" });
        }
      }
    });

    // Player disconnected — show vote overlay on clients
    pusherChannel.bind(EVENTS.PLAYER_DISCONNECTED, (data: { playerName: string; needed: number }) => {
      myVotedRef.current = false;
      useKillerStore.setState({ voteActive: true, votePlayerName: data.playerName, votes: {}, voteNeeded: data.needed });
    });

    return () => { pusherChannel.unbind_all(); };
  }, [pusherChannel]);

  // ── Host event listeners ────────────────────────────────────────────────
  useEffect(() => {
    if (!pusherChannel) return;
    if (!useKillerStore.getState().isHost) return;

    pusherChannel.bind(EVENTS.SUBMIT_ANSWER, (data: { playerId: string; answer: string }) => {
      handleSubmitAnswer(data.playerId, data.answer);
    });

    pusherChannel.bind(EVENTS.TYPING_START, (data: { playerId: string }) => {
      useKillerStore.setState(prev => ({ players: prev.players.map(p => p.id === data.playerId ? { ...p, isTyping: true } : p) }));
    });

    pusherChannel.bind(EVENTS.TYPING_STOP, (data: { playerId: string }) => {
      useKillerStore.setState(prev => ({ players: prev.players.map(p => p.id === data.playerId ? { ...p, isTyping: false } : p) }));
    });

    pusherChannel.bind(EVENTS.PLAYER_JOIN, (data: { playerId: string; name: string }) => {
      const cur = useKillerStore.getState();
      if (cur.players.find(p => p.id === data.playerId)) return;
      const updated = [...cur.players, { id: data.playerId, name: data.name, lives: 3, isEliminated: false, isTyping: false, isHost: false, isSpectating: false }];
      useKillerStore.setState({ players: updated });
      pushEvent(EVENTS.GAME_STATE, { players: updated });
    });

    // Host tallies votes
    pusherChannel.bind(EVENTS.VOTE_CONTINUE, (data: { playerId: string; continueGame: boolean }) => {
      const s       = useKillerStore.getState();
      const newVotes = { ...s.votes, [data.playerId]: data.continueGame };
      const needed  = s.voteNeeded;
      const votedNo = Object.values(newVotes).some(v => v === false);
      const allYes  = Object.keys(newVotes).length >= needed && Object.values(newVotes).every(v => v === true);

      useKillerStore.setState({ votes: newVotes });

      if (votedNo) {
        // Someone said no — end game
        pushEvent(EVENTS.VOTE_RESULT, { votes: newVotes, needed, resolved: true, continueGame: false });
        useKillerStore.setState({ voteActive: false, phase: "lobby" });
      } else if (allYes) {
        // Unanimous yes — resume
        pushEvent(EVENTS.VOTE_RESULT, { votes: newVotes, needed, resolved: true, continueGame: true });
        useKillerStore.setState({ voteActive: false, votes: {}, votePlayerName: "" });
        myVotedRef.current = false;
        // Resume turn
        const fresh = useKillerStore.getState();
        doBeginTurn(fresh.currentTurnIndex, fresh.round);
      } else {
        // Still waiting
        pushEvent(EVENTS.VOTE_RESULT, { votes: newVotes, needed, resolved: false });
      }
    });

    return () => { pusherChannel.unbind_all(); };
  }, [pusherChannel, handleSubmitAnswer]);

  // ── Play again ──────────────────────────────────────────────────────────
  const handlePlayAgain = useCallback(() => {
    useKillerStore.setState(s => ({
      players: s.players.map(p => ({ ...p, lives: 3, isEliminated: false, isSpectating: false, isTyping: false })),
      winner: null, currentQuestion: null, turnActive: false,
      eightBallAvailable: false, eightBallQuestion: null, lastResult: null,
      voteActive: false, votes: {}, votePlayerName: "", phase: "lobby",
    }));
  }, []);

  // ── Leave handler — triggers vote for others ───────────────────────────
  const handleLeave = useCallback(() => {
    const { myPlayerId, players, roomCode: rc, isHost } = useKillerStore.getState();
    const activePlayers = players.filter(p => !p.isEliminated && p.id !== myPlayerId);
    const myName = players.find(p => p.id === myPlayerId)?.name ?? "A player";

    // Broadcast disconnect to trigger vote on other devices
    if (rc && !isHost && activePlayers.length > 0) {
      fetch("/api/pusher/trigger", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: `killer-${rc}`, event: EVENTS.PLAYER_DISCONNECTED,
          data: { playerName: myName, needed: activePlayers.length } }),
      });
    }
    window.location.href = "/killer";
  }, []);

  // ── DB loading ──────────────────────────────────────────────────────────
  if (!dbReady) {
    return (
      <div style={{ height: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 32px" }}>
        <p className="font-display font-black text-4xl uppercase gradient-text" style={{ marginBottom: 16 }}>PREM KILLER</p>
        <p className="font-body text-sm" style={{ color: "#4A5568" }}>Loading player database…</p>
      </div>
    );
  }

  return (
    <PhaseRouter
      onStartGame={handleStartGame}
      onOrderDone={handleOrderDone}
      onSubmitAnswer={handleSubmitAnswer}
      onPlayAgain={handlePlayAgain}
      onLeave={handleLeave}
      onVote={handleVote}
      pusherChannel={pusherChannel}
      myVotedRef={myVotedRef}
    />
  );
}

// ── Phase router (separate component to isolate re-renders) ───────────────────
function PhaseRouter({
  onStartGame, onOrderDone, onSubmitAnswer, onPlayAgain, onLeave, onVote, pusherChannel, myVotedRef,
}: {
  onStartGame:    () => void;
  onOrderDone:    () => void;
  onSubmitAnswer: (id: string, answer: string) => void;
  onPlayAgain:    () => void;
  onLeave:        () => void;
  onVote:         (continueGame: boolean) => void;
  pusherChannel:  Channel | null;
  myVotedRef:     React.MutableRefObject<boolean>;
}) {
  const phase       = useKillerStore(s => s.phase);
  const winner      = useKillerStore(s => s.winner);
  const players     = useKillerStore(s => s.players);

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column" }}>
      {(phase === "home" || phase === "lobby") && <LobbyScreen onGameStart={onStartGame} />}
      {phase === "order_reveal" && <OrderReveal onDone={onOrderDone} />}
      {phase === "playing" && (
        <GameScreen
          pusherChannel={pusherChannel}
          onBeginTurn={() => {}}
          onSubmitAnswer={onSubmitAnswer}
          onAttemptEightBall={() => {}}
          onLeave={onLeave}
          onVote={onVote}
          myVotedRef={myVotedRef}
        />
      )}
      {phase === "game_over" && winner && (
        <WinnerScreen winner={winner} players={players} onPlayAgain={onPlayAgain} />
      )}
    </div>
  );
}
