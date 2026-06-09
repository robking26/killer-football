"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { useKillerStore } from "@/lib/killerStore";
import { getPusherClient, isPusherConfigured, EVENTS } from "@/lib/pusherClient";
import { generateQuestion, validateAnswer, getSampleAnswers } from "@/lib/killerQuestions";
import { loadPlayers } from "@/lib/players";
import type { Channel } from "pusher-js";

import LobbyScreen from "./components/LobbyScreen";
import OrderReveal from "./components/OrderReveal";
import GameScreen from "./components/GameScreen";
import WinnerScreen from "./components/WinnerScreen";

// ── Broadcast helper — always reads roomCode fresh ────────────────────────────
async function broadcast(event: string, data: unknown) {
  const { roomCode } = useKillerStore.getState();
  if (!roomCode) return;
  try {
    await fetch("/api/pusher/trigger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: `killer-${roomCode}`, event, data }),
    });
  } catch (e) {
    console.error("broadcast failed", e);
  }
}

// ── Begin a turn — reads ALL state fresh ─────────────────────────────────────
let timerHandle: ReturnType<typeof setTimeout> | null = null;

function beginTurn(turnIndex: number, round: number) {
  const { players } = useKillerStore.getState();
  const activePlayers = players.filter((p) => !p.isEliminated);
  if (activePlayers.length <= 1) {
    console.warn("beginTurn: not enough active players", activePlayers.length);
    return;
  }

  const wrappedIndex = turnIndex % activePlayers.length;
  const activePlayerId = activePlayers[wrappedIndex].id;

  const difficulty = Math.min(Math.ceil(round / 2), 8);
  const question = generateQuestion(difficulty);

  console.log("[beginTurn]", { turnIndex, round, wrappedIndex, activePlayerId, difficulty, q: question.description, answerCount: question.answerCount });

  const timerStartedAt = Date.now();

  useKillerStore.setState({
    currentQuestion: question,
    currentTurnIndex: wrappedIndex,
    turnActive: true,
    timerStartedAt,
    myAnswer: "",
  });

  broadcast(EVENTS.QUESTION_START, {
    activePlayerId,
    question: {
      description: question.description,
      answerCount: question.answerCount,
      difficulty: question.difficulty,
    },
    turnIndex: wrappedIndex,
    round,
    timerStartedAt,
    timerDuration: 30000,
  });

  if (timerHandle) clearTimeout(timerHandle);
  timerHandle = setTimeout(() => {
    handleAnswerResult(activePlayerId, "", false, true, question);
  }, 30500);
}

// ── Process an answer — reads ALL state fresh ─────────────────────────────────
function handleAnswerResult(
  playerId: string,
  answer: string,
  correct: boolean,
  timedOut = false,
  questionOverride?: ReturnType<typeof generateQuestion>
) {
  if (timerHandle) clearTimeout(timerHandle);

  const state = useKillerStore.getState();
  if (!state.turnActive) {
    console.warn("handleAnswerResult called but turnActive=false, ignoring");
    return;
  }

  useKillerStore.setState({ turnActive: false });

  const question = questionOverride ?? state.currentQuestion!;
  const sampleAnswers = correct ? [] : getSampleAnswers(question, 5);

  const updatedPlayers = state.players.map((p) => {
    if (p.id !== playerId) return p;
    const newLives = correct ? p.lives : p.lives - 1;
    const isEliminated = newLives <= 0;
    return { ...p, lives: Math.max(0, newLives), isEliminated, isSpectating: isEliminated };
  });

  useKillerStore.setState({ players: updatedPlayers });

  const player = updatedPlayers.find((p) => p.id === playerId)!;

  console.log("[handleAnswerResult]", { playerId, correct, timedOut, remainingLives: player.lives, isEliminated: player.isEliminated });

  broadcast(EVENTS.ANSWER_RESULT, {
    playerId,
    playerName: player.name,
    correct,
    answer,
    remainingLives: player.lives,
    isEliminated: player.isEliminated,
    sampleAnswers,
    timedOut,
    lifeChange: correct ? 0 : -1,
  });

  if (player.isEliminated) {
    broadcast(EVENTS.PLAYER_ELIMINATED, { playerId, playerName: player.name });
  }

  const remaining = updatedPlayers.filter((p) => !p.isEliminated);
  if (remaining.length === 1) {
    useKillerStore.setState({ winner: remaining[0], phase: "game_over" });
    broadcast(EVENTS.GAME_OVER, { winner: remaining[0] });
    return;
  }

  setTimeout(() => {
    const fresh = useKillerStore.getState();
    const activePlayers = updatedPlayers.filter((p) => !p.isEliminated);
    const currentActualIdx = activePlayers.findIndex((p) => p.id === playerId);
    const nextIdx = (currentActualIdx + 1) % activePlayers.length;
    const totalTurns = fresh.currentTurnIndex + 1;
    const newRound = totalTurns > 0 && totalTurns % activePlayers.length === 0
      ? fresh.round + 1
      : fresh.round;
    if (newRound !== fresh.round) useKillerStore.setState({ round: newRound });
    beginTurn(nextIdx, newRound);
  }, 3500);
}

