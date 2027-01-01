/**
 * Orbit Online minor-body seed catalog — real NEAs and periodic comets, not
 * placeholders. Elements pulled from the NASA/JPL Small-Body Database (SBDB)
 * API (ssd-api.jpl.nasa.gov/sbdb.api, full-prec) on 2026-07-27.
 *
 * Convention differs from the planetary low-precision elements in
 * `lib/astronomy/ephemeris.ts` (which use L0/ϖ shorthand): these are the
 * standard osculating elements SBDB publishes directly — semi-major axis,
 * eccentricity, inclination, longitude of ascending node (Ω), argument of
 * periapsis (ω), and mean anomaly (M) at a stated Julian-date epoch. The
 * propagation math below mirrors `getHeliocentricPosition`'s rotation
 * formulas exactly (same ecliptic frame as the planets/Moon/ISS) — only the
 * element convention differs.
 *
 * Unperturbed two-body propagation from each object's epoch, same category
 * of approximation used for the planetary elements above; accuracy degrades
 * the further the simulation date drifts from the stated epoch.
 */

import * as THREE from "three";
import { auToUnits } from "@/lib/astronomy/scale";
import { julianDate } from "@/lib/astronomy/ephemeris";

export type MinorBodyKind = "asteroid" | "comet" | "artifact";

export interface MinorBodyElements {
  /** Semi-major axis (AU) */
  a: number;
  e: number;
  /** Inclination (deg) */
  i: number;
  /** Longitude of ascending node Ω (deg) */
  node: number;
  /** Argument of periapsis ω (deg) */
  argPeri: number;
  /** Mean anomaly M at epoch (deg) */
  meanAnomalyDeg: number;
  /** Osculating-element epoch (Julian date, TDB) */
  epochJd: number;
  periodDays: number;
}

/**
 * "truth" = real JPL SBDB elements (this file). "game" = authored fictional
 * content (`lib/online/gameNodes.ts`) — still real Keplerian mechanics, just
 * not claiming to be an observed object. See dual-catalog design in
 * `lib/online/trackables.ts`.
 */
export type MinorBodyOrigin = "truth" | "game";

/**
 * Proximity-reveal class for `lib/online/trackables.ts`/`proximityLabel.ts`.
 * Optional so existing entries need no changes — defaults to "rock" at the
 * trackables-registry mapping step. Kept as a local mini-union (not imported
 * from `lib/online/proximityLabel.ts`) so this shared truth+game shape
 * doesn't take a dependency on Online-only code.
 */
export type MinorBodyClass = "rock" | "hazardRock" | "fieldPocket";

export interface MinorBody {
  id: string;
  name: string;
  kind: MinorBodyKind;
  origin: MinorBodyOrigin;
  bodyClass?: MinorBodyClass;
  elements: MinorBodyElements;
}

/**
 * JPL SBDB, full-prec, fetched 2026-07-27:
 *   https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=<designation>&full-prec=true
 */
export const MINOR_BODIES: MinorBody[] = [
  {
    id: "433",
    name: "433 Eros",
    kind: "asteroid",
    origin: "truth",
    elements: {
      a: 1.458243716760167,
      e: 0.2228779627700761,
      i: 10.82854410314273,
      node: 304.2679713350896,
      argPeri: 178.9181319135911,
      meanAnomalyDeg: 62.51145501986792,
      epochJd: 2461200.5, // 2026-06-09 TDB
      periodDays: 643.1963890927677,
    },
  },
  {
    id: "101955",
    name: "101955 Bennu",
    kind: "asteroid",
    origin: "truth",
    elements: {
      a: 1.126391025894812,
      e: 0.2037450762416414,
      i: 6.03494377024794,
      node: 2.06086619569642,
      argPeri: 66.22306084084298,
      meanAnomalyDeg: 101.703952002457,
      epochJd: 2455562.5, // 2011-01-01 TDB
      periodDays: 436.6487281120201,
    },
  },
  {
    id: "25143",
    name: "25143 Itokawa",
    kind: "asteroid",
    origin: "truth",
    elements: {
      a: 1.324052284342771,
      e: 0.2801776414987972,
      i: 1.620940810523569,
      node: 69.07449749929083,
      argPeri: 162.8409022415483,
      meanAnomalyDeg: 170.653905937934,
      epochJd: 2461200.5, // 2026-06-09 TDB
      periodDays: 556.4884171058932,
    },
  },
  {
    id: "99942",
    name: "99942 Apophis",
    kind: "asteroid",
    origin: "truth",
    elements: {
      a: 0.9223592206975018,
      e: 0.1911492279663492,
      i: 3.340996879880978,
      node: 203.8936514240762,
      argPeri: 126.6795706895841,
      meanAnomalyDeg: 175.3304026592739,
      epochJd: 2461200.5, // 2026-06-09 TDB
      periodDays: 323.5553366891694,
    },
  },
  {
    id: "1P",
    name: "1P/Halley",
    kind: "comet",
    origin: "truth",
    elements: {
      a: 17.92863504856923,
      e: 0.9679359956953211,
      i: 162.1905300439129,
      node: 59.09894720612437,
      argPeri: 112.2414314637764,
      meanAnomalyDeg: 274.3823371366792,
      epochJd: 2439875.5, // 1968-01-20 TDB
      periodDays: 27728.04608790421,
    },
  },
  {
    id: "2P",
    name: "2P/Encke",
    kind: "comet",
    origin: "truth",
    elements: {
      a: 2.219688710074586,
      e: 0.8477496967533629,
      i: 11.41227811179314,
      node: 334.1935846036774,
      argPeri: 187.1342463695676,
      meanAnomalyDeg: 243.1260693210057,
      epochJd: 2459847.5, // 2022-09-25 TDB
      periodDays: 1207.915450927171,
    },
  },
];

const DEG = Math.PI / 180;

function normalizeDegrees(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function solveKepler(meanAnomalyRad: number, e: number): number {
  let E = meanAnomalyRad;
  for (let i = 0; i < 12; i++) {
    const dE = (E - e * Math.sin(E) - meanAnomalyRad) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  return E;
}

/**
 * Heliocentric ecliptic position (same frame as getHeliocentricPosition) in
 * scene units (1 unit = 1,000 km).
 */
export function getMinorBodyHeliocentricPosition(
  body: MinorBody,
  date: Date,
  target: THREE.Vector3,
): THREE.Vector3 {
  const el = body.elements;
  const days = julianDate(date) - el.epochJd;
  const M = normalizeDegrees(el.meanAnomalyDeg + (360 / el.periodDays) * days) * DEG;

  const E = solveKepler(M, el.e);
  const sinE = Math.sin(E);
  const cosE = Math.cos(E);
  const rAu = el.a * (1 - el.e * cosE);
  const trueAnomaly = Math.atan2(
    Math.sqrt(1 - el.e * el.e) * sinE,
    cosE - el.e,
  );

  const u = trueAnomaly + el.argPeri * DEG;
  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const cosNode = Math.cos(el.node * DEG);
  const sinNode = Math.sin(el.node * DEG);
  const cosI = Math.cos(el.i * DEG);
  const sinI = Math.sin(el.i * DEG);

  const xEcl = rAu * (cosNode * cosU - sinNode * sinU * cosI);
  const yEcl = rAu * (sinNode * cosU + cosNode * sinU * cosI);
  const zEcl = rAu * sinU * sinI;

  const scale = auToUnits(1);
  target.x = xEcl * scale;
  target.y = yEcl * scale;
  target.z = zEcl * scale;
  return target;
}
