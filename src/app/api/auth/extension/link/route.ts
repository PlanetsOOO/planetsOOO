import { NextResponse } from "next/server";
import { CHROME_EXTENSION_ID_RE, UUID_RE } from "@/lib/premium/validation";
import {
  getWebSession,
  issueExtensionSessionToken,
} from "@/lib/multiplayer/access";
import { linkExtensionInstall } from "@/lib/entitlements/store";
import { getUserById } from "@/lib/entitlements/store";
import {
  signExtensionLinkChallenge,
  verifyExtensionLinkChallenge,
} from "@/lib/auth/extensionLinkChallenge";
import {
  clientIpFromRequest,
  rateLimit,
  rateLimitResponse,
} from "@/lib/security/rateLimit";
import { accountsApiGuard } from "@/lib/featureGate";

export const runtime = "nodejs";

interface LinkBody {
  extensionId?: string;
  installId?: string;
  csrfToken?: string;
}

/** Issue a short-lived CSRF challenge for the confirm-link UI. */
export async function GET(request: Request) {
  const blocked = accountsApiGuard();
  if (blocked) return blocked;
  const session = await getWebSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const limited = rateLimit({
    key: `ext-link-challenge:${session.userId}:${clientIpFromRequest(request)}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec);

  const url = new URL(request.url);
  const extensionId = url.searchParams.get("extensionId")?.trim() ?? "";
  const installId = url.searchParams.get("installId")?.trim() ?? "";
  if (!CHROME_EXTENSION_ID_RE.test(extensionId)) {
    return NextResponse.json({ error: "Invalid extension id." }, { status: 400 });
  }
  if (!UUID_RE.test(installId)) {
    return NextResponse.json({ error: "Invalid install id." }, { status: 400 });
  }

  const csrfToken = signExtensionLinkChallenge({
    userId: session.userId,
    extensionId,
    installId,
  });

  return NextResponse.json({
    csrfToken,
    extensionId,
    installId,
    email: session.email,
  });
}

export async function POST(request: Request) {
  const blocked = accountsApiGuard();
  if (blocked) return blocked;
  const session = await getWebSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const limited = rateLimit({
    key: `ext-link:${session.userId}:${clientIpFromRequest(request)}`,
    limit: 10,
    windowMs: 60_000,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec);

  let body: LinkBody;
  try {
    body = (await request.json()) as LinkBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const extensionId = body.extensionId?.trim() ?? "";
  const installId = body.installId?.trim() ?? "";
  const csrfToken = body.csrfToken?.trim() ?? "";
  if (!CHROME_EXTENSION_ID_RE.test(extensionId)) {
    return NextResponse.json({ error: "Invalid extension id." }, { status: 400 });
  }
  if (!UUID_RE.test(installId)) {
    return NextResponse.json({ error: "Invalid install id." }, { status: 400 });
  }
  if (
    !verifyExtensionLinkChallenge(csrfToken, {
      userId: session.userId,
      extensionId,
      installId,
    })
  ) {
    return NextResponse.json(
      { error: "Invalid or expired link confirmation. Refresh and try again." },
      { status: 403 },
    );
  }

  const user = await getUserById(session.userId);
  if (!user) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  await linkExtensionInstall({
    extensionId,
    installId,
    userId: user.id,
    linkedAt: Date.now(),
  });

  const extensionSession = issueExtensionSessionToken({
    userId: user.id,
    email: user.email,
    extensionId,
    installId,
  });

  return NextResponse.json({
    ok: true,
    extensionSession,
    userId: user.id,
    email: user.email,
  });
}
