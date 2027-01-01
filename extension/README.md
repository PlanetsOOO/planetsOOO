# Orbit Screensaver — MV3 Extension

Chrome screensaver extension for the PlanetsOOO scenic tour.

## What It Does

- Uses `chrome.idle` to detect inactivity.
- Opens planets.ooo with **full flight** when reachable; otherwise falls back to packaged `screensaver-react.html` offline flight (included for every install — no paid unlock).
- Requests window fullscreen with `chrome.windows.update(windowId, { state: "fullscreen" })`.
- In PlanetsOOO mode, any input closes before flight except the configured
  flight key. After flight starts, the configured exit key closes the tab.
- Flight mode input is treated as intentional control input, not activity that
  closes the screensaver.
- During extension-launched flight mode, a faint top-right speed tracker is
  rendered by the extension content script.
- After 15 seconds of idle flight mode, PlanetsOOO returns to scenic tour mode.
- Idle timeout is configurable in the popup.

## Local Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select this `extension/` folder
5. Use **Preview** from the popup

## Files

- `manifest.json` — Manifest V3 config (dev: includes localhost for `npm run dev`)
- `manifest.store.json` — Chrome Web Store variant (planets.ooo only; no localhost)
- `background.js` — idle detection, fullscreen window control
- `screensaver-react.html/js/css` — packaged offline React explorer (full flight)
- `screensaver.css` — shared offline page chrome
- `offline-app/` — source for the React offline bundle
- `textures/` — low-resolution local planet textures used offline
- `popup.html/js/css` — compact settings, preview, and close UI

## Notes

Chrome window fullscreen is controlled by the browser/OS. On macOS, toolbar visibility can still be affected by Chrome's fullscreen toolbar settings.
Chrome can only target displays that the OS exposes as separate displays. If
monitors are mirrored in macOS, change them to extended display in System
Settings before selecting multiple monitors in Orbit.
Orbit uses one selected display by default. Enable **Use all selected displays**
only when you intentionally want one screensaver window per display.
Chrome's fullscreen notice, including the Esc hint, is browser-owned UI and
cannot be hidden by an extension. The extension avoids unnecessary repeat
fullscreen requests so that notice is shown as little as Chrome allows.

Online and offline both probe planets.ooo first. The packaged React page requests an online upgrade when connectivity returns.

Regenerate the offline bundle after editing `offline-app/main.tsx`:

```bash
npm run build:extension-offline
```

Package for Chrome Web Store upload (uses `manifest.store.json`):

```bash
npm run package:extension
```

For a dev zip that retains localhost permissions:

```bash
npm run package:extension:dev
```

## Privacy policy

Store listing links to:

**https://www.planets.ooo/privacy**

Source: `src/app/privacy/page.tsx` — update `LAST_UPDATED` when practices change.

Paid Chrome Premium and extension OAuth are retired. Full flight ships with every install. Account linking uses the planets.ooo website and an install id (`premiumIdentity.js`), not Google identity permissions.

## Chrome Web Store listing

### Detailed description (paste into Store listing)

```
Orbit Screensaver turns idle time into a fullscreen tour of the Solar System.

When your computer has been quiet for a few minutes, Orbit opens a cinematic 3D scene on the display you choose. Return to work with any key, click, or trackpad movement—or stay a moment and explore.

What’s included (free for every download)
Scenic idle tour when you’re online, plus a packaged offline solar system explorer with full flight controls (WASD, pointer-look, lightspeed, labels, and speed HUD). No paid unlock.

Controls
Before flight: any input dismisses the screensaver.
In flight: press your flight key (default `) to explore; use your exit key to leave flight or close. WASD move · mouse look · Shift+W lightspeed · Space brake · L labels · O orbit paths · Esc exit flight.

Orbit runs when Chrome detects idle time—it does not wake your PC from sleep.

Privacy: https://www.planets.ooo/privacy

Credits: Planetary textures in the offline package from Solar System Scope (visualization). Orbital data uses public NASA/JPL-style ephemeris. NASA imagery and science materials are used under NASA media guidelines; NASA does not endorse this product.
```

### Upload new version

1. Package: `npm run package:extension` → `dist/orbit-screensaver-X.Y.Z.zip`
2. [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) → your item → **Package** → **Upload new package**
3. **Store listing** → paste the detailed description above (remove Basic / Premium / $2.99 copy)
4. **Privacy practices** tab: single purpose, data use, link `https://www.planets.ooo/privacy`
5. **Permission justifications** (paste into dashboard):

**idle**
```
Used only to detect when the computer has been idle so Orbit can open the fullscreen Solar System screensaver. It does not run while you are actively using the computer and does not wake the PC from sleep.
```

**storage**
```
Stores screensaver preferences locally in Chrome (idle timeout, display selection, flight/exit keys, and related settings). Data stays on the device unless you choose to link the extension to a planets.ooo account for optional Online features.
```

**tabs**
```
Used to open, find, and close the Orbit screensaver tabs/windows when idle starts or when you dismiss the screensaver. It does not read or modify the content of your other browsing tabs.
```

**system.display**
```
Used so you can choose which monitor(s) show the fullscreen screensaver when more than one display is connected.
```

**Host permission: https://www.planets.ooo/* and https://planets.ooo/**
```
Allows the extension to open the hosted Orbit scenic tour / explorer when online, and to talk to planets.ooo for optional account linking. Offline scenic and flight use packaged pages and do not require this host when the network is unavailable.
```

**Remote code / remote hosted code** (if asked): none — packaged scripts only; planets.ooo pages run in normal browser tabs.

Permissions intentionally **not** requested: `identity` / `identity.email` / OAuth (paid Premium restore retired; account link uses the planets.ooo website).

### Move from unlisted to listed

1. After the new version passes review, open **Distribution** → **Visibility**
2. Change from **Unlisted** to **Public** (or **Private** if using a Google Group)
3. Complete **Store listing**: description, 1280×800 screenshots (at least one), 440×280 promo tile, category **Fun**
4. Submit for **listing review** if prompted (policy + metadata, separate from package review)

### Post-launch checks

- Preview → scenic or flight without checkout
- Offline fallback: disable network → Preview still opens packaged flight
- `ALLOW_ADMIN_PREMIUM_OVERRIDE` is `false` in uploaded zip (`background.js` / `popup.js`)
