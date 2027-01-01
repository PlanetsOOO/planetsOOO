"use client";

import { useState } from "react";
import { X_CARD_THUMBNAIL } from "@/lib/xEmbed";

const SANDBOX =
  "allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts allow-presentation";
const ALLOW = "autoplay; fullscreen; web-share";

export function XCardPreview() {
  const [playing, setPlaying] = useState(false);

  return (
    <main className="min-h-screen bg-black px-4 py-8 text-zinc-200">
      <div className="mx-auto max-w-[960px]">
        <h1 className="text-lg text-zinc-100">Planets | Orbit Explorer</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-400">
          Press play to look around the solar system.
        </p>
        <p className="mt-1 text-xs leading-5 text-zinc-500">
          Click the view, then move to look. Fullscreen is in the player. WASD
          fly, ← → roll, Shift boost, Shift+F ludicrous, O orbits, L labels.
        </p>

        <article className="mt-6 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
          <div
            className="relative bg-[#030508]"
            style={{ width: "100%", aspectRatio: "16 / 9" }}
          >
            {playing ? (
              <iframe
                title="Planets | Orbit Explorer"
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
                aria-label="Play Planets | Orbit Explorer"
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
