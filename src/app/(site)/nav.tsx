"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ADMIN_NAV, ETC_NAV, PUBLIC_NAV, type NavItem } from "./nav-items";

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

function Group({ title, items, path }: { title: string; items: NavItem[]; path: string }) {
  return (
    <div className="flex shrink-0 md:block">
      <div className="hidden md:block px-4 pb-1 pt-3 text-xs font-semibold tracking-wide text-zinc-400">{title}</div>
      {items.map((n) => <Item key={n.href} n={n} active={isActive(n, path)} />)}
    </div>
  );
}

/** 접었다 펴는 묶음. 처음엔 늘 닫혀 있고, 안에 지금 화면이 있으면 제목을 진하게 */
function Fold({ title, items, path }: { title: string; items: NavItem[]; path: string }) {
  const [open, setOpen] = useState(false);
  const here = items.some((n) => isActive(n, path));
  return (
    <div className="flex shrink-0 md:block">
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

/** 공개 메뉴는 항상, 관리자 메뉴는 관리자에게만. 폰에선 가로 탭, PC에선 세로 그룹 */
export function Nav({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav className="flex md:flex-col overflow-x-auto md:overflow-visible bg-white md:rounded-lg md:border border-b border-zinc-200 md:pb-2">
      <Group title="공개" items={PUBLIC_NAV} path={path} />
      {admin && (
        <>
          <div className="hidden md:block mx-4 mt-2 border-t border-zinc-200" />
          <div className="md:hidden self-stretch border-l border-zinc-200 mx-1" />
          <Group title="관리자" items={ADMIN_NAV} path={path} />
          <div className="hidden md:block mx-4 mt-2 border-t border-zinc-200" />
          <div className="md:hidden self-stretch border-l border-zinc-200 mx-1" />
          <Fold title="기타" items={ETC_NAV} path={path} />
        </>
      )}
    </nav>
  );
}
