import { test } from "node:test";
import assert from "node:assert/strict";
import { changed, compare, parseRead, toRead, type PageRead } from "./platform-compare.ts";
import { DEFAULT_PRICES } from "./prices.ts";
import type { PlatformText } from "./platform-texts.ts";

const f = (type: string, value: string, more: { id?: string; hint?: string } = {}) => ({ type, value, id: more.id ?? "", name: "", hint: more.hint ?? "" });
const page = (text: string, fields: PageRead["fields"] = []): PageRead => ({ text, fields });
const text = (platform: PlatformText["platform"], field: string, body: string): PlatformText => ({ id: 1, platform, field, body, updated_at: "" });
const admin = (texts: PlatformText[] = [], today = "2027-01-08") => ({ prices: DEFAULT_PRICES, texts, tokens: { 정원: "25", 이벤트: "" }, today });

test("네이버: 가격 분류와 날짜별로 잘못 팔고 있는 날을 찾는다", () => {
  const v = parseRead("네이버", {
    "밤타임 일정": page("2027.01내일\n일월화수목금토\n1\n1개\n주말 밤타임(토~일) 170,000\n2\n1개\n3\n1개\n4\n1개\n5\n1개\n6\n1개\n7\n1개\n평일 밤타임(월~목) 80,000\n8\n1개\n평일 밤타임(월~목) 80,000\n9\n1개\n주말 밤타임(토~일) 170,000\n기본 운영수정하기\n순서/삭제\n평일 밤타임(월~목)20%할인80,000원\n주말 밤타임(토~일)170,000원\n휴일전날 밤타임(18~23)21%할인110,000원\n예매 수량 제한"),
    "밤타임 옵션": page("인원 추가금(10인부터)\n상시운영\n10,000원\n밤샘이용권\n상시운영\n30,000원\n추가 옵션을 선택하세요.\n무료 인원추가체크해주세요\n0"),
  });
  assert.deepEqual([v["밤타임 평일"], v["밤타임 휴일 전날"], v["밤타임 주말"]], ["80000", "110000", "170000"]);
  const { diffs, unread } = compare("네이버", v, admin());
  const night = diffs.filter((d) => d.name.startsWith("밤타임"));
  assert.deepEqual(night.map((d) => `${d.name}: ${d.now} → ${d.want}`), [
    "밤타임 주말: 170,000원 → 180,000원",
    "밤타임에 연결된 인원 옵션: 무료 인원추가 → 인원 추가금",
    "밤타임 1/8(금): 평일 가격 → 휴일 전날 가격만", // 지난 날은 보지 않고, 9일(토)은 맞다
  ]);
  assert.ok(unread.includes("낮타임 평일") && unread.includes("낮타임 날짜별 가격")); // 못 읽은 것을 '같음'으로 세지 않는다
});

test("스페이스클라우드: 요일·시간당 가격, 인원, 번호 붙은 안내 줄", () => {
  const week = ["80,000", "80,000", "80,000", "80,000", "110,000", "170,000", "180,000", "170,000"].map((w) => f("text", `${w} 원`));
  const day = (d: string, n: string) => Array.from({ length: 24 }, (_, h) => `${h >= 4 && h < 17 ? d : n} 원`);
  const v = parseRead("스페이스클라우드", {
    공간: page("메뉴 시설 안내\n시설 안내*\n0자/100자\n1.최대 22명\n수정삭제\n2.단독 화장실\n수정삭제\n예약 시 주의사항*\n1.보증금 안내\n수정삭제", [f("text", "몽캐슬", { id: "space_name" })]),
    "밤타임 정보": page("", ["25", "4", "1", "22"].map((n) => f("tel", n))),
    "밤타임 가격": page("", [...week, f("number", "10", { id: "exc_person" }), f("text", "10,000", { id: "exc_person" })]),
    "시간당 가격": { ...page(""), hours: Object.fromEntries(["월요일", "화요일", "수요일", "목요일"].map((d) => [d, day("6,000", "20,000")])) },
  });
  assert.equal(v["시설 안내"], "최대 22명\n단독 화장실");
  assert.equal(v["예약 시 주의사항"], "보증금 안내");
  const { diffs, unread } = compare("스페이스클라우드", v, admin([text("스페이스클라우드", "시설 안내", "최대 {{정원}}명\n단독 화장실"), text("스페이스클라우드", "공간명", "몽 캐슬")]));
  assert.deepEqual(diffs.map((d) => `${d.name}: ${d.now} → ${d.want}`), [
    "밤타임 토·일·공휴일: 170,000원·180,000원 → 180,000원",
    "시간당 월~목 밤(17~4시): 20,000원 → 16,000원",
    "밤타임 최대 인원: 22명 → 25명",
    "밤타임 1인 추가금: 10,000원 → 5,000원",
    "시설 안내: 최대 22명 → 최대 25명",
  ]);
  assert.ok(unread.includes("시간당 금 낮(4~17시)"));
  // 고칠 값: 요일마다 한 칸, 시간당은 바꿀 시간만, 안내는 줄 그대로
  assert.deepEqual(diffs[0].set, { "밤타임 토요일": "180000", "밤타임 일요일": "180000", "밤타임 공휴일": "180000" });
  assert.equal(diffs[1].set?.["시간당 월요일"], [...Array(24)].map((_, h) => (h >= 4 && h < 17 ? "" : "16000")).join(","));
  assert.deepEqual(diffs[4].set, { "시설 안내": "최대 25명\n단독 화장실" });
  const cheap = compare("스페이스클라우드", { ...v, "밤타임 금요일": "20000" }, admin()).diffs.find((d) => d.name === "밤타임 금");
  assert.match(cheap?.note ?? "", /차이가 커요/);
  assert.equal(compare("스페이스클라우드", v, admin([text("스페이스클라우드", "시설 안내", "가\n" + " ".repeat(30) + "나")])).diffs.find((d) => d.name === "시설 안내")?.set, undefined); // 빈칸이 섞인 글은 못 나간다
});

test("글은 줄바꿈 없이 읽혀도 달라진 줄만 남긴다", () => {
  assert.deepEqual(changed("문의: 카톡 -22인 (최대) -화장실", "문의: 카톡\n-25인 (최대)\n-화장실"), { now: "-22인 (최대)", want: "-25인 (최대)" });
  assert.deepEqual(changed("가\n나", "가"), { now: "나", want: "(지우기)" });
});

test("모양이 다른 내용은 받지 않는다", () => {
  assert.equal(toRead(null, ""), null);
  assert.equal(toRead({ platform: "다른 곳", pages: {} }, ""), null);
  assert.equal(toRead({ platform: "네이버", pages: { 업체: { text: 1, fields: [] } } }, ""), null);
  assert.deepEqual(toRead({ platform: "네이버", pages: {}, stop: "로그인" }, "t"), { platform: "네이버", read: { at: "t", values: {}, stop: "로그인" } });
});
