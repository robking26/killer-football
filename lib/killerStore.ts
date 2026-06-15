import { create } from "zustand";
import { KillerQuestion } from "./killerQuestions";
import { GameVariant } from "./gameVariant";
import { Difficulty } from "./difficulty";

export type GamePhase =
  | "home"
  | "db_loading"
  | "lobby"
  | "order_reveal"
  | "playing"
  | "game_over";

export interface KillerPlayer {
  id: string;
  name: string;
  lives: number;
  isEliminated: boolean;
  isTyping: boolean;
  isHost: boolean;
  isSpectating: boolean;
  eliminatedAt?: number; // 1-based order of elimination (for the "out" list)
}

export interface TurnResult {
  playerId: string;
  playerName: string;
  correct: boolean;
  answer?: string;
  lifeChange: number; // +1 or -1
}

export interface GameState {
  // Meta
  phase: GamePhase;
  roomCode: string;
  myPlayerId: string;
  isHost: boolean;
  localMode: boolean; // single-device pass-and-play (everyone answers on one phone)
  gameVariant: GameVariant; // reactive mirror of the active variant (for theming)
  difficulty: Difficulty;   // rookie / decent / brutal — question hardness + hint visibility
  dbLoaded: boolean;
  pusherConfigured: boolean;

  // Players
  players: KillerPlayer[];
  turnOrder: string[]; // player IDs in order

  // Round
  paused: boolean; // host halts turn progression (e.g. eliminated human deciding)
  round: number;
  currentTurnIndex: number; // index into turnOrder of the active player
  activePlayerId: string;   // authoritative — set by the host, mirrored by clients
  questionNumber: number;   // global question counter — drives the difficulty curve
  questionRound: number;    // the round the shared currentQuestion was generated for
  currentQuestion: KillerQuestion | null;
  timerStartedAt: number | null; // ms timestamp
  timerDuration: number; // ms, always 30000
  turnActive: boolean;
  turnPhase: "offer" | "answer"; // "offer" = active player is choosing the Killer Question

  // Killer Question — a high-stakes optional question. Becomes available from a
  // random round (killerArmRound, 3–5). On each turn the active player may take
  // it: right → +1 life; wrong → instant elimination. It can only be won once
  // in the whole game (killerAvailable flips false once someone gets it right).
  killerArmRound: number;   // 0 until set; round at which it first becomes offerable
  killerAvailable: boolean; // not yet won — still in play
  killerArmed: boolean;     // the dramatic intro has fired (offered at least once)
  killerJustArmed: boolean; // transient: trigger the intro animation on all devices
  killerTurn: boolean;      // the current answer turn is a Killer Question attempt

  // 8-ball
  eightBallAvailable: boolean;
  eightBallQuestion: KillerQuestion | null;
  eightBallAttempted: boolean; // current question attempt in progress
  eightBallResult: { playerId: string; playerName: string; correct: boolean } | null;

  // Player ids already named this game (shared across devices so no answer
  // is reused). Stored as an array for Pusher serialization.
  usedPlayerIds: string[];

  // Results
  lastResult: TurnResult | null;
  winner: KillerPlayer | null;

  // My input
  myAnswer: string;
  inputValue: string; // current answer being typed (drives the custom keyboard)

  // Leave / vote state
  voteActive: boolean;
  votePlayerName: string;
  votes: Record<string, boolean>; // playerId -> voted to continue
  voteNeeded: number;

  // Actions
  setPhase: (p: GamePhase) => void;
  setRoomCode: (code: string) => void;
  setMyPlayerId: (id: string) => void;
  setIsHost: (v: boolean) => void;
  setDbLoaded: (v: boolean) => void;
  setPusherConfigured: (v: boolean) => void;

  setPlayers: (players: KillerPlayer[]) => void;
  setTurnOrder: (order: string[]) => void;

  setRound: (n: number) => void;
  setCurrentTurnIndex: (i: number) => void;
  setCurrentQuestion: (q: KillerQuestion | null) => void;
  startTimer: () => void;
  setTurnActive: (v: boolean) => void;

  setEightBallAvailable: (v: boolean) => void;
  setEightBallQuestion: (q: KillerQuestion | null) => void;
  setEightBallAttempted: (v: boolean) => void;
  setEightBallResult: (r: GameState["eightBallResult"]) => void;
  setUsedPlayerIds: (ids: string[]) => void;

