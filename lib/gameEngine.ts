"use client";
import { useCallback, useEffect, useRef } from "react";
import { useKillerStore, KillerPlayer } from "./killerStore";
import { generateQuestion, validateAnswer, getSampleAnswers, getWindow } from "./killerQuestions";
import { EVENTS } from "./pusherClient";
import type { Channel } from "pusher-js";

// Helper to trigger via server API
async function triggerEvent(channel: string, event: string, data: unknown) {
  try {
    await fetch("/api/pusher/trigger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel, event, data }),
    });
  } catch (e) {
    console.error("Trigger failed", e);
  }
}

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

// Build turn order, skipping eliminated players
function buildActiveTurnOrder(players: KillerPlayer[]): string[] {
  return players.filter((p) => !p.isEliminated).map((p) => p.id);
}

export function useGameEngine(pusherChannel: Channel | null) {
  const store = useKillerStore();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelName = `presence-killer-${store.roomCode}`;

  const broadcast = useCallback(
    (event: string, data: unknown) => {
      if (store.roomCode) {
        triggerEvent(channelName, event, data);
      }
    },
    [store.roomCode, channelName]
  );

  // ── HOST: Start game after lobby ──────────────────────────────────────────
  const startGame = useCallback(() => {
    const activePlayers = store.getActivePlayers();
    // Shuffle for random order
    const shuffled = [...activePlayers].sort(() => Math.random() - 0.5);
    const order = shuffled.map((p) => p.id);

    store.setTurnOrder(order);
    store.setRound(1);
    store.setCurrentTurnIndex(0);
    store.setEightBallAvailable(true);

    // Generate 8-ball question upfront
    const eightBallQ = generateQuestion(9);
    store.setEightBallQuestion(eightBallQ);

    broadcast(EVENTS.ORDER_REVEAL, { order, players: store.players });

    store.setPhase("order_reveal");
  }, [store, broadcast]);

  // ── HOST: Begin a turn ────────────────────────────────────────────────────
  const beginTurn = useCallback(
    (turnIndex: number, round: number) => {
      const activeTurnOrder = store.turnOrder.filter(
        (id) => !store.players.find((p) => p.id === id)?.isEliminated
      );

      const wrappedIndex = turnIndex % activeTurnOrder.length;
      const activePlayerId = activeTurnOrder[wrappedIndex];

      const difficulty = Math.min(Math.ceil(round / 2), 8);
      const question = generateQuestion(difficulty);

      store.setCurrentQuestion(question);
      store.setCurrentTurnIndex(turnIndex);
      store.setTurnActive(true);
      store.startTimer();
      store.setMyAnswer("");

      broadcast(EVENTS.QUESTION_START, {
        activePlayerId,
        question: {
          description: question.description,
          answerCount: question.answerCount,
          difficulty: question.difficulty,
        },
        turnIndex: wrappedIndex,
        round,
        timerStartedAt: Date.now(),
        timerDuration: 30000,
      });

      // Auto-expire timer on host side
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        handleAnswerResult(activePlayerId, "", false, true);
      }, 30500); // slight buffer
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, broadcast]
  );

  // ── HOST: Process an answer ───────────────────────────────────────────────
  const handleAnswerResult = useCallback(
    (playerId: string, answer: string, correct: boolean, timedOut = false) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (!store.turnActive) return;

      store.setTurnActive(false);

      const players = store.players.map((p) => {
        if (p.id !== playerId) return p;
        const newLives = correct ? p.lives : p.lives - 1;
        const isEliminated = newLives <= 0;
        return { ...p, lives: Math.max(0, newLives), isEliminated, isSpectating: isEliminated };
      });

      store.setPlayers(players);

      const player = players.find((p) => p.id === playerId)!;
      const result = {
        playerId,
        playerName: player.name,
        correct,
        answer,
        lifeChange: correct ? 0 : -1,
        timedOut,
        remainingLives: player.lives,
        isEliminated: player.isEliminated,
        sampleAnswers: correct
          ? []
          : getSampleAnswers(store.currentQuestion!, 5),
      };

      store.setLastResult({
        playerId,
        playerName: player.name,
        correct,
        answer,
        lifeChange: correct ? 0 : -1,
      });

      broadcast(EVENTS.ANSWER_RESULT, result);

      if (player.isEliminated) {
        broadcast(EVENTS.PLAYER_ELIMINATED, { playerId, playerName: player.name });
      }

      // Check for winner
      const remaining = players.filter((p) => !p.isEliminated);
      if (remaining.length === 1) {
        store.setWinner(remaining[0]);
        store.setPhase("game_over");
        broadcast(EVENTS.GAME_OVER, { winner: remaining[0] });
        return;
      }

      // Advance turn after brief delay
      setTimeout(() => {
        const newIndex = store.currentTurnIndex + 1;
        const activePlayers = players.filter((p) => !p.isEliminated);

        // Check if new round
        const newRound =
          newIndex > 0 && newIndex % activePlayers.length === 0
            ? store.round + 1
            : store.round;

        if (newRound !== store.round) store.setRound(newRound);

        beginTurn(newIndex, newRound);
      }, 3500);
    },
    [store, broadcast, beginTurn]
  );

  // ── HOST: Submit answer on behalf of client ───────────────────────────────
  const submitAnswer = useCallback(
    (playerId: string, answer: string) => {
      if (!store.isHost || !store.turnActive) return;
      const activePlayer = store.getActivePlayer();
      if (!activePlayer || activePlayer.id !== playerId) return;

      const correct = validateAnswer(store.currentQuestion!, answer);
      handleAnswerResult(playerId, answer, correct);
    },
    [store, handleAnswerResult]
  );

  // ── HOST: Handle 8-ball attempt ───────────────────────────────────────────
  const attemptEightBall = useCallback(
    (playerId: string, answer: string) => {
      if (!store.isHost || !store.eightBallAvailable || !store.eightBallQuestion) return;

      const correct = validateAnswer(store.eightBallQuestion, answer);
      const players = store.players.map((p) => {
        if (p.id !== playerId || !correct) return p;
        return { ...p, lives: p.lives + 1 };
      });

      if (correct) {
        store.setPlayers(players);
        store.setEightBallAvailable(false);
        broadcast(EVENTS.EIGHT_BALL_UPDATE, {
          playerId,
          playerName: players.find((p) => p.id === playerId)?.name,
          correct: true,
          available: false,
          newLives: players.find((p) => p.id === playerId)?.lives,
        });
      } else {
        // Generate new harder 8-ball question
        const newQ = generateQuestion(9);
        store.setEightBallQuestion(newQ);
        broadcast(EVENTS.EIGHT_BALL_UPDATE, {
          playerId,
          playerName: players.find((p) => p.id === playerId)?.name,
          correct: false,
          available: true,
          newQuestion: {
            description: newQ.description,
            answerCount: newQ.answerCount,
          },
          sampleAnswers: getSampleAnswers(store.eightBallQuestion, 3),
        });
      }
    },
    [store, broadcast]
  );

  // ── Pusher event listeners (all clients including host) ───────────────────
  useEffect(() => {
    if (!pusherChannel) return;

    const onGameState = (data: Record<string, unknown>) => {
      if (!store.isHost) {
        if (data.players) store.setPlayers(data.players as KillerPlayer[]);
        if (data.turnOrder) store.setTurnOrder(data.turnOrder as string[]);
        if (data.round) store.setRound(data.round as number);
        if (data.eightBallAvailable !== undefined) store.setEightBallAvailable(data.eightBallAvailable as boolean);
      }
    };

    const onQuestionStart = (data: Record<string, unknown>) => {
      store.setCurrentQuestion({
        description: data.question as never,
        answers: [],
        difficulty: (data as { question: { difficulty: number } }).question.difficulty,
        answerCount: (data as { question: { answerCount: number } }).question.answerCount,
      });
      // Reconstruct question object for display only (answers are host-only)
      const q = data.question as { description: string; answerCount: number; difficulty: number };
      store.setCurrentQuestion({ description: q.description, answers: [], difficulty: q.difficulty, answerCount: q.answerCount });
      store.setCurrentTurnIndex(data.turnIndex as number);
      store.setRound(data.round as number);
      store.setTurnActive(true);
      store.startTimer();
      store.setMyAnswer("");
    };

    const onAnswerResult = (data: Record<string, unknown>) => {
      store.setTurnActive(false);
      store.setLastResult({
        playerId: data.playerId as string,
        playerName: data.playerName as string,
        correct: data.correct as boolean,
        answer: data.answer as string,
        lifeChange: data.lifeChange as number,
      });
      // Update player lives
      const updated = store.players.map((p) => {
        if (p.id !== data.playerId) return p;
        return {
          ...p,
          lives: data.remainingLives as number,
          isEliminated: data.isEliminated as boolean,
          isSpectating: data.isEliminated as boolean,
        };
      });
      store.setPlayers(updated);
    };

    const onPlayerEliminated = (data: Record<string, unknown>) => {
      const updated = store.players.map((p) =>
        p.id === data.playerId ? { ...p, isEliminated: true, isSpectating: true } : p
      );
      store.setPlayers(updated);
    };

    const onEightBallUpdate = (data: Record<string, unknown>) => {
      store.setEightBallAvailable(data.available as boolean);
      if (data.newQuestion) {
        const q = data.newQuestion as { description: string; answerCount: number };
        store.setEightBallQuestion({ description: q.description, answers: [], difficulty: 9, answerCount: q.answerCount });
      }
    };

    const onGameOver = (data: Record<string, unknown>) => {
      store.setWinner(data.winner as KillerPlayer);
      store.setPhase("game_over");
    };

    const onOrderReveal = (data: Record<string, unknown>) => {
      store.setTurnOrder(data.order as string[]);
      store.setPlayers(data.players as KillerPlayer[]);
      store.setPhase("order_reveal");
    };

    // Client → host events
    const onSubmitAnswer = (data: Record<string, unknown>) => {
      if (store.isHost) submitAnswer(data.playerId as string, data.answer as string);
    };

    const onTypingStart = (data: Record<string, unknown>) => {
      const updated = store.players.map((p) =>
        p.id === data.playerId ? { ...p, isTyping: true } : p
      );
      store.setPlayers(updated);
    };

    const onTypingStop = (data: Record<string, unknown>) => {
      const updated = store.players.map((p) =>
        p.id === data.playerId ? { ...p, isTyping: false } : p
      );
      store.setPlayers(updated);
    };

    const onRequestEightBall = (data: Record<string, unknown>) => {
      if (store.isHost) attemptEightBall(data.playerId as string, data.answer as string);
    };

    const onPlayerJoin = (data: Record<string, unknown>) => {
      if (store.isHost) {
        const existing = store.players.find((p) => p.id === data.playerId);
        if (!existing) {
          const newPlayer: KillerPlayer = {
            id: data.playerId as string,
            name: data.name as string,
            lives: 3,
            isEliminated: false,
            isTyping: false,
            isHost: false,
            isSpectating: false,
          };
          const updated = [...store.players, newPlayer];
          store.setPlayers(updated);
          broadcast(EVENTS.GAME_STATE, {
            players: updated,
            turnOrder: store.turnOrder,
            round: store.round,
            eightBallAvailable: store.eightBallAvailable,
          });
        }
      }
    };

    pusherChannel.bind(EVENTS.GAME_STATE, onGameState);
    pusherChannel.bind(EVENTS.QUESTION_START, onQuestionStart);
    pusherChannel.bind(EVENTS.ANSWER_RESULT, onAnswerResult);
    pusherChannel.bind(EVENTS.PLAYER_ELIMINATED, onPlayerEliminated);
    pusherChannel.bind(EVENTS.EIGHT_BALL_UPDATE, onEightBallUpdate);
    pusherChannel.bind(EVENTS.GAME_OVER, onGameOver);
    pusherChannel.bind(EVENTS.ORDER_REVEAL, onOrderReveal);
    pusherChannel.bind(EVENTS.SUBMIT_ANSWER, onSubmitAnswer);
    pusherChannel.bind(EVENTS.TYPING_START, onTypingStart);
    pusherChannel.bind(EVENTS.TYPING_STOP, onTypingStop);
    pusherChannel.bind(EVENTS.REQUEST_EIGHT_BALL, onRequestEightBall);
    pusherChannel.bind(EVENTS.PLAYER_JOIN, onPlayerJoin);

    return () => {
      pusherChannel.unbind_all();
    };
  }, [pusherChannel, store, submitAnswer, attemptEightBall, broadcast]);

  return {
    startGame,
    beginTurn,
    submitAnswer,
    attemptEightBall,
    broadcast,
    generateRoomCode,
  };
}
