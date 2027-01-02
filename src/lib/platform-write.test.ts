import { test } from "node:test";
import assert from "node:assert/strict";
import { finishJob, isWaiting, makeJob, undoJob } from "./platform-write.ts";

const SC = "스페이스클라우드", AT = "2027-01-02T00:00:00.000Z";
const hours = (day: string, night: string) => Array.from({ length: 24 }, (_, h) => (h >= 4 && h < 17 ? day : night)).join(",");

test("시간당 낮·밤을 함께 고르면 한 요일로 합치고, 하나만 고르면 나머지 시간은 그대로", () => {
  const values = { "시간당 월요일": hours("6000", "20000") };
  const night = { "시간당 월요일": hours("", "16000") }, day = { "시간당 월요일": hours("7000", "") };
  assert.equal(makeJob(SC, values, [night], AT).items[0].to, hours("6000", "16000"));
  assert.equal(makeJob(SC, values, [night, day], AT).items[0].to, hours("7000", "16000"));
});

test("이미 같은 칸은 빼고, 모르는 칸·안 읽은 칸·네이버는 거절", () => {
  const values = { "낮타임 토요일": "110000", "낮타임 공휴일": "120000", "밤샘 요금": "30000" };
  const job = makeJob(SC, values, [{ "낮타임 토요일": "120000", "낮타임 공휴일": "120000" }], AT);
  assert.deepEqual(job.items, [{ key: "낮타임 토요일", from: "110000", to: "120000" }]);
  for (const [p, pick] of [[SC, { "밤샘 요금": "1" }], [SC, { 공간명: "가" }], ["네이버", { "낮타임 토요일": "1" }], [SC, { "낮타임 공휴일": "120000" }]] as const)
    assert.throws(() => makeJob(p, values, [pick as Record<string, string>], AT));
});

test("다시 읽은 값으로만 성공을 판정하고, 되돌리기는 바뀐 칸만", () => {
  const job = makeJob(SC, { 공간명: "옛", "한 줄 소개": "옛", "공간 소개": "옛" }, [{ 공간명: "새 이름", "한 줄 소개": "새", "공간 소개": "새" }], AT);
  const done = finishJob(job, { "한 줄 소개": "27자를 넘음" }, { 공간명: "새  이름", "한 줄 소개": "옛" }, AT);
  assert.deepEqual(done.fails, { "한 줄 소개": "27자를 넘음", "공간 소개": "저장한 뒤 다시 읽지 못해 확인하지 못함" });
  assert.deepEqual(undoJob(done, AT).items, [{ key: "공간명", from: "새 이름", to: "옛" }]);
});

test("끝났거나 30분이 지난 일감은 프로그램에 주지 않는다", () => {
  const job = makeJob(SC, { 공간명: "옛" }, [{ 공간명: "새" }], AT), t = Date.parse(AT);
  assert.deepEqual([isWaiting(job, t + 60_000), isWaiting(job, t + 31 * 60_000), isWaiting({ ...job, done: AT }, t), isWaiting(undefined, t)], [true, false, false, false]);
});
