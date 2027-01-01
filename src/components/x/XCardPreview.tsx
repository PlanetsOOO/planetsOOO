"use client";

import { useState } from "react";
import { X_CARD_THUMBNAIL } from "@/lib/xEmbed";

const SANDBOX =
  "allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts allow-presentation";
const ALLOW = "autoplay; fullscreen; web-share";

export function XCardPreview() {
  const [playing, setPlaying] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const size = narrow ? 320 : 360;

  return (
    <main className="min-h-screen bg-black px-4 py-4 text-zinc-200">
      <div className="mx-auto max-w-[640px]">
        <p className="text-xs uppercase tracking-[0.22em] text-zinc-500">
          Local X card preview
        </p>
        <h1 className="mt-1 text-base text-zinc-100">Orbit, playable in the post</h1>
        <p className="mt-1 text-xs leading-5 text-zinc-400">
          Press play, click the card, then move to look. Fullscreen is in the player. WASD fly, ← → roll, Shift boost, Shift+F ludicrous, O orbits, L labels.
        </p>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setNarrow(false)}
            className={`rounded-full px-3 py-1 text-xs ${
              narrow ? "text-zinc-500" : "bg-zinc-800 text-zinc-100"
            }`}
          >
            Desktop card
          </button>
          <button
            type="button"
            onClick={() => setNarrow(true)}
            className={`rounded-full px-3 py-1 text-xs ${
              narrow ? "bg-zinc-800 text-zinc-100" : "text-zinc-500"
            }`}
          >
            Phone card
          </button>
        </div>

        <article
          className="mt-4 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950"
          style={{ width: "100%", maxWidth: size }}
        >
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="h-9 w-9 rounded-full bg-zinc-700" />
            <div>
              <p className="text-sm text-zinc-100">Orbit</p>
              <p className="text-xs text-zinc-500">planets.ooo</p>
            </div>
          </div>
          <p className="px-4 pb-3 text-sm text-zinc-300">
            Fly the solar system from this post.
          </p>
          <div
            className="relative bg-[#030508]"
            style={{ width: "100%", aspectRatio: "1 / 1" }}
          >
            {playing ? (
              <iframe
                title="Orbit X player"
                src="/embed"
                sandbox={SANDBOX}
                allow={ALLOW}
                allowFullScreen
                className="absolute inset-0 h-full w-full border-0"
              />
            ) : (
              <button
                type="button"
                onClick={() => setPlaying(true)}
                className="absolute inset-0 flex items-end justify-end p-3"
                aria-label="Play Orbit"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={X_CARD_THUMBNAIL}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-sky-500 text-lg text-white">
                  ▶
                </span>
              </button>
            )}
          </div>
        </article>
      </div>
    </main>
  );
}