// ── React component ───────────────────────────────────────────────────────────
export default function KillerPage() {
  const store = useKillerStore();
  const [pusherChannel, setPusherChannel] = useState<Channel | null>(null);
  const [dbReady, setDbReady] = useState(false);

  // Load DB on mount
  useEffect(() => {
    useKillerStore.setState({ pusherConfigured: isPusherConfigured() });
    loadPlayers()
      .then((players) => {
        console.log("[DB] loaded", players.length, "players");
        setDbReady(true);
      })
      .catch((e) => console.error("DB load failed", e));
  }, []);

  // Subscribe to Pusher when room code set
  useEffect(() => {
    const { roomCode } = useKillerStore.getState();
    if (!roomCode) return;
    const pusher = getPusherClient();
    if (!pusher) return;
    const ch = pusher.subscribe(`killer-${roomCode}`);
    setPusherChannel(ch);
    return () => {
      pusher.unsubscribe(`killer-${roomCode}`);
      setPusherChannel(null);
    };
  }, [store.roomCode]);

  // Non-host: receive events from host
  useEffect(() => {
    if (!pusherChannel || store.isHost) return;

    pusherChannel.bind(EVENTS.QUESTION_START, (data: {
      activePlayerId: string;
      question: { description: string; answerCount: number; difficulty: number };
      turnIndex: number;
      round: number;
      timerStartedAt: number;
    }) => {
      console.log("[client] QUESTION_START", data);
      useKillerStore.setState({
        currentQuestion: {
          description: data.question.description,
          answers: [],
          difficulty: data.question.difficulty,
          answerCount: data.question.answerCount,
        },
        currentTurnIndex: data.turnIndex,
        round: data.round,
        turnActive: true,
        timerStartedAt: data.timerStartedAt,
        myAnswer: "",
      });
    });

    pusherChannel.bind(EVENTS.ANSWER_RESULT, (data: {
      playerId: string;
      playerName: string;
      correct: boolean;
      answer: string;
      remainingLives: number;
      isEliminated: boolean;
      lifeChange: number;
      sampleAnswers: string[];
    }) => {
      useKillerStore.setState({ turnActive: false });
      useKillerStore.setState((s) => ({
        players: s.players.map((p) =>
          p.id === data.playerId
            ? { ...p, lives: data.remainingLives, isEliminated: data.isEliminated, isSpectating: data.isEliminated }
            : p
        ),
        lastResult: {
          playerId: data.playerId,
          playerName: data.playerName,
          correct: data.correct,
          answer: data.answer,
          lifeChange: data.lifeChange,
        },
      }));
    });

    pusherChannel.bind(EVENTS.GAME_STATE, (data: { players?: typeof store.players }) => {
      if (data.players) useKillerStore.setState({ players: data.players });
    });

    pusherChannel.bind(EVENTS.GAME_OVER, (data: { winner: typeof store.winner }) => {
      useKillerStore.setState({ winner: data.winner, phase: "game_over" });
    });

    pusherChannel.bind(EVENTS.ORDER_REVEAL, (data: { order: string[]; players: typeof store.players }) => {
      useKillerStore.setState({ turnOrder: data.order, players: data.players, phase: "order_reveal" });
    });

    return () => { pusherChannel.unbind_all(); };
  }, [pusherChannel, store.isHost]);

  // Host: receive client events
  useEffect(() => {
    if (!pusherChannel || !store.isHost) return;

    pusherChannel.bind(EVENTS.SUBMIT_ANSWER, (data: { playerId: string; answer: string }) => {
      const state = useKillerStore.getState();
      if (!state.turnActive || !state.currentQuestion) return;
      const correct = validateAnswer(state.currentQuestion, data.answer);
      handleAnswerResult(data.playerId, data.answer, correct);
    });

    pusherChannel.bind(EVENTS.TYPING_START, (data: { playerId: string }) => {
      useKillerStore.setState((s) => ({
        players: s.players.map((p) => p.id === data.playerId ? { ...p, isTyping: true } : p),
      }));
    });

    pusherChannel.bind(EVENTS.TYPING_STOP, (data: { playerId: string }) => {
      useKillerStore.setState((s) => ({
        players: s.players.map((p) => p.id === data.playerId ? { ...p, isTyping: false } : p),
      }));
    });

    pusherChannel.bind(EVENTS.PLAYER_JOIN, (data: { playerId: string; name: string }) => {
      const state = useKillerStore.getState();
      if (state.players.find((p) => p.id === data.playerId)) return;
      const updated = [...state.players, {
        id: data.playerId, name: data.name, lives: 3,
        isEliminated: false, isTyping: false, isHost: false, isSpectating: false,
      }];
      useKillerStore.setState({ players: updated });
      broadcast(EVENTS.GAME_STATE, { players: updated });
    });

    return () => { pusherChannel.unbind_all(); };
  }, [pusherChannel, store.isHost]);

  // Start game
  const handleStartGame = useCallback(() => {
    const { players } = useKillerStore.getState();
    const activePlayers = players.filter((p) => !p.isEliminated);
    const shuffled = [...activePlayers].sort(() => Math.random() - 0.5);
    const order = shuffled.map((p) => p.id);

    useKillerStore.setState({
      turnOrder: order,
      round: 1,
      currentTurnIndex: 0,
      eightBallAvailable: false,
      phase: "order_reveal",
    });

    broadcast(EVENTS.ORDER_REVEAL, { order, players });
  }, []);

  // After order reveal
  const handleOrderRevealDone = useCallback(() => {
    const { isHost } = useKillerStore.getState();
    useKillerStore.setState({ phase: "playing" });
    if (isHost) {
      console.log("[host] order reveal done — starting first turn");
      setTimeout(() => beginTurn(0, 1), 600);
    }
  }, []);

  // Play again
  const handlePlayAgain = useCallback(() => {
    useKillerStore.setState((s) => ({
      players: s.players.map((p) => ({ ...p, lives: 3, isEliminated: false, isSpectating: false, isTyping: false })),
      winner: null,
      currentQuestion: null,
      turnActive: false,
      eightBallAvailable: false,
      eightBallQuestion: null,
      lastResult: null,
      phase: "lobby",
    }));
  }, []);

  // Submit answer (host validates directly; non-host sends via Pusher)
  const handleSubmitAnswer = useCallback((playerId: string, answer: string) => {
    const state = useKillerStore.getState();
    if (!state.isHost || !state.turnActive || !state.currentQuestion) return;
    const correct = validateAnswer(state.currentQuestion, answer);
    handleAnswerResult(playerId, answer, correct);
  }, []);

  // DB loading screen
  if (!dbReady) {
    return (
      <div className="flex flex-col items-center justify-center px-8" style={{ height: "100dvh" }}>
        <p className="font-display font-black text-4xl uppercase gradient-text mb-6">PREM KILLER</p>
        <p className="font-body text-sm" style={{ color: "#4A5568" }}>Loading player database…</p>
      </div>
    );
  }

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column" }}>
      {(store.phase === "home" || store.phase === "lobby") && (
        <LobbyScreen onGameStart={handleStartGame} />
      )}
      {store.phase === "order_reveal" && (
        <OrderReveal onDone={handleOrderRevealDone} />
      )}
      {store.phase === "playing" && (
        <GameScreen
          pusherChannel={pusherChannel}
          onBeginTurn={beginTurn}
          onSubmitAnswer={handleSubmitAnswer}
          onAttemptEightBall={() => {}}
        />
      )}
      {store.phase === "game_over" && store.winner && (
        <WinnerScreen
          winner={store.winner}
          players={store.players}
          onPlayAgain={handlePlayAgain}
        />
      )}
    </div>
  );
}
