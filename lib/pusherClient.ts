import PusherClient from "pusher-js";

let _pusherClient: PusherClient | null = null;

export function getPusherClient(): PusherClient | null {
  if (typeof window === "undefined") return null;
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster) return null;

  if (!_pusherClient) {
    _pusherClient = new PusherClient(key, {
      cluster,
      authEndpoint: "/api/pusher/auth",
    });
  }
  return _pusherClient;
}

export function isPusherConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_PUSHER_KEY && process.env.NEXT_PUBLIC_PUSHER_CLUSTER);
}

// Event names
export const EVENTS = {
  // Host → all
  GAME_STATE: "game-state",
  QUESTION_START: "question-start",
  ANSWER_RESULT: "answer-result",
  ROUND_REVEAL: "round-reveal",
  PLAYER_ELIMINATED: "player-eliminated",
  EIGHT_BALL_UPDATE: "eight-ball-update",
  KILLER_OFFER: "killer-offer",
  KILLER_DECISION: "killer-decision",
  GAME_OVER: "game-over",
  ORDER_REVEAL: "order-reveal",
  PLAY_AGAIN: "play-again",
  SYNC_STATE: "sync-state",

  // Client → host (via trigger API)
  PLAYER_JOIN: "client-player-join",
  SUBMIT_ANSWER: "client-submit-answer",
  KILLER_CHOICE: "client-killer-choice",
  REQUEST_SYNC: "client-request-sync",
  REQUEST_EIGHT_BALL: "client-request-eight-ball",
  TYPING_START: "client-typing-start",
  TYPING_STOP: "client-typing-stop",
  HOST_READY: "client-host-ready",

  // Leave / rejoin vote
  PLAYER_DISCONNECTED: "player-disconnected",
  PLAYER_RECONNECTED: "player-reconnected",
  VOTE_CONTINUE: "client-vote-continue",
  VOTE_RESULT: "vote-result",
} as const;
