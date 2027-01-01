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
