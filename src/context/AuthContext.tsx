"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  readClientTierPreview,
} from "@/lib/entitlements/tierPreview";
import {
  resolveProductTier,
  type ProductTier,
} from "@/lib/entitlements/tiers";
import { accountsEnabled } from "@/lib/featureFlags";

export type SubscriptionSource = "admin" | "stripe" | "none";

export interface AuthUser {
  id: string;
  email: string;
  emailVerified?: boolean;
  marketingOptIn?: boolean;
}

export interface AuthSubscription {
  status: string | null;
  active: boolean;
  source?: SubscriptionSource | string;
  currentPeriodEnd: number | null;
  /** Set by Stripe later, or by the dev `?tier=` preview. */
  tier?: ProductTier | null;
}

interface MeResponse {
  authenticated: boolean;
  needsVerification?: boolean;
  user?: AuthUser;
  subscription?: AuthSubscription | null;
}

interface AuthContextValue {
  ready: boolean;
  authenticated: boolean;
  user: AuthUser | null;
  subscription: AuthSubscription | null;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  setMarketingOptIn: (next: boolean) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [subscription, setSubscription] = useState<AuthSubscription | null>(
    null,
  );
  const [previewTier, setPreviewTier] = useState<ProductTier | null>(null);

  const applyMe = useCallback((data: MeResponse) => {
    if (!data.authenticated || !data.user) {
      setAuthenticated(false);
      setUser(null);
      setSubscription(null);
      return;
    }
    setAuthenticated(true);
    setUser(data.user);
    setSubscription(data.subscription ?? null);
  }, []);

  const refresh = useCallback(async () => {
    if (!accountsEnabled()) {
      setAuthenticated(false);
      setUser(null);
      setSubscription(null);
      setReady(true);
      return;
    }
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = (await res.json()) as MeResponse;
      applyMe(data);
    } catch {
      setAuthenticated(false);
      setUser(null);
      setSubscription(null);
    } finally {
      setReady(true);
    }
  }, [applyMe]);

  useEffect(() => {
    setPreviewTier(readClientTierPreview());
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    if (!accountsEnabled()) return;
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthenticated(false);
    setUser(null);
    setSubscription(null);
  }, []);

  const setMarketingOptIn = useCallback(async (next: boolean) => {
    if (!accountsEnabled()) return false;
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ marketingOptIn: next }),
    });
    if (!res.ok) return false;
    setUser((prev) => (prev ? { ...prev, marketingOptIn: next } : prev));
    return true;
  }, []);

  const visibleSubscription = useMemo((): AuthSubscription | null => {
    if (!previewTier) return subscription;
    if (previewTier === "free") {
      return {
        status: null,
        active: false,
        source: "none",
        currentPeriodEnd: null,
        tier: "free",
      };
    }
    return {
      status: "active",
      active: true,
      source: "preview",
      currentPeriodEnd: null,
      tier: previewTier,
    };
  }, [previewTier, subscription]);

  const value = useMemo(
    () => ({
      ready,
      authenticated,
      user,
      subscription: visibleSubscription,
      refresh,
      logout,
      setMarketingOptIn,
    }),
    [
      ready,
      authenticated,
      user,
      visibleSubscription,
      refresh,
      logout,
      setMarketingOptIn,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}

/** Safe when AuthProvider may be absent (returns logged-out defaults). */
export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}

export function subscriptionTierLabel(
  subscription: AuthSubscription | null | undefined,
): string {
  const tier = resolveProductTier(subscription);
  if (tier === "free") return "Free";
  if (tier === "learning") return "Learning";
  if (tier === "enterprise") return "Enterprise";
  if (subscription?.source === "admin") return "Gaming (complimentary)";
  return "Gaming";
}

export {
  hasEnterpriseAccess,
  hasGamingAccess,
  hasLearningAccess,
  resolveProductTier,
} from "@/lib/entitlements/tiers";
