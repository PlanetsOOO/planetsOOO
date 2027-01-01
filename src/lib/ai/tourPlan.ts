import {
  isNavTargetId,
  NAV_TARGETS,
  type NavTargetId,
} from "@/data/navigationTargets";

export const TOUR_PROMPT_MAX = 280;
export const TOUR_VISITS_MIN = 2;
export const TOUR_VISITS_MAX = 8;

export interface TourPlan {
  label: string;
  visits: NavTargetId[];
}

export function tourTargetCatalog(): string {
  return NAV_TARGETS.map((target) => `${target.id} (${target.name})`).join(", ");
}

/** Drop unknown ids and adjacent duplicates. Null when fewer than two remain. */
export function sanitizeTourVisits(raw: unknown): NavTargetId[] | null {
  if (!Array.isArray(raw)) return null;
  const visits: NavTargetId[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const id = item.trim().toLowerCase();
    if (!isNavTargetId(id)) continue;
    if (visits[visits.length - 1] === id) continue;
    visits.push(id);
    if (visits.length >= TOUR_VISITS_MAX) break;
  }
  return visits.length >= TOUR_VISITS_MIN ? visits : null;
}

export function parseTourPlan(raw: string): TourPlan | null {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let parsed: { label?: unknown; visits?: unknown };
  try {
    parsed = JSON.parse(trimmed.slice(start, end + 1)) as {
      label?: unknown;
      visits?: unknown;
    };
  } catch {
    return null;
  }
  const visits = sanitizeTourVisits(parsed.visits);
  if (!visits) return null;
  const label =
    typeof parsed.label === "string" && parsed.label.trim()
      ? parsed.label.trim().slice(0, 80)
      : "Lesson";
  return { label, visits };
}
