import assert from "node:assert/strict";
import { test } from "node:test";
import { suggestAmount } from "./pricing.ts";

test("suggestAmount: 요일·패키지·채널·보증금", () => {
  // 2026-09-16 수요일(평일), 09-18 금, 09-19 토
  assert.equal(suggestAmount("2026-09-16", "낮", "네이버플레이스")?.total, 40_000 + 50_000);
  assert.equal(suggestAmount("2026-09-16", "낮", "스페이스클라우드")?.total, 40_000 + 50_000);
  assert.equal(suggestAmount("2026-09-16", "밤", "별도컨택", undefined, 13)?.total, 80_000 + 15_000 + 50_000); // 11~13인 3명 추가
  assert.equal(suggestAmount("2026-09-19", "전일", "지인", undefined, 20)?.total, 256_000); // (270,000 + 10명 50,000) × 0.8 — 전일도 인원 추가를 받는다
  assert.equal(suggestAmount("2026-09-18", "밤", "별도컨택")?.total, 110_000 + 50_000);
  assert.equal(suggestAmount("2026-09-19", "밤+밤샘", "네이버플레이스")?.total, 180_000 + 30_000 + 50_000);
  assert.equal(suggestAmount("2026-09-16", "기타", "지인"), null);
  assert.equal(suggestAmount("", "밤", "지인"), null);
});

test("suggestAmount: 지인은 총 금액에서 20% 할인 (보증금 없음)", () => {
  const sg = suggestAmount("2026-09-19", "전일", "지인"); // 주말 전일 270,000
  assert.equal(sg?.deposit, 0);                           // 지인은 청소보증금 없음
  assert.equal(sg?.total, 216_000);                       // 270,000 × 0.8
  assert.match(sg?.label ?? "", /지인할인 20%/);
  // 밤 + 밤샘 + 인원 추가도 모두 할인 대상
  assert.equal(suggestAmount("2026-09-19", "밤+밤샘", "지인", undefined, 12)?.total, Math.round((180_000 + 30_000 + 10_000) * 0.8));
  // 지인이 아니면 할인 없음
  assert.equal(suggestAmount("2026-09-19", "전일", "별도컨택")?.total, 270_000 + 50_000);
});

test("suggestAmount: 인원 추가는 11명부터 1인당 5,000원, 모든 패키지·요일 같음 (2027-01)", () => {
  const total = (date: string, pkg: string, n: number) => suggestAmount(date, pkg, null, undefined, n)?.total;
  assert.equal(total("2027-01-09", "낮", 10), 120_000);          // 토, 10명까지 기본
  assert.equal(total("2027-01-09", "밤", 11), 180_000 + 5_000);
  assert.equal(total("2027-01-09", "전일", 25), 270_000 + 75_000); // 정원까지
  assert.equal(total("2027-01-06", "전일", 15), 100_000 + 25_000); // 평일 전일도 받는다
  assert.equal(total("2027-01-08", "밤+밤샘", 12), 110_000 + 30_000 + 10_000);
});

test("suggestAmount: 공휴일·공휴일 전날·기타 채널", async () => {
  const { dayType } = await import("./holidays.ts");
  assert.equal(dayType("2026-10-09"), "주말");   // 한글날(금) → 주말 요금
  assert.equal(dayType("2026-10-08"), "금요일"); // 한글날 전날(목) → 금요일 요금
  assert.equal(dayType("2026-09-23"), "금요일"); // 추석 연휴 전날(수)
  assert.equal(dayType("2026-09-22"), "평일");
  assert.equal(suggestAmount("2026-10-08", "밤", "네이버플레이스")?.total, 110_000 + 50_000);
  assert.equal(suggestAmount("2026-10-09", "낮", "네이버플레이스")?.total, 120_000 + 50_000);
  assert.equal(suggestAmount("2026-09-16", "낮", "인스타")?.deposit, 0); // 기타 채널은 보증금 없음
  assert.equal(suggestAmount("2026-09-16", "낮", null)?.deposit, 0);
  assert.match(suggestAmount("2026-10-08", "밤", null)!.label, /^공휴일 전일 밤 /); // 목요일
  assert.match(suggestAmount("2027-02-05", "낮", null)!.label, /^공휴일 전일 낮 /); // 금요일이어도
  assert.match(suggestAmount("2026-11-27", "밤", null)!.label, /^금요일 밤 /);
  assert.match(suggestAmount("2026-10-08", "전일", null)!.label, /^공휴일 전일 하루종일 /);
  assert.match(suggestAmount("2026-11-27", "전일", null)!.label, /^금요일 전일 /);
});

test("prices: 자리표 치환·설정값 반영", async () => {
  const { fillPrices, mergePrices, DEFAULT_PRICES } = await import("./prices.ts");
  assert.equal(fillPrices("낮 {{평일 낮}}원, 밤샘 +{{밤샘}}, 모름 {{없음}}", DEFAULT_PRICES), "낮 40,000원, 밤샘 +30,000, 모름 {{없음}}");
  const custom = mergePrices({ 낮: [55_000, 55_000, 110_000], 보증금: 60_000 });
  assert.equal(custom.밤[0], 80_000); // 빠진 건 기본값
  assert.deepEqual(mergePrices({ 기본: { 낮: [50_000, 50_000, 100_000] }, 플랫폼: { 낮: [40_000, 40_000, 110_000] } }).낮, [40_000, 40_000, 100_000]); // 옛 2단 형식 → 저가
  assert.equal(suggestAmount("2026-09-16", "낮", "네이버플레이스", custom)?.total, 55_000 + 60_000);
});
