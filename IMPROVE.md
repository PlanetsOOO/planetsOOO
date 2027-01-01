# Self-Improvement Protocol

One file. No registers, no IDs, no weekly forms. Use this when something feels off—or before you start the next feature.

---

## The loop (≈15 minutes)

```
Notice → Change one thing → Check → Keep or drop
```

| Step | Question | Output |
|------|----------|--------|
| **Notice** | What actually bothered me? (UX, accuracy, perf, AI output) | One sentence |
| **Change** | What is the *smallest* fix or experiment? | One PR-sized change |
| **Check** | How do I know it helped? | A quick test you can repeat |
| **Keep or drop** | Did it work? | One line in the log below |

**Rule:** One improvement at a time. Finish the loop before starting the next.

---

## When to run

- **Trigger:** Bug, awkward UX, wrong AI behavior, or “this feels frozen/wrong”
- **Before coding:** Read “Hard rules” + last 2 log entries (2 min)
- **After coding:** If you changed behavior, add a log line (1 min)

No scheduled reviews unless *you* want them. This protocol is event-driven, not calendar-driven.

---

## Hard rules (this project)

These came from real failures—don’t relitigate without a strong reason.

1. **Simulation owns truth** — Planet/object positions from JPL Horizons, Keplerian elements, ISS TLE. Not Grok.
2. **Imagine owns effects only** — Star streaks, dust, motion blur during transit/lightspeed. Never planets, moons, or fixed silhouettes on screen. **Exception:** Earth landing cinematics use real satellite imagery + DEM tiles (simulation owns final surface position); cached per map cell in `public/data/landings/`.
3. **Tours observe, not just fly** — Multi-stop trips should dwell at each body (`tourTiming.ts`), not snap to the next leg.
4. **Ship small** — Prefer a focused diff over a new framework or doc tree.

---

## Repeatable checks (pick one per loop)

Use the same check every time for that category so you build intuition.

