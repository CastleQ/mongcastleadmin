import { priceTokens, type Prices } from "./prices.ts";
import type { Platform } from "./platform-blocks.ts";

/** 이벤트 목록. settings 표의 이 키에 통째로 담는다 */
export const EVENTS_KEY = "events";
/** 바로 전에 저장했던 이벤트 목록 (되돌리기용) */
export const EVENTS_PREV_KEY = "events_prev";
export type PromoEvent = {
  id: string;
  /** 손님에게 보일 이름. 금액은 적지 않는다 (docs/운영규칙.md 4-3) */
  name: string;
  /** 관리자만 보는 메모 */
  memo: string;
  /** YYYY-MM-DD. 비우면 시작은 바로, 끝은 끌 때까지 */
  start: string; end: string;
  /** 손님 글에 날짜를 함께 적을지 */
  showDates: boolean;
  platforms: Platform[];
  on: boolean;
};

const BOTH: Platform[] = ["네이버", "스페이스클라우드"];
const MEMO = "1만원 캐시백. 이벤트마다 각각 지급(최대 3만원)";
export const DEFAULT_EVENTS: PromoEvent[] = ["리뷰 작성 캐시백", "성신여대 재학생 캐시백", "생일자 캐시백"]
  .map((name, i) => ({ id: `basic-${i + 1}`, name, memo: MEMO, start: "", end: "", showDates: false, platforms: BOTH, on: true }));

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** 저장된 값을 읽는다. 아직 저장한 적이 없을 때만 기본 세 가지 */
export function parseEvents(v: unknown): PromoEvent[] {
  if (!Array.isArray(v)) return DEFAULT_EVENTS;
  return (v as Partial<PromoEvent>[]).filter((e) => e && typeof e.id === "string" && typeof e.name === "string" && !!e.name).map((e) => ({
    id: e.id!, name: e.name!, memo: typeof e.memo === "string" ? e.memo : "",
    start: isDate(e.start) ? e.start : "", end: isDate(e.end) ? e.end : "",
    showDates: e.showDates === true, platforms: BOTH.filter((p) => e.platforms?.includes(p)), on: e.on === true,
  }));
}

export type EventState = "진행 중" | "시작 전" | "끝남" | "꺼짐";
export const eventState = (e: PromoEvent, today: string): EventState =>
  !e.on ? "꺼짐" : e.start && e.start > today ? "시작 전" : e.end && e.end < today ? "끝남" : "진행 중";

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
export const eventPeriod = (e: PromoEvent) => (e.start || e.end ? `${e.start && md(e.start)}~${e.end && md(e.end)}` : "");

/** 그 플랫폼 글의 {{이벤트}} 자리에 들어갈 말. 진행 중인 것이 없으면 빈 글 */
export const eventText = (events: PromoEvent[], platform: Platform, today: string) =>
  events.filter((e) => e.platforms.includes(platform) && eventState(e, today) === "진행 중")
    .map((e) => (e.showDates && eventPeriod(e) ? `${e.name}(${eventPeriod(e)})` : e.name)).join(", ");

/** 플랫폼 글에서 쓸 수 있는 자리표 → 값 (예외 가격까지 반영) */
export function platformTokens(prices: Prices, events: PromoEvent[], platform: Platform, today: string): Record<string, string> {
  return { ...priceTokens(platformPrices(prices, platform)), 정원: String(prices.정원), 이벤트: eventText(events, platform, today) };
}

/** 그 플랫폼에서 실제로 받을 패키지 요금 */
export function platformPrices(prices: Prices, platform: Platform): Prices {
  const out = { ...prices, 낮: [...prices.낮], 밤: [...prices.밤], 전일: [...prices.전일] } as Prices;
  for (const x of prices.예외) if (x.platform === platform) out[x.pkg][x.day] = x.price;
  return out;
}

/** 자리표를 값으로. 진행 중인 이벤트가 없으면 {{이벤트}} 가 든 줄은 통째로 뺀다. 모르는 자리표는 그대로 둔다 */
export function renderText(body: string, tokens: Record<string, string>): string {
  return body.split("\n").filter((l) => tokens.이벤트 || !/\{\{\s*이벤트\s*\}\}/.test(l)).join("\n")
    .replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (whole, key: string) => tokens[key] ?? whole);
}

/** max = 칸 전체 글자 수, line = 한 줄 글자 수(줄마다 따로 넣는 칸), max 없음 = 플랫폼 한도를 아직 모름 */
export type TextField = { platform: Platform; field: string; min?: number; max?: number; line?: number };

const products = (names: string[], fields: Omit<TextField, "platform">[], platform: Platform): TextField[] =>
  names.flatMap((n) => fields.map((f) => ({ ...f, platform, field: `${n} ${f.field}` })));

/** 플랫폼 수정 화면의 글 칸. 한도는 2027-01-02에 두 플랫폼 화면에서 확인한 값 */
export const TEXT_FIELDS: TextField[] = [
  { platform: "네이버", field: "업체 상세설명", max: 2000 },
  { platform: "네이버", field: "찾아오는 길", max: 400 },
  { platform: "네이버", field: "반려동물 안내", max: 200 },
  ...products(["낮타임", "밤타임", "하루종일"], [
    { field: "상품명", max: 30 }, { field: "소개", min: 20, max: 1000 }, { field: "추가 설명" }, { field: "유의사항" }, { field: "이용 시간 안내", max: 50 },
  ], "네이버"),
  { platform: "네이버", field: "옵션: 인원 추가금" },
  { platform: "네이버", field: "옵션: 무료 인원추가" },
  { platform: "네이버", field: "옵션: 생일자" },
  { platform: "스페이스클라우드", field: "공간명", max: 18 },
  { platform: "스페이스클라우드", field: "한 줄 소개", max: 27 },
  { platform: "스페이스클라우드", field: "공간 소개", min: 20, max: 500 },
  { platform: "스페이스클라우드", field: "시설 안내", line: 100 },
  { platform: "스페이스클라우드", field: "예약 시 주의사항", line: 100 },
  ...products(["낮타임", "밤타임", "하루종일", "시간당"], [{ field: "상품명", max: 17 }, { field: "소개", min: 20, max: 400 }], "스페이스클라우드"),
];
export const findField = (platform: string, field: string) => TEXT_FIELDS.find((f) => f.platform === platform && f.field === field);

/** 나갈 글(자리표를 채운 뒤)이 한도를 어기면 그 까닭, 괜찮으면 null */
export function textProblem(f: TextField, text: string): string | null {
  if (f.max && text.length > f.max) return `${text.length - f.max}자 넘침`;
  if (f.min && text.length < f.min) return `${f.min}자보다 짧음`;
  const long = f.line ? text.split("\n").findIndex((l) => l.length > f.line!) : -1;
  if (long >= 0) return `${long + 1}번째 줄이 ${f.line}자를 넘음`;
  if (/\n {5,}/.test(text)) return "줄 앞에 빈칸이 많이 섞여 있음";
  const left = text.match(/\{\{[^{}]*\}\}/)?.[0];
  return left ? `모르는 자리표 ${left}` : null;
}

export type PlatformText = { id: number; platform: Platform; field: string; body: string; updated_at: string };
export type PlatformTextVersion = { id: number; text_id: number; body: string; saved_at: string };
