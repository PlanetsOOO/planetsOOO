# Orbit product vision

North star for PlanetsOOO / Orbit. Implementation status lives in [ENTITLEMENTS.md](./ENTITLEMENTS.md).

## Core

An **accurate, real-time solar system simulator**. Simulation owns truth: JPL Horizons, Keplerian elements, ISS TLE — not AI inventing live positions. Imagine / Guide may enhance teaching and atmosphere, but never replace ephemeris.

## Free forever floor

Always available without a paid subscription:

- Web explorer on [planets.ooo](https://www.planets.ooo) — browse and basic flight
- Orbit Screensaver — scenic idle **and** full offline / manual flight for every Chrome Web Store install (no paid unlock)

Paid tiers **upgrade** this floor; they do not replace it.

## Chrome extension

**Orbit Screensaver** ships full flight with the free download. Extension multiplayer (when shipped) still requires a Gaming-level account plus a linked install — not a separate extension purchase.

## Three paid subscription tiers

Revenue from each tier is intended to expand simulation accuracy and product depth **for that tier’s experience**.

| Tier | Name | Focus | Direction (examples) |
|------|------|--------|----------------------|
| **1** | **Learning** | Education | Advanced trip routing, fully equipped / upgraded Guide, learning unlocks and overlays |
| **2** | **Gaming** | Orbit Online | Online multiplayer, factions/sessions, robust campaign story |
| **3** | **Enterprise** | Mission-grade sim | Advanced physics, denser object tracking, manned and unmanned mission tooling |

Higher tiers include lower-tier web capabilities once products exist (Enterprise ⊃ Gaming ⊃ Learning ⊃ Free floor). Stripe Price IDs and feature flags are **not** wired yet; see milestones in ENTITLEMENTS.md.

## Principles

1. **Simulation owns truth** — positions and orbits from authoritative data sources.
2. **Imagine is effect / teaching only** — never celestial body shapes as “truth.”
3. **Free floor stays free** — Learning / Gaming / Enterprise are upgrades.
4. **Tier revenue funds that tier’s robustness** — Learning → guide/routing fidelity; Gaming → Online/campaign; Enterprise → physics and tracking.
5. **Ship small** — document the matrix before gating features and adding Stripe products.

## Account language today

Until Stripe products exist:

- Logged-in, no paid sub → **Free**
- Admin whitelist (e.g. `contact@planets.ooo`) with Online/multiplayer access → **Gaming (complimentary)** for internal testing
- Future Stripe Learning / Gaming / Enterprise → labeled by product once `tier` is on subscription records
