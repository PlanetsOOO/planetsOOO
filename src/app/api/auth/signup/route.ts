import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { assertPasswordLength, hashPassword } from "@/lib/auth/password";
import {
  buildVerifyEmailUrl,
  issueEmailVerification,
  publicVerificationResponse,
} from "@/lib/auth/emailVerification";
import { sendVerificationEmail } from "@/lib/auth/sendEmail";
import { createUser, getUserByEmail } from "@/lib/entitlements/store";
import {
  clientIpFromRequest,
  rateLimit,
  rateLimitResponse,
} from "@/lib/security/rateLimit";
import { accountsApiGuard } from "@/lib/featureGate";

export const runtime = "nodejs";

interface SignupBody {
  email?: string;
  password?: string;
  marketingOptIn?: boolean;
}

export async function POST(request: Request) {
  const blocked = accountsApiGuard();
  if (blocked) return blocked;
  try {
    const limited = rateLimit({
      key: `auth:signup:${clientIpFromRequest(request)}`,
      limit: 8,
      windowMs: 60_000,
    });
    if (!limited.ok) return rateLimitResponse(limited.retryAfterSec);

    if (
      (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) &&
      !process.env.BLOB_STORE_ID?.trim() &&
      !process.env.BLOB_READ_WRITE_TOKEN?.trim() &&
      !process.env.ENTITLEMENT_DATA_PATH?.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "Account storage is not configured on this server. Connect a Vercel Blob store to this project (BLOB_STORE_ID), then redeploy.",
        },
        { status: 503 },
      );
    }

    let body: SignupBody;
    try {
      body = (await request.json()) as SignupBody;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";
    const marketingOptIn = Boolean(body.marketingOptIn);
    const passwordError = assertPasswordLength(password);
    if (!email || !password || passwordError) {
      return NextResponse.json(
        {
          error: !email
            ? "Email and password are required."
            : (passwordError ?? "Email and password are required."),
        },
        { status: 400 },
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400 },
      );
    }

    if (await getUserByEmail(email)) {
      return NextResponse.json(
        { error: "Account already exists." },
        { status: 409 },
      );
    }

    const { hash, salt } = hashPassword(password);
    const now = Date.now();
    const user = await createUser({
      id: randomUUID(),
      email,
      passwordHash: hash,
      passwordSalt: salt,
      emailVerifiedAt: null,
      emailVerifyTokenHash: null,
      emailVerifyExpiresAt: null,
      marketingOptIn,
      marketingOptInAt: marketingOptIn ? now : null,
      createdAt: now,
    });

    const issued = await issueEmailVerification(user);
    const verifyUrl = buildVerifyEmailUrl(issued.token);
    const mail = await sendVerificationEmail(user.email, verifyUrl);
    const verification = publicVerificationResponse(mail, verifyUrl);

    // Never set a session until the email is verified.
    // Never return verifyUrl except local/dev (see allowInlineVerifyUrl).
    return NextResponse.json({
      ok: true,
      needsVerification: true,
      email: user.email,
      ...verification,
    });
  } catch (err) {
    console.error("[auth/signup]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unable to create account. Try again.",
      },
      { status: 500 },
    );
  }
}
