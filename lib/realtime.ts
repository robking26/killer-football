// realtime.ts — single owner of the Pusher connection.
// Nothing else in the app touches pusher-js directly.
import PusherClient, { Channel } from "pusher-js";

let pusher: PusherClient | null = null;
let channel: Channel | null = null;
let currentRoom = "";

export function isConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_PUSHER_KEY && process.env.NEXT_PUBLIC_PUSHER_CLUSTER);
}

function getPusher(): PusherClient | null {
  if (typeof window === "undefined") return null;
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster) return null;
  if (!pusher) pusher = new PusherClient(key, { cluster });
  return pusher;
}

/** Subscribe to a room channel. Resolves true when ready, false on failure.
 *  Safe to call repeatedly — handles the already-subscribed case. */
export function connectRoom(code: string): Promise<boolean> {
  return new Promise((resolve) => {
    const p = getPusher();
    if (!p) return resolve(false);

    // Already on this channel and subscribed
    if (channel && currentRoom === code && channel.subscribed) return resolve(true);

    // Switching rooms — clean up old
    if (channel && currentRoom && currentRoom !== code) {
      p.unsubscribe(`killer-${currentRoom}`);
      channel = null;
    }

    currentRoom = code;
    channel = p.subscribe(`killer-${code}`);

    if (channel.subscribed) return resolve(true);

    const timeout = setTimeout(() => resolve(false), 8000);
    channel.bind("pusher:subscription_succeeded", () => {
      clearTimeout(timeout);
      resolve(true);
    });
    channel.bind("pusher:subscription_error", () => {
      clearTimeout(timeout);
      resolve(false);
    });
  });
}

export function getChannel(): Channel | null {
  return channel;
}

export function getRoom(): string {
  return currentRoom;
}

/** Fire an event to everyone in the room via the server trigger API. */
export function send(event: string, data: unknown): void {
  if (!currentRoom) return;
  fetch("/api/pusher/trigger", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ channel: `killer-${currentRoom}`, event, data }),
  }).catch((e) => console.error("[send]", event, e));
}

export function disconnectRoom(): void {
  const p = getPusher();
  if (p && currentRoom) p.unsubscribe(`killer-${currentRoom}`);
  channel = null;
  currentRoom = "";
}
