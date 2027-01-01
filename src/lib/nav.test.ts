import assert from "node:assert/strict";
import { test } from "node:test";
import { isAdminPath } from "../app/(site)/nav-items.ts";

test("isAdminPath: '기타'로 옮긴 메뉴도 로그인해야 열린다, 공개 화면은 아니다", () => {
  for (const p of ["/ledger/1", "/info", "/games/manage", "/guide/manage", "/calendar-sync", "/calendar-match", "/admins"]) assert.equal(isAdminPath(p), true, p);
  for (const p of ["/reservations", "/guide", "/games"]) assert.equal(isAdminPath(p), false, p);
});
