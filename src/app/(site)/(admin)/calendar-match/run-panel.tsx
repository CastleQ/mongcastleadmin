"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useFormStatus } from "react-dom";
import { requestRun } from "./actions";

/** PC 프로그램 상태와 [지금 맞추기]. 기다리는 동안만 10초마다 화면을 새로 읽는다 */
export function RunPanel({ busy, tone, message }: { busy: boolean; tone: "ok" | "warn"; message: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => router.refresh(), 10_000);
    return () => clearInterval(t);
  }, [busy, router]);
  return (
    <div className={`mb-4 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm ${tone === "warn" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-zinc-200"}`}>
      <form action={requestRun}><RunButton busy={busy} /></form>
      <p className="min-w-0 flex-1" aria-live="polite">{message}</p>
    </div>
  );
}

function RunButton({ busy }: { busy: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={busy || pending} className="rounded bg-zinc-900 px-4 py-2 font-semibold text-white disabled:opacity-50">
      {busy || pending ? "맞추는 중…" : "지금 맞추기"}
    </button>
  );
}
