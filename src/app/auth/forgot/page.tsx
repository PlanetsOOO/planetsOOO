import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/account/ForgotPasswordForm";

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#030508] px-6 py-16 text-zinc-200">
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <ForgotPasswordForm />
      </Suspense>
    </main>
  );
}