| Category | Quick check |
|----------|-------------|
| **Accuracy** | Compare one fact or distance to [Horizons](https://ssd.jpl.nasa.gov/horizons/app.html) or NASA Fact Sheet |
| **Flight / tour** | Run one tour preset end-to-end; note cruise vs observe time |
| **Imagine** | Idle view: no overlay. Autopilot transit: subtle effects only, no body shapes |
| **Perf** | Fly near Jupiter; no sustained frame stutter in devtools |
| **AI guide** | Ask something with a known answer; verify it doesn’t invent live positions |

---

## Asking AI for help (Cursor / Grok)

Paste this shape—it beats ISO templates:

```
Self-improvement loop for PlanetsOOO:

Notice: [one sentence]
Hard rules: simulation owns truth; Imagine effect-only; tours dwell.

Suggest ONE small change (file + approach). No new process docs.
How should I verify it worked?
```

For debugging:

```
Notice: [symptom]
Already tried: [if anything]
Repro: [steps]

Root cause + smallest fix. Respect IMPROVE.md hard rules.
```

---

## Session log

Keep the last ~10 entries. Delete rows that no longer teach you anything.

| Date | Noticed | Changed | Result (keep/drop) |
|------|---------|---------|-------------------|
| 2026-05-22 | Imagine showed fixed planet silhouettes | Effect-only prompts; overlay only in transit | **Keep** |
| 2026-05-22 | Route planner skipped observation | Tour dwell + scenic cruise | **Keep** |
| 2026-05-22 | Asteroid field inaccurate at scale | Removed field | **Keep** |
| 2026-05-22 | Heavy governance docs unused | Removed; this file instead | **Keep** |
| 2026-05-30 | Screensaver fullscreen could bounce during scenic changes | Guarded extension fullscreen recovery; removed tab-complete retry | Check idle preview through one leg change |
| 2026-05-31 | Screensaver flight key could leave scenic retry fighting WASD | Stop scenic retry after flight entry; mark extension flight mode | Check WASD after entering with configured key |
| 2026-05-31 | Publish screensaver options still exposed test internals | Hide source/URL, add display selection, flight idle scenic return | Check selected-display preview + 15s idle return |
| 2026-05-31 | Label key and scenic return felt wrong in screensaver | Let L pass through; resume scenic in-place from current POV | Check L toggle and 15s idle return |
| 2026-06-01 | Flight idle return could be reset by pointer-lock mouse noise | Ignore tiny mousemove events for screensaver flight idle | Check hands-off return after 15s |
| 2026-06-01 | Flight idle scenic return forced an incomplete orbit | Return through scenic transit from current POV | Check same-window transit after 15s |
| 2026-06-01 | Sun scenic orbit was too close and labels were ambiguous | Farther oversized-body standoff; labels only in screensaver flight | Check Sun focus and L in flight |
| 2026-06-01 | Scenic transition could appear as a new screensaver page | Rehydrate existing screensaver tabs before opening new ones | Check object transition without duplicate page |
| 2026-06-01 | Planet hover caused subtle magnification | Removed hover scale; kept hover highlighting | Check cursor hover on bodies |
| 2026-06-02 | Moon had hover-only label in screensaver | Use shared label toggle for Moon and screensaver L key | Check L shows all body labels |
| 2026-06-03 | Extension options were split out and flight exit closed screensaver | Moved settings into popup; exit/idle returns to scenic guard mode | Check popup settings and exit-key return |
| 2026-06-06 | Mouse/trackpad motion should not interrupt screensaver flight | Move/wheel exits scenic only; flight treats it as activity | Check scenic exit and flight pointer controls |
| 2026-06-07 | Offline fallback looked unlike the scenic tour | Packaged all-planets loop with online upgrade probe | Check offline preview then reconnect |
| 2026-06-08 | Offline fallback had placeholder artifacts and overlap | Sequential shadow-aware POV handoffs | Check offline preview through Sun-to-Neptune loop |
| 2026-06-08 | Extension flight needed quiet telemetry and readable labels | Extension speed overlay; overlap-only label staggering | Check extension flight + L labels |
| 2026-06-08 | Extension needs clear Basic vs Premium behavior | Basic gates flight; Premium link and controls list | Check popup + flight key in Basic |
| 2026-06-09 | Premium needed a payment path before accounts exist | Stripe Checkout + extension entitlement handoff | Check test checkout unlocks Premium |
| 2026-06-14 | Premium needed unique offline value | Packaged offline flight controls behind Premium gate | Check offline preview with Premium flight key |
| 2026-06-14 | Screensaver close could reveal a second stale window | Query and close every matching screensaver tab | Check one input closes all screensaver windows |
| 2026-06-16 | Premium offline ludicrous speed was not physical `100× c` | Reused canonical web `c` / ludicrous constants | Check offline Premium Shift+W+F HUD reaches `100× c` |
| 2026-06-16 | Trackpad look followed camera roll/bank | Counter-rotate look deltas by roll; handle wheel for two-finger trackpad | Bank with arrows, pan trackpad — look stays screen-aligned |
| 2026-06-16 | Reticle showed during scenic transit and Tab browse | Limit crosshair to pointer-lock manual flight only | Transit/scenic: no dot; click-to-fly: dot visible |
| 2026-06-16 | Extension needed native-grade stability and security | Sender validation, CSP, HEAD probe, pause WebGL when hidden | Preview/close only from trusted extension/screensaver paths |
| 2026-06-16 | three.js r183 deprecation spam in extension console | R3F `shadows="percentage"` + Clock compat shim before Canvas | chrome://extensions console stays clean on Preview |
| 2026-06-16 | **Milestone: Premium extension flight** | Pointer-lock flight, L-toggle labels, reticle label travel, transit look (click) + WASD interrupt, exit key/idle only | Reload extension; run 7-item flight checklist |
| 2026-07-06 | Offline React screensaver blank + exit dead | `process` polyfill + `next/link` shim in offline bundle; CSP-safe boot-error.js | `node scripts/verify-extension-react.mjs` after `npm run build:extension-offline` |
| 2026-07-19 | Need Online spine separate from Basic | `/online` login gate, factions, Online HUD, `?online=1` | Sign in → `/online` → pick faction → HUD + session |
| 2026-07-19 | Online needed spacecraft flight feel | Online FOV/thrust/look, cockpit HUD, no scenic autopilot | `/online` → click view → tighter flight |
| 2026-07-20 | Vercel ignore stripped `/extension` + `src/data` | Root-anchor `/extension/` `/data/`; `verify:extension-web` | `npm run verify:extension-web`; curl `/extension` |
| 2026-07-21 | Basic idle input didn’t close; page threw sendMessage without extId | Hosted close uses `extId`; content listeners sync | Store Basic idle: move/click closes window |
| 2026-07-21 | Need verified login + admin multiplayer without Stripe | Email verify + `ADMIN_SUBSCRIPTION_EMAILS` effective sub | Sign up contact@ → verify link → `/online` subscribed |
| 2026-07-21 | Need shared three-tier product language | PRODUCT_VISION + ENTITLEMENTS Free/Learning/Gaming/Enterprise; account labels | Docs + sidebar show Free / Gaming (complimentary) |
| 2026-07-21 | Free menu had Learning tools; account overlapped UTC HUD | Gate planner/Guide to Learning+; account rail `top-24` | Free menu: no planner/Guide; account below date/time |
| 2026-07-21 | Online ludicrous needed fuel limit + HUD | Warp fuel burst 5s / taper 10s / recharge 10s; thrust bar on F | Online: F drains bar; 1× Shift+W free |
| 2026-07-22 | Verify link leaked on webpage without inbox | No prod verifyUrl; hash-bound single-use token emailed only | Sign up without Resend: no page link; with Resend: inbox only |
| 2026-07-27 | Online throttle was computed but never shown; no bank cue; lamp didn't name threat | Power gauge (SpeedHud), roll-driven reticle bank, lamp names body + TTI, hotter roll/look | `/online`: roll shows in reticle, power bar reads at any thrust, lamp shows body+countdown |
| 2026-07-27 | Nearest-body telemetry only surfaced once impact was imminent; power bars had no numeric readout | Calm always-on SA line (body · range · closing/receding) in collision lamp slot; % text on power/fuel bars | `/online`: cruise past a planet — SA line reads before lamp fires; bars show numbers |
| 2026-07-27 | No proximity-only label mode existed; permanent-label bodies would've had to change to test it | `proximityLabel.ts` fade helper + standalone `OnlineTrackables.tsx` (2 TEMP demo markers near Mars), `BodyLabel.tsx` untouched | `/online`: L on, fly to Mars — demo marker label fades in ~40k km, out past it; planets/Moon/ISS unchanged |
| 2026-07-27 | TEMP demo trackables needed replacing with a real catalog before shipping | `data/minorBodies.ts`: 6 real JPL SBDB bodies (Eros, Bennu, Itokawa, Apophis, Halley, Encke) propagated via Kepler; `trackables.ts` now maps real catalog, `OnlineTrackables.tsx` untouched | Sanity-checked: today's r(AU) for all 6 falls within published q/ad bounds |
| 2026-07-27 | Peacetime prospect fantasy needed a first data+scan slice, not a mining loop | `resources.ts` table (4 of 6 bodies, spectral-type-grounded) + `R`-key `OnlineScanReadout.tsx`; Itokawa/Apophis deliberately unprofiled as the "poor" case | `/online`: R near Eros/Bennu/Halley/Encke shows deposits; R near Itokawa/Apophis shows "No deposits detected" |
| 2026-07-27 | Peacetime loop needed to prove out end-to-end, not stay data-only | `cargo.ts` + `colonyStock.ts` (local/session stub) + one depot per faction division (`depots.ts`/`OnlineDepots.tsx`) + hold-`E` `OnlineExtraction.tsx`; Craft systems panel shows Cargo/Colony stock | `/online`: hold E near Eros → cargo fills; fly to home depot → stock increases; leaving mid-hold stops extraction |
| 2026-07-27 | Sphere-shell district viz fought the orbit-ring mental model; real orbits too slow for scarcity motion | Flat ecliptic pie wedges only (sphere/meridian code deleted); `orbitTime.ts` 20,000× clock for minor+game nodes only (planets untouched); 6 fictional game nodes (`gameNodes.ts`) seeded per-district | O on: pie over rings, no sphere; Helios Relay (~1.5yr) crosses a wedge in single-digit minutes |
| 2026-07-27 | R-scan and auto-label used the same tight radius — scan revealed nothing new | Added wide `scanKm` tier to `proximityLabel.ts`; scan now has a dim "unidentified contact" ping outside label range; +2 misc `artifact`-kind nodes + 3 seeded ambient asteroid fields (`asteroidFields.ts`, non-interactive) | R far from a rock → range-only ping; close in → full survey; field members visibly orbit as one cloud |
| 2026-07-27 | New Online players dropped straight into faction-pick with no context or controls briefing | `OnlineOnboarding.tsx`: intro slate → colony pick (existing `FactionPicker`, untouched) → controls/objectives briefing, gated on `needsFaction` + client-only `tutorialSeen` flag | New login: intro→colony→tutorial→play; returning w/ faction: skips straight to tutorial-or-play |
| 2026-07-27 | Always-on asteroid-field point clouds read as wallpaper, no discovery | Fields now one `fieldPocket` trackable each (decorative cloud fades in only within proximity); +6 `hazardRock` nodes with real collision (`hazardCollision.ts`, parallel to `collision.ts`) + speed-gated survey + seeded daily abundance (`encounterAbundance.ts`) | Far from content: no debris wallpaper; fast approach to a hazard rock → collision warning; slow + R → abundance varies by rock/day |
| 2026-08-18 | Manual flight locked to world-up Euler; steep look only yawed around a pole | Quaternion 6DOF look (Elite FA-off / Freespace); Online skips idle/ISS orbit on arrival | `/online`: click-fly, loop over the top, fly away after a body click |
| 2026-08-18 | Warp skipped planet 4k/8k; size was only a speed trick | TTI prefetch + closing-speed governor (cap ∝ radius / dwell); hold blend until map ready | Warp at Earth: drop ~2s before 20×R, disc grows, 4k/8k swap if present |
| 2026-08-22 | Approach ladder had no 4k/8k on disk (SSS 4k 404) | `download-textures.sh`: fetch 8k majors+Moon, derive 4k via sips; ice giants stay 2k | `npm run textures`; warp Earth — visible 2k→4k→8k disc |
| 2026-08-22 | Globe 8k still soft near Earth; no depth-scaled tiles | Earth Mercator handoff below 2.8×R (GIBS BM→Esri), altitude→zoom, tighter Earth governor | Fly to Earth birds-eye — patch fills view, zoom climbs as altitude drops |
| 2026-08-22 | Earth approach flashed dark/blue until far side | Opaque globe; Fresnel atmosphere limb; surface tiles only below 2.2k km, camera-facing | Approach Earth: space disc → limb → surface overlay, no punch-through |
| 2026-08-22 | Need three clear Earth modes with dwell + GE surface feel | `earthFlightRegime`: atmosphere hard governor (~22s band), surface horizon thrust lock + floor | Warp at Earth → forced atmo dwell; below ~35 km W flies on horizon |
| 2026-08-23 | Earth approach orbit/repel: total-speed clamp + early atmo caps left tangential | Imminent-only radial entry corridor + min descent; Earth removed from approach closing caps; cloud deck + fog on commit | Warp at Earth: HUD shows entry corridor → atmosphere; POV descends, clouds scroll, no circularization |
| 2026-08-23 | Atmo flashy; transition too fast; need jet speeds not warp in air | Slow entry dwell; quiet limb; sparse clouds; tiles emerge early/slow; jet cruise ~1100 km/h, Shift×2 / F×5 | Enter Earth atmo: calm clouds+landscape, HUD jet speeds, Shift/F boost only |
| 2026-08-23 | Entry must work at any approach speed; need veil then surface depth LOD | Schedule closing cap (remain/dwell); overshoot-scaled brake; entry veil; surfaceBlend + continuous zoom/ring | Warp or crawl into Earth: corridor arms on time, veil, then z climbs with altitude |
| 2026-10-20 | Paid Chrome Premium blocked free downloads from full flight | Always-premium plan in extension; remove checkout CTA; docs/landing free | Package store zip; every install gets scenic + flight |
| 2026-10-20 | Store review asked for narrower permissions | Dropped identity/identity.email/oauth2; install-id only for account link | Upload 2.6.4 zip; permissions list has no identity |
| 2026-10-20 | Screensaver close could wipe multi-tab windows | Prefer tab close; ownedPopup only; stop discovering all planets.ooo tabs | Dismiss screensaver in multi-tab window — other tabs stay open |
| 2026-12-11 | Auth/AI/multiplayer gaps from security review | Fail-closed AUTH_SECRET; user-session cookies only; MP room gates; AI IP rate limits; extension-link CSRF confirm | Prod without AUTH_SECRET fails; unsubscribed curl to rooms → 403; AI spam → 429 |
| 2026-12-11 | Abandoned offline scenic/premium bundles and unused public assets | React-only offline package; drop Next SVGs, unused logo, imagineCache; keep web Premium routes | `build:extension-offline` + `package:extension --no-bump`; `verify:extension-web` still passes |
| 2026-12-11 | Learning needs a lesson the free tour does not offer | Dev `?tier=` preview; lesson prompt plans known bodies into `startRoute`; Guide speaks only on dwell from NASA data | `?tier=free` hides planner and tour API is 403; `?tier=learning` flies a lesson |
| 2026-12-22 | X player card needs flight without pointer lock | `/x` card preview + `/embed` player; drag-look, WASD, touch sticks, tilt; main site unchanged | Open `/x`, press play, drag and WASD inside the sandboxed frame |
| 2026-12-22 | X embed missed boost, ludicrous, orbits, and labels | Embed tracks F; speed HUD in card; hint lists Shift, Shift+F, O, L | `/x` play: Shift+W lightspeed, Shift+W+F ludicrous, O rings, L names |
| 2026-12-22 | Drag-to-look felt awkward in the X card | After click, mouse-move looks with a visible cursor; edge of frame keeps turning | `/x` play, click, move without holding; cursor stays visible |
| 2026-12-28 | X card look still died at the frame edge | Fullscreen button; wider quadratic edge turn; brief hold after leaving through an edge | `/x` play: Fullscreen fills the screen; rest on an edge and look continues |
| 2026-12-28 | ISS cluttered the default label and orbit groups | Hide ISS name and LEO ring unless search-focused; keep ISS in search; L/O still gate the focused label and ring | L+O on: no ISS until search ISS; then label/ring appear; search Earth hides them again |
| 2026-12-28 | X-frame warp HUD pulsed on turn and arrows did not roll | Measure warp speed from velocity length; hold warp off while the nose still closes on a drop; embed ← → roll | `/x` play: Shift+W holds `1.00× c` while turning; Shift+F holds `100× c`; ← → rolls Earth |
| 2026-12-28 | X-frame control hint stayed on screen after click-in | Hide the in-frame hint after click; restore it when the cursor leaves; drop edge-turn and touch-stick lines | `/embed` click: hint gone; leave frame: hint back; copy has no “Edges keep turning” or “Touch: stick.” |
| 2026-12-28 | Lightspeed died when facing the Sun from Earth | Drop warp only when velocity is aimed at the approached body; glancing Earth closure no longer caps Sun-bound flight | `/embed` face Sun: Shift+W recovers to `1.00× c`; Shift+F to `100× c`; face Earth still drops for approach |
| 2026-12-29 | X-frame flight still slowed near planets | Skip approach and Earth-entry slowdowns only on `/embed`; restore the main site's original approach behavior | `/embed` face Earth: Shift+W holds `1.00× c`; Shift+F holds `100× c` while turning |
| 2026-12-29 | X-frame opened without overlays and used the logo as its thumbnail | Default orbits and labels on for `/embed`; use a still of the site's opening Earth view as the X card image | `/x` shows Earth; play shows orbits and labels; O and L toggle them; `/` still opens with both off |
| 2026-12-29 | X-frame loaded 8K textures and Earth surface tiles | Cap `/embed` textures at 4K on desktop and 2K on touch; skip Earth tiles there; update the phone-testing dev origin | `/embed` loads 4K Earth on desktop and only 2K in touch emulation; `/` still loads 8K |
| 2026-12-29 | X-frame showed a blank screen while loading | Show the Earth thumbnail over `/embed` and fade it out once the scene has drawn | `/embed` with delayed textures holds the poster, then fades to the 3D view; the WebGL fallback also clears it |
| 2026-12-29 | X-frame phone controls hid L1 and could not leave ludicrous | Add X-only touch controls with a joystick/tilt switch and toggleable speed buttons; stop touch input from sticking in the key set | Touch-emulated `/embed`: stick flies and stops on release; 100× c and 1× c switch and exit to 0; tilt steers |
| 2026-12-30 | Centered X-frame labels could not start label flight, and the speed readout stayed up | Tap a centered label to travel there; hide the speed readout during label and route flights; stick thrust leaves that flight | Touch `/embed`: centered Earth brightens, tap flies in, speed hides, stick brings speed back; `/` label click hides speed too |
| 2027-01-01 | X card launch still exposed unfinished accounts and Online | Gate those features behind unset-off flags; match card title; drop preview label | `/x` HTML has player tags and no stream; `/login` and `?online=1` stay closed with flags unset |
| 2027-01-01 | Manual lightspeed felt throttled near planets | Leave approach governor off by default; keep Earth hard floor only | Shift+W / Shift+F hold full speed past planets; flag can restore the old slow-down |
| 2027-01-01 | X showed the player card as a compact square thumbnail | Switch player and card image to 16:9 with a new wide Earth still | `/x` tags use 1280×720 and `/x-card-wide.jpg`; `/embed` poster fills the wide frame |
| 2027-01-01 | Card still did not match the homepage opening shot | Freeze the homepage Earth spawn for the card and embed; crossfade poster to canvas | `/embed?capture=1` screenshot matches the poster; play fades into the live view |
| 2027-01-01 | Card still was a dark night-side speck | Closer sunward camera at a fixed daylight UTC; same view on embed first frame | `/x-card-earth.jpg` shows a lit Earth filling about half the frame |

---

## What we deliberately *don’t* do

- Issue registers, CAPA forms, or sprint ceremonies unless a problem repeats 3+ times
- Accuracy “scores” without a specific comparison
- Grok-generated ephemeris or planet art
- Production build heroics when `npm run dev` + `tsc` are enough for the current slice

If something keeps breaking after three loops, *then* consider a dedicated issue in GitHub—not before.
