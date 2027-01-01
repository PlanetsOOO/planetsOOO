import { NextResponse } from "next/server";
import { parseTourPlan, TOUR_PROMPT_MAX, tourTargetCatalog } from "@/lib/ai/tourPlan";
import { requireLearningAccess } from "@/lib/entitlements/requireLearning";
import {
  clientIpFromRequest,
  rateLimit,
  rateLimitResponse,
} from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const TOUR_SYSTEM_PROMPT = `You plan a short lesson tour inside a real-scale solar system explorer.

Return JSON only, no markdown:
{"label":"short title","visits":["earth","mars"]}

Rules:
- visits is an ordered list of 2 to 8 ids chosen only from this catalog: ${tourTargetCatalog()}.
- Use the id before the parenthesis, lowercase.
- Do not invent bodies, coordinates, distances, or dates.
- Prefer the bodies the user named. If they are vague, pick a short real sequence from the catalog.`;

export async function POST(request: Request) {
  const limited = rateLimit({
    key: `ai:tour:${clientIpFromRequest(request)}`,
    limit: 12,
    windowMs: 60_000,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec);

  const denied = await requireLearningAccess(request);
  if (denied) return denied;

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "AI tour planner not configured",
        hint: "Add XAI_API_KEY to .env.local (https://console.x.ai)",
      },
      { status: 503 },
    );
  }

  let body: { prompt?: string };
  try {
    body = (await request.json()) as { prompt?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const prompt = body.prompt?.trim() ?? "";
  if (!prompt || prompt.length > TOUR_PROMPT_MAX) {
    return NextResponse.json(
      { error: `Prompt must be 1–${TOUR_PROMPT_MAX} characters.` },
      { status: 400 },
    );
  }

  const model = process.env.XAI_MODEL ?? "grok-4-20-non-reasoning";
  const baseUrl = process.env.XAI_BASE_URL ?? "https://api.x.ai/v1";

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 220,
        messages: [
          { role: "system", content: TOUR_SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "xAI request failed", status: res.status },
        { status: 502 },
      );
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw = data.choices?.[0]?.message?.content?.trim() ?? "";
    const plan = parseTourPlan(raw);
    if (!plan) {
      return NextResponse.json(
        { error: "The lesson did not resolve to known bodies." },
        { status: 422 },
      );
    }

    return NextResponse.json({ label: plan.label, visits: plan.visits, model });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
