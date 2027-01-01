import assert from "node:assert/strict";
import { test } from "node:test";
import { crossesMidnight, hhmm, packageTime, timeRange } from "./hours.ts";

test("hours: 패키지별 기본 시간", () => {
  assert.deepEqual(packageTime("낮"), { start: "10:00", end: "17:00" });
  assert.deepEqual(packageTime("밤"), { start: "18:00", end: "23:00" });
  assert.deepEqual(packageTime("밤+밤샘"), { start: "18:00", end: "09:00" });
  assert.deepEqual(packageTime("전일"), { start: "10:00", end: "09:00" });
  assert.equal(packageTime("기타"), null); // 기타는 공란
  assert.equal(packageTime(null), null);
});

test("hours: 자정을 넘으면 '익일'", () => {
  assert.equal(timeRange("10:00", "17:00"), "10:00~17:00");
  assert.equal(timeRange("18:00", "23:00"), "18:00~23:00");
  assert.equal(timeRange("18:00", "09:00"), "18:00~익일09:00");
  assert.equal(timeRange("10:00", "09:00"), "10:00~익일09:00");
  assert.equal(crossesMidnight("18:00", "18:00"), true); // 같으면 24시간 = 다음 날
  assert.equal(timeRange("10:00", null), ""); // 한쪽만 있으면 안 보여줌
  assert.equal(timeRange(null, null), "");
  assert.equal(timeRange("10:00:00", "17:00:00"), "10:00~17:00"); // DB time 칸은 초까지 온다
  assert.equal(hhmm("23:30:00"), "23:30");
  assert.equal(hhmm(null), "");
});