  setLastResult: (r: TurnResult | null) => void;
  setWinner: (p: KillerPlayer | null) => void;

  setMyAnswer: (s: string) => void;
  setInput: (v: string) => void;
  setVoteActive: (v: boolean) => void;
  setVotePlayerName: (name: string) => void;
  setVotes: (v: Record<string, boolean>) => void;
  setVoteNeeded: (n: number) => void;

  // Derived helpers
  getActivePlayer: () => KillerPlayer | null;
  getMyPlayer: () => KillerPlayer | null;
  isMyTurn: () => boolean;
  getActivePlayers: () => KillerPlayer[];
}

export const useKillerStore = create<GameState>((set, get) => ({
  phase: "home",
  roomCode: "",
  myPlayerId: "",
  isHost: false,
  localMode: false,
  gameVariant: "pl",
  difficulty: "rookie",
  dbLoaded: false,
  pusherConfigured: false,

  players: [],
  turnOrder: [],

  paused: false,
  round: 1,
  currentTurnIndex: 0,
  activePlayerId: "",
  questionNumber: 0,
  questionRound: 0,
  currentQuestion: null,
  timerStartedAt: null,
  timerDuration: 30000,
  turnActive: false,
  turnPhase: "answer",

  killerArmRound: 0,
  killerAvailable: false,
  killerArmed: false,
  killerJustArmed: false,
  killerTurn: false,

  eightBallAvailable: false,
  eightBallQuestion: null,
  eightBallAttempted: false,
  eightBallResult: null,
  usedPlayerIds: [],

  lastResult: null,
  winner: null,
  myAnswer: "",
  inputValue: "",
  voteActive: false,
  votePlayerName: "",
  votes: {},
  voteNeeded: 0,

  setPhase: (phase) => set({ phase }),
  setRoomCode: (roomCode) => set({ roomCode }),
  setMyPlayerId: (myPlayerId) => set({ myPlayerId }),
  setIsHost: (isHost) => set({ isHost }),
  setDbLoaded: (dbLoaded) => set({ dbLoaded }),
  setPusherConfigured: (pusherConfigured) => set({ pusherConfigured }),

  setPlayers: (players) => set({ players }),
  setTurnOrder: (turnOrder) => set({ turnOrder }),

  setRound: (round) => set({ round }),
  setCurrentTurnIndex: (currentTurnIndex) => set({ currentTurnIndex }),
  setCurrentQuestion: (currentQuestion) => set({ currentQuestion }),
  startTimer: () => set({ timerStartedAt: Date.now() }),
  setTurnActive: (turnActive) => set({ turnActive }),

  setEightBallAvailable: (eightBallAvailable) => set({ eightBallAvailable }),
  setEightBallQuestion: (eightBallQuestion) => set({ eightBallQuestion }),
  setEightBallAttempted: (eightBallAttempted) => set({ eightBallAttempted }),
  setEightBallResult: (eightBallResult) => set({ eightBallResult }),
  setUsedPlayerIds: (usedPlayerIds) => set({ usedPlayerIds }),

  setLastResult: (lastResult) => set({ lastResult }),
  setWinner: (winner) => set({ winner }),
  setMyAnswer: (myAnswer) => set({ myAnswer }),
  setInput: (inputValue) => set({ inputValue }),
  setVoteActive: (voteActive) => set({ voteActive }),
  setVotePlayerName: (votePlayerName) => set({ votePlayerName }),
  setVotes: (votes) => set({ votes }),
  setVoteNeeded: (voteNeeded) => set({ voteNeeded }),

  getActivePlayer: () => {
    const { activePlayerId, players } = get();
    return players.find((p) => p.id === activePlayerId) ?? null;
  },

  getMyPlayer: () => {
    const { myPlayerId, players } = get();
    return players.find((p) => p.id === myPlayerId) ?? null;
  },

  isMyTurn: () => {
    const { myPlayerId, activePlayerId } = get();
    return !!activePlayerId && activePlayerId === myPlayerId;
  },

  getActivePlayers: () => {
    const { players } = get();
    return players.filter((p) => !p.isEliminated);
  },
}));
