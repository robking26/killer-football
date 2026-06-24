// gameLogic.ts — all game rules + event routing.
// Module-level functions reading useKillerStore.getState() = zero stale closures.
// Bindings are attached ONCE per channel and route internally on fresh isHost checks.
import { useKillerStore, KillerPlayer, GamePhase } from "./killerStore";
import { generateQuestion, generateEightBall, validateAnswer, matchAnswer, resetQuestionHistory, KillerQuestion } from "./killerQuestions";
import { generateWorldCupQuestion } from "./worldCupQuestions";
import { getVariant, setVariant, GameVariant } from "./gameVariant";
import { Difficulty, effectiveRound } from "./difficulty";
import { track, trackQuestion, trackRoomSize } from "./track";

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
  endsRound?: boolean; // last answer of the round — don't tee up the next player (reveal comes first)
  ms?: number; // time taken to answer (for per-match "fastest answer")
}

// The Killer Question enters play at a fixed (mystery) round: 5, 6 or 7.
export function pickKillerArmRound(): number {
  return [5, 6, 7][Math.floor(Math.random() * 3)];
}

let resultListener: ((r: ResultDetail) => void) | null = null;
export function onResult(cb: (r: ResultDetail) => void): () => void {
  resultListener = cb;
  return () => { resultListener = null; };
}
function emitResult(r: ResultDetail) {
  resultListener?.(r);
}

// ── Round-reveal emitter — the round's correct answers, shown only once the
// whole round is done (so it isn't spoiled for players still to answer). ───────
export interface RoundReveal { round: number; question: string; answers: string[] }
let roundRevealListener: ((r: RoundReveal) => void) | null = null;
export function onRoundReveal(cb: (r: RoundReveal) => void): () => void {
  roundRevealListener = cb;
  return () => { roundRevealListener = null; };
}
function emitRoundReveal(r: RoundReveal) { roundRevealListener?.(r); }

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
let advanceHandle: ReturnType<typeof setTimeout> | null = null;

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
// Once the room has taken enough damage the Killer Question kicks in and EVERY
// turn becomes a mandatory Killer turn: answer right → +1 life, wrong → out (no
// matter how many lives). The question is a normal-difficulty round question —
// the jeopardy is the stakes, not the obscurity.
export function doBeginTurn(turnIndex: number, round: number) {
  const { players, turnOrder, paused } = useKillerStore.getState();
  if (paused) return; // host is holding the game (e.g. eliminated human deciding)
  const active = players.filter((p) => !p.isEliminated);
  if (active.length < 2) { console.warn("[beginTurn] need 2+ active"); return; }

  const idx = nextActiveIndex(turnOrder, players, turnIndex);
  const activeId = turnOrder[idx];

  const s = useKillerStore.getState();
  // The Killer arms at killerArmRound (5/6/7, chosen at game start) and stays on
  // for the rest of the game (killerArmed latches).
  const killerActive = s.killerArmed || (s.killerArmRound > 0 && round >= s.killerArmRound);

  if (killerActive && !s.killerArmed) {
    // First time it arms: play the dramatic intro on every device, then begin
    // the (now mandatory) Killer turn so the intro doesn't eat the answer timer.
    console.log("[beginTurn] killer armed", { idx, round });
    useKillerStore.setState({
      currentQuestion: null,
      currentTurnIndex: idx,
      activePlayerId: activeId,
      round,
      turnPhase: "answer",
      turnActive: false,
      killerTurn: false,
      killerArmed: true,
      killerJustArmed: true,
      timerStartedAt: null,
      myAnswer: "",
      inputValue: "",
    });
    send(EVENTS.KILLER_OFFER, {
      activePlayerId: activeId, turnIndex: idx, round, justArmed: true,
      usedPlayerIds: useKillerStore.getState().usedPlayerIds,
    });
    if (timerHandle) clearTimeout(timerHandle);
    timerHandle = setTimeout(() => doStartAnswerTurn(idx, activeId, round, true), 4200);
    return;
  }

  doStartAnswerTurn(idx, activeId, round, killerActive);
}

// ── HOST: generate a round's shared question, sized for the whole room ─────────
// Every player answers the SAME question each round, so it must have enough
// FRESH answers (not yet used) for everyone still in. We start at the round's
// difficulty and ease back (lower round → wider window) until it does.
function generateRoundQuestion(round: number, activeCount: number): KillerQuestion {
  const wc = getVariant() === "wc";
  const diff = useKillerStore.getState().difficulty;
  const used = new Set(useKillerStore.getState().usedPlayerIds);
  const floor = activeCount + 3; // everyone can answer + a small buffer
  let er = effectiveRound(round, diff);
  let best: KillerQuestion | null = null, bestFresh = -1;
  for (let i = 0; i < 7; i++) {
    let q: KillerQuestion | null = null;
    try { q = wc ? generateWorldCupQuestion(er) : generateQuestion(er); } catch { q = null; }
    if (q) {
      const fresh = q.answers.filter((a) => !used.has(a.id)).length;
      if (fresh >= floor) return q;
      if (fresh > bestFresh) { bestFresh = fresh; best = q; }
    }
    if (er <= 1) break;
    er = Math.max(1, er - 1);
  }
  if (best) return best;
  return { description: "Name any Premier League player with over 100 appearances", answers: [], difficulty: 1, answerCount: 0 };
}

