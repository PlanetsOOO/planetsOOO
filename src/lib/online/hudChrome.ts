/**
 * Orbit Online cockpit chrome geometry.
 * Frame border and L-braces share the same inset; HUD text / menus sit one step inside.
 */
export const onlineHudChrome = {
  /** Thin rectangular frame — matches corner brace origins. */
  frame: "absolute inset-6 rounded-sm border border-cyan-300/10",
  braceSize: "h-8 w-8",
  braceTL: "absolute left-6 top-6 border-l border-t border-cyan-300/35",
  braceTR: "absolute right-6 top-6 border-r border-t border-cyan-300/35",
  braceBL: "absolute bottom-6 left-6 border-b border-l border-cyan-300/35",
  braceBR: "absolute bottom-6 right-6 border-b border-r border-cyan-300/35",
  /** Top-left status (date / district / peacetime). */
  status: "absolute top-9 left-9",
  /** Right options control. */
  menuRight: "fixed top-9 right-9 z-50",
  /** Left account rail — clears the three-line status block. */
  menuLeft: "fixed top-24 left-9 z-50",
  /** Speed readout — same top as status/options, inset from the options button. */
  speed: "fixed top-9 right-20 z-40",
  /** Collision lamp under the right column. */
  collisionLamp: "absolute right-9 top-24",
  /** Craft systems panel / edge rail. */
  systemsPanel: "absolute bottom-9 left-9",
  systemsRail: "absolute bottom-9 left-6",
  /** Prospecting scan readout — mirrors systemsPanel on the right. */
  scanReadout: "absolute bottom-9 right-9",
} as const;
