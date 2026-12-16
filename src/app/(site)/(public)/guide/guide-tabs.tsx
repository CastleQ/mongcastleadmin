"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import type { Contact } from "@/lib/settings";
import { ContactModal } from "../reservations/public-cells";

/**
 * 이용 가이드 탭. 내용(panels)은 서버가 다 그려서 넘기고, 여기선 보이기만 바꾼다(탭 전환에 서버 왕복 없음).
 * 고른 탭은 주소(?tab=)에 남긴다 — 안내 문자에 `/guide?tab=오시는 길` 처럼 탭을 바로 여는 링크를 넣을 수 있게.
 */
export function GuideTabs({ tabs, initial, panels, contact }: { tabs: string[]; initial: string; panels: ReactNode[]; contact: Contact | null }) {
  const [tab, setTab] = useState(tabs.includes(initial) ? initial : tabs[0]);
  const [contactOpen, setContactOpen] = useState(false);
  const pick = (t: string) => {
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  };

  const copy = async (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button[data-contact]")) return setContactOpen(true);
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-copy]");
    if (!b) return;
    await navigator.clipboard.writeText(b.dataset.copy ?? "");
    const was = b.textContent;
    b.textContent = "복사됨";
    setTimeout(() => { b.textContent = was; }, 1500);
  };

  return (
    <>
      {/* 폰에서 넘치면 다음 줄로 (가로로 밀리면 끝 탭을 손님이 못 본다) */}
      <div className="mb-4 flex flex-wrap border-b-2 border-zinc-900" role="tablist" aria-label="이용 가이드">
        {tabs.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={t === tab} onClick={() => pick(t)}
            className={`shrink-0 whitespace-nowrap rounded-t px-3 py-2 text-sm font-semibold ${t === tab ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100"}`}>
            {t}
          </button>
        ))}
      </div>
      {/* 본문의 <button data-copy="글자"> 는 그 글자를 복사, <button data-contact> 는 연락처 창 (글은 관리자가 편집 화면에서 씀) */}
      <div onClick={copy}>
        {tabs.map((t, i) => <div key={t} role="tabpanel" hidden={t !== tab}>{panels[i]}</div>)}
      </div>
      <ContactModal contact={contact} open={contactOpen} onClose={() => setContactOpen(false)} />
    </>
  );
}
