import { NextResponse } from "next/server";
import { getEffectiveSubscriptionForUser } from "@/lib/auth/effectiveSubscription";
import { isEmailVerified } from "@/lib/auth/emailVerification";
import { getUserById } from "@/lib/entitlements/store";
import { hasLearningAccess } from "@/lib/entitlements/tiers";
import { tierPreviewFromRequest } from "@/lib/entitlements/tierPreview";
import { getWebSession } from "@/lib/multiplayer/access";
import { accountsEnabled } from "@/lib/featureFlags";

function denied(): NextResponse {
  return NextResponse.json(
    { error: "Learning subscription required." },
    { status: 403 },
  );
}

/**
 * Learning+ gate for AI lesson routes.
 * Dev `x-orbit-tier-preview` stands in for a subscription. Production uses
 * the verified session only.
 */
export async function requireLearningAccess(
  request: Request,
): Promise<NextResponse | null> {
  // Public explorer while accounts are off: Guide and tour planner stay available.
  if (!accountsEnabled()) return null;

  const preview = tierPreviewFromRequest(request);
  if (preview) {
    return hasLearningAccess({ active: true, tier: preview }) ? null : denied();
  }

  const session = await getWebSession();
  if (!session) return denied();

  const user = await getUserById(session.userId);
  if (!user || !isEmailVerified(user)) return denied();

  const effective = await getEffectiveSubscriptionForUser(user.id);
  if (!hasLearningAccess({ active: effective.active, source: effective.source })) {
    return denied();
  }
  return null;
}
