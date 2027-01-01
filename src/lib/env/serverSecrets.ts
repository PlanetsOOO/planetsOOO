/**
 * Fail closed in production: never mint sessions with a default secret.
 */
export function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not configured`);
  return value;
}

export function optionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

const DEV_AUTH_FALLBACK = "dev-auth-secret-change-me";

export function authSecret(): string {
  const configured =
    optionalEnv("AUTH_SECRET") ?? optionalEnv("PREMIUM_ENTITLEMENT_SECRET");

  if (configured) return configured;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "AUTH_SECRET (or PREMIUM_ENTITLEMENT_SECRET) must be set in production",
    );
  }

  return DEV_AUTH_FALLBACK;
}
