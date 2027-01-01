"use client";

import { useEffect, useState } from "react";
import {
  isXEmbedMode,
  toggleXEmbedFullscreen,
  xEmbedFullscreenEnabled,
  xEmbedIsFullscreen,
} from "@/lib/xEmbed";

/** Fullscreen toggle for the X player. Hidden when the frame cannot go fullscreen. */
export function XEmbedFullscreen() {
  const [enabled, setEnabled] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!isXEmbedMode()) return;
    const sync = () => {
      setEnabled(xEmbedFullscreenEnabled());
      setActive(xEmbedIsFullscreen());
    };
    sync();
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);

  if (!enabled) return null;

  return (
    <button
      type="button"
      onClick={() => {
        void toggleXEmbedFullscreen().catch(() => {});
        const canvas = document.querySelector("canvas");
        if (canvas instanceof HTMLCanvasElement) {
          canvas.tabIndex = 0;
          canvas.focus();
        }
      }}
      className="absolute right-3 top-3 z-50 rounded-full border border-white/15 bg-black/40 px-2.5 py-1 text-[10px] text-zinc-300"
    >
      {active ? "Exit fullscreen" : "Fullscreen"}
    </button>
  );
}
