// gameLogic.ts — all game rules + event routing.
// Module-level functions reading useKillerStore.getState() = zero stale closures.
// Bindings are attached ONCE per channel and route internally on fresh isHost checks.
import { useKillerStore, KillerPlayer, GamePhase } from "./killerStore";
import { generateQuestion, generateEightBall, validateAnswer, matchAnswer, getSampleAnswers, resetQuestionHistory, KillerQuestion } from "./killerQuestions";
import { generateWorldCupQuestion } from "./worldCupQuestions";
import { getVariant, setVariant, GameVariant } from "./gameVariant";
import { Difficulty, effectiveRound } from "./difficulty";
import { track, trackQuestion } from "./track";

// Bot player ids are prefixed "bot-" (see testMode.ts). Inlined here rather than
// imported to avoid a circular dependency with testMode.
const isBot = (id: string): boolean => id.startsWith("bot-");
import { findPlayerByName, loadWorldCup, loadPlayers } from "./players";

// Clients adopt the host's variant (PL or World Cup) and load its database so
// autocomplete works. Safe to call repeatedly.
function syncVariant(v?: GameVariant) {
  if (!v || v === getVariant()) return;
  setVariant(v);
  useKillerStore.setState({ gameVariant: v });
  (v === "wc" ? loadWorldCup() : loadPlayers()).catch(() => {});
}
import { EVENTS } from "./pusherClient";
import { send, getChannel, connectRoom, isConfigured } from "./realtime";

// ── Reconnection sync (host ↔ returning clients) ──────────────────────────────
interface SyncPayload {
  players: KillerPlayer[];
  phase: GamePhase;
  turnOrder: string[];
  activePlayerId: string;
  currentTurnIndex: number;
  round: number;
  turnActive: boolean;
  turnPhase: "offer" | "answer";
  killerTurn: boolean;
  killerArmRound: number;
  killerAvailable: boolean;
  killerArmed: boolean;
  timerStartedAt: number | null;
  usedPlayerIds: string[];
  winner: KillerPlayer | null;
  difficulty: Difficulty;
  question: { description: string; answerCount: number; difficulty: number } | null;
}

function broadcastSyncState() {
  const s = useKillerStore.getState();
  if (!s.isHost) return;
  const q = s.currentQuestion;
  const payload: SyncPayload = {
    players: s.players, phase: s.phase, turnOrder: s.turnOrder,
    activePlayerId: s.activePlayerId, currentTurnIndex: s.currentTurnIndex, round: s.round,
    turnActive: s.turnActive, turnPhase: s.turnPhase, killerTurn: s.killerTurn,
    killerArmRound: s.killerArmRound, killerAvailable: s.killerAvailable, killerArmed: s.killerArmed,
    timerStartedAt: s.timerStartedAt, usedPlayerIds: s.usedPlayerIds, winner: s.winner, difficulty: s.difficulty,
    question: q ? { description: q.description, answerCount: q.answerCount, difficulty: q.difficulty } : null,
  };
  send(EVENTS.SYNC_STATE, payload);
}

// Coming back to the tab/app: re-subscribe, then (as a client) ask the host to
// re-broadcast state — so a player who switched apps lands back in the live game.
export async function rejoinSync() {
  const s = useKillerStore.getState();
  if (!s.roomCode || !isConfigured()) return;
  await connectRoom(s.roomCode);
  if (s.isHost) broadcastSyncState();
  else send(EVENTS.REQUEST_SYNC, {});
}

// ── Shared used-player tracking ────────────────────────────────────────────────
// Once a player has been named (right or wrong, on any device) their id is added
// here so autocomplete can't offer them again. Host owns this; it rides along in
// QUESTION_START / EIGHT_BALL_UPDATE so every client filters identically.
function consumePlayer(name: string) {
  const p = findPlayerByName(name);
  if (!p) return;
  const { usedPlayerIds } = useKillerStore.getState();
  if (!usedPlayerIds.includes(p.id)) {
    useKillerStore.setState({ usedPlayerIds: [...usedPlayerIds, p.id] });
  }
}

// Correct only if the named player matches AND hasn't already been used this
// game (each player can be named once).
function isFreshCorrect(q: KillerQuestion, name: string): boolean {
  const m = matchAnswer(q, name);
  return !!m && !useKillerStore.getState().usedPlayerIds.includes(m.id);
}

// ── Result detail emitter (drives the ResultOverlay UI in GameScreen) ─────────
export interface ResultDetail {
  playerId: string;
  playerName: string;
  correct: boolean;
  answer?: string;
  question?: string;
  sampleAnswers: string[];
  timedOut?: boolean;
  remainingLives: number;
  isEliminated: boolean;
  isKiller?: boolean; // the answer was a Killer Question attempt (drives the dramatic slate)
}

