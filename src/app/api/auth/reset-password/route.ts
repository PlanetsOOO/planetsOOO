import { NextResponse } from "next/server";
import { hashPassword, assertPasswordLength } from "@/lib/auth/password";
import {
  matchesStoredPasswordResetChallenge,
  verifyPasswordResetToken,
} from "@/lib/auth/passwordReset";
import {
  SESSION_COOKIE,
  signSessionToken,
} from "@/lib/auth/session";
import { getUserById, updateUser } from "@/lib/entitlements/store";
import { accountsApiGuard } from "@/lib/featureGate";

export const runtime = "nodejs";

interface Body {
  token?: string;
  password?: string;
}

export async function POST(request: Request) {
  const blocked = accountsApiGuard();
  if (blocked) return blocked;
  try {
    let body: Body;
    try {
      body = (await request.json()) as Body;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const token = body.token?.trim() ?? "";
    const password = body.password ?? "";
    if (!token) {
      return NextResponse.json(
        { error: "Missing reset token." },
        { status: 400 },
      );
    }
    const lengthError = assertPasswordLength(password);
    if (lengthError) {
      return NextResponse.json({ error: lengthError }, { status: 400 });
    }

    const payload = verifyPasswordResetToken(token);
    if (!payload) {
      return NextResponse.json(
        { error: "Invalid or expired reset link." },
        { status: 400 },
      );
    }

    const user = await getUserById(payload.userId);
    if (!user || !matchesStoredPasswordResetChallenge(user, token, payload)) {
      return NextResponse.json(
        {
          error:
            "This reset link is invalid, expired, or was superseded. Request a new one.",
        },
        { status: 400 },
      );
    }

    const { hash, salt } = hashPassword(password);
    const now = Date.now();
    const updated = await updateUser(user.id, {
      passwordHash: hash,
      passwordSalt: salt,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
      // Inbox ownership proven via reset link.
      emailVerifiedAt: user.emailVerifiedAt ?? now,
      emailVerifyTokenHash: null,
      emailVerifyExpiresAt: null,
    });
    if (!updated) {
      return NextResponse.json(
        { error: "Unable to update password." },
        { status: 500 },
      );
    }

    const session = signSessionToken({
      kind: "user-session",
      userId: updated.id,
      email: updated.email,
    });

    const response = NextResponse.json({
      ok: true,
      email: updated.email,
    });
    response.cookies.set(SESSION_COOKIE, session, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (err) {
    console.error("[auth/reset-password]", err);
    return NextResponse.json(
      { error: "Unable to reset password. Try again." },
      { status: 500 },
    );
  }
}

