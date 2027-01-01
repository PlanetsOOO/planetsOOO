"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [resetUrl, setResetUrl] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setInfo("");
    setResetUrl("");
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
        resetUrl?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Unable to request reset.");
      }
      setInfo(data.message ?? "Check your email for a reset link.");
      if (data.resetUrl) setResetUrl(data.resetUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to request reset.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-black/40 p-6">
      <h1 className="font-mono text-sm uppercase tracking-[0.3em] text-zinc-400">
        Reset password
      </h1>
      <p className="mt-3 text-sm leading-7 text-zinc-400">
        Enter the email on your account. We’ll send a one-time link to that inbox
        only.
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
          />
        </label>
        {error ? <p className="text-sm text-rose-300">{error}</p> : null}
        {info ? <p className="text-sm text-sky-200/90">{info}</p> : null}
        {resetUrl ? (
          <p className="break-all text-xs leading-6 text-amber-200/80">
            Development only —{" "}
            <a href={resetUrl} className="text-sky-300 underline">
              Open reset link
            </a>
          </p>
        ) : null}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-sky-500/20 px-4 py-2 text-sm text-sky-100 ring-1 ring-sky-300/30"
        >
          {loading ? "Sending…" : "Send reset link"}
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