// ── Killer Question generator ─────────────────────────────────────────────────
// The gamble: a Killer Question's difficulty is a mystery — it could be gentle
// or brutal. We roll a pseudo-round across the whole spread and lean on the
// (calibrated) round engines, so each attempt is genuinely unpredictable.
function rand<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]; }

// Players start on 3 lives. The Killer Question only enters play once the room
// has taken some damage: at least half of all players have lost a life.
const START_LIVES = 3;
function killerShouldArm(players: KillerPlayer[]): boolean {
  if (!players.length) return false;
  const depleted = players.filter((p) => p.lives < START_LIVES).length;
  return depleted / players.length >= 0.5;
}
function makeKillerQuestion(): KillerQuestion {
  const pseudoRound = rand([1, 1, 2, 3, 4, 6, 7, 8, 8]);
  try {
    return getVariant() === "wc" ? generateWorldCupQuestion(pseudoRound) : generateQuestion(pseudoRound);
  } catch {
    return getVariant() === "wc" ? generateWorldCupQuestion(3) : generateQuestion(3);
  }
}

let resultListener: ((r: ResultDetail) => void) | null = null;
export function onResult(cb: (r: ResultDetail) => void): () => void {
  resultListener = cb;
  return () => { resultListener = null; };
}
function emitResult(r: ResultDetail) {
  resultListener?.(r);
}

// ── Killer-decision emitter (confirms whether the active player took it) ───────
export interface KillerDecision { playerName: string; took: boolean }
let killerDecisionListener: ((d: KillerDecision) => void) | null = null;
export function onKillerDecision(cb: (d: KillerDecision) => void): () => void {
  killerDecisionListener = cb;
  return () => { killerDecisionListener = null; };
}
function emitKillerDecision(d: KillerDecision) { killerDecisionListener?.(d); }

// ── 8-ball broadcast (host → all): strips answers, rides usedPlayerIds along ───
type EightBallResult = { playerId: string; playerName: string; correct: boolean } | null;
function broadcastEightBall(
  q: KillerQuestion | null,
  available: boolean,
  players: KillerPlayer[] | undefined,
  result: EightBallResult,
) {
  send(EVENTS.EIGHT_BALL_UPDATE, {
    question: q ? { description: q.description, answerCount: q.answerCount, difficulty: q.difficulty } : null,
    available,
    players,
    result,
    usedPlayerIds: useKillerStore.getState().usedPlayerIds,
  });
}

// ── Vote tracking ──────────────────────────────────────────────────────────────
let myVoted = false;

// ── Turn timer ─────────────────────────────────────────────────────────────────
let timerHandle: ReturnType<typeof setTimeout> | null = null;

// Walk `turnOrder` (the revealed play order) forward from `from`, skipping
// eliminated players, and return the index of the next one still in the game.
// This is the single source of truth for whose turn it is — host and clients
// both key off the resulting activePlayerId, so no index can drift.
function nextActiveIndex(turnOrder: string[], players: KillerPlayer[], from: number): number {
  const n = turnOrder.length;
  if (n === 0) return 0;
  const eliminated = new Set(players.filter((p) => p.isEliminated).map((p) => p.id));
  const start = ((from % n) + n) % n;
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (!eliminated.has(turnOrder[i])) return i;
  }
  return start;
}

// ── HOST: begin a turn ─────────────────────────────────────────────────────────
// If the Killer Question is in play (armed + not yet won) the active player is
// first offered the choice; otherwise we go straight into a normal answer turn.
export function doBeginTurn(turnIndex: number, round: number) {
  const { players, turnOrder } = useKillerStore.getState();
  const active = players.filter((p) => !p.isEliminated);
  if (active.length < 2) { console.warn("[beginTurn] need 2+ active"); return; }

  const idx = nextActiveIndex(turnOrder, players, turnIndex);
  const activeId = turnOrder[idx];

  const s = useKillerStore.getState();
  // The Killer arms once half the room has lost a life. killerArmRound > 0 is a
  // forced-early override (the ?killer=1 quick test) and still honoured.
  const offerKiller = s.killerAvailable
    && (killerShouldArm(s.players) || (s.killerArmRound > 0 && round >= s.killerArmRound));

  if (offerKiller) {
    const justArmed = !s.killerArmed; // first time it's ever offered → play the intro
    console.log("[beginTurn] offer killer", { idx, round, justArmed });
    useKillerStore.setState({
      currentQuestion: null,
      currentTurnIndex: idx,
      activePlayerId: activeId,
      round,
      turnPhase: "offer",
      turnActive: false,
      killerTurn: false,
      killerArmed: true,
      killerJustArmed: justArmed,
      timerStartedAt: null,
      myAnswer: "",
      inputValue: "",
    });
    send(EVENTS.KILLER_OFFER, {
      activePlayerId: activeId, turnIndex: idx, round, justArmed,
      usedPlayerIds: useKillerStore.getState().usedPlayerIds,
    });
    if (timerHandle) clearTimeout(timerHandle);
    // Generous decision window (after the one-off intro); auto-plays-on if idle.
    const decisionMs = (justArmed ? 4200 : 0) + 16000;
    timerHandle = setTimeout(() => doResolveKiller(activeId, false), decisionMs);
    return;
  }

  doStartAnswerTurn(idx, activeId, round, false);
}

