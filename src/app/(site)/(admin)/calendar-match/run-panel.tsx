"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useFormStatus } from "react-dom";
import { requestRun } from "./actions";

/** 확장프로그램 상태와 시작 버튼. 기다리는 동안만 10초마다 화면을 새로 읽는다 */
type Props = { busy: boolean; tone: "ok" | "warn"; message: string; action?: () => Promise<void>; label?: string; busyLabel?: string };
export function RunPanel({ busy, tone, message, action = requestRun, label = "예약 막기", busyLabel = "막는 중…" }: Props) {
  const router = useRouter();
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => router.refresh(), 10_000);
    return () => clearInterval(t);
  }, [busy, router]);
  return (
    <div className={`mb-4 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 text-sm ${tone === "warn" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-zinc-200"}`}>
      <form action={action}><RunButton busy={busy} label={label} busyLabel={busyLabel} /></form>
      <p className="min-w-0 flex-1" aria-live="polite">{message}</p>
    </div>
  );
}

function RunButton({ busy, label, busyLabel }: { busy: boolean; label: string; busyLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={busy || pending} className="rounded bg-zinc-900 px-4 py-2 font-semibold text-white disabled:opacity-50">
      {busy || pending ? busyLabel : label}
    </button>
  );
}
