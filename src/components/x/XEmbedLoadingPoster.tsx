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
      {/* Cover the 16:9 player so the wide card still fills smaller frames. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={X_CARD_THUMBNAIL}
        alt=""
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover"
      />
    </div>
  );
}