// ── HOST: open the actual answering turn (normal or Killer Question) ───────────
function doStartAnswerTurn(idx: number, activeId: string, round: number, killer: boolean) {
  let question: KillerQuestion;
  if (killer) {
    question = makeKillerQuestion();
  } else {
    // The chosen difficulty maps the real round to an easier one (rookie/decent).
    const er = effectiveRound(round, useKillerStore.getState().difficulty);
    try {
      question = getVariant() === "wc" ? generateWorldCupQuestion(er) : generateQuestion(er);
    } catch (e) {
      console.error("[beginTurn] generateQuestion crashed, using emergency fallback", e);
      question = { description: "Name any Premier League player with over 100 appearances", answers: [], difficulty: 1, answerCount: 0 };
    }
  }
  const timerStartedAt = Date.now();
  const qNum = useKillerStore.getState().questionNumber;
  console.log("[beginTurn]", { idx, round, killer, q: question.description, n: question.answerCount });

  useKillerStore.setState({
    currentQuestion: question,
    currentTurnIndex: idx,
    activePlayerId: activeId,
    round,
    questionNumber: qNum + 1,
    turnPhase: "answer",
    turnActive: true,
    killerTurn: killer,
    killerJustArmed: false,
    timerStartedAt,
    myAnswer: "",
    inputValue: "",
    eightBallResult: null,
  });

  send(EVENTS.QUESTION_START, {
    activePlayerId: activeId,
    question: { description: question.description, answerCount: question.answerCount, difficulty: question.difficulty },
    turnIndex: idx,
    round,
    timerStartedAt,
    timerDuration: 30000,
    killerTurn: killer,
    usedPlayerIds: useKillerStore.getState().usedPlayerIds,
  });

  if (timerHandle) clearTimeout(timerHandle);
  timerHandle = setTimeout(() => doHandleResult(activeId, "", false, true, question), 30500);
}

// ── HOST: resolve the active player's Killer-Question choice ───────────────────
export function doResolveKiller(playerId: string, takeKiller: boolean) {
  const s = useKillerStore.getState();
  if (!s.isHost || s.turnPhase !== "offer" || s.activePlayerId !== playerId) return;
  if (timerHandle) clearTimeout(timerHandle);
  const took = takeKiller && s.killerAvailable;
  if (took && !isBot(playerId)) track(["killer_taken"]);
  const playerName = s.players.find((p) => p.id === playerId)?.name ?? "";
  // Confirm the choice to everyone (host shows it locally, clients via the event),
  // hold a brief dramatic beat, then begin the answer turn.
  emitKillerDecision({ playerName, took });
  send(EVENTS.KILLER_DECISION, { playerName, took });
  const idx = s.currentTurnIndex, round = s.round;
  timerHandle = setTimeout(() => doStartAnswerTurn(idx, playerId, round, took), 1700);
}

// The active player (or their device) takes or declines the Killer Question.
export function chooseKiller(takeKiller: boolean) {
  const s = useKillerStore.getState();
  if (s.turnPhase !== "offer") return;
  const meId = s.localMode ? s.activePlayerId : s.myPlayerId;
  if (!meId || s.activePlayerId !== meId) return;
  if (s.isHost) doResolveKiller(meId, takeKiller);
  else send(EVENTS.KILLER_CHOICE, { playerId: meId, takeKiller });
}

