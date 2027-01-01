import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/account/ResetPasswordForm";
import { hideUnlessAccountsEnabled } from "@/lib/featureGate";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  hideUnlessAccountsEnabled();
  const params = await searchParams;
  const token = params.token?.trim() ?? "";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#030508] px-6 py-16 text-zinc-200">
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <ResetPasswordForm token={token} />
      </Suspense>
    </main>
  );
}
