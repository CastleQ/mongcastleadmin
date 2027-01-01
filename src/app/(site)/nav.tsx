"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { NavEdit } from "./nav-edit";
import { arrangeNav, PUBLIC_NAV, type NavItem, type NavLists } from "./nav-items";

function Item({ n, active }: { n: NavItem; active: boolean }) {
  return (
    <Link
      href={n.href}
      className={`block whitespace-nowrap px-4 py-2.5 text-[15px] md:border-l-[3px] ${
        active
          ? "font-bold text-zinc-900 bg-zinc-100 border-b-2 border-b-zinc-900 md:border-b-0 md:border-l-zinc-900"
          : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 md:border-l-transparent"
      }`}
    >
      {n.label}
    </Link>
  );
}

const isActive = (n: NavItem, path: string) => path === n.href || (n.href !== "/" && path.startsWith(n.href + "/"));

function Group({ title, items, path, extra }: { title: string; items: NavItem[]; path: string; extra?: ReactNode }) {
  return (
    <div className="flex shrink-0 md:block">
      <div className="hidden md:flex items-center justify-between px-4 pb-1 pt-3 text-xs font-semibold tracking-wide text-zinc-400">{title}{extra}</div>
      {items.map((n) => <Item key={n.href} n={n} active={isActive(n, path)} />)}
    </div>
  );
}

/** 접었다 펴는 묶음. 처음엔 늘 닫혀 있고, 안에 지금 화면이 있으면 제목을 진하게 */
function Fold({ title, items, path }: { title: string; items: NavItem[]; path: string }) {
  const [open, setOpen] = useState(false);
  const here = items.some((n) => isActive(n, path));
  return (
    <div data-fold className="flex shrink-0 md:block">
      <button type="button" aria-expanded={open}
        onClick={(e) => {
          const el = e.currentTarget;
          setOpen(!open);
          // 폰은 가로 탭이라 펼친 메뉴가 화면 오른쪽 밖에 생긴다 → 제목을 왼쪽 끝으로 밀어 보이게
          if (!open) requestAnimationFrame(() => el.scrollIntoView({ inline: "start", block: "nearest" }));
        }}
        className={`flex items-center justify-between gap-1 whitespace-nowrap px-4 py-2.5 text-[15px] hover:bg-zinc-50 md:w-full md:pb-1 md:pt-3 md:text-xs md:font-semibold md:tracking-wide ${here ? "font-bold text-zinc-900" : "text-zinc-600 md:text-zinc-400"}`}>
        {title}<span aria-hidden className={`transition-transform ${open ? "rotate-90" : ""}`}>▸</span>
      </button>
      {open && items.map((n) => <Item key={n.href} n={n} active={isActive(n, path)} />)}
    </div>
  );
}

/**
 * 공개 메뉴는 항상, 관리자 메뉴는 관리자에게만. 폰에선 가로 탭, PC에선 세로 그룹.
 * [편집](PC만)을 켠 동안 관리자·기타 메뉴를 끌어 옮긴다. 공개 메뉴는 손님 화면과 같아 옮기지 않는다.
 */
export function Nav({ admin, order }: { admin: boolean; order?: unknown }) {
  const path = usePathname();
  const [lists, setLists] = useState(() => arrangeNav(order));
  const [editing, setEditing] = useState(false);
  const [failed, setFailed] = useState(false);
  // 로그인하거나 다른 기기에서 바꿔 서버가 새 순서를 주면 따라간다
  const fresh = JSON.stringify(order ?? null);
  const [seen, setSeen] = useState(fresh);
  if (seen !== fresh) {
    setSeen(fresh);
    setLists(arrangeNav(order));
  }

  // 놓을 때마다 바로 저장한다 → 창을 닫거나 새로고침해도 남는다 (keepalive: 닫는 순간에도 끝까지 보냄)
  const save = async (next: NavLists) => {
    setLists(next);
    const body = JSON.stringify({ admin: next.admin.map((n) => n.href), etc: next.etc.map((n) => n.href) });
    const ok = await fetch("/api/nav-order", { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" }, body })
      .then((r) => r.ok && !r.redirected, () => false);
    setFailed(!ok);
  };
  const editButton = (
    <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}
      className={`rounded border px-2 py-0.5 text-xs font-medium ${editing ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 text-zinc-600 hover:bg-zinc-50"}`}>
      편집
    </button>
  );
  return (
    <nav className="flex md:flex-col overflow-x-auto md:overflow-visible bg-white md:rounded-lg md:border border-b border-zinc-200 md:pb-2">
      <div inert={editing} className={`flex shrink-0 md:block ${editing ? "opacity-40" : ""}`}><Group title="공개" items={PUBLIC_NAV} path={path} /></div>
      {admin && (
        <>
          <div className="hidden md:block mx-4 mt-2 border-t border-zinc-200" />
          <div className="md:hidden self-stretch border-l border-zinc-200 mx-1" />
          <Group title="관리자" items={editing ? [] : lists.admin} path={path} extra={editButton} />
          {failed && <p role="alert" className="px-4 py-1 text-xs text-red-600">순서를 저장하지 못했어요. 다시 옮겨 주세요.</p>}
          {editing ? <NavEdit lists={lists} onChange={save} /> : (
            <>
              <div className="hidden md:block mx-4 mt-2 border-t border-zinc-200" />
              <div className="md:hidden self-stretch border-l border-zinc-200 mx-1" />
              <Fold title="기타" items={lists.etc} path={path} />
            </>
          )}
        </>
      )}
    </nav>
  );
}
