import assert from "node:assert/strict";
import { test } from "node:test";
import { ADMIN_NAV, arrangeNav, ETC_NAV, isAdminPath, PUBLIC_NAV } from "../app/(site)/nav-items.ts";

test("isAdminPath: '기타'로 옮긴 메뉴도 로그인해야 열린다, 공개 화면은 아니다", () => {
  for (const p of ["/ledger/1", "/info", "/games/manage", "/guide/manage", "/calendar-sync", "/calendar-match", "/admins"]) assert.equal(isAdminPath(p), true, p);
  for (const p of ["/reservations", "/guide", "/games"]) assert.equal(isAdminPath(p), false, p);
});

test("arrangeNav: 저장된 순서·묶음대로, 모르는 주소는 버리고 빠진 메뉴는 원래 묶음 끝에", () => {
  assert.deepEqual(arrangeNav(null), { public: PUBLIC_NAV, admin: ADMIN_NAV, etc: ETC_NAV });
  const r = arrangeNav({ public: ["/games", "/ledger"], admin: ["/guide", "/calendar-match", "/sales", "/none", "/sales", 3], etc: ["/info"] });
  const href = (l: { href: string }[]) => l.map((n) => n.href);
  assert.deepEqual(href(r.public), ["/games", "/reservations", "/guide"]); // 관리자 메뉴는 공개로, 공개 메뉴는 관리자로 못 넘어간다
  assert.deepEqual(href(r.admin), ["/calendar-match", "/sales", "/ledger", "/templates", "/customers"]);
  assert.deepEqual(href(r.etc), ["/info", "/games/manage", "/guide/manage", "/calendar-sync", "/admins"]);
});