// ── HOST: open an answering turn. Every player in a round shares ONE question
// (incl. Killer rounds) — generated once when the round changes, reused for the
// rest of the round. `killer` just flags the stakes + the dramatic UI.
function doStartAnswerTurn(idx: number, activeId: string, round: number, killer: boolean) {
  const s0 = useKillerStore.getState();
  let question = s0.currentQuestion;
  if (!question || s0.questionRound !== round) {
    const activeCount = s0.players.filter((p) => !p.isEliminated).length;
    question = generateRoundQuestion(round, activeCount);
  }
  const timerStartedAt = Date.now();
  const qNum = useKillerStore.getState().questionNumber;
  console.log("[beginTurn]", { idx, round, killer, q: question.description, n: question.answerCount });

  useKillerStore.setState({
    currentQuestion: question,
    questionRound: round,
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
    turnOrder: useKillerStore.getState().turnOrder, // may have snaked (reversed) this round
    usedPlayerIds: useKillerStore.getState().usedPlayerIds,
  });

  if (timerHandle) clearTimeout(timerHandle);
  timerHandle = setTimeout(() => doHandleResult(activeId, "", false, true, question), 30500);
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
  // No per-turn reveal: the correct answers are shown once, at the end of the
  // round (everyone answers the same question, so revealing mid-round spoils it).
  const sampleAnswers: string[] = [];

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
  const answerMs = s.timerStartedAt ? Math.min(120000, Date.now() - s.timerStartedAt) : 0;

  console.log("[result]", { playerId, correct, timedOut, isKiller, lives: player.lives, out: player.isEliminated });

  // analytics: answer outcome + which round players are eliminated on.
  // Bot turns are excluded — analytics should reflect real users only.
  const human = !isBot(playerId);
  if (human) {
    track([timedOut ? "answers_timeout" : correct ? "answers_correct" : "answers_wrong"]);
    if (player.isEliminated) track([`elim_round:${Math.min(15, Math.max(1, s.round))}`]);

    // per-question quality (keyed by a hash of the question text). Killer turns
    // are skipped: a wrong answer always eliminates there, which would distort
    // the per-question difficulty/elimination signal.
    if (!isKiller) {
      trackQuestion({
        text: question.description,
        difficulty: question.difficulty,
        variant: getVariant(),
        outcome: timedOut ? "timeout" : correct ? "correct" : "wrong",
        ms: answerMs,
        elim: player.isEliminated,
      });
    }
  }

  // A correct Killer answer earns a life; the Killer stays in play (every turn
  // is now a Killer turn once armed).
  if (isKiller && correct && human) track(["killer_won"]);
  useKillerStore.setState({
    turnActive: false,
    players: updPlayers,
    killerTurn: false,
  });

  const remaining = updPlayers.filter((p) => !p.isEliminated);
  // Does this answer close out the round? (next live slot wraps back). If so the
  // result overlay shouldn't tee up the next player — the answer reveal comes
  // first, then the next round's first player.
  const nIdx = nextActiveIndex(s.turnOrder, updPlayers, s.currentTurnIndex + 1);
  const endsRound = remaining.length > 1 && nIdx <= s.currentTurnIndex;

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
    endsRound,
    ms: answerMs,
  };

  // Host shows the overlay locally; clients get it via the broadcast below.
  emitResult(detail);
  send(EVENTS.ANSWER_RESULT, { ...detail, killerAvailable: useKillerStore.getState().killerAvailable });

  if (remaining.length === 1) {
    track(["games_completed"]);
    setTimeout(() => {
    useKillerStore.setState({ winner: remaining[0], phase: "game_over" });
    send(EVENTS.GAME_OVER, { winner: remaining[0] });
  }, 3000);
    return;
  }

  advanceHandle = setTimeout(advanceTurn, isKiller ? 6900 : 5700);
}

