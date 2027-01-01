"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [verifyUrl, setVerifyUrl] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setInfo("");
    setVerifyUrl("");
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          ...(mode === "signup" ? { marketingOptIn } : {}),
        }),
      });
      const raw = await res.text();
      let data: {
        error?: string;
        needsVerification?: boolean;
        verifyUrl?: string;
        message?: string;
        emailSent?: boolean;
      } = {};
      if (raw) {
        try {
          data = JSON.parse(raw) as typeof data;
        } catch {
          throw new Error(
            res.ok
              ? "Unexpected server response."
              : `Signup failed (${res.status}). Try again shortly.`,
          );
        }
      } else if (!res.ok) {
        throw new Error(`Signup failed (${res.status}). Try again shortly.`);
      }

      if (data.needsVerification || data.verifyUrl) {
        setInfo(
          data.message ??
            (data.emailSent
              ? "Check your email for a verification link."
              : "Verify your email to activate your account."),
        );
        if (data.verifyUrl) setVerifyUrl(data.verifyUrl);
        if (!res.ok && res.status !== 403) {
          setError(data.error ?? "Unable to authenticate.");
        }
        return;
      }

      if (!res.ok) throw new Error(data.error ?? "Unable to authenticate.");
      const rawNext = searchParams.get("next") ?? "/account";
      const next =
        rawNext.startsWith("/") && !rawNext.startsWith("//")
          ? rawNext
          : "/account";
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to authenticate.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-black/40 p-6">
      <h1 className="font-mono text-sm uppercase tracking-[0.3em] text-zinc-400">
        {mode === "login" ? "Sign in" : "Create account"}
      </h1>
      <p className="mt-3 text-sm leading-7 text-zinc-400">
        Email and password for Orbit Online and account features. Verify your email
        before signing in.
      </p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <label className="block text-xs uppercase tracking-wider text-zinc-500">
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-2 w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-zinc-200"
            required
            autoComplete="email"
          />
        </label>
        <label className="block text-xs uppercase tracking-wider text-zinc-500">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={5}
            maxLength={128}
            className="mt-2 w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-zinc-200"
            required
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </label>
        {mode === "login" ? (
          <p className="text-right text-xs">
            <Link
              href="/auth/forgot"
              className="text-zinc-500 hover:text-zinc-300"
            >
              Forgot password?
            </Link>
          </p>
        ) : null}
        {mode === "signup" ? (
          <label className="flex items-start gap-3 text-sm text-zinc-400">
            <input
              type="checkbox"
              checked={marketingOptIn}
              onChange={(e) => setMarketingOptIn(e.target.checked)}
              className="mt-1"
            />
            <span>Email me Orbit product updates (optional).</span>
          </label>
        ) : null}
        {error ? <p className="text-sm text-rose-300">{error}</p> : null}
        {info ? <p className="mt-3 text-sm text-sky-200/90">{info}</p> : null}
        {verifyUrl ? (
          <p className="mt-3 break-all text-xs leading-6 text-amber-200/80">
            Development only — open this link sent for{" "}
            <span className="text-zinc-300">{email}</span>:{" "}
            <a href={verifyUrl} className="text-sky-300 underline">
              Verify email
            </a>
          </p>
        ) : null}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-sky-500/20 px-4 py-2 text-sm text-sky-100 ring-1 ring-sky-300/30"
        >
          {loading ? "Working…" : mode === "login" ? "Sign in" : "Create account"}
        </button>
      </form>
      <button
        type="button"
        onClick={() => {
          setMode(mode === "login" ? "signup" : "login");
          setError("");
          setInfo("");
          setVerifyUrl("");
        }}
        className="mt-4 text-sm text-zinc-500 hover:text-zinc-300"
      >
        {mode === "login"
          ? "Need an account? Create one"
          : "Already have an account? Sign in"}
      </button>
      <p className="mt-6 space-y-2 text-xs text-zinc-600">
        <span className="block">
          <Link href="/extension" className="hover:text-zinc-400">
            Get the Orbit Screensaver Chrome extension
          </Link>
        </span>
        <span className="block">
          <Link href="/multiplayer" className="hover:text-zinc-400">
            Learn about Orbit Multiplayer
          </Link>
        </span>
      </p>
    </div>
  );
}
