import { NextResponse } from "next/server";
import {
  buildPasswordResetUrl,
  issuePasswordReset,
  publicPasswordResetResponse,
} from "@/lib/auth/passwordReset";
import { sendPasswordResetEmail } from "@/lib/auth/sendEmail";
import { getUserByEmail } from "@/lib/entitlements/store";
import { accountsApiGuard } from "@/lib/featureGate";

export const runtime = "nodejs";

interface Body {
  email?: string;
}

/**
 * Request a password reset email.
 * Always returns a generic success message (no account enumeration).
 */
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

    const email = body.email?.trim().toLowerCase() ?? "";
    const generic = {
      ok: true,
      message:
        "If an account exists for that email, we sent a reset link. Check your inbox.",
    };

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(generic);
    }

    const user = await getUserByEmail(email);
    if (!user) {
      return NextResponse.json(generic);
    }

    const issued = await issuePasswordReset(user);
    const resetUrl = buildPasswordResetUrl(issued.token);
    const mail = await sendPasswordResetEmail(user.email, resetUrl);
    const publicFields = publicPasswordResetResponse(mail, resetUrl);

    return NextResponse.json({
      ...generic,
      ...publicFields,
      // Prefer the generic message unless we exposed a local inline link.
      message: publicFields.resetUrl
        ? publicFields.message
        : generic.message,
    });
  } catch (err) {
    console.error("[auth/forgot-password]", err);
    return NextResponse.json(
      {
        ok: true,
        message:
          "If an account exists for that email, we sent a reset link. Check your inbox.",
      },
      { status: 200 },
    );
  }
}
