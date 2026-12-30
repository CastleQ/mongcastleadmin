import assert from "node:assert/strict";
import { test } from "node:test";
import { hoursLabel, platformBlocks, type BookingRow } from "./platform-blocks.ts";

const D = "2027-03-10";
const row = (p: Partial<BookingRow>): BookingRow => ({ id: 1, date: D, package: null, channel: null, ...p });
/** "날짜 플랫폼 상품[시간][*=이미 참]" 문자열로 줄여 비교 */
const show = (rows: BookingRow[]) =>
  platformBlocks(rows, "2000-01-01").map((b) =>
    `${b.date.slice(5)} ${b.platform} ${b.product}${b.hours ? " " + hoursLabel(b.hours) : ""}${b.filled ? "*" : ""}`);

// docs/운영규칙.md 4-1 표 그대로
test("낮 예약(네이버) → 낮타임·하루종일·시간당 10~17, 밤타임은 계속 판다. 네이버 낮타임은 이미 참", () => {
  assert.deepEqual(show([row({ package: "낮", channel: "네이버플레이스" })]), [
    "03-10 네이버 낮타임*", "03-10 네이버 하루종일",
    "03-10 스페이스클라우드 시간당 10~17시", "03-10 스페이스클라우드 낮타임", "03-10 스페이스클라우드 하루종일",
  ]);
});

test("밤 예약 → 밤타임·하루종일·시간당 18~23, 낮타임은 계속 판다", () => {
  assert.deepEqual(show([row({ package: "밤" })]), [
    "03-10 네이버 밤타임", "03-10 네이버 하루종일",
    "03-10 스페이스클라우드 시간당 18~23시", "03-10 스페이스클라우드 밤타임", "03-10 스페이스클라우드 하루종일",
  ]);
});

test("하루종일 예약 → 그날 전부 + 다음날 시간당 0~9 (다음날 낮타임·하루종일은 10시부터라 안 겹침)", () => {
  assert.deepEqual(show([row({ package: "전일", channel: "스페이스클라우드" })]), [
    "03-10 네이버 낮타임", "03-10 네이버 밤타임", "03-10 네이버 하루종일",
    "03-10 스페이스클라우드 시간당 10~24시", "03-10 스페이스클라우드 낮타임", "03-10 스페이스클라우드 밤타임", "03-10 스페이스클라우드 하루종일*",
    "03-11 스페이스클라우드 시간당 0~9시",
  ]);
});

test("밤+밤샘 → 밤타임·하루종일·시간당 18~24 + 다음날 0~9. 네이버 밤타임은 이미 참", () => {
  assert.deepEqual(show([row({ package: "밤+밤샘", channel: "네이버플레이스" })]), [
    "03-10 네이버 밤타임*", "03-10 네이버 하루종일",
    "03-10 스페이스클라우드 시간당 18~24시", "03-10 스페이스클라우드 밤타임", "03-10 스페이스클라우드 하루종일",
    "03-11 스페이스클라우드 시간당 0~9시",
  ]);
});

test("시간당 13~16 (스페이스클라우드) → 낮타임·하루종일, 시간당은 이미 참", () => {
  assert.deepEqual(show([row({ package: "기타", channel: "스페이스클라우드", start_time: "13:00:00", end_time: "16:00:00" })]), [
    "03-10 네이버 낮타임", "03-10 네이버 하루종일",
    "03-10 스페이스클라우드 시간당*", "03-10 스페이스클라우드 낮타임", "03-10 스페이스클라우드 하루종일",
  ]);
});

test("네이버 '기타' 18~21 → 네이버 밤타임이 이미 찬 것 (네이버엔 시간당 상품이 없음)", () => {
  assert.deepEqual(show([row({ package: "기타", channel: "네이버플레이스", start_time: "18:00", end_time: "21:00" })]), [
    "03-10 네이버 밤타임*", "03-10 네이버 하루종일",
    "03-10 스페이스클라우드 시간당 18~21시", "03-10 스페이스클라우드 밤타임", "03-10 스페이스클라우드 하루종일",
  ]);
});

test("스페이스클라우드 시간당 예약 + 같은 날 네이버 밤 → 시간당은 밤 시간만 막는다(이미 찬 13~16은 빼고)", () => {
  const blocks = platformBlocks([
    row({ id: 1, package: "기타", channel: "스페이스클라우드", start_time: "13:00", end_time: "16:00" }),
    row({ id: 2, package: "밤", channel: "네이버플레이스" }),
  ], D);
  const hourly = blocks.find((b) => b.product === "시간당");
  assert.equal(hourly?.filled, false);
  assert.equal(hoursLabel(hourly?.hours ?? []), "18~23시");
});

test("새벽 시간당 예약은 전날 하루종일(다음날 9시까지)과 겹친다", () => {
  assert.deepEqual(show([row({ package: "기타", start_time: "02:00", end_time: "05:00" })]), [
    "03-09 네이버 하루종일", "03-09 스페이스클라우드 하루종일",
    "03-10 스페이스클라우드 시간당 2~5시",
  ]);
});

test("같은 날 낮+밤 → 시간당은 한 줄에 구간 따로(빈 17~18시는 안 막음), 고정 상품은 한 줄씩. fromDate 이전은 뺀다", () => {
  const blocks = platformBlocks([row({ id: 1, package: "낮" }), row({ id: 2, package: "밤" })], D);
  const sc = blocks.find((b) => b.platform === "스페이스클라우드" && b.product === "하루종일");
  assert.deepEqual(sc?.bookingIds, [1, 2]);
  const hourly = blocks.filter((b) => b.product === "시간당");
  assert.equal(hourly.length, 1);
  assert.equal(hoursLabel(hourly[0].hours ?? []), "10~17시, 18~23시");
  assert.equal(platformBlocks([row({ package: "전일" })], "2027-03-11").length, 1); // 다음날 0~9시만 남음
});

test("전날 하루종일 + 그날 밤+밤샘 → 시간당 0~9시, 18~24시 (사이 낮 시간은 열어 둠) — 2026-12-11 실제 장부", () => {
  const blocks = platformBlocks([row({ id: 1, date: "2027-03-09", package: "전일" }), row({ id: 2, package: "밤+밤샘" })], D);
  const hourly = blocks.find((b) => b.date === D && b.product === "시간당");
  assert.equal(hoursLabel(hourly?.hours ?? []), "0~9시, 18~24시");
});

test("맞닿은 구간은 합친다 (10~17 + 17~20 → 10~20)", () => {
  const blocks = platformBlocks([row({ id: 1, package: "낮" }), row({ id: 2, package: "기타", start_time: "17:00", end_time: "20:00" })], D);
  assert.equal(hoursLabel(blocks.find((b) => b.product === "시간당")?.hours ?? []), "10~20시");
});
