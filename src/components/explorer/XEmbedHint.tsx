"use client";

import { useEffect, useState } from "react";
import { useExplorer } from "@/context/ExplorerContext";
import { useCoarsePointer } from "@/hooks/useCoarsePointer";

/** In-frame controls hint. Hidden after click-in; returns when the cursor leaves. */
export function XEmbedHint() {
  const { navigationActive } = useExplorer();
  const coarse = useCoarsePointer();
  const [pointerInside, setPointerInside] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const enter = () => setPointerInside(true);
    const leave = () => setPointerInside(false);
    const onOut = (event: PointerEvent | MouseEvent) => {
      const next = event.relatedTarget;
      if (!(next instanceof Node) || !root.contains(next)) {
        setPointerInside(false);
      }
    };
    root.addEventListener("pointerenter", enter);
    root.addEventListener("pointerleave", leave);
    root.addEventListener("pointerdown", enter);
    root.addEventListener("mouseleave", leave);
    document.addEventListener("mouseleave", leave);
    window.addEventListener("pointerout", onOut);
    window.addEventListener("mouseout", onOut);
    return () => {
      root.removeEventListener("pointerenter", enter);
      root.removeEventListener("pointerleave", leave);
      root.removeEventListener("pointerdown", enter);
      root.removeEventListener("mouseleave", leave);
      document.removeEventListener("mouseleave", leave);
      window.removeEventListener("pointerout", onOut);
      window.removeEventListener("mouseout", onOut);
    };
  }, []);

  if (coarse || (navigationActive && pointerInside)) return null;

  return (
    <p className="pointer-events-none absolute left-3 top-3 z-30 max-w-[min(70%,28rem)] font-mono text-[10px] leading-4 text-zinc-400">
      Click, then move to look. WASD fly. ← → roll. Shift boost. Shift+F
      ludicrous. O orbits. L labels.
    </p>
  );
}