// ── HOST: process an answer ────────────────────────────────────────────────────
export function doHandleResult(
  playerId: string,
  answer: string,
  correct: boolean,
  timedOut = false,
  qOverride?: ReturnType<typeof generateQuestion>,
) {
  if (timerHandle) clearTimeout(timerHandle);
  const s = useKillerStore.getState();
  if (!s.turnActive) return;

  const isKiller = s.killerTurn;
  const question = qOverride ?? s.currentQuestion!;
  const sampleAnswers = correct ? [] : getSampleAnswers(question, 5);

  // Only a confirmed-correct answer is consumed (greyed out in suggestions);
  // wrong guesses must stay available since that player may be a future answer.
  if (answer && correct) consumePlayer(answer);

  const priorElim = s.players.filter((p) => p.isEliminated).length;
  const updPlayers = s.players.map((p) => {
    if (p.id !== playerId) return p;
    if (isKiller) {
      // Killer rules: right → +1 life (cap 5); wrong → instant elimination,
      // however many lives they had.
      if (correct) return { ...p, lives: Math.min(p.lives + 1, 5) };
      return { ...p, lives: 0, isEliminated: true, isSpectating: true, eliminatedAt: p.eliminatedAt ?? priorElim + 1 };
    }
    const lives = correct ? p.lives : p.lives - 1;
    const eliminated = lives <= 0;
    return {
      ...p,
      lives: Math.max(0, lives),
      isEliminated: eliminated,
      isSpectating: eliminated,
      eliminatedAt: eliminated ? (p.eliminatedAt ?? priorElim + 1) : p.eliminatedAt,
    };
  });
  const player = updPlayers.find((p) => p.id === playerId)!;

  console.log("[result]", { playerId, correct, timedOut, isKiller, lives: player.lives, out: player.isEliminated });

  // analytics: answer outcome + which round players are eliminated on.
  // Bot turns are excluded — analytics should reflect real users only.
  const human = !isBot(playerId);
  if (human) {
    track([timedOut ? "answers_timeout" : correct ? "answers_correct" : "answers_wrong"]);
    if (player.isEliminated) track([`elim_round:${Math.min(15, Math.max(1, s.round))}`]);

    // per-question quality (keyed by a hash of the question text). The 8-ball
    // killer question isn't a standard generated question, so skip it.
    if (!isKiller) {
      trackQuestion({
        text: question.description,
        difficulty: question.difficulty,
        variant: getVariant(),
        outcome: timedOut ? "timeout" : correct ? "correct" : "wrong",
        ms: s.timerStartedAt ? Math.min(120000, Date.now() - s.timerStartedAt) : 0,
        elim: player.isEliminated,
      });
    }
  }

  // A correct Killer answer wins it for the whole game — it can't be taken again.
  const killerWon = isKiller && correct;
  if (killerWon && human) track(["killer_won"]);
  useKillerStore.setState({
    turnActive: false,
    players: updPlayers,
    killerTurn: false,
    ...(killerWon ? { killerAvailable: false } : {}),
  });

  const detail: ResultDetail = {
    playerId,
    playerName: player.name,
    correct,
    answer,
    question: question.description,
    sampleAnswers,
    timedOut,
    remainingLives: player.lives,
    isEliminated: player.isEliminated,
    isKiller,
  };

  // Host shows the overlay locally; clients get it via the broadcast below.
  emitResult(detail);
  send(EVENTS.ANSWER_RESULT, { ...detail, killerAvailable: useKillerStore.getState().killerAvailable });

  const remaining = updPlayers.filter((p) => !p.isEliminated);
  if (remaining.length === 1) {
    track(["games_completed"]);
    setTimeout(() => {
      useKillerStore.setState({ winner: remaining[0], phase: "game_over" });
      send(EVENTS.GAME_OVER, { winner: remaining[0] });
    }, 3000);
    return;
  }

  setTimeout(() => {
    const fresh = useKillerStore.getState();
    if (fresh.voteActive) return; // paused for a vote — resumes after vote
    // Advance through turnOrder from the slot after the current one, skipping
    // anyone eliminated (including the player who just went out). A round ticks
    // over whenever we wrap back to or before the current position.
    const nextIdx = nextActiveIndex(fresh.turnOrder, fresh.players, fresh.currentTurnIndex + 1);
    const wrapped = nextIdx <= fresh.currentTurnIndex;
    const newRound = wrapped ? fresh.round + 1 : fresh.round;
    doBeginTurn(nextIdx, newRound);
  }, isKiller ? 6900 : 5700);
}

// ── HOST: start the game from the lobby ────────────────────────────────────────
export function doStartGame() {
  const s = useKillerStore.getState();
  const active = s.players.filter((p) => !p.isEliminated);
  const order = [...active].sort(() => Math.random() - 0.5).map((p) => p.id);
  resetQuestionHistory();
  const killerArmRound = 0; // Killer now arms when half the room has lost a life
  useKillerStore.setState({
    turnOrder: order, round: 1, currentTurnIndex: 0, activePlayerId: "", questionNumber: 0, phase: "order_reveal",
    usedPlayerIds: [], eightBallAvailable: false, eightBallQuestion: null, eightBallResult: null, inputValue: "",
    turnPhase: "answer", killerArmRound, killerAvailable: true, killerArmed: false, killerJustArmed: false, killerTurn: false,
  });
  send(EVENTS.ORDER_REVEAL, { order, players: s.players, variant: getVariant(), killerArmRound, difficulty: s.difficulty });
  track(["games_started", "mode:network", `variant:${getVariant()}`, `diff:${s.difficulty}`]);
}

// ── Called when the order reveal animation finishes (all devices) ─────────────
export function doOrderRevealDone() {
  const { isHost } = useKillerStore.getState();
  useKillerStore.setState({ phase: "playing" });
  if (isHost) setTimeout(() => doBeginTurn(0, 1), 600);
}

