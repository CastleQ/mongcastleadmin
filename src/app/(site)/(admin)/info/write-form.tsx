"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { requestWrite, undoWrite } from "./actions";

/** 비교 목록을 감싸 고른 것만 적용한다. 목록 안의 체크 상자는 이름이 pick 이고, 확인할 것(data-check)은 [모두 고르기]에서 빠진다 */
export function WriteForm({ platform, busy, children }: { platform: string; busy: boolean; children: React.ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const [n, setN] = useState(0);
  const boxes = () => [...(form.current?.querySelectorAll<HTMLInputElement>("input[name=pick]") ?? [])];
  const count = () => setN(boxes().filter((b) => b.checked).length);
  const all = (on: boolean) => { boxes().forEach((b) => { b.checked = on && !b.dataset.check; }); count(); };
  return (
    <form ref={form} action={requestWrite.bind(null, platform)} onChange={count}
      onSubmit={(e) => { if (!confirm(`고른 ${n}개를 ${platform}에 바로 적용할까요? 손님에게 보이는 내용이 바뀝니다.`)) e.preventDefault(); }}>
      {children}
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-zinc-200 bg-white py-3">
        <Submit disabled={busy || !n}>{busy ? "적용 중…" : `고른 ${n}개 ${platform}에 적용하기`}</Submit>
        <button type="button" onClick={() => all(!n)} className="rounded border border-zinc-300 px-3 py-2 hover:border-zinc-900">{n ? "모두 풀기" : "모두 고르기"}</button>
      </div>
    </form>
  );
}

export function UndoButton({ at, count, busy }: { at: string; count: number; busy: boolean }) {
  return (
    <form action={undoWrite.bind(null, at)} onSubmit={(e) => { if (!confirm(`이때 바꾼 ${count}개를 바꾸기 전 내용으로 되돌릴까요?`)) e.preventDefault(); }}>
      <Submit small disabled={busy}>되돌리기</Submit>
    </form>
  );
}

function Submit({ disabled, small, children }: { disabled: boolean; small?: boolean; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={disabled || pending} className={`rounded disabled:opacity-50 ${small ? "border border-zinc-300 px-2 py-1 text-xs hover:border-zinc-900" : "bg-zinc-900 px-4 py-2 font-semibold text-white"}`}>{children}</button>
  );
}
