"use client";

import { useState, useTransition } from "react";
import { HistoryTable } from "@/app/(site)/history-table";
import { fmtDateTime } from "@/lib/markdown";
import { renderText, textProblem, type PlatformTextVersion, type TextField } from "@/lib/platform-texts";
import { savePlatformText } from "./actions";

type Props = { field: TextField; saved: string; tokens: Record<string, string>; versions: PlatformTextVersion[];
  /** 고치는 중인 글. 고객 화면 미리보기와 함께 쓰려고 위에서 들고 있다. null 이면 저장된 글로 */
  body: string; onChange: (body: string | null) => void;
  /** 옆에 고객 화면이 따로 있으면 넓은 화면에서는 '나갈 모습'을 겹쳐 보이지 않는다 */
  hasScreen: boolean; onOpen: () => void;
};

/** 글 한 칸: 접으면 상태 한 줄, 펼치면 고치는 칸 + 플랫폼에 나갈 모습 + 이전 글 */
export function TextCard({ field, saved, tokens, versions, body, onChange, hasScreen, onOpen }: Props) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const out = renderText(body, tokens);
  const problem = textProblem(field, out);
  const count = field.max ? `${out.length} / ${field.max}자` : field.line ? `${out.split("\n").length}줄 · 한 줄 ${field.line}자까지` : `${out.length}자 · 한도 확인 안 됨`;

  const save = (next: string) => {
    const bad = textProblem(field, renderText(next, tokens));
    if (bad && !confirm(`${bad}. 이대로는 ${field.platform}에 못 올려요. 그래도 admin에 저장할까요?`)) return;
    setError("");
    start(async () => { try { await savePlatformText(field.platform, field.field, next); onChange(null); } catch { setError("저장하지 못했어요. 고친 글은 그대로 있으니 다시 눌러 주세요."); } });
  };

  return (
    <details onToggle={(e) => { if (e.target === e.currentTarget && e.currentTarget.open) onOpen(); }}>
      <summary className="flex cursor-pointer select-none flex-wrap items-center gap-x-3 px-3 py-2.5 text-sm">
        <span className="flex-1 font-semibold">{field.field}{body !== saved && <span className="ml-2 text-xs font-normal text-amber-700">저장 안 함</span>}</span>
        <span className={`text-xs tabular-nums ${problem ? "font-semibold text-red-600" : "text-zinc-500"}`}>{problem ? `${problem} · ` : ""}{count}</span>
      </summary>
      <div className="border-t border-zinc-100 px-3 py-3">
        <div className={`grid gap-3 ${hasScreen ? "" : "md:grid-cols-2"}`}>
          <label className="text-xs text-zinc-500">고치는 칸
            <textarea value={body} onChange={(e) => onChange(e.target.value)} rows={Math.min(24, Math.max(3, body.split("\n").length + 2))}
              className="mt-1 block w-full rounded border border-zinc-300 px-3 py-2 text-sm leading-relaxed text-zinc-900 focus:border-zinc-900 focus:outline-none" />
          </label>
          <div className={`text-xs text-zinc-500 ${hasScreen ? "lg:hidden" : ""}`}>{field.platform}에 나갈 모습
            <div className="mt-1 whitespace-pre-wrap break-words rounded bg-zinc-50 px-3 py-2 text-sm leading-relaxed text-zinc-900">{out || "(빈칸)"}</div>
          </div>
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" disabled={pending || body === saved} onClick={() => onChange(null)} className="rounded border border-zinc-300 px-2.5 py-1 text-xs hover:border-zinc-900 disabled:opacity-30">취소</button>
          <button type="button" disabled={pending || body === saved} onClick={() => save(body)} className="rounded bg-zinc-900 px-3 py-1 text-xs text-white hover:bg-zinc-700 disabled:opacity-30">{pending ? "저장 중…" : "저장"}</button>
        </div>
        {versions.length > 1 && (
          <details className="mt-3 rounded border border-zinc-200">
            <summary className="cursor-pointer select-none px-3 py-2 text-sm text-zinc-600">이전 글 보기 <span className="text-zinc-400">({versions.length - 1}개)</span></summary>
            <div className="overflow-x-auto border-t border-zinc-200">
              <HistoryTable versions={versions.map((v) => ({ ...v, title: "" }))} pending={pending}
                onRestore={(v) => { if (confirm(`${fmtDateTime(v.saved_at)} 글로 되돌릴까요? (지금 글도 기록에 남아요)`)) save(v.body); }} />
            </div>
          </details>
        )}
      </div>
    </details>
  );
}
