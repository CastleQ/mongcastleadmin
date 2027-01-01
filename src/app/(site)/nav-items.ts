export type NavItem = { href: string; label: string };

/** 로그인 없이 누구나 */
export const PUBLIC_NAV: NavItem[] = [
  { href: "/reservations", label: "예약현황" },
  { href: "/guide", label: "이용 가이드" },
  { href: "/games", label: "보유 게임" },
];

/** 관리자만 */
export const ADMIN_NAV: NavItem[] = [
  { href: "/ledger", label: "거래" },
  { href: "/templates", label: "고객 응대 템플릿" },
  { href: "/sales", label: "매출현황" },
  { href: "/customers", label: "고객관리" },
  { href: "/info", label: "몽캐슬파티룸 정보" },
];

/** 관리자만, 자주 안 쓰는 것. 접힌 '기타' 안에 둔다 (사장님 결정 2027-01) */
export const ETC_NAV: NavItem[] = [
  { href: "/games/manage", label: "게임 관리" },
  { href: "/guide/manage", label: "이용 가이드 편집" },
  { href: "/calendar-sync", label: "구글캘린더 연동" },
  { href: "/calendar-match", label: "달력 맞추기" },
  { href: "/admins", label: "관리자 권한 관리" },
];

/** 주소가 관리자 구역인지 (proxy·layout 공용) */
export const isAdminPath = (path: string) => [...ADMIN_NAV, ...ETC_NAV].some((n) => path === n.href || path.startsWith(n.href + "/"));

/** settings 표에서 메뉴 순서를 담는 줄. 값은 { public, admin, etc: 주소[] } */
export const NAV_ORDER_KEY = "nav_order";
export type NavLists = { public: NavItem[]; admin: NavItem[]; etc: NavItem[] };

/** 저장된 순서대로 늘어놓은 메뉴. 모르는 주소는 버리고, 순서에 없는(새로 생긴) 메뉴는 원래 묶음 끝에 붙인다. 공개 메뉴는 공개 안에서만 */
export function arrangeNav(saved: unknown): NavLists {
  const left = new Map([...PUBLIC_NAV, ...ADMIN_NAV, ...ETC_NAV].map((n) => [n.href, n]));
  const pick = (v: unknown, open: boolean) => (Array.isArray(v) ? v : []).flatMap((href) => {
    const n = left.get(href);
    if (!n || PUBLIC_NAV.includes(n) !== open) return [];
    left.delete(href); // 두 번 적혀 있어도 한 번만
    return [n];
  });
  const v = (saved ?? {}) as { public?: unknown; admin?: unknown; etc?: unknown };
  const pub = pick(v.public, true), admin = pick(v.admin, false), etc = pick(v.etc, false);
  const rest = (list: NavItem[]) => list.filter((n) => left.has(n.href));
  return { public: [...pub, ...rest(PUBLIC_NAV)], admin: [...admin, ...rest(ADMIN_NAV)], etc: [...etc, ...rest(ETC_NAV)] };
}
