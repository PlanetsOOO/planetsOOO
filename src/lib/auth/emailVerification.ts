import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { authSecret } from "@/lib/env/serverSecrets";
import type { UserRecord } from "@/lib/entitlements/types";

const VERIFY_TTL_MS = 1000 * 60 * 60 * 24; // 24h

export interface EmailVerifyPayload {
  purpose: "email-verify";
  userId: string;
  /** Canonical account email the link was issued for. */
  email: string;
  /** One-time nonce; hash stored on the user record. */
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

export function hashEmailVerifyToken(token: string): string {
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

function isVerifyPayload(value: unknown): value is EmailVerifyPayload {
  if (typeof value !== "object" || value == null) return false;
  const c = value as Partial<EmailVerifyPayload>;
  return (
    c.purpose === "email-verify" &&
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

/**
 * Dev-only: expose verify URL in API JSON when mail isn't configured.
 * Never on Vercel / production — verification must arrive via the user's inbox.
 */
export function allowInlineVerifyUrl(): boolean {
  if (process.env.ALLOW_INLINE_VERIFY_URL === "1") {
    return process.env.NODE_ENV !== "production" && !process.env.VERCEL;
  }
  return (
    process.env.NODE_ENV === "development" &&
    !process.env.VERCEL &&
    !process.env.AWS_LAMBDA_FUNCTION_NAME
  );
}

/**
 * Signed verification token bound to userId + email + one-time jti.
 */
export function signEmailVerifyToken(
  user: Pick<UserRecord, "id" | "email">,
  secret = authSecret(),
): { token: string; expiresAt: number; jti: string } {
  const expiresAt = Date.now() + VERIFY_TTL_MS;
  const jti = randomBytes(24).toString("hex");
  const payload: EmailVerifyPayload = {
    purpose: "email-verify",
    userId: user.id,
    email: user.email.trim().toLowerCase(),
    jti,
    exp: expiresAt,
  };
  const encodedPayload = base64Url(JSON.stringify(payload));
  return {
    token: `${encodedPayload}.${sign(encodedPayload, secret)}`,
    expiresAt,
    jti,
  };
}

export function verifyEmailVerifyToken(
  token: string,
  secret = authSecret(),
): EmailVerifyPayload | null {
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
    if (!isVerifyPayload(payload)) return null;
    if (payload.exp < Date.now()) return null;
    return {
      ...payload,
      email: payload.email.trim().toLowerCase(),
    };
  } catch {
    return null;
  }
}

export function isEmailVerified(user: UserRecord): boolean {
  return typeof user.emailVerifiedAt === "number" && user.emailVerifiedAt > 0;
}

/**
 * Issue a verification token for this account only.
 * Persists a hash so the link is single-use and email-bound.
 */
export async function issueEmailVerification(
  user: UserRecord,
): Promise<{ token: string; expiresAt: number }> {
  const issued = signEmailVerifyToken(user);
  const { updateUser } = await import("@/lib/entitlements/store");
  const updated = await updateUser(user.id, {
    emailVerifyTokenHash: hashEmailVerifyToken(issued.token),
    emailVerifyExpiresAt: issued.expiresAt,
    emailVerifiedAt: null,
  });
  if (!updated) {
    throw new Error(
      "Unable to store verification challenge. Check account storage (BLOB_STORE_ID).",
    );
  }
  return { token: issued.token, expiresAt: issued.expiresAt };
}

/** Confirm token matches the stored challenge for this user + email. */
export function matchesStoredEmailVerifyChallenge(
  user: UserRecord,
  token: string,
  payload: EmailVerifyPayload,
): boolean {
  const accountEmail = user.email.trim().toLowerCase();
  if (accountEmail !== payload.email) return false;
  if (user.id !== payload.userId) return false;
  const stored = user.emailVerifyTokenHash;
  if (!stored || typeof stored !== "string") return false;
  if (
    typeof user.emailVerifyExpiresAt === "number" &&
    user.emailVerifyExpiresAt < Date.now()
  ) {
    return false;
  }
  return safeEqualHex(hashEmailVerifyToken(token), stored);
}

export function siteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export function buildVerifyEmailUrl(token: string): string {
  const url = new URL("/auth/verify", `${siteOrigin()}/`);
  url.searchParams.set("token", token);
  return url.toString();
}

/** Fields safe to return to the browser after signup / resend. */
export function publicVerificationResponse(mail: {
  sent: boolean;
  error?: string;
}, verifyUrl: string): {
  emailSent: boolean;
  verifyUrl?: string;
  message: string;
} {
  const inline = !mail.sent && allowInlineVerifyUrl();
  return {
    emailSent: mail.sent,
    ...(inline ? { verifyUrl } : {}),
    message: mail.sent
      ? "Check your email for a verification link. The link only works for that inbox."
      : inline
        ? "Email delivery is not configured locally. Use the one-time link below (development only)."
        : mail.error ??
          "We could not send a verification email to that address. Confirm email delivery is configured, then sign in to resend the link to your inbox.",
  };
}
