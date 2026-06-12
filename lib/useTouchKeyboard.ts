import { useEffect, useState } from "react";

// True only on touch-primary devices (phones/tablets) — i.e. no hover + coarse
// pointer. This keys off device capability, NOT viewport width, so a desktop
// user dragging their window narrow still gets the native keyboard. Re-evaluates
// if the capability changes (e.g. a mouse is attached/detached).
export function useTouchKeyboard(): boolean {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(hover: none) and (pointer: coarse)");
    const update = () => setTouch(mq.matches);
    update();
    if (mq.addEventListener) mq.addEventListener("change", update);
    else mq.addListener(update);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", update);
      else mq.removeListener(update);
    };
  }, []);
  return touch;
}
