"use client";

import { useState, useTransition } from "react";
import { eventState, type PromoEvent } from "@/lib/platform-texts";
import { PLATFORM_PRODUCTS, type Platform } from "@/lib/platform-blocks";
import { saveEvents } from "./actions";

const PLATFORMS = Object.keys(PLATFORM_PRODUCTS) as Platform[];
const btn = "rounded border border-zinc-300 px-2.5 py-1 text-xs hover:border-zinc-900 disabled:opacity-30";
const input = "rounded border border-zinc-300 px-2 py-1.5 text-sm focus:border-zinc-900 focus:outline-none";

type Props = { saved: PromoEvent[]; previous: PromoEvent[] | null; loadError: string | null; today: string };

/** 🎁 이벤트 표. 진행 중인 이벤트 이름이 플랫폼 글의 {{이벤트}} 자리에 들어간다 */
export function EventCard({ saved, previous, loadError, today }: Props) {
  const [events, setEvents] = useState(saved);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const changed = JSON.stringify(events) !== JSON.stringify(saved);
  const set = (id: string, patch: Partial<PromoEvent>) => setEvents(events.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const save = (next: PromoEvent[]) => {
    const bad = next.find((e) => !e.name.trim() || (e.start && e.end && e.end < e.start));
    if (bad) return setError(bad.name.trim() ? `"${bad.name}"의 끝나는 날이 시작하는 날보다 빨라요` : "이벤트 이름을 적어 주세요");
    setError("");
    start(async () => { try { await saveEvents(next); } catch { setError("저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요."); } });
  };

  return (
    <section id="events" className="rounded-lg border border-zinc-200 bg-white">
      <header className="flex flex-wrap items-center gap-2 border-b border-zinc-100 px-4 py-2.5">
        <h3 className="flex-1 font-bold">🎁 이벤트</h3>
        {previous && !changed && <button type="button" disabled={pending} onClick={() => { if (confirm("이벤트 표를 바로 전에 저장한 내용으로 되돌릴까요?")) save(previous); }} className={btn}>바로 전으로 되돌리기</button>}
        {changed && <button type="button" disabled={pending} onClick={() => { setEvents(saved); setError(""); }} className={btn}>취소</button>}
        {changed && <button type="button" disabled={pending} onClick={() => save(events)} className="rounded bg-zinc-900 px-3 py-1 text-xs text-white hover:bg-zinc-700 disabled:opacity-50">{pending ? "저장 중…" : "저장"}</button>}
      </header>
      {loadError ? <p className="px-4 py-3 text-sm text-red-700">이벤트를 못 읽었어요: {loadError}</p> : (
        <div className="px-4 py-3">
          {error && <p role="alert" className="mb-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <ul className="divide-y divide-zinc-100">
            {events.map((e) => (
              <li key={e.id} className="space-y-2 py-3 first:pt-0">
                <div className="flex items-center gap-2">
                  <input aria-label="이벤트 이름" value={e.name} onChange={(v) => set(e.id, { name: v.target.value })} className={input + " min-w-0 flex-1 font-semibold"} />
                  <span className={`shrink-0 text-xs ${eventState(e, today) === "진행 중" ? "text-emerald-700" : "text-zinc-500"}`}>{eventState(e, today)}</span>
                  <label className="flex shrink-0 items-center gap-1 text-sm"><input type="checkbox" checked={e.on} onChange={(v) => set(e.id, { on: v.target.checked })} />켜기</label>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-600">
                  <span className="flex items-center gap-1">
                    <input type="date" aria-label="시작하는 날" value={e.start} onChange={(v) => set(e.id, { start: v.target.value })} className={input} />~
                    <input type="date" aria-label="끝나는 날" value={e.end} onChange={(v) => set(e.id, { end: v.target.value })} className={input} />
                  </span>
                  {!e.end && <span className="text-xs text-zinc-400">끝나는 날 없음 (끌 때까지)</span>}
                  <label className="flex items-center gap-1"><input type="checkbox" checked={e.showDates} onChange={(v) => set(e.id, { showDates: v.target.checked })} />손님에게 날짜 보이기</label>
                  {PLATFORMS.map((p) => (
                    <label key={p} className="flex items-center gap-1"><input type="checkbox" checked={e.platforms.includes(p)}
                      onChange={(v) => set(e.id, { platforms: PLATFORMS.filter((x) => (x === p ? v.target.checked : e.platforms.includes(x))) })} />{p}</label>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input aria-label="메모" placeholder="메모 (관리자만 봄)" value={e.memo} onChange={(v) => set(e.id, { memo: v.target.value })} className={input + " min-w-0 flex-1 text-zinc-600"} />
                  <button type="button" onClick={() => { if (confirm(`"${e.name}" 이벤트를 지울까요? 잠시 쉬는 거라면 '켜기'만 끄면 돼요.`)) setEvents(events.filter((x) => x.id !== e.id)); }} className="shrink-0 px-2 text-xs text-red-600 hover:underline">지우기</button>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setEvents([...events, { id: crypto.randomUUID(), name: "", memo: "", start: "", end: "", showDates: false, platforms: PLATFORMS, on: true }])} className={btn}>+ 이벤트 추가</button>
          <p className="mt-3 text-xs text-zinc-500">켜져 있고 기간 안인 이벤트 이름이 플랫폼 글의 {"{{이벤트}}"} 자리에 들어가요. 메모는 손님에게 안 보여요.</p>
        </div>
      )}
    </section>
  );
}
