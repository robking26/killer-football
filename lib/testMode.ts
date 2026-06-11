// testMode.ts — single-device "you vs AI" harness for exercising the question
// mechanics without a second human. The game is already host-authoritative and
// runs entirely locally (no Pusher needed): the host generates questions, owns
// the answers, runs the timer, and resolves results. Here we stand up a host
// with a mix of one human (or none, for pure spectating) plus AI players, then
// let BotDriver auto-answer on each bot's turn. Everything else — order reveal,
// turns, lives, eliminations, the winner screen — is the real game flow.
import { useKillerStore, KillerPlayer } from "./killerStore";
import { resetQuestionHistory } from "./killerQuestions";

const BOT_NAMES = [
  "Bruno", "Cleo", "Diego", "Esme", "Frankie", "Gus", "Hana",
  "Iggy", "Jonel", "Kira", "Luca", "Mara",
];

/** Bot player ids are prefixed so the driver (and turn logic) can spot them. */
export function isBot(id: string): boolean {
  return id.startsWith("bot-");
}

export interface TestConfig {
  humanName: string; // empty string = spectate-only (no human player)
  botCount: number;  // number of AI players
  skill: number;     // 0..1 — probability a bot answers correctly
}

function makeBots(n: number): KillerPlayer[] {
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  return Array.from({ length: n }, (_, i) => ({
    id: `bot-${i + 1}`,
    name: `${names[i % names.length]} (AI)`,
    lives: 3,
    isEliminated: false,
    isTyping: false,
    isHost: false,
    isSpectating: false,
  }));
}

/**
 * Configure the store exactly as it would look the moment the host starts the
 * game from the lobby, then drop straight into the order reveal. The caller
 * renders the normal phase screens; OrderReveal's onDone (doOrderRevealDone)
 * kicks off the first turn because we're the host.
 */
export function startTestGame(cfg: TestConfig): void {
  const spectate = cfg.humanName.trim() === "";
  const bots = makeBots(cfg.botCount);
  const human: KillerPlayer = {
    id: "you",
    name: cfg.humanName.trim() || "You",
    lives: 3,
    isEliminated: false,
    isTyping: false,
    isHost: true,
    isSpectating: false,
  };
  const players = spectate ? bots : [human, ...bots];
  const turnOrder = players.map((p) => p.id).sort(() => Math.random() - 0.5);

  resetQuestionHistory();
  useKillerStore.setState({
    phase: "order_reveal",
    roomCode: "TEST",
    myPlayerId: spectate ? "" : "you",
    isHost: true,
    dbLoaded: true,
    pusherConfigured: false,

    players,
    turnOrder,
    round: 1,
    currentTurnIndex: 0,
    activePlayerId: "",
    questionNumber: 0,
    currentQuestion: null,
    timerStartedAt: null,
    turnActive: false,
    myAnswer: "",
    inputValue: "",

    usedPlayerIds: [],
    eightBallAvailable: false,
    eightBallQuestion: null,
    eightBallResult: null,
    eightBallAttempted: false,

    lastResult: null,
    winner: null,
    voteActive: false,
    votePlayerName: "",
    votes: {},
    voteNeeded: 0,
  });
}
