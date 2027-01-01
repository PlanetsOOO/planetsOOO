"use client";

import { useFrame } from "@react-three/fiber";
import { useExplorer } from "@/context/ExplorerContext";
import { RENDER_FRAME_PRIORITY } from "@/lib/renderFramePriority";
import { tickSimulation } from "@/lib/simulationTime";
import { isXCardOpeningFrozen } from "@/lib/xEmbed";

/** Advances the shared UTC simulation clock each frame. */
export function SimulationClock() {
  const { paused, speed } = useExplorer();

  useFrame(() => {
    tickSimulation(paused || isXCardOpeningFrozen(), speed);
  }, RENDER_FRAME_PRIORITY.simulation);

  return null;
}
