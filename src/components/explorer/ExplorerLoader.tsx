"use client";

import dynamic from "next/dynamic";

const ExplorerClient = dynamic(
  () =>
    import("@/components/explorer/ExplorerClient").then(
      (m) => m.ExplorerClient,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-screen w-full bg-[#030508]"
        aria-busy="true"
        aria-label="Loading Orbit"
      />
    ),
  },
);

/** Client-only shell — `ssr: false` is not allowed in Server Components. */
export function ExplorerLoader() {
  return <ExplorerClient />;
}
