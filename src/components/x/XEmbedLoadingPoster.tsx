"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  isXEmbedSceneReady,
  subscribeXEmbedSceneReady,
  X_CARD_THUMBNAIL,
} from "@/lib/xEmbed";

const FADE_MS = 500;

/** Earth still shown over the X player until the 3D scene has drawn. */
export function XEmbedLoadingPoster() {
  const ready = useSyncExternalStore(
    subscribeXEmbedSceneReady,
    isXEmbedSceneReady,
    () => false,
  );
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => setGone(true), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [ready]);

  if (gone) return null;

  return (
    <div
      aria-hidden
      data-x-embed-poster={ready ? "fading" : "loading"}
      className={`pointer-events-none fixed inset-0 z-[60] overflow-hidden bg-[#030508] transition-opacity duration-500 ${
        ready ? "opacity-0" : "opacity-100"
      }`}
    >
      {/* Height-matched so Earth keeps the same size as the 3D camera's view. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={X_CARD_THUMBNAIL}
        alt=""
        fetchPriority="high"
        className="absolute left-1/2 top-0 h-full w-auto max-w-none -translate-x-1/2"
      />
    </div>
  );
}
