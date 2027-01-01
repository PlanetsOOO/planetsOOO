"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "@/lib/auth/passwordPolicy";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (
      password.length < MIN_PASSWORD_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      setError(
        `Password must be ${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} characters.`,
      );
      return;
    }
    if (!token) {
      setError("Missing reset token. Request a new link from sign in.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Unable to reset password.");
      }
      const rawNext = searchParams.get("next") ?? "/account";
      const next =
        rawNext.startsWith("/") && !rawNext.startsWith("//")
          ? rawNext
          : "/account";
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reset password.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-black/40 p-6">
        <h1 className="font-mono text-sm uppercase tracking-[0.3em] text-zinc-400">
          Reset password
        </h1>
        <p className="mt-4 text-sm text-rose-300">
          Missing reset token. Request a new link from sign in.
        </p>
        <p className="mt-6 text-xs text-zinc-600">
          <Link href="/login" className="hover:text-zinc-400">
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-black/40 p-6">
      <h1 className="font-mono text-sm uppercase tracking-[0.3em] text-zinc-400">
        Choose a new password
      </h1>
      <p className="mt-3 text-sm leading-7 text-zinc-400">
        This link was emailed to your account address. After saving you’ll be
        signed in.
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <label className="block text-xs uppercase tracking-wider text-zinc-500">
          New password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            className="mt-2 w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-zinc-200"
            required
            autoComplete="new-password"
          />
        </label>
        <label className="block text-xs uppercase tracking-wider text-zinc-500">
          Confirm password
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            className="mt-2 w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-sm text-zinc-200"
            required
            autoComplete="new-password"
          />
        </label>
        {error ? <p className="text-sm text-rose-300">{error}</p> : null}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-sky-500/20 px-4 py-2 text-sm text-sky-100 ring-1 ring-sky-300/30"
        >
          {loading ? "Saving…" : "Save password"}
        </button>
      </form>
      <p className="mt-6 text-xs text-zinc-600">
        <Link href="/login" className="hover:text-zinc-400">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
