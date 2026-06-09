"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { useKillerStore } from "@/lib/killerStore";
import { getPusherClient, isPusherConfigured, EVENTS } from "@/lib/pusherClient";
import { generateQuestion } from "@/lib/killerQuestions";
import { validateAnswer, getSampleAnswers } from "@/lib/killerQuestions";
import type { Channel } from "pusher-js";

import HomeScreen from "./components/HomeScreen";
import DatabaseLoader from "./components/DatabaseLoader";
import LobbyScreen from "./components/LobbyScreen";
import OrderReveal from "./components/OrderReveal";
import GameScreen from "./components/GameScreen";
import WinnerScreen from "./components/WinnerScreen";

export default function KillerPage() {
  const store = useKillerStore();
  const [pusherChannel, setPusherChannel] = useState<Channel | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    store.setPusherConfigured(isPusherConfigured());
  }, []);

  // ── Subscribe to Pusher when room code is set ─────────────────────────────
  useEffect(() => {
    if (!store.roomCode) return;
    const pusher = getPusherClient();
    if (!pusher) return;

    const channelName = `presence-killer-${store.roomCode}`;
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
          channel: `presence-killer-${store.roomCode}`,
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
      const activePlayers = store.players.filter((p) => !p.isEliminated);
      if (activePlayers.length <= 1) return;

      const wrappedIndex = turnIndex % activePlayers.length;
      const activePlayerId = activePlayers[wrappedIndex].id;

      const difficulty = Math.min(Math.ceil(round / 2), 8);
      const question = generateQuestion(difficulty);

      store.setCurrentQuestion(question);
      store.setCurrentTurnIndex(wrappedIndex);
      store.setTurnActive(true);
      store.startTimer();
      store.setMyAnswer("");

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

      // Auto-expire
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        handleAnswerResult(activePlayerId, "", false, true, question);
      }, 30500);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, broadcast]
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
      if (!store.turnActive) return;

      store.setTurnActive(false);

      const question = questionOverride ?? store.currentQuestion!;
      const sampleAnswers = correct ? [] : getSampleAnswers(question, 5);

      const updatedPlayers = store.players.map((p) => {
        if (p.id !== playerId) return p;
        const newLives = correct ? p.lives : p.lives - 1;
        const isEliminated = newLives <= 0;
        return { ...p, lives: Math.max(0, newLives), isEliminated, isSpectating: isEliminated };
      });

      store.setPlayers(updatedPlayers);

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

      // Check winner
      const remaining = updatedPlayers.filter((p) => !p.isEliminated);
      if (remaining.length === 1) {
        store.setWinner(remaining[0]);
        store.setPhase("game_over");
        broadcast(EVENTS.GAME_OVER, { winner: remaining[0] });
        return;
      }

      // Advance turn
      setTimeout(() => {
        const activePlayers = updatedPlayers.filter((p) => !p.isEliminated);
        const currentActualIdx = activePlayers.findIndex((p) => p.id === playerId);
        const nextIdx = (currentActualIdx + 1) % activePlayers.length;

        // New round check
        const totalTurns = store.currentTurnIndex + 1;
        const newRound =
          totalTurns > 0 && totalTurns % activePlayers.length === 0
            ? store.round + 1
            : store.round;

        if (newRound !== store.round) store.setRound(newRound);
        beginTurn(nextIdx, newRound);
      }, 3500);
    },
    [store, broadcast, beginTurn]
  );

  // ── Host: submit answer ───────────────────────────────────────────────────
  const submitAnswer = useCallback(
    (playerId: string, answer: string) => {
      if (!store.isHost || !store.turnActive) return;
      const correct = validateAnswer(store.currentQuestion!, answer);
      handleAnswerResult(playerId, answer, correct, false);
    },
    [store, handleAnswerResult]
  );

  // ── Host: 8-ball attempt ──────────────────────────────────────────────────
  const attemptEightBall = useCallback(
    (playerId: string, answer: string) => {
      if (!store.isHost || !store.eightBallAvailable || !store.eightBallQuestion) return;
      const correct = validateAnswer(store.eightBallQuestion, answer);

      if (correct) {
        const updated = store.players.map((p) =>
          p.id === playerId ? { ...p, lives: p.lives + 1 } : p
        );
        store.setPlayers(updated);
        store.setEightBallAvailable(false);
        broadcast(EVENTS.EIGHT_BALL_UPDATE, {
          playerId,
          playerName: updated.find((p) => p.id === playerId)?.name,
          correct: true,
          available: false,
          newLives: updated.find((p) => p.id === playerId)?.lives,
        });
      } else {
        const sample = getSampleAnswers(store.eightBallQuestion, 3);
        const newQ = generateQuestion(9);
        store.setEightBallQuestion(newQ);
        broadcast(EVENTS.EIGHT_BALL_UPDATE, {
          playerId,
          correct: false,
          available: true,
          sampleAnswers: sample,
          newQuestion: {
            description: newQ.description,
            answerCount: newQ.answerCount,
          },
        });
      }
    },
    [store, broadcast]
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
      // Sync timer using server timestamp
      const elapsed = Date.now() - data.timerStartedAt;
      store.setCurrentQuestion({
        description: data.question.description,
        answers: [],
        difficulty: data.question.difficulty,
        answerCount: data.question.answerCount,
      });
      // Manually set timerStartedAt for display
      useKillerStore.setState({ timerStartedAt: data.timerStartedAt });
    });

    pusherChannel.bind(EVENTS.ANSWER_RESULT, (data: {
      players?: typeof store.players;
    }) => {
      store.setTurnActive(false);
      if (data.players) store.setPlayers(data.players);
    });

    pusherChannel.bind(EVENTS.GAME_STATE, (data: { players?: typeof store.players }) => {
      if (data.players) store.setPlayers(data.players);
    });

    pusherChannel.bind(EVENTS.EIGHT_BALL_UPDATE, (data: {
      available: boolean;
      newQuestion?: { description: string; answerCount: number };
    }) => {
      store.setEightBallAvailable(data.available);
      if (data.newQuestion) {
        store.setEightBallQuestion({
          description: data.newQuestion.description,
          answers: [],
          difficulty: 9,
          answerCount: data.newQuestion.answerCount,
        });
      }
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

    pusherChannel.bind(EVENTS.SUBMIT_ANSWER, (data: { playerId: string; answer: string }) => {
      // Ignored by non-hosts
    });

    return () => { pusherChannel.unbind_all(); };
  }, [pusherChannel, store]);

  // ── Host: listen for client answers via Pusher ────────────────────────────
  useEffect(() => {
    if (!pusherChannel || !store.isHost) return;

    pusherChannel.bind(EVENTS.SUBMIT_ANSWER, (data: { playerId: string; answer: string }) => {
      submitAnswer(data.playerId, data.answer);
    });

    pusherChannel.bind(EVENTS.REQUEST_EIGHT_BALL, (data: { playerId: string; answer: string }) => {
      attemptEightBall(data.playerId, data.answer);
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
          {
            id: data.playerId,
            name: data.name,
            lives: 3,
            isEliminated: false,
            isTyping: false,
            isHost: false,
            isSpectating: false,
          },
        ];
        store.setPlayers(updated);
        broadcast(EVENTS.GAME_STATE, { players: updated });
      }
    });

    return () => { pusherChannel.unbind_all(); };
  }, [pusherChannel, store, submitAnswer, attemptEightBall, broadcast]);

  // ── Start game handler ─────────────────────────────────────────────────────
  const handleStartGame = useCallback(() => {
    const activePlayers = store.players.filter((p) => !p.isEliminated);
    const shuffled = [...activePlayers].sort(() => Math.random() - 0.5);
    const order = shuffled.map((p) => p.id);

    store.setTurnOrder(order);
    store.setRound(1);
    store.setCurrentTurnIndex(0);
    store.setEightBallAvailable(true);

    const eightBallQ = generateQuestion(9);
    store.setEightBallQuestion(eightBallQ);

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

  // ── Reset for play again ──────────────────────────────────────────────────
  const handlePlayAgain = useCallback(() => {
    store.setPlayers(
      store.players.map((p) => ({
        ...p,
        lives: 3,
        isEliminated: false,
        isSpectating: false,
        isTyping: false,
      }))
    );
    store.setWinner(null);
    store.setCurrentQuestion(null);
    store.setTurnActive(false);
    store.setEightBallAvailable(true);
    store.setEightBallQuestion(null);
    store.setLastResult(null);
    store.setPhase("lobby");
  }, [store]);

  // ── Phase router ──────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col" style={{ height: "100dvh" }}>
      {store.phase === "home" && (
        <HomeScreen
          onStart={() => store.setPhase("db_loading")}
          pusherConfigured={store.pusherConfigured}
        />
      )}

      {store.phase === "db_loading" && (
        <DatabaseLoader
          onLoaded={() => store.setPhase("lobby")}
        />
      )}

      {(store.phase === "lobby" || store.phase === "home") && store.phase === "lobby" && (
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
          onAttemptEightBall={attemptEightBall}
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
