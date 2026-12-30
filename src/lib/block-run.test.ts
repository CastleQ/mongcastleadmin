import { test } from "node:test";
import assert from "node:assert/strict";
import { isOnline, isPending, parseStatus } from "./block-run.ts";

const NOW = "2027-01-05T03:00:00.000Z";

test("프로그램이 보낸 상태를 읽고, 모르는 상태는 버린다", () => {
  assert.deepEqual(parseStatus({ state: "대기", note: "새로 막음 2칸", next: "2027-01-05T05:00:00Z", handled: "이상한 값" }, NOW),
    { state: "대기", note: "새로 막음 2칸", at: NOW, next: "2027-01-05T05:00:00.000Z", handled: null });
  assert.equal(parseStatus({ state: "??" }, NOW), null);
  assert.equal(parseStatus(null, NOW), null);
});

test("5분 넘게 신호가 없으면 꺼진 것", () => {
  const s = parseStatus({ state: "대기" }, NOW);
  assert.equal(isOnline(s, Date.parse(NOW) + 4 * 60_000), true);
  assert.equal(isOnline(s, Date.parse(NOW) + 6 * 60_000), false);
  assert.equal(isOnline(null, Date.parse(NOW)), false);
});

test("버튼 요청은 프로그램이 처리할 때까지 기다리는 중", () => {
  const s = parseStatus({ state: "대기", handled: NOW }, NOW);
  assert.equal(isPending(null, s), false);
  assert.equal(isPending(NOW, s), false);
  assert.equal(isPending("2027-01-05T03:01:00.000Z", s), true);
  assert.equal(isPending(NOW, null), true);
});
