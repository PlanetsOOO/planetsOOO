import { NextResponse } from "next/server";
import { listLeaderboard } from "@/lib/entitlements/store";
import { multiplayerApiGuard } from "@/lib/featureGate";

export const runtime = "nodejs";

export async function GET() {
  const blocked = multiplayerApiGuard();
  if (blocked) return blocked;
  const entries = await listLeaderboard(20);
  return NextResponse.json({ entries });
}
