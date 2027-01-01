import assert from "node:assert/strict";
import { test } from "node:test";
import { ADMIN_NAV, arrangeNav, ETC_NAV, isAdminPath } from "../app/(site)/nav-items.ts";

test("isAdminPath: '기타'로 옮긴 메뉴도 로그인해야 열린다, 공개 화면은 아니다", () => {
  for (const p of ["/ledger/1", "/info", "/games/manage", "/guide/manage", "/calendar-sync", "/calendar-match", "/admins"]) assert.equal(isAdminPath(p), true, p);
  for (const p of ["/reservations", "/guide", "/games"]) assert.equal(isAdminPath(p), false, p);
});

test("arrangeNav: 저장된 순서·묶음대로, 모르는 주소는 버리고 빠진 메뉴는 원래 묶음 끝에", () => {
  assert.deepEqual(arrangeNav(null), { admin: ADMIN_NAV, etc: ETC_NAV });
  const r = arrangeNav({ admin: ["/calendar-match", "/sales", "/none", "/sales", 3], etc: ["/info"] });
  const href = (l: { href: string }[]) => l.map((n) => n.href);
  assert.deepEqual(href(r.admin), ["/calendar-match", "/sales", "/ledger", "/templates", "/customers"]);
  assert.deepEqual(href(r.etc), ["/info", "/games/manage", "/guide/manage", "/calendar-sync", "/admins"]);
});
