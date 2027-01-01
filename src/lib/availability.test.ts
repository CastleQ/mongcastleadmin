import assert from "node:assert/strict";
import { test } from "node:test";
import { slotStates, slotStatesByTime } from "./availability.ts";

test("slotStates: 낮·밤 독립, 전일은 둘 다 비어야 가능", () => {
  assert.deepEqual(slotStates([]), { 낮: "가능", 밤: "가능", 전일: "가능" });
  assert.deepEqual(slotStates(["낮"]), { 낮: "예약", 밤: "가능", 전일: "불가" });
  assert.deepEqual(slotStates(["밤+밤샘"]), { 낮: "가능", 밤: "예약", 전일: "불가" });
  assert.deepEqual(slotStates(["낮", "밤"]), { 낮: "예약", 밤: "예약", 전일: "불가" });
  assert.deepEqual(slotStates(["전일"]), { 낮: "예약", 밤: "예약", 전일: "예약" });
  assert.deepEqual(slotStates(["시간대여"]), { 낮: "예약", 밤: "예약", 전일: "예약" }); // 모르는 패키지는 하루 전체 막음
});

const D = "2027-01-17", PREV = "2027-01-16";
const open = (rows: Parameters<typeof slotStatesByTime>[0]) =>
  Object.entries(slotStatesByTime(rows, D)).filter(([, v]) => v === "가능").map(([k]) => k);

test("slotStatesByTime: 낮 10~19시면 밤·전일 불가 (2027-01-17 실제 예약)", () => {
  assert.deepEqual(slotStatesByTime([{ date: D, package: "낮", start_time: "10:00:00", end_time: "19:00:00" }], D), { 낮: "예약", 밤: "불가", 전일: "불가" });
});

test("slotStatesByTime: 전날 밤+밤샘이 12시에 끝나면 낮·전일 불가, 09시에 끝나면 모두 가능", () => {
  const night = (end_time: string) => [{ date: PREV, package: "밤+밤샘", start_time: "18:00:00", end_time }];
  assert.deepEqual(open(night("12:00:00")), ["밤"]);
  assert.deepEqual(open(night("09:00:00")), ["낮", "밤", "전일"]);
});

test("slotStatesByTime: 시각이 없으면 패키지 기본 시간, 기타 13~17시면 밤은 가능", () => {
  assert.deepEqual(open([{ date: D, package: "낮" }]), ["밤"]);
  assert.deepEqual(open([{ date: D, package: "기타" }]), []);
  assert.deepEqual(open([{ date: D, package: "기타", start_time: "13:00", end_time: "17:00" }]), ["밤"]);
});
