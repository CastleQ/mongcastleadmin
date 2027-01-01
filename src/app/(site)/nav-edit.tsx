"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { NavItem, NavLists } from "./nav-items";

const ETC = "기타"; // 두 묶음의 경계. 메뉴가 이 줄을 넘어가면 묶음이 바뀐다

/** 메뉴 순서 편집: 관리자·기타를 한 줄로 늘어놓고 끌어서 옮긴다. 놓을 때마다 onChange (= 바로 저장) */
export function NavEdit({ lists, onChange }: { lists: NavLists; onChange: (next: NavLists) => void }) {
  const [rows, setRows] = useState<(NavItem | typeof ETC)[]>([...lists.admin, ETC, ...lists.etc]);
  const [drag, setDrag] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const grab = useRef({ y: 0, offset: 0 }); // 지금 포인터 높이, 잡은 곳(메뉴 위끝에서)
  const now = useRef(rows);
  useLayoutEffect(() => { now.current = rows; });

  const key = (r: NavItem | typeof ETC) => (r === ETC ? ETC : r.href);
  const save = (list: typeof rows) => {
    const cut = list.indexOf(ETC);
    onChange({ admin: list.slice(0, cut) as NavItem[], etc: list.slice(cut + 1) as NavItem[] });
  };
  const nodes = () => [...(box.current?.children ?? [])] as HTMLElement[];

  /** 잡은 메뉴를 포인터 자리에 띄운다 (자리가 바뀐 뒤에도 손끝을 그대로 따라오게) */
  const follow = () => {
    const el = nodes().find((e) => e.dataset.key === drag);
    if (!el || !box.current) return;
    el.style.transform = `translateY(${grab.current.y - grab.current.offset - box.current.getBoundingClientRect().top - el.offsetTop}px) scale(1.03)`;
  };
  useLayoutEffect(follow);

  useEffect(() => {
    if (!drag) return;
    const before = now.current;
    const move = (e: PointerEvent) => {
      grab.current.y = e.clientY;
      const all = nodes(), el = all.find((x) => x.dataset.key === drag);
      if (!el || !box.current) return;
      const center = e.clientY - grab.current.offset - box.current.getBoundingClientRect().top + el.offsetHeight / 2;
      const at = all.filter((x) => x !== el && x.offsetTop + x.offsetHeight / 2 < center).length;
      const list = now.current, from = list.findIndex((r) => key(r) === drag);
      if (at !== from) {
        const next = list.filter((_, i) => i !== from);
        next.splice(at, 0, list[from]);
        now.current = next;
        setRows(next);
      } else follow();
    };
    const end = () => {
      const el = nodes().find((e) => e.dataset.key === drag);
      if (el) el.style.transform = "";
      setDrag(null);
      if (now.current !== before) save(now.current);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    // 끄는 동안 한 번만 건다. 바뀌는 값은 모두 ref 로 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag]);

  const down = (e: ReactPointerEvent<HTMLElement>, href: string) => {
    if (e.button !== 0) return;
    grab.current = { y: e.clientY, offset: e.clientY - e.currentTarget.getBoundingClientRect().top };
    setDrag(href);
  };
  /** 키보드: 위·아래 화살표로 한 칸 */
  const arrow = (e: KeyboardEvent, i: number) => {
    const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : -1;
    if (to < 0 || to >= rows.length || drag) return;
    e.preventDefault();
    const next = [...rows];
    [next[i], next[to]] = [next[to], next[i]];
    setRows(next);
    save(next);
  };

  return (
    <div ref={box} className="relative select-none">
      {rows.map((r, i) => r === ETC ? (
        <div key={ETC} data-key={ETC}>
          <div className="mx-4 mt-2 border-t border-zinc-200" />
          <div className="px-4 pb-1 pt-3 text-xs font-semibold tracking-wide text-zinc-400">{ETC}</div>
        </div>
      ) : (
        <div key={r.href} data-key={r.href} role="button" tabIndex={0} aria-label={`${r.label} 옮기기 (위·아래 화살표)`}
          onPointerDown={(e) => down(e, r.href)} onKeyDown={(e) => arrow(e, i)}
          className={`flex touch-none items-center justify-between whitespace-nowrap border-l-[3px] border-transparent px-4 py-2.5 text-[15px] text-zinc-700 ${
            drag === r.href ? "relative z-10 cursor-grabbing rounded-md bg-white font-semibold shadow-lg ring-1 ring-zinc-300" : "cursor-grab hover:bg-zinc-50"}`}>
          {r.label}<span aria-hidden className="text-zinc-400">☰</span>
        </div>
      ))}
    </div>
  );
}