// Reveal a round's correct answers (the ones players missed first), once.
const ROUND_REVEAL_MS = 4500;
function revealRound(q: KillerQuestion | null) {
  if (!q || !q.answers.length) return;
  const used = new Set(useKillerStore.getState().usedPlayerIds);
  const missed = q.answers.filter((a) => !used.has(a.id));
  const pool = (missed.length ? missed : q.answers).map((p) => p.name);
  const answers = pool.sort(() => Math.random() - 0.5).slice(0, 6);
  const payload: RoundReveal = { round: useKillerStore.getState().round, question: q.description, answers };
  emitRoundReveal(payload);
  send(EVENTS.ROUND_REVEAL, payload);
}

// Advance to the next turn. Within a round we walk the order forward; at the end
// of a round we reveal the answers, then SNAKE the order (reverse it) so the
// player who went last now goes first, and start the next round.
function advanceTurn() {
  const fresh = useKillerStore.getState();
  if (fresh.voteActive || fresh.paused) return; // paused for a vote / decision
  const nextIdx = nextActiveIndex(fresh.turnOrder, fresh.players, fresh.currentTurnIndex + 1);
  const wrapped = nextIdx <= fresh.currentTurnIndex;
  if (!wrapped) { doBeginTurn(nextIdx, fresh.round); return; }
  revealRound(fresh.currentQuestion);
  useKillerStore.setState({ turnOrder: [...fresh.turnOrder].reverse() });
  if (advanceHandle) clearTimeout(advanceHandle);
  advanceHandle = setTimeout(() => doBeginTurn(0, fresh.round + 1), ROUND_REVEAL_MS);
}

// ── Pause / resume turn progression (host) ─────────────────────────────────────
// Used when an eliminated human in a vs-bots game is deciding whether to play
// again or watch on — we freeze the game so it can't quietly finish (and count
// as completed) underneath the choice overlay.
export function pauseGame() {
  if (advanceHandle) { clearTimeout(advanceHandle); advanceHandle = null; }
  if (timerHandle) { clearTimeout(timerHandle); timerHandle = null; }
  useKillerStore.setState({ paused: true });
}
export function resumeGame() {
  const s = useKillerStore.getState();
  if (!s.paused) return;
  useKillerStore.setState({ paused: false });
  if (!s.isHost) return;
  advanceTurn();
}

// ── HOST: start the game from the lobby ────────────────────────────────────────
export function doStartGame() {
  const s = useKillerStore.getState();
  const active = s.players.filter((p) => !p.isEliminated);
  const order = [...active].sort(() => Math.random() - 0.5).map((p) => p.id);
  resetQuestionHistory();
  const killerArmRound = pickKillerArmRound(); // mystery round (5/6/7) the Killer appears
  useKillerStore.setState({
    turnOrder: order, round: 1, paused: false, currentTurnIndex: 0, activePlayerId: "", questionNumber: 0, questionRound: 0, currentQuestion: null, phase: "order_reveal",
    usedPlayerIds: [], eightBallAvailable: false, eightBallQuestion: null, eightBallResult: null, inputValue: "",
    turnPhase: "answer", killerArmRound, killerAvailable: true, killerArmed: false, killerJustArmed: false, killerTurn: false,
  });
  send(EVENTS.ORDER_REVEAL, { order, players: s.players, variant: getVariant(), killerArmRound, difficulty: s.difficulty });
  track(["games_started", "mode:network", `variant:${getVariant()}`, `diff:${s.difficulty}`]);
  trackRoomSize(s.players.filter((p) => !p.id.startsWith("bot-")).length); // human players in the room
}

// Reset per-room "had a join" tracking when the host opens a new room.
let roomJoinTracked = false;
export function resetRoomJoinTracking() { roomJoinTracked = false; }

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
  questionRound: 0,
  paused: false,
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
  useKillerStore.setState({ ...lobbyReset, players, killerArmRound: pickKillerArmRound() });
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
    if (!roomJoinTracked) { roomJoinTracked = true; track(["room_joined"]); } // room got ≥1 join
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
    turnIndex: number; round: number; timerStartedAt: number; usedPlayerIds?: string[]; killerTurn?: boolean; turnOrder?: string[];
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
      ...(data.turnOrder ? { turnOrder: data.turnOrder } : {}),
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

  // ── ROUND_REVEAL — clients show the round's answers between rounds ──────────
  ch.bind(EVENTS.ROUND_REVEAL, (data: RoundReveal) => {
    if (useKillerStore.getState().isHost) return;
    emitRoundReveal(data);
  });

  // ── KILLER_OFFER — clients play the one-off "Killer armed" intro ───────────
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
      turnPhase: "answer",
      turnActive: false,
      killerTurn: false,
      killerArmed: true,
      killerJustArmed: data.justArmed,
      currentQuestion: null,
      timerStartedAt: null,
      ...(data.usedPlayerIds ? { usedPlayerIds: data.usedPlayerIds } : {}),
    });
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
