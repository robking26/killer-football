"use client";
// PackCard — a premium foil "sticker pack" card for a question pack. Holographic
// sheen sweep, foil border, emblem, edition line + player count. Selected state
// lifts and glows. Built to feel like an FC sticker book, not gimmicky.
import { motion } from "framer-motion";
import { Pack } from "@/lib/packs";

export default function PackCard({ pack, selected, onSelect }: { pack: Pack; selected: boolean; onSelect: () => void }) {
  return (
    <motion.button
      onClick={onSelect}
      initial={false}
      animate={{ scale: selected ? 1 : 0.94, y: selected ? 0 : 6 }}
      whileTap={{ scale: selected ? 0.97 : 0.92 }}
      transition={{ type: "spring", stiffness: 320, damping: 22 }}
      className="pack-card btn-press relative flex-shrink-0"
      style={{
        width: 168, height: 232, borderRadius: 20, overflow: "hidden", cursor: "pointer",
        padding: 2, // foil border
        background: selected
          ? `linear-gradient(150deg, ${pack.accent2}, ${pack.accent} 55%, ${pack.accent2})`
          : "linear-gradient(150deg, rgba(255,255,255,0.18), rgba(255,255,255,0.04))",
        boxShadow: selected ? `0 14px 40px ${pack.accent}55, 0 0 0 1px ${pack.accent2}55` : "0 8px 22px rgba(0,0,0,0.35)",
        opacity: selected ? 1 : 0.86,
      }}
    >
      {/* foil face */}
      <div style={{
        position: "relative", width: "100%", height: "100%", borderRadius: 18, overflow: "hidden",
        background: `radial-gradient(120% 90% at 50% 0%, ${pack.accent2}33, transparent 60%), linear-gradient(160deg, ${pack.accent} 0%, ${pack.accent}cc 45%, #0b0a14 120%)`,
        display: "flex", flexDirection: "column", alignItems: "center",
      }}>
        {/* holographic sheen */}
        <div className="pack-holo" />
        {/* starfield speckle */}
        <div style={{ position: "absolute", inset: 0, opacity: 0.25,
          backgroundImage: "radial-gradient(1px 1px at 20% 30%, #fff, transparent), radial-gradient(1px 1px at 70% 60%, #fff, transparent), radial-gradient(1px 1px at 40% 80%, #fff, transparent), radial-gradient(1px 1px at 85% 25%, #fff, transparent)" }} />

        {/* top: edition ribbon */}
        <div style={{ width: "100%", textAlign: "center", padding: "10px 8px 0", position: "relative", zIndex: 2 }}>
          <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: pack.ink, opacity: 0.75 }}>{pack.edition}</span>
        </div>

        {/* emblem */}
        <motion.div
          animate={selected ? { y: [0, -4, 0] } : { y: 0 }}
          transition={{ duration: 2.4, repeat: selected ? Infinity : 0, ease: "easeInOut" }}
          style={{ fontSize: 64, lineHeight: 1, marginTop: 18, filter: "drop-shadow(0 6px 14px rgba(0,0,0,0.4))", position: "relative", zIndex: 2 }}>
          {pack.emoji}
        </motion.div>

        {/* name */}
        <div style={{ marginTop: "auto", width: "100%", textAlign: "center", padding: "0 8px 12px", position: "relative", zIndex: 2 }}>
          <div className="font-display font-black uppercase" style={{ fontSize: 17, lineHeight: 1.04, color: pack.ink, letterSpacing: "-0.01em" }}>{pack.name}</div>
          <div style={{ fontSize: 10, fontWeight: 700, color: pack.ink, opacity: 0.7, marginTop: 3 }}>{pack.players} players</div>
        </div>

        {/* selected badge */}
        {selected && (
          <motion.div
            initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: -8 }}
            transition={{ type: "spring", stiffness: 400, damping: 14 }}
            style={{ position: "absolute", top: 8, right: 8, zIndex: 3, background: "#fff", color: "#0b0a14",
              fontSize: 9, fontWeight: 900, letterSpacing: "0.06em", padding: "3px 7px", borderRadius: 8, textTransform: "uppercase" }}>
            ✓ Picked
          </motion.div>
        )}
      </div>
    </motion.button>
  );
}
