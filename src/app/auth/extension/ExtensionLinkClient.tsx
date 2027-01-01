"use client";

import { useCallback, useEffect, useState } from "react";

type LinkStatus =
  | "loading"
  | "needs-login"
  | "ready"
  | "linking"
  | "linked"
  | "error";

interface ExtensionLinkClientProps {
  extensionId: string;
  installId: string;
}

type ChromeRuntime = {
  sendMessage?: (
    extensionId: string,
    message: unknown,
    callback: (response?: unknown) => void,
  ) => void;
  lastError?: { message?: string };
};

function chromeRuntime(): ChromeRuntime | null {
  const candidate = globalThis as typeof globalThis & {
    chrome?: { runtime?: ChromeRuntime };
  };
  return candidate.chrome?.runtime ?? null;
}

export function ExtensionLinkClient({
  extensionId,
  installId,
}: ExtensionLinkClientProps) {
  const [status, setStatus] = useState<LinkStatus>("loading");
  const [detail, setDetail] = useState("Checking your session…");
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function prepare() {
      const meRes = await fetch("/api/auth/me");
      const me = (await meRes.json()) as { authenticated?: boolean };
      if (!me.authenticated) {
        if (!cancelled) {
          setStatus("needs-login");
          setDetail("Sign in to link this extension install.");
        }
        return;
      }

      const challengeRes = await fetch(
        `/api/auth/extension/link?extensionId=${encodeURIComponent(extensionId)}&installId=${encodeURIComponent(installId)}`,
      );
      const challenge = (await challengeRes.json()) as {
        csrfToken?: string;
        email?: string;
        error?: string;
      };
      if (!challengeRes.ok || !challenge.csrfToken) {
        if (!cancelled) {
          setStatus("error");
          setDetail(challenge.error ?? "Unable to prepare extension link.");
        }
        return;
      }

      if (!cancelled) {
        setCsrfToken(challenge.csrfToken);
        setEmail(challenge.email ?? null);
        setStatus("ready");
        setDetail(
          "Confirm this install belongs to you. Do not continue if you did not open this from the Orbit extension popup.",
        );
      }
    }

    void prepare();
    return () => {
      cancelled = true;
    };
  }, [extensionId, installId]);

  const confirmLink = useCallback(async () => {
    if (!csrfToken) return;
    setStatus("linking");
    setDetail("Linking extension install…");

    const linkRes = await fetch("/api/auth/extension/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ extensionId, installId, csrfToken }),
    });
    const linkData = (await linkRes.json()) as {
      extensionSession?: string;
      error?: string;
    };
    if (!linkRes.ok || !linkData.extensionSession) {
      setStatus("error");
      setDetail(linkData.error ?? "Unable to link extension.");
      return;
    }

    const runtime = chromeRuntime();
    if (!runtime?.sendMessage) {
      setStatus("error");
      setDetail("Open this page from the extension popup to finish linking.");
      return;
    }

    runtime.sendMessage(
      extensionId,
      {
        type: "extension-auth",
        extensionSession: linkData.extensionSession,
      },
      (response) => {
        const message = runtime.lastError?.message;
        const payload = response as { ok?: boolean; error?: string } | undefined;
        if (message || !payload?.ok) {
          setStatus("error");
          setDetail(message ?? payload?.error ?? "Extension link failed.");
          return;
        }
        setStatus("linked");
        setDetail("Extension linked. You can close this tab.");
      },
    );
  }, [csrfToken, extensionId, installId]);

  return (
    <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <p className="font-mono text-xs uppercase tracking-[0.25em] text-zinc-500">
        Extension link
      </p>
      <p className="mt-3 text-sm leading-7 text-zinc-300">{detail}</p>
      {email ? (
        <p className="mt-2 font-mono text-[11px] text-zinc-500">
          Account: {email}
        </p>
      ) : null}
      <p className="mt-2 break-all font-mono text-[10px] text-zinc-600">
        Extension ID: {extensionId}
      </p>
      {status === "needs-login" ? (
        <a
          href={`/login?next=${encodeURIComponent(
            `/auth/extension?extensionId=${extensionId}&installId=${installId}`,
          )}`}
          className="mt-4 inline-block rounded-lg bg-sky-500/20 px-4 py-2 text-sm text-sky-100 ring-1 ring-sky-300/30"
        >
          Sign in to continue
        </a>
      ) : null}
      {status === "ready" ? (
        <button
          type="button"
          onClick={() => void confirmLink()}
          className="mt-4 rounded-lg bg-sky-500/20 px-4 py-2 text-sm text-sky-100 ring-1 ring-sky-300/30 hover:bg-sky-500/30"
        >
          Confirm and link this install
        </button>
      ) : null}
    </div>
  );
}
