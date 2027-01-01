"use client";

import { useEffect, useState } from "react";

/** True while the page tab is visible — used to pause WebGL when hidden. */
export function useDocumentVisible(): boolean {
  // Always start `true` so SSR and the first client paint match; sync after mount.
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const sync = () => setVisible(!document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  return visible;
}
