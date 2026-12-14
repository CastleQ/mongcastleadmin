import { test } from "node:test";
import assert from "node:assert/strict";
import { must } from "./load.ts";

test("불러오기 성공이면 자료를, 실패면 빈 목록 대신 오류를 낸다", () => {
  assert.deepEqual(must({ data: [1], error: null }), [1]);
  assert.throws(() => must({ data: null, error: { message: "timeout" } }), /timeout/);
});
