"use client";
// KillerIntro — the one-off dramatic reveal the moment the Killer Question is
// armed. Shows on every device; auto-dismisses after a few seconds.
import { motion } from "framer-motion";

export default function KillerIntro() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center px-8 text-center overflow-hidden"
      style={{ background: "radial-gradient(120% 90% at 50% 40%, #2A0008 0%, #11020A 60%, #050108 100%)" }}
    >
      {/* pulsing danger rays */}
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 18, ease: "linear", repeat: Infinity }}
        style={{
          position: "absolute", width: "200vw", height: "200vw", borderRadius: "50%",
          background: "repeating-conic-gradient(from 0deg, rgba(255,40,70,0.16) 0deg 6deg, transparent 6deg 20deg)",
          WebkitMaskImage: "radial-gradient(closest-side, #000 12%, transparent 60%)",
          maskImage: "radial-gradient(closest-side, #000 12%, transparent 60%)",
        }}
      />
      {/* shockwave */}
      <motion.div
        initial={{ scale: 0, opacity: 0.6 }} animate={{ scale: 3.4, opacity: 0 }}
        transition={{ duration: 1.1, ease: "easeOut", delay: 0.1 }}
        style={{ position: "absolute", width: 200, height: 200, borderRadius: "50%", border: "3px solid #FF2846" }}
      />

      <motion.div
        initial={{ scale: 0.1, rotate: -35, opacity: 0 }}
        animate={{ scale: [0.1, 1.3, 1], rotate: [-35, 10, 0], opacity: 1 }}
        transition={{ duration: 0.8, times: [0, 0.6, 1], ease: "easeOut" }}
        style={{ fontSize: 110, lineHeight: 1, filter: "drop-shadow(0 10px 30px rgba(255,40,70,0.6))" }}
      >
        ☠️
      </motion.div>

      <motion.h1
        initial={{ scale: 1.6, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 13, delay: 0.18 }}
        className="font-display font-black uppercase leading-none mt-4"
        style={{ fontSize: 46, letterSpacing: "-0.02em", color: "#fff", textShadow: "0 0 36px rgba(255,40,70,0.7)" }}
      >
        The Killer<br />Question
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
        className="font-body text-sm mt-5 max-w-xs" style={{ color: "#FFC2CC", lineHeight: 1.5 }}
      >
        From now on <strong style={{ color: "#fff" }}>everyone</strong> must answer. Get it
        <strong style={{ color: "#fff" }}> right</strong> and win an extra life. Get it
        <strong style={{ color: "#fff" }}> wrong</strong> and you&apos;re
        <strong style={{ color: "#FF5A74" }}> instantly out</strong> — no matter how many lives you hold.
      </motion.p>

      <motion.p
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}
        className="font-body text-xs mt-4 uppercase tracking-[0.25em]" style={{ color: "#8A4452" }}
      >
        No more safe turns
      </motion.p>
    </motion.div>
  );
}
