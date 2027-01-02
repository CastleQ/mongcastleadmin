import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PRICES, mergePrices } from "./prices.ts";
import { DEFAULT_EVENTS, eventState, eventText, findField, parseEvents, platformPrices, platformTokens, renderText, textProblem } from "./platform-texts.ts";

const ev = { ...DEFAULT_EVENTS[0], name: "봄 이벤트", start: "2027-03-01", end: "2027-03-31" };

test("이벤트 상태: 시작일·마지막 날 당일은 진행 중, 끄면 꺼짐", () => {
  assert.deepEqual(["2027-02-28", "2027-03-01", "2027-03-31", "2027-04-01"].map((d) => eventState(ev, d)), ["시작 전", "진행 중", "진행 중", "끝남"]);
  assert.equal(eventState({ ...ev, on: false }, "2027-03-10"), "꺼짐");
  assert.equal(eventState({ ...ev, end: "" }, "2030-01-01"), "진행 중");
});

test("이벤트 글: 올릴 곳만, 날짜는 켰을 때만", () => {
  const list = [{ ...ev, platforms: ["네이버" as const] }];
  assert.equal(eventText(list, "네이버", "2027-03-10"), "봄 이벤트");
  assert.equal(eventText(list, "스페이스클라우드", "2027-03-10"), "");
  assert.equal(eventText([{ ...list[0], showDates: true }], "네이버", "2027-03-10"), "봄 이벤트(3/1~3/31)");
});

test("자리표: 이벤트가 없으면 그 줄을 빼고, 모르는 자리표는 막는다", () => {
  const t = platformTokens(DEFAULT_PRICES, [], "네이버", "2027-01-02");
  assert.equal(renderText("최대 {{정원}}인\n이벤트: {{이벤트}}\n끝", t), "최대 25인\n끝");
  assert.equal(textProblem(findField("네이버", "찾아오는 길")!, renderText("{{와이파이}}", t)), "모르는 자리표 {{와이파이}}");
});

test("예외 가격은 그 플랫폼에만, 원래 요금표는 그대로", () => {
  assert.deepEqual(platformPrices(DEFAULT_PRICES, "네이버").낮, [50_000, 50_000, 120_000]);
  assert.deepEqual(platformPrices(DEFAULT_PRICES, "스페이스클라우드").낮, [40_000, 40_000, 120_000]);
  assert.deepEqual(DEFAULT_PRICES.낮, [40_000, 40_000, 120_000]);
});

test("예전에 저장한 요금에도 정원·시간당·예외가 채워지고, 지운 예외는 되살아나지 않는다", () => {
  const old = mergePrices({ 낮: [1, 2, 3], 보증금: 50_000 });
  assert.deepEqual([old.정원, old.시간당.밤타임, old.예외.length], [25, [16_000, 30_000, 60_000], 2]);
  assert.deepEqual(mergePrices({ 예외: [] }).예외, []);
  assert.deepEqual(mergePrices({ 예외: [{ platform: "없는곳", pkg: "낮", day: 0, price: 1 }] }).예외, []);
});

test("이벤트 읽기: 저장한 적 없을 때만 기본 세 개", () => {
  assert.equal(parseEvents(undefined).length, 3);
  assert.deepEqual(parseEvents([]), []);
  assert.equal(parseEvents([{ id: "a", name: "" }]).length, 0);
});

test("글자 수: 전체·한 줄·최소", () => {
  assert.equal(textProblem(findField("스페이스클라우드", "공간명")!, "가".repeat(19)), "1자 넘침");
  assert.equal(textProblem(findField("스페이스클라우드", "시설 안내")!, "짧은 줄\n" + "가".repeat(101)), "2번째 줄이 100자를 넘음");
  assert.equal(textProblem(findField("네이버", "낮타임 소개")!, "짧다"), "20자보다 짧음");
});
