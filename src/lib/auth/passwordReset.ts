import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { authSecret } from "@/lib/env/serverSecrets";
import type { UserRecord } from "@/lib/entitlements/types";
import {
  allowInlineVerifyUrl,
  siteOrigin,
} from "@/lib/auth/emailVerification";

const RESET_TTL_MS = 1000 * 60 * 60; // 1h

export interface PasswordResetPayload {
  purpose: "password-reset";
  userId: string;
  email: string;
  jti: string;
  exp: number;
}

function base64Url(input: string): string {
  return Buffer.from(input)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function decodeBase64Url(input: string): Buffer {
  const padded = input.padEnd(
    input.length + ((4 - (input.length % 4)) % 4),
    "=",
  );
  return Buffer.from(
    padded.replaceAll("-", "+").replaceAll("_", "/"),
    "base64",
  );
}

function sign(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function hashPasswordResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, "hex");
    const bb = Buffer.from(b, "hex");
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function isResetPayload(value: unknown): value is PasswordResetPayload {
  if (typeof value !== "object" || value == null) return false;
  const c = value as Partial<PasswordResetPayload>;
  return (
    c.purpose === "password-reset" &&
    typeof c.userId === "string" &&
    c.userId.length > 0 &&
    typeof c.email === "string" &&
    c.email.length > 0 &&
    typeof c.jti === "string" &&
    c.jti.length >= 16 &&
    typeof c.exp === "number" &&
    Number.isFinite(c.exp)
  );
}

export function signPasswordResetToken(
  user: Pick<UserRecord, "id" | "email">,
  secret = authSecret(),
): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + RESET_TTL_MS;
  const jti = randomBytes(24).toString("hex");
  const payload: PasswordResetPayload = {
    purpose: "password-reset",
    userId: user.id,
    email: user.email.trim().toLowerCase(),
    jti,
    exp: expiresAt,
  };
  const encodedPayload = base64Url(JSON.stringify(payload));
  return {
    token: `${encodedPayload}.${sign(encodedPayload, secret)}`,
    expiresAt,
  };
}

export function verifyPasswordResetToken(
  token: string,
  secret = authSecret(),
): PasswordResetPayload | null {
  const parts = token.trim().split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expected = sign(encodedPayload, secret);
  const signatureBuffer = decodeBase64Url(signature);
  const expectedBuffer = decodeBase64Url(expected);
  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      decodeBase64Url(encodedPayload).toString("utf8"),
    ) as unknown;
    if (!isResetPayload(payload)) return null;
    if (payload.exp < Date.now()) return null;
    return {
      ...payload,
      email: payload.email.trim().toLowerCase(),
    };
  } catch {
    return null;
  }
}

export async function issuePasswordReset(
  user: UserRecord,
): Promise<{ token: string; expiresAt: number }> {
  const issued = signPasswordResetToken(user);
  const { updateUser } = await import("@/lib/entitlements/store");
  const updated = await updateUser(user.id, {
    passwordResetTokenHash: hashPasswordResetToken(issued.token),
    passwordResetExpiresAt: issued.expiresAt,
  });
  if (!updated) {
    throw new Error(
      "Unable to store password reset challenge. Check account storage.",
    );
  }
  return { token: issued.token, expiresAt: issued.expiresAt };
}

export function matchesStoredPasswordResetChallenge(
  user: UserRecord,
  token: string,
  payload: PasswordResetPayload,
): boolean {
  if (user.email.trim().toLowerCase() !== payload.email) return false;
  if (user.id !== payload.userId) return false;
  const stored = user.passwordResetTokenHash;
  if (!stored || typeof stored !== "string") return false;
  if (
    typeof user.passwordResetExpiresAt === "number" &&
    user.passwordResetExpiresAt < Date.now()
  ) {
    return false;
  }
  return safeEqualHex(hashPasswordResetToken(token), stored);
}

export function buildPasswordResetUrl(token: string): string {
  const url = new URL("/auth/reset", `${siteOrigin()}/`);
  url.searchParams.set("token", token);
  return url.toString();
}

export function publicPasswordResetResponse(
  mail: { sent: boolean; error?: string },
  resetUrl: string,
): {
  emailSent: boolean;
  resetUrl?: string;
  message: string;
} {
  const inline = !mail.sent && allowInlineVerifyUrl();
  return {
    emailSent: mail.sent,
    ...(inline ? { resetUrl } : {}),
    message: mail.sent
      ? "If an account exists for that email, we sent a reset link."
      : inline
        ? "Email delivery is not configured locally. Use the one-time reset link below (development only)."
        : mail.error ??
          "If an account exists for that email, we sent a reset link. Confirm email delivery is configured if nothing arrives.",
  };
}

export { allowInlineVerifyUrl };