// ── Submit an answer (host validates locally, clients send to host) ───────────
export function sendAnswer(name: string) {
  const s = useKillerStore.getState();
  // In local pass-and-play, the device answers on behalf of whoever's turn it is.
  const answererId = s.localMode ? s.activePlayerId : s.myPlayerId;
  const me = s.players.find((p) => p.id === answererId);
  if (!me || !s.turnActive) return;

  if (s.isHost) {
    if (!s.currentQuestion) return;
    doHandleResult(me.id, name, isFreshCorrect(s.currentQuestion, name));
  } else {
    send(EVENTS.SUBMIT_ANSWER, { playerId: me.id, answer: name });
  }
}

// ── 8-ball: request a question (no answer) or attempt one (with answer) ───────
export function requestEightBall(answer?: string) {
  const { myPlayerId } = useKillerStore.getState();
  if (!myPlayerId) return;
  send(EVENTS.REQUEST_EIGHT_BALL, { playerId: myPlayerId, answer });
}

// ── Typing signals ─────────────────────────────────────────────────────────────
let typingTimeout: ReturnType<typeof setTimeout> | null = null;
export function sendTyping() {
  const { myPlayerId } = useKillerStore.getState();
  if (!myPlayerId) return;
  send(EVENTS.TYPING_START, { playerId: myPlayerId });
  if (typingTimeout) clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    send(EVENTS.TYPING_STOP, { playerId: myPlayerId });
  }, 1500);
}

// ── Leaving mid-game (triggers vote on remaining devices) ─────────────────────
export function doLeaveGame() {
  const s = useKillerStore.getState();
  const me = s.players.find((p) => p.id === s.myPlayerId);
  const others = s.players.filter((p) => !p.isEliminated && p.id !== s.myPlayerId);
  if (me && others.length > 1) {
    // Vote only matters if 2+ players remain to vote
    send(EVENTS.PLAYER_DISCONNECTED, { playerName: me.name, leftPlayerId: me.id, needed: others.length });
  }
  // Back to the homepage for the active competition (not the network lobby).
  window.location.href = getVariant() === "wc" ? "/worldcup" : "/prem";
}

// ── Cast a vote (continue / end) ───────────────────────────────────────────────
export function castVote(continueGame: boolean) {
  const { myPlayerId, votes } = useKillerStore.getState();
  if (myVoted || !myPlayerId) return;
  myVoted = true;
  // Optimistic local update so the UI reflects instantly
  useKillerStore.setState({ votes: { ...votes, [myPlayerId]: continueGame } });
  send(EVENTS.VOTE_CONTINUE, { playerId: myPlayerId, continueGame });
}

export function hasVoted(): boolean {
  return myVoted;
}

// ── Play again ─────────────────────────────────────────────────────────────────
// Everyone returns to the SAME room lobby (no new room). Host-authoritative:
// the host resets and broadcasts; clients drop back to the waiting lobby and
// then follow the host's PLAY_AGAIN / next ORDER_REVEAL.
const lobbyReset = {
  winner: null as KillerPlayer | null,
  currentQuestion: null,
  turnActive: false,
  lastResult: null,
  voteActive: false,
  votes: {},
  votePlayerName: "",
  phase: "lobby" as const,
  activePlayerId: "",
  questionNumber: 0,
  inputValue: "",
  usedPlayerIds: [] as string[],
  eightBallAvailable: false,
  eightBallQuestion: null,
  eightBallResult: null,
  turnPhase: "answer" as const,
  killerAvailable: true,
  killerArmed: false,
  killerJustArmed: false,
  killerTurn: false,
};

export function doPlayAgain() {
  myVoted = false;
  const s = useKillerStore.getState();
  if (!s.isHost) {
    // Client: drop back to the waiting lobby; the host drives the restart.
    useKillerStore.setState({ phase: "lobby", winner: null, currentQuestion: null, turnActive: false, lastResult: null });
    return;
  }
  const players = s.players.map((p) => ({ ...p, lives: 3, isEliminated: false, isSpectating: false, isTyping: false, eliminatedAt: undefined }));
  useKillerStore.setState({ ...lobbyReset, players, killerArmRound: 0 });
  send(EVENTS.PLAY_AGAIN, { players });
}

// ═══════════════════════════════════════════════════════════════════════════════
// EVENT BINDINGS — attached ONCE per channel. Every handler reads fresh state
// and routes on isHost INSIDE the handler, so host/client never fight.
// ═══════════════════════════════════════════════════════════════════════════════

let bound = false;

