// testMode.ts — single-device "you vs AI" harness for exercising the question
// mechanics without a second human. The game is already host-authoritative and
// runs entirely locally (no Pusher needed): the host generates questions, owns
// the answers, runs the timer, and resolves results. Here we stand up a host
// with a mix of one human (or none, for pure spectating) plus AI players, then
// let BotDriver auto-answer on each bot's turn. Everything else — order reveal,
// turns, lives, eliminations, the winner screen — is the real game flow.
import { useKillerStore, KillerPlayer } from "./killerStore";
import { resetQuestionHistory } from "./killerQuestions";
import { resetWorldCupHistory } from "./worldCupQuestions";
import { getVariant } from "./gameVariant";
import { Difficulty } from "./difficulty";
import { track } from "./track";
import { doBeginTurn } from "./gameLogic";

function randInt<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]; }

const BOT_NAMES = [
  "Bruno", "Cleo", "Diego", "Esme", "Frankie", "Gus", "Hana", "Iggy", "Jonel",
  "Kira", "Luca", "Mara", "Nico", "Otis", "Priya", "Quinn", "Remy", "Sasha",
  "Theo", "Uma", "Vito", "Wren", "Yusuf", "Zola", "Bea", "Cass", "Enzo", "Fern",
  "Gio", "Indi", "Juno", "Kit", "Lena", "Milo", "Noor", "Ozzy", "Pia", "Rex",
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Bot player ids are prefixed so the driver (and turn logic) can spot them. */
export function isBot(id: string): boolean {
  return id.startsWith("bot-");
}

// Reset the question history for whichever variant is active.
function resetHistory(): void {
  if (getVariant() === "wc") resetWorldCupHistory();
  else resetQuestionHistory();
}

// Shared fresh-game state — used by both "vs bots" and "local" setups.
// killerArmRound lets the quick-test shortcut arm the Killer Question early;
// otherwise it lands on a random round (3–5), mirroring doStartGame.
function launch(players: KillerPlayer[], myPlayerId: string, localMode: boolean, difficulty: Difficulty, killerArmRound?: number): void {
  const turnOrder = players.map((p) => p.id).sort(() => Math.random() - 0.5);
  resetHistory();
  useKillerStore.setState({
    phase: "order_reveal",
    roomCode: localMode ? "LOCAL" : "TEST",
    myPlayerId,
    isHost: true,
    localMode,
    difficulty,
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
    turnPhase: "answer",
    myAnswer: "",
    inputValue: "",

    usedPlayerIds: [],
    eightBallAvailable: false,
    eightBallQuestion: null,
    eightBallResult: null,
    eightBallAttempted: false,

    // Killer Question — armed for a random round (or an early override for testing).
    killerArmRound: killerArmRound ?? randInt([3, 4, 5]),
    killerAvailable: true,
    killerArmed: false,
    killerJustArmed: false,
    killerTurn: false,

    lastResult: null,
    winner: null,
    voteActive: false,
    votePlayerName: "",
    votes: {},
    voteNeeded: 0,
  });
  track(["games_started", localMode ? "mode:local" : "mode:bots", `variant:${getVariant()}`, `diff:${difficulty}`]);
}

function mkPlayer(id: string, name: string, isHost: boolean): KillerPlayer {
  return { id, name, lives: 3, isEliminated: false, isTyping: false, isHost, isSpectating: false };
}

/** Local pass-and-play: 2–8 human players sharing one device. Blank slots fall
 *  back to "Player N", so a game is playable without editing any names. */
export function startLocalGame(names: string[], difficulty: Difficulty = "decent"): void {
  const filled = names.slice(0, 8).map((n, i) => n.trim() || `Player ${i + 1}`);
  if (filled.length < 2) return;
  const players = filled.map((name, i) => mkPlayer(`local-${i}`, name, i === 0));
  launch(players, players[0].id, true, difficulty);
}

export interface TestConfig {
  humanName: string; // empty string = spectate-only (no human player)
  botCount: number;  // number of AI players
  skill: number;     // 0..1 — probability a bot answers correctly
  difficulty: Difficulty;
}

function makeBots(n: number): KillerPlayer[] {
  const names = shuffle(BOT_NAMES); // fresh random names every game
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
export function startTestGame(cfg: TestConfig, killerArmRound?: number): void {
  const spectate = cfg.humanName.trim() === "";
  const bots = makeBots(cfg.botCount);
  const human = mkPlayer("you", cfg.humanName.trim() || "You", true);
  const players = spectate ? bots : [human, ...bots];
  launch(players, spectate ? "" : "you", false, cfg.difficulty, killerArmRound);
}

/**
 * Quick-test shortcut: drop straight into a you-vs-bots game with the Killer
 * Question being introduced immediately — no draw, no warm-up rounds. The human
 * is placed first in the order so they're the one offered it right away.
 */
export function startKillerTest(humanName = "You"): void {
  startTestGame({ humanName, botCount: 3, skill: 0.65, difficulty: "decent" }, 1); // arm at round 1
  const s = useKillerStore.getState();
  const order = [s.myPlayerId, ...s.turnOrder.filter((id) => id !== s.myPlayerId)];
  useKillerStore.setState({ phase: "playing", turnOrder: order });
  doBeginTurn(0, 1); // offers the Killer immediately (round 1 ≥ armRound 1 → intro)
}
