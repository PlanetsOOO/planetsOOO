# Orbit entitlement matrix

Product north star: [PRODUCT_VISION.md](./PRODUCT_VISION.md).

## Tiers

| Tier | Product | Payment | Where it works | Status |
|------|---------|---------|----------------|--------|
| **Free** | Web explorer + Orbit Screensaver (scenic + full flight) | Free | `planets.ooo`, Chrome Web Store extension | **Shipped** |
| **Learning** | Education unlocks (routing, Guide, learning overlays) | Recurring (Stripe) | Web account | **Planned** |
| **Gaming** | Orbit Online multiplayer + campaign | Recurring (Stripe) or admin whitelist | Web `/?online=1`, `/?multiplayer=1` | **Partial** — Online demo + admin complimentary; campaign / Stripe Gaming product planned |
| **Enterprise** | Mission-grade sim (physics, trackables, missions) | Recurring (Stripe) | Web (and later integrations) | **Planned** |
| **Extension + Gaming** | Extension multiplayer | Gaming account + linked install | Extension when online | **Planned** (gates documented; full UX later) |

## Rules

- Solo extension flight is **included free** with every Chrome Web Store install (paid Premium retired).
- Web Online / multiplayer requires **verified email** and **Gaming-level** access (today: admin whitelist or future Stripe Gaming; demo entry still requires login).
- Extension multiplayer requires a **linked planets.ooo account** and **Gaming-level** subscription (not a separate extension purchase).
- Offline extension flight remains solo; multiplayer UI is disabled without network.
- **Learning menu gates (web):** Tour planner + Guide appear in the right Options menu only with Learning+ access (today: any active Gaming complimentary / Stripe sub). Free web menu keeps search, scenic tour, orbits/labels/constellations/pause.
- Enterprise feature gates are **not** enforced in code yet.

## Access checks (current)

| Check | API / storage |
|-------|----------------|
| Extension flight | Always on for packaged installs (no purchase gate) |
| Web session | HttpOnly `orbit_session` cookie (email must be verified) |
| Effective “subscribed” / Gaming complimentary | `getEffectiveSubscriptionForUser` — admin whitelist or Stripe row (`active` / `trialing`) |
| Online demo | `/api/online/access` — verified login; `demo: false` when subscription active |
| Extension account link | `chrome.storage.local.orbitExtensionSession` + install link in entitlements DB |

## Account UI labels (current)

| Effective access | Label shown |
|------------------|-------------|
| Not logged in / no active sub | Free |
| Admin whitelist | Gaming (complimentary) |
| Stripe active (generic until tier field exists) | Gaming |
| Future `tier: learning` | Learning |
| Future `tier: enterprise` | Enterprise |

## Verification

| Check | Detail |
|-------|--------|
| Email verify | Signed link + durable Blob entitlements (`BLOB_STORE_ID`) |
| Extension link | `/auth/extension` + install id (for Online / account features) |

## Later milestones

- **M1 Learning:** Stripe Price + `tier: learning` on subscription records; feature flags for routing / Guide unlocks  
- **M2 Gaming:** Stripe Gaming product; Online/campaign gates; replace generic active sub with `tier: gaming`  
- **M3 Enterprise:** Stripe Enterprise product + advanced sim capabilities  
- Map entitlement `subscriptions` to `tier: learning \| gaming \| enterprise`

## Flight mode checklist (extension)

1. Enter flight → move/look → 15s idle returns to scenic  
2. Exit key / Escape → scenic tour (screensaver stays open)  
3. **L** toggles labels; default off in flight  
4. **O** toggles orbit paths; default off in flight  
5. Reticle on label + click → travels; still in flight mode  
6. During transit: click canvas → look works; reticle visible  
7. During transit: **WASD** → manual flight, still in flight mode  
8. Random input in flight → does **not** close screensaver  
