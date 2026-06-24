"use client";
import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useKillerStore, KillerPlayer } from "@/lib/killerStore";
import { connectRoom, send, isConfigured } from "@/lib/realtime";
import { initBindings, resetRoomJoinTracking } from "@/lib/gameLogic";
import { EVENTS } from "@/lib/pusherClient";
import { primeHaptics } from "@/lib/haptics";
import PlayerAvatar from "./PlayerAvatar";
import NameField from "./NameField";
import DifficultyPicker from "./DifficultyPicker";
import { Difficulty } from "@/lib/difficulty";
import { GameVariant, getVariant, VARIANT_META } from "@/lib/gameVariant";
import { makeBots } from "@/lib/testMode";
import { trackShareTag, trackRoomCreated, markJoiner } from "@/lib/track";

interface Props {
  onGameStart: () => void;
  variant?: GameVariant;
}

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function generatePlayerId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export default function LobbyScreen({ onGameStart, variant = "pl" }: Props) {
  const router = useRouter();
  const store = useKillerStore();
  const meta = VARIANT_META[variant];
  const goHome = useCallback(() => router.push("/"), [router]);

  const [mode, setMode] = useState<"choose" | "create" | "join">("choose");
  const [nameInput, setNameInput] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [joinError, setJoinError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fromLink, setFromLink] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("rookie");

  // Deep link: ?room=CODE auto-joins; ?go=create|join opens that form directly.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const go = params.get("go");
    if ((go === "create" || go === "join") && store.phase !== "lobby") setMode(go);
    const room = params.get("room");
    if (!room || store.phase === "lobby") return;
    const code = room.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
    if (code.length !== 4) return;

    setMode("join");
    setCodeInput(code);
    setFromLink(true);

    let saved = "";
    try { saved = (localStorage.getItem("killer:name") || "").trim(); } catch {}
    if (saved) {
      setNameInput(saved);
      joinRoom(saved, code); // auto-join returning players
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Create room (host) ──────────────────────────────────────────────────────
  const createRoom = useCallback(async () => {
    if (!nameInput.trim()) return;
    primeHaptics();
    setConnecting(true);
    setJoinError("");

    const code = generateRoomCode();
    const playerId = generatePlayerId();
    try { localStorage.setItem("killer:name", nameInput.trim()); } catch {}
    const hostPlayer: KillerPlayer = {
      id: playerId, name: nameInput.trim(), lives: 3,
      isEliminated: false, isTyping: false, isHost: true, isSpectating: false,
    };

    useKillerStore.setState({ roomCode: code, myPlayerId: playerId, isHost: true, players: [hostPlayer], difficulty });
    resetRoomJoinTracking();
    trackRoomCreated();

    if (isConfigured()) {
      const ok = await connectRoom(code);
      if (ok) initBindings();
    }

    setConnecting(false);
    useKillerStore.setState({ phase: "lobby" });
    setMode("create");
  }, [nameInput, difficulty]);

  // ── Join room (client) ──────────────────────────────────────────────────────
  const joinRoom = useCallback(async (nameArg?: string, codeArg?: string) => {
    const name = (nameArg ?? nameInput).trim();
    const code = (codeArg ?? codeInput).toUpperCase();
    if (!name || code.length !== 4) return;
    primeHaptics();
    setConnecting(true);
    setJoinError("");

    const playerId = generatePlayerId();
    try { localStorage.setItem("killer:name", name); } catch {}

    useKillerStore.setState({ roomCode: code, myPlayerId: playerId, isHost: false });

    if (!isConfigured()) {
      setConnecting(false);
      setJoinError("Network play not configured.");
      return;
    }

    const ok = await connectRoom(code);
    if (!ok) {
      setConnecting(false);
      setJoinError("Could not connect. Check the code and try again.");
      useKillerStore.setState({ roomCode: "" });
      return;
    }

    initBindings();
    send(EVENTS.PLAYER_JOIN, { playerId, name });
    markJoiner();

    setConnecting(false);
    useKillerStore.setState({ phase: "lobby" });
    setMode("join");
  }, [nameInput, codeInput]);

  const removePlayer = (id: string) => {
    const players = useKillerStore.getState().players.filter((p) => p.id !== id || p.isHost);
    useKillerStore.setState({ players });
    send(EVENTS.GAME_STATE, { players, variant: getVariant() });
  };

  // Host can top the room up with AI players (humans + bots ≤ 8). The host runs
  // the bots locally (BotDriver) and broadcasts the roster to every client.
  const addBot = () => {
    const s = useKillerStore.getState();
    if (s.players.length >= 8) return;
    const idxs = s.players.filter((p) => p.id.startsWith("bot-")).map((p) => parseInt(p.id.slice(4), 10) || 0);
    const [bot] = makeBots(1, (idxs.length ? Math.max(...idxs) : 0) + 1);
    const players = [...s.players, bot];
    useKillerStore.setState({ players });
    send(EVENTS.GAME_STATE, { players, variant: getVariant() });
  };

  // ── CHOOSE — consistent with the Local / Vs bots setup pages ─────────────────
  if (store.phase !== "lobby" && mode === "choose") {
    return (
      <Setup onHome={goHome} title="Network game" sub="Up to 8 players, up to 8 devices. Host a room or join with a 4-letter code.">
        {!store.pusherConfigured && (
          <div className="rounded-2xl p-4" style={{ background: "rgba(255,184,0,0.08)", border: "1px solid rgba(255,184,0,0.25)" }}>
            <p className="text-center font-body text-sm" style={{ color: "#FFB800" }}>⚠️ Pusher not configured — add env vars to Vercel</p>
          </div>
        )}
        <OptionButton emoji="🏟️" title="Create room" sub="Host — friends join you" primary onClick={() => setMode("create")} />
        <OptionButton emoji="🔑" title="Join room" sub="Enter a 4-letter code" onClick={() => setMode("join")} />
      </Setup>
    );
  }

  // ── CREATE (host name form) ──────────────────────────────────────────────────
  if (mode === "create" && store.phase !== "lobby") {
    return (
      <Setup onBack={() => setMode("choose")} title="Create room" sub="You're the host — invite up to 8 players to join.">
        <Field label="Your name">
          <NameField value={nameInput} onChange={setNameInput} maxLength={20} placeholder="Enter your name" />
        </Field>
        <Field label="Difficulty">
          <DifficultyPicker value={difficulty} onChange={setDifficulty} />
        </Field>
        <StartButton disabled={connecting || !nameInput.trim()} onClick={createRoom}
          label={connecting ? "Creating…" : "Create room ⚽"} />
      </Setup>
    );
  }

  // ── JOIN (name + code form) ──────────────────────────────────────────────────
  if (mode === "join" && store.phase !== "lobby") {
    const ready = nameInput.trim().length > 0 && codeInput.length === 4;
    return (
      <Setup onBack={fromLink ? undefined : () => setMode("choose")} onHome={fromLink ? goHome : undefined}
        title={fromLink ? "You're invited" : "Join room"}
        sub={fromLink ? `Joining room ${codeInput}` : "Enter the host's 4-letter room code."}>
        <Field label="Your name">
          <NameField value={nameInput} onChange={setNameInput} autoFocus={fromLink} maxLength={20} placeholder="Enter your name" />
        </Field>
        {!fromLink && (
          <Field label="Room code">
            <input value={codeInput} onChange={(e) => setCodeInput(e.target.value.toUpperCase().slice(0, 4))} maxLength={4} placeholder="XXXX"
              onFocus={(e) => { e.target.placeholder = ""; }} onBlur={(e) => { e.target.placeholder = "XXXX"; }}
              className="w-full rounded-xl px-4 py-3.5 font-display font-black text-2xl text-center tracking-[0.4em] text-white uppercase"
              style={{ background: "var(--card-2)", border: "1px solid var(--line)" }} />
          </Field>
        )}
        {joinError && <p className="text-center font-body text-sm" style={{ color: "#FF3B3B" }}>{joinError}</p>}
        <StartButton disabled={connecting || !ready} onClick={() => joinRoom()}
          label={connecting ? "Joining…" : fromLink ? `Join ${codeInput} ⚽` : "Join room ⚽"} />
      </Setup>
    );
  }

  // ── JOINED — waiting for host (any non-host in a room) ─────────────────────
  if (store.phase === "lobby" && !store.isHost) {
    return (
      <div className="flex flex-col h-full px-6">
        <button onClick={goHome} className="font-body text-sm self-start mt-5" style={{ color: "var(--text2)" }}>← Leave</button>
        <div className="flex flex-col items-center pt-10 pb-8">
          <span className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "var(--text2)" }}>Waiting for host to start</span>
          <h2 className="font-display font-black text-5xl uppercase gradient-text">{store.roomCode}</h2>
        </div>
        <div className="flex-1 scroll-area">
          <PlayerList players={store.players} canRemove={false} myId={store.myPlayerId} />
        </div>
        <div className="pb-8 text-center">
          <p className="font-body text-xs" style={{ color: "var(--text2)" }}>⚽ Get ready to play…</p>
        </div>
      </div>
    );
  }

  // ── HOST LOBBY ──────────────────────────────────────────────────────────────
  const shareUrl = () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/${meta.from}/network?room=${store.roomCode}`;
  };
  return (
    <div className="flex flex-col h-full px-6">
      <button onClick={goHome} className="font-body text-sm self-start mt-5" style={{ color: "var(--text2)" }}>← Home</button>
      {/* Room code header */}
      <div className="pt-4 pb-4">
        <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "var(--text2)" }}>Room Code</p>
        <div className="flex items-center gap-3">
          <h2 className="font-display font-black text-5xl uppercase gradient-text leading-none flex-1">{store.roomCode}</h2>

          <button
            className="btn-press flex items-center gap-2 px-4 py-3 rounded-2xl font-body font-bold text-sm"
            style={{ background: copied ? "rgba(var(--accent-rgb),0.15)" : "var(--card)", border: copied ? "1px solid rgba(var(--accent-rgb),0.4)" : "1px solid var(--line)", color: copied ? "var(--accent)" : "#fff", transition: "all 0.2s", minWidth: "80px" }}
            onClick={() => { navigator.clipboard.writeText(store.roomCode).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
          >
            {copied ? (
              <><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>Copied</>
            ) : (
              <><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>Copy</>
            )}
          </button>

          <button className="btn-press flex items-center justify-center w-12 h-12 rounded-2xl flex-shrink-0" style={{ background: "#25D366" }}
            onClick={() => {
              const game = meta.title;
              const link = trackShareTag("inv", shareUrl());
              const msg = `⚽🏆 Join my *${game}* room!\n\nTap to join: ${link}\n\n(or enter room code *${store.roomCode}*)`;
              window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
            }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="white">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
          </button>

          <div className="rounded-2xl px-3 py-2 text-center flex-shrink-0" style={{ background: "var(--card)", border: "1px solid var(--line)" }}>
            <p className="font-display font-black text-2xl text-white leading-none">{store.players.length}</p>
            <p className="font-body text-xs" style={{ color: "var(--text2)" }}>/ 8</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 mb-5">
        <p className="font-body text-xs" style={{ color: "var(--text2)" }}>Share the code — friends join on their own device</p>
        <button onClick={addBot} disabled={store.players.length >= 8}
          className="btn-press flex-shrink-0 rounded-xl px-3 py-2 font-body font-bold text-xs"
          style={{ background: store.players.length >= 8 ? "var(--card)" : "var(--card-2)", border: "1px solid var(--line)", color: store.players.length >= 8 ? "var(--text3)" : "var(--accent)", opacity: store.players.length >= 8 ? 0.5 : 1 }}>
          + Bot Player 🤖
        </button>
      </div>

      <div className="flex-1 scroll-area">
        <PlayerList players={store.players} canRemove={true} onRemove={removePlayer} myId={store.myPlayerId} />
      </div>

      <div className="pb-10 pt-4">
        <button
          className="btn-press w-full py-5 rounded-2xl font-display font-black text-2xl uppercase tracking-wide"
          style={{ background: store.players.length >= 2 ? "linear-gradient(135deg, var(--accent) 0%, var(--accent-2) 100%)" : "var(--card)", color: store.players.length >= 2 ? "#080A0F" : "#4A5568", border: store.players.length >= 2 ? "none" : "1px solid var(--line)" }}
          onClick={store.players.length >= 2 ? onGameStart : undefined}
          disabled={store.players.length < 2}
        >
          {store.players.length < 2 ? "Need 2+ players" : "Start Game ⚽"}
        </button>
      </div>
    </div>
  );
}

// Shared setup shell — matches the Local / Vs bots pages.
function Setup({ title, sub, children, onBack, onHome }: { title: string; sub: string; children: React.ReactNode; onBack?: () => void; onHome?: () => void }) {
  const v = useKillerStore((s) => s.gameVariant);
  return (
    <div className={VARIANT_META[v].theme} style={{ height: "100%", overflowY: "auto", position: "relative" }}>
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none",
        background: v === "wc"
          ? "radial-gradient(680px circle at 88% 4%, rgba(45,108,255,0.20), transparent 58%), radial-gradient(560px circle at 4% 98%, rgba(46,230,166,0.16), transparent 60%)"
          : v === "cl"
          ? "radial-gradient(680px circle at 88% 4%, rgba(58,99,255,0.22), transparent 58%), radial-gradient(560px circle at 4% 98%, rgba(255,255,255,0.06), transparent 60%)"
          : "radial-gradient(620px circle at 88% 2%, rgba(4,245,255,0.16), transparent 56%), radial-gradient(580px circle at 4% 96%, rgba(139,92,246,0.22), transparent 60%)" }} />
      <div className="max-w-md mx-auto px-6 py-10 flex flex-col gap-5 relative">
        {(onBack || onHome) && (
          <button onClick={onBack ?? onHome} className="font-body text-sm self-start" style={{ color: "var(--text2)" }}>
            {onBack ? "← Back" : "← Home"}
          </button>
        )}
        <div>
          <h2 className="font-display font-black text-3xl uppercase text-white leading-none">{title}</h2>
          <p className="font-body text-sm mt-1" style={{ color: "var(--text2)" }}>{sub}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

function OptionButton({ emoji, title, sub, onClick, primary }: { emoji: string; title: string; sub: string; onClick: () => void; primary?: boolean }) {
  return (
    <button onClick={onClick} className="btn-press w-full rounded-2xl"
      style={primary ? { background: "linear-gradient(135deg, var(--accent), var(--accent-2))" } : { background: "var(--card)", border: "1px solid var(--line)" }}>
      <span className="flex items-center gap-4 text-left px-5 py-4 w-full">
        <span style={{ fontSize: 27 }}>{emoji}</span>
        <span className="block">
          <span className="font-display font-black text-xl uppercase leading-none block" style={{ color: primary ? "#08121f" : "#fff" }}>{title}</span>
          <span className="font-body text-xs mt-1 block" style={{ color: primary ? "rgba(8,18,31,0.72)" : "var(--text2)" }}>{sub}</span>
        </span>
      </span>
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "var(--text2)" }}>{label}</p>
      {children}
    </div>
  );
}

function StartButton({ disabled, onClick, label }: { disabled: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className="btn-press w-full py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide mt-1"
      style={disabled ? { background: "#1E2530", color: "var(--text2)" } : { background: "linear-gradient(135deg, var(--accent), var(--accent-2))", color: "#08121f" }}>
      {label}
    </button>
  );
}

function PlayerList({ players, canRemove, onRemove, myId }: {
  players: KillerPlayer[];
  canRemove: boolean;
  onRemove?: (id: string) => void;
  myId?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <AnimatePresence>
        {players.map((p, i) => (
          <motion.div
            key={p.id}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ delay: i * 0.05 }}
            className="flex items-center justify-between rounded-2xl px-4 py-3"
            style={{ background: "var(--card)", border: p.id === myId ? "1px solid rgba(var(--accent-rgb),0.3)" : "1px solid var(--line)" }}
          >
            <div className="flex items-center gap-3">
              <PlayerAvatar index={i} size={32} label={String(i + 1)} />
              <div>
                <p className="font-body font-semibold text-sm text-white">{p.name}</p>
                {p.isHost && <p className="font-body text-xs" style={{ color: "var(--accent)" }}>Host</p>}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex gap-1">
                {Array.from({ length: 3 }).map((_, li) => (
                  <span key={li} style={{ fontSize: "12px", opacity: li < p.lives ? 1 : 0.2 }}>❤️</span>
                ))}
              </div>
              {canRemove && !p.isHost && onRemove && (
                <button onClick={() => onRemove(p.id)} className="w-6 h-6 rounded-full flex items-center justify-center font-body text-xs" style={{ background: "var(--line)", color: "var(--text2)" }}>✕</button>
              )}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