export function initBindings() {
  const ch = getChannel();
  if (!ch || bound) return;
  bound = true;
  console.log("[bindings] attached");

  // ── PLAYER_JOIN — host adds the player and rebroadcasts state ──────────────
  ch.bind(EVENTS.PLAYER_JOIN, (data: { playerId: string; name: string }) => {
    const s = useKillerStore.getState();
    if (!s.isHost) return;
    if (s.players.find((p) => p.id === data.playerId)) return;
    const updated: KillerPlayer[] = [...s.players, {
      id: data.playerId, name: data.name, lives: 3,
      isEliminated: false, isTyping: false, isHost: false, isSpectating: false,
    }];
    useKillerStore.setState({ players: updated });
    send(EVENTS.GAME_STATE, { players: updated, variant: getVariant() });
  });

  // ── GAME_STATE — clients sync the canonical player list + variant ──────────
  ch.bind(EVENTS.GAME_STATE, (data: { players?: KillerPlayer[]; variant?: GameVariant }) => {
    const s = useKillerStore.getState();
    if (s.isHost) return; // host is the source of truth
    syncVariant(data.variant);
    if (data.players) useKillerStore.setState({ players: data.players });
  });

  // ── ORDER_REVEAL — clients follow the host into the reveal ─────────────────
  ch.bind(EVENTS.ORDER_REVEAL, (data: { order: string[]; players: KillerPlayer[]; variant?: GameVariant; killerArmRound?: number; difficulty?: Difficulty }) => {
    const s = useKillerStore.getState();
    if (s.isHost) return;
    syncVariant(data.variant);
    useKillerStore.setState({
      turnOrder: data.order, players: data.players, phase: "order_reveal",
      turnPhase: "answer", killerArmRound: data.killerArmRound ?? 0,
      killerAvailable: true, killerArmed: false, killerJustArmed: false, killerTurn: false,
      ...(data.difficulty ? { difficulty: data.difficulty } : {}),
    });
  });

  // ── QUESTION_START — clients render the new question + timer ──────────────
  ch.bind(EVENTS.QUESTION_START, (data: {
    activePlayerId: string;
    question: { description: string; answerCount: number; difficulty: number };
    turnIndex: number; round: number; timerStartedAt: number; usedPlayerIds?: string[]; killerTurn?: boolean;
  }) => {
    const s = useKillerStore.getState();
    if (s.isHost) return; // host already set its own state
    useKillerStore.setState({
      phase: "playing", // leave the draw page when the host starts the game
      activePlayerId: data.activePlayerId,
      currentQuestion: {
        description: data.question.description,
        answers: [],
        difficulty: data.question.difficulty,
        answerCount: data.question.answerCount,
      },
      currentTurnIndex: data.turnIndex,
      round: data.round,
      turnPhase: "answer",
      turnActive: true,
      killerTurn: !!data.killerTurn,
      killerJustArmed: false,
      timerStartedAt: data.timerStartedAt,
      myAnswer: "",
      eightBallResult: null,
      ...(data.usedPlayerIds ? { usedPlayerIds: data.usedPlayerIds } : {}),
    });
  });

  // ── KILLER_OFFER — clients show the choice / intro for the active player ────
  ch.bind(EVENTS.KILLER_OFFER, (data: {
    activePlayerId: string; turnIndex: number; round: number; justArmed: boolean; usedPlayerIds?: string[];
  }) => {
    const s = useKillerStore.getState();
    if (s.isHost) return;
    useKillerStore.setState({
      phase: "playing",
      activePlayerId: data.activePlayerId,
      currentTurnIndex: data.turnIndex,
      round: data.round,
      turnPhase: "offer",
      turnActive: false,
      killerTurn: false,
      killerArmed: true,
      killerJustArmed: data.justArmed,
      currentQuestion: null,
      timerStartedAt: null,
      ...(data.usedPlayerIds ? { usedPlayerIds: data.usedPlayerIds } : {}),
    });
  });

  // ── KILLER_CHOICE — host resolves the active player's decision ─────────────
  ch.bind(EVENTS.KILLER_CHOICE, (data: { playerId: string; takeKiller: boolean }) => {
    const s = useKillerStore.getState();
    if (!s.isHost) return;
    doResolveKiller(data.playerId, data.takeKiller);
  });

  // ── KILLER_DECISION — clients show the took/passed confirmation ────────────
  ch.bind(EVENTS.KILLER_DECISION, (data: KillerDecision) => {
    if (useKillerStore.getState().isHost) return;
    emitKillerDecision(data);
  });

  // ── SUBMIT_ANSWER — host validates a client's answer ───────────────────────
  ch.bind(EVENTS.SUBMIT_ANSWER, (data: { playerId: string; answer: string }) => {
    const s = useKillerStore.getState();
    if (!s.isHost || !s.turnActive || !s.currentQuestion) return;
    doHandleResult(data.playerId, data.answer, isFreshCorrect(s.currentQuestion, data.answer));
  });

  // ── ANSWER_RESULT — clients update lives + show the overlay ────────────────
  ch.bind(EVENTS.ANSWER_RESULT, (data: ResultDetail & { killerAvailable?: boolean }) => {
    const s = useKillerStore.getState();
    if (s.isHost) return; // host already emitted locally
    useKillerStore.setState((prev) => ({
      turnActive: false,
      turnPhase: "answer",
      killerTurn: false,
      ...(typeof data.killerAvailable === "boolean" ? { killerAvailable: data.killerAvailable } : {}),
      players: prev.players.map((p) =>
        p.id === data.playerId
          ? { ...p, lives: data.remainingLives, isEliminated: data.isEliminated, isSpectating: data.isEliminated }
          : p
      ),
      lastResult: {
        playerId: data.playerId,
        playerName: data.playerName,
        correct: data.correct,
        answer: data.answer,
        lifeChange: data.isKiller ? (data.correct ? 1 : -data.remainingLives) : data.correct ? 0 : -1,
      },
    }));
    emitResult(data);
  });

  // ── GAME_OVER ───────────────────────────────────────────────────────────────
  ch.bind(EVENTS.GAME_OVER, (data: { winner: KillerPlayer }) => {
    const s = useKillerStore.getState();
    if (s.isHost) return;
    useKillerStore.setState({ winner: data.winner, phase: "game_over" });
  });

  // ── PLAY_AGAIN — clients drop back to the same room's lobby ─────────────────
  ch.bind(EVENTS.PLAY_AGAIN, (data: { players: KillerPlayer[] }) => {
    const s = useKillerStore.getState();
    if (s.isHost) return;
    useKillerStore.setState({ ...lobbyReset, players: data.players });
  });

  // ── REQUEST_SYNC — a returning client asks the host for current state ───────
  ch.bind(EVENTS.REQUEST_SYNC, () => {
    const s = useKillerStore.getState();
    if (!s.isHost) return;
    broadcastSyncState();
  });

  // ── SYNC_STATE — clients snap to the host's authoritative state ─────────────
  ch.bind(EVENTS.SYNC_STATE, (d: SyncPayload) => {
    const s = useKillerStore.getState();
    if (s.isHost) return;
    useKillerStore.setState({
      players: d.players,
      phase: d.phase,
      turnOrder: d.turnOrder,
      activePlayerId: d.activePlayerId,
      currentTurnIndex: d.currentTurnIndex,
      round: d.round,
      turnActive: d.turnActive,
      turnPhase: d.turnPhase,
      killerTurn: d.killerTurn,
      killerArmRound: d.killerArmRound,
      killerAvailable: d.killerAvailable,
      killerArmed: d.killerArmed,
      timerStartedAt: d.timerStartedAt,
      usedPlayerIds: d.usedPlayerIds,
      winner: d.winner,
      difficulty: d.difficulty,
      currentQuestion: d.question
        ? { description: d.question.description, answers: [], difficulty: d.question.difficulty, answerCount: d.question.answerCount }
        : null,
    });
  });

  // ── REQUEST_EIGHT_BALL — host generates / validates the 8-ball ─────────────
  ch.bind(EVENTS.REQUEST_EIGHT_BALL, (data: { playerId: string; answer?: string }) => {
    const s = useKillerStore.getState();
    if (!s.isHost || !s.turnActive || !s.eightBallAvailable) return;
    // Only the player whose turn it is may touch the 8-ball.
    if (s.activePlayerId !== data.playerId) return;

    // No answer → serve a question (generate one the first time).
    if (!data.answer) {
      const q = s.eightBallQuestion ?? generateEightBall(false);
      if (!s.eightBallQuestion) useKillerStore.setState({ eightBallQuestion: q, eightBallResult: null });
      broadcastEightBall(q, true, undefined, null);
      return;
    }

    // Answer present → validate against the live question.
    const q = s.eightBallQuestion;
    if (!q) return;
    const correct = validateAnswer(q, data.answer);
    if (correct) consumePlayer(data.answer); // only confirmed answers are used up
    const playerName = s.players.find((p) => p.id === data.playerId)?.name ?? "";

    if (correct) {
      // +1 life (capped at 5), 8-ball consumed for the rest of the game.
      const updPlayers = s.players.map((p) =>
        p.id === data.playerId ? { ...p, lives: Math.min(p.lives + 1, 5) } : p
      );
      const result: EightBallResult = { playerId: data.playerId, playerName, correct: true };
      useKillerStore.setState({
        players: updPlayers, eightBallAvailable: false, eightBallQuestion: null, eightBallResult: result,
      });
      broadcastEightBall(null, false, updPlayers, result);
    } else {
      // Wrong → a harder question replaces it; no life lost (it's a bonus).
      const harder = generateEightBall(true);
      const result: EightBallResult = { playerId: data.playerId, playerName, correct: false };
      useKillerStore.setState({ eightBallQuestion: harder, eightBallResult: result });
      broadcastEightBall(harder, true, undefined, result);
    }
  });

  // ── EIGHT_BALL_UPDATE — clients mirror the host's 8-ball state ─────────────
  ch.bind(EVENTS.EIGHT_BALL_UPDATE, (data: {
    question: { description: string; answerCount: number; difficulty: number } | null;
    available: boolean; players?: KillerPlayer[]; result: EightBallResult; usedPlayerIds?: string[];
  }) => {
    const s = useKillerStore.getState();
    if (s.isHost) return; // host already set its own state
    useKillerStore.setState({
      eightBallAvailable: data.available,
      eightBallQuestion: data.question
        ? { description: data.question.description, answers: [], difficulty: data.question.difficulty, answerCount: data.question.answerCount }
        : null,
      eightBallResult: data.result ?? null,
      ...(data.players ? { players: data.players } : {}),
      ...(data.usedPlayerIds ? { usedPlayerIds: data.usedPlayerIds } : {}),
    });
  });

  // ── Typing indicators (everyone shows them; ignore your own) ───────────────
  ch.bind(EVENTS.TYPING_START, (data: { playerId: string }) => {
    const s = useKillerStore.getState();
    if (data.playerId === s.myPlayerId) return;
    useKillerStore.setState((prev) => ({
      players: prev.players.map((p) => (p.id === data.playerId ? { ...p, isTyping: true } : p)),
    }));
  });

  ch.bind(EVENTS.TYPING_STOP, (data: { playerId: string }) => {
    const s = useKillerStore.getState();
    if (data.playerId === s.myPlayerId) return;
    useKillerStore.setState((prev) => ({
      players: prev.players.map((p) => (p.id === data.playerId ? { ...p, isTyping: false } : p)),
    }));
  });

  // ── PLAYER_DISCONNECTED — everyone (incl. host) opens the vote ─────────────
  ch.bind(EVENTS.PLAYER_DISCONNECTED, (data: { playerName: string; leftPlayerId: string; needed: number }) => {
    const s = useKillerStore.getState();
    if (data.leftPlayerId === s.myPlayerId) return; // the leaver is gone anyway
    myVoted = false;
    // Mark the leaver as eliminated (recording their elimination order)
    useKillerStore.setState((prev) => {
      const priorElim = prev.players.filter((p) => p.isEliminated).length;
      return {
      players: prev.players.map((p) =>
        p.id === data.leftPlayerId
          ? { ...p, isEliminated: true, isSpectating: true, lives: 0, eliminatedAt: p.eliminatedAt ?? priorElim + 1 }
          : p
      ),
      voteActive: true,
      votePlayerName: data.playerName,
      votes: {},
      voteNeeded: data.needed,
      turnActive: false, // pause the game
      };
    });
  });

  // ── VOTE_CONTINUE — host tallies ────────────────────────────────────────────
  ch.bind(EVENTS.VOTE_CONTINUE, (data: { playerId: string; continueGame: boolean }) => {
    const s = useKillerStore.getState();
    if (!s.isHost) return;
    const newVotes = { ...s.votes, [data.playerId]: data.continueGame };
    useKillerStore.setState({ votes: newVotes });

    const votedNo = Object.values(newVotes).some((v) => v === false);
    const allYes = Object.keys(newVotes).length >= s.voteNeeded && Object.values(newVotes).every((v) => v === true);

    if (votedNo) {
      send(EVENTS.VOTE_RESULT, { votes: newVotes, needed: s.voteNeeded, resolved: true, continueGame: false });
      useKillerStore.setState({ voteActive: false, votes: {}, votePlayerName: "", phase: "lobby" });
      myVoted = false;
    } else if (allYes) {
      send(EVENTS.VOTE_RESULT, { votes: newVotes, needed: s.voteNeeded, resolved: true, continueGame: true });
      useKillerStore.setState({ voteActive: false, votes: {}, votePlayerName: "" });
      myVoted = false;
      // Resume play with the remaining players
      const fresh = useKillerStore.getState();
      doBeginTurn(fresh.currentTurnIndex, fresh.round);
    } else {
      send(EVENTS.VOTE_RESULT, { votes: newVotes, needed: s.voteNeeded, resolved: false });
    }
  });

  // ── VOTE_RESULT — clients mirror the tally ──────────────────────────────────
  ch.bind(EVENTS.VOTE_RESULT, (data: {
    votes: Record<string, boolean>; needed: number; resolved: boolean; continueGame?: boolean;
  }) => {
    const s = useKillerStore.getState();
    if (s.isHost) return; // host already updated
    useKillerStore.setState({ votes: data.votes, voteNeeded: data.needed });
    if (data.resolved) {
      myVoted = false;
      if (data.continueGame) {
        useKillerStore.setState({ voteActive: false, votes: {}, votePlayerName: "" });
      } else {
        useKillerStore.setState({ voteActive: false, phase: "lobby" });
      }
    }
  });
}

export function resetBindings() {
  bound = false;
  myVoted = false;
}
