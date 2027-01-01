import { createHmac, timingSafeEqual } from "node:crypto";
import { authSecret } from "@/lib/env/serverSecrets";

export interface ExtensionLinkChallengePayload {
  userId: string;
  extensionId: string;
  installId: string;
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
  return Buffer.from(padded.replaceAll("-", "+").replaceAll("_", "/"), "base64");
}

function sign(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`extension-link:${encodedPayload}`)
    .digest("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function signExtensionLinkChallenge(
  payload: Omit<ExtensionLinkChallengePayload, "exp"> & { exp?: number },
  secret = authSecret(),
): string {
  const full: ExtensionLinkChallengePayload = {
    ...payload,
    exp: payload.exp ?? Date.now() + 1000 * 60 * 10,
  };
  const encodedPayload = base64Url(JSON.stringify(full));
  return `${encodedPayload}.${sign(encodedPayload, secret)}`;
}

export function verifyExtensionLinkChallenge(
  token: string,
  expected: { userId: string; extensionId: string; installId: string },
  secret = authSecret(),
): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return false;

  const expectedSig = sign(encodedPayload, secret);
  const a = decodeBase64Url(signature);
  const b = decodeBase64Url(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  try {
    const payload = JSON.parse(
      decodeBase64Url(encodedPayload).toString("utf8"),
    ) as Partial<ExtensionLinkChallengePayload>;
    if (
      typeof payload.userId !== "string" ||
      typeof payload.extensionId !== "string" ||
      typeof payload.installId !== "string" ||
      typeof payload.exp !== "number"
    ) {
      return false;
    }
    if (payload.exp < Date.now()) return false;
    return (
      payload.userId === expected.userId &&
      payload.extensionId === expected.extensionId &&
      payload.installId === expected.installId
    );
  } catch {
    return false;
  }
}
