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

export default function KillerPage() {
  const store = useKillerStore();
  const [pusherChannel, setPusherChannel] = useState<Channel | null>(null);
  const [dbReady, setDbReady] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Load DB on mount ──────────────────────────────────────────────────────
  useEffect(() => {
    store.setPusherConfigured(isPusherConfigured());
    loadPlayers()
      .then(() => setDbReady(true))
      .catch((e) => console.error("DB load failed", e));
  }, []);

  // ── Subscribe to Pusher when room code is set ─────────────────────────────
  useEffect(() => {
    if (!store.roomCode) return;
    const pusher = getPusherClient();
    if (!pusher) return;

    const channelName = `killer-${store.roomCode}`;
    const ch = pusher.subscribe(channelName);
    setPusherChannel(ch);

    return () => {
      pusher.unsubscribe(channelName);
      setPusherChannel(null);
    };
  }, [store.roomCode]);

  // ── Host-side broadcast helper ────────────────────────────────────────────
  const broadcast = useCallback(
    async (event: string, data: unknown) => {
      if (!store.roomCode) return;
      await fetch("/api/pusher/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: `killer-${store.roomCode}`,
          event,
          data,
        }),
      });
    },
    [store.roomCode]
  );

  // ── Host: begin a turn ────────────────────────────────────────────────────
  const beginTurn = useCallback(
    (turnIndex: number, round: number) => {
      // Use getState() to always read fresh values — avoids stale closure bugs
      const { players } = useKillerStore.getState();
      const activePlayers = players.filter((p) => !p.isEliminated);
      if (activePlayers.length <= 1) return;

      const wrappedIndex = turnIndex % activePlayers.length;
      const activePlayerId = activePlayers[wrappedIndex].id;

      const difficulty = Math.min(Math.ceil(round / 2), 8);
      const question = generateQuestion(difficulty);

      // Set state directly
      useKillerStore.setState({
        currentQuestion: question,
        currentTurnIndex: wrappedIndex,
        turnActive: true,
        timerStartedAt: Date.now(),
        myAnswer: "",
      });

      const timerStartedAt = Date.now();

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

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        handleAnswerResult(activePlayerId, "", false, true, question);
      }, 30500);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [broadcast]
  );

  // ── Host: process an answer ───────────────────────────────────────────────
  const handleAnswerResult = useCallback(
    (
      playerId: string,
      answer: string,
      correct: boolean,
      timedOut = false,
      questionOverride?: ReturnType<typeof generateQuestion>
    ) => {
      if (timerRef.current) clearTimeout(timerRef.current);

      // Always read fresh state
      const state = useKillerStore.getState();
      if (!state.turnActive) return;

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
      const isEliminated = player.isEliminated;

      broadcast(EVENTS.ANSWER_RESULT, {
        playerId,
        playerName: player.name,
        correct,
        answer,
        remainingLives: player.lives,
        isEliminated,
        sampleAnswers,
        timedOut,
        lifeChange: correct ? 0 : -1,
      });

      if (isEliminated) {
        broadcast(EVENTS.PLAYER_ELIMINATED, { playerId, playerName: player.name });
      }

      const remaining = updatedPlayers.filter((p) => !p.isEliminated);
      if (remaining.length === 1) {
        useKillerStore.setState({ winner: remaining[0], phase: "game_over" });
        broadcast(EVENTS.GAME_OVER, { winner: remaining[0] });
        return;
      }

      setTimeout(() => {
        const freshState = useKillerStore.getState();
        const activePlayers = updatedPlayers.filter((p) => !p.isEliminated);
        const currentActualIdx = activePlayers.findIndex((p) => p.id === playerId);
        const nextIdx = (currentActualIdx + 1) % activePlayers.length;

        const totalTurns = freshState.currentTurnIndex + 1;
        const newRound =
          totalTurns > 0 && totalTurns % activePlayers.length === 0
            ? freshState.round + 1
            : freshState.round;

        if (newRound !== freshState.round) useKillerStore.setState({ round: newRound });
        beginTurn(nextIdx, newRound);
      }, 3500);
    },
    [broadcast, beginTurn]
  );

  // ── Host: submit answer ───────────────────────────────────────────────────
  const submitAnswer = useCallback(
    (playerId: string, answer: string) => {
      const state = useKillerStore.getState();
      if (!state.isHost || !state.turnActive || !state.currentQuestion) return;
      const correct = validateAnswer(state.currentQuestion, answer);
      handleAnswerResult(playerId, answer, correct, false);
    },
    [handleAnswerResult]
  );

  // ── Pusher listeners for non-host clients ─────────────────────────────────
  useEffect(() => {
    if (!pusherChannel || store.isHost) return;

    pusherChannel.bind(EVENTS.QUESTION_START, (data: {
      activePlayerId: string;
      question: { description: string; answerCount: number; difficulty: number };
      turnIndex: number;
      round: number;
      timerStartedAt: number;
    }) => {
      store.setCurrentQuestion({
        description: data.question.description,
        answers: [],
        difficulty: data.question.difficulty,
        answerCount: data.question.answerCount,
      });
      store.setCurrentTurnIndex(data.turnIndex);
      store.setRound(data.round);
      store.setTurnActive(true);
      useKillerStore.setState({ timerStartedAt: data.timerStartedAt });
    });

    pusherChannel.bind(EVENTS.ANSWER_RESULT, (data: {
      playerId: string;
      remainingLives: number;
      isEliminated: boolean;
      correct: boolean;
      answer: string;
      lifeChange: number;
    }) => {
      store.setTurnActive(false);
      store.setLastResult({
        playerId: data.playerId,
        playerName: store.players.find(p => p.id === data.playerId)?.name ?? "",
        correct: data.correct,
        answer: data.answer,
        lifeChange: data.lifeChange,
      });
      const updated = store.players.map((p) =>
        p.id === data.playerId
          ? { ...p, lives: data.remainingLives, isEliminated: data.isEliminated, isSpectating: data.isEliminated }
          : p
      );
      store.setPlayers(updated);
    });

    pusherChannel.bind(EVENTS.GAME_STATE, (data: { players: typeof store.players }) => {
      if (data.players) store.setPlayers(data.players);
    });

    pusherChannel.bind(EVENTS.GAME_OVER, (data: { winner: typeof store.winner }) => {
      store.setWinner(data.winner);
      store.setPhase("game_over");
    });

    pusherChannel.bind(EVENTS.ORDER_REVEAL, (data: {
      order: string[];
      players: typeof store.players;
    }) => {
      store.setTurnOrder(data.order);
      store.setPlayers(data.players);
      store.setPhase("order_reveal");
    });

    return () => { pusherChannel.unbind_all(); };
  }, [pusherChannel, store]);

  // ── Host: listen for client events ───────────────────────────────────────
  useEffect(() => {
    if (!pusherChannel || !store.isHost) return;

    pusherChannel.bind(EVENTS.SUBMIT_ANSWER, (data: { playerId: string; answer: string }) => {
      submitAnswer(data.playerId, data.answer);
    });

    pusherChannel.bind(EVENTS.TYPING_START, (data: { playerId: string }) => {
      const updated = store.players.map((p) =>
        p.id === data.playerId ? { ...p, isTyping: true } : p
      );
      store.setPlayers(updated);
      broadcast(EVENTS.GAME_STATE, { players: updated });
    });

    pusherChannel.bind(EVENTS.TYPING_STOP, (data: { playerId: string }) => {
      const updated = store.players.map((p) =>
        p.id === data.playerId ? { ...p, isTyping: false } : p
      );
      store.setPlayers(updated);
    });

    pusherChannel.bind(EVENTS.PLAYER_JOIN, (data: { playerId: string; name: string }) => {
      const existing = store.players.find((p) => p.id === data.playerId);
      if (!existing) {
        const updated = [
          ...store.players,
          { id: data.playerId, name: data.name, lives: 3, isEliminated: false, isTyping: false, isHost: false, isSpectating: false },
        ];
        store.setPlayers(updated);
        broadcast(EVENTS.GAME_STATE, { players: updated });
      }
    });

    return () => { pusherChannel.unbind_all(); };
  }, [pusherChannel, store, submitAnswer, broadcast]);

  // ── Start game handler ────────────────────────────────────────────────────
  const handleStartGame = useCallback(() => {
    const activePlayers = store.players.filter((p) => !p.isEliminated);
    const shuffled = [...activePlayers].sort(() => Math.random() - 0.5);
    const order = shuffled.map((p) => p.id);

    store.setTurnOrder(order);
    store.setRound(1);
    store.setCurrentTurnIndex(0);
    store.setEightBallAvailable(false); // 8-ball disabled for now

    broadcast(EVENTS.ORDER_REVEAL, { order, players: store.players });
    store.setPhase("order_reveal");
  }, [store, broadcast]);

  // ── After order reveal, begin first turn ──────────────────────────────────
  const handleOrderRevealDone = useCallback(() => {
    store.setPhase("playing");
    if (store.isHost) {
      setTimeout(() => beginTurn(0, 1), 500);
    }
  }, [store, beginTurn]);

  // ── Play again ────────────────────────────────────────────────────────────
  const handlePlayAgain = useCallback(() => {
    store.setPlayers(
      store.players.map((p) => ({ ...p, lives: 3, isEliminated: false, isSpectating: false, isTyping: false }))
    );
    store.setWinner(null);
    store.setCurrentQuestion(null);
    store.setTurnActive(false);
    store.setEightBallAvailable(false);
    store.setEightBallQuestion(null);
    store.setLastResult(null);
    store.setPhase("lobby");
  }, [store]);

  // ── DB loading screen ─────────────────────────────────────────────────────
  if (!dbReady) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-8" style={{ height: "100dvh" }}>
        <p className="font-display font-black text-4xl uppercase gradient-text mb-6">PREM KILLER</p>
        <p className="font-body text-sm" style={{ color: "#4A5568" }}>Loading player database…</p>
      </div>
    );
  }

  // ── Phase router ──────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col" style={{ height: "100dvh" }}>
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
          onSubmitAnswer={submitAnswer}
          onAttemptEightBall={() => {}} // disabled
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
