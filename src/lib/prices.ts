import type { Platform } from "./platform-blocks.ts";

/** 요금표 한 곳: settings 표 'prices' 키. 정보 페이지·거래 제안·응대 템플릿이 모두 이걸 읽음 */
export const DAYS = ["평일", "금", "주말"] as const; // 금 = 금요일·공휴일 전날, 주말 = 토·일·공휴일
export const PKGS = ["낮", "밤", "전일"] as const;
export type Triple = [number, number, number]; // [평일, 금, 주말]
export type Prices = {
  낮: Triple; 밤: Triple; 전일: Triple;
  밤샘: number;   // 밤 패키지 옵션
  보증금: number; // 청소보증금 (입금액 포함, 지인·기타 채널 없음)
  기준인원: number; 인원추가: number; // 기준인원 초과 시 1인당 (모든 패키지·요일 같음)
  정원: number;
  시간당: Record<(typeof HOURLY)[number], Triple>; // 패키지 요금에서 계산하지 않고 따로 정하는 값
  예외: PlatformPrice[]; // 한 플랫폼에서만 일부러 다르게 받는 금액
};
export const HOURLY = ["낮타임", "밤타임", "낮 연장", "밤 연장"] as const;
/** day 는 DAYS 의 순서(0 평일 · 1 금 · 2 주말) */
export type PlatformPrice = { platform: Platform; pkg: (typeof PKGS)[number]; day: 0 | 1 | 2; price: number };

/** 지인 채널 할인: 총 금액 ×0.8 (= 20% 할인). 견적 계산과 가격 정보 표시가 같은 값을 쓴다 */
export const FRIEND_DISCOUNT_RATE = 0.8;
/** 위 할인율을 "20" 처럼 퍼센트 숫자로 */
export const friendDiscountPct = () => Math.round((1 - FRIEND_DISCOUNT_RATE) * 100);

/** 저가(개인 연락·계좌이체) 기준 */
export const DEFAULT_PRICES: Prices = {
  낮: [40_000, 40_000, 120_000],
  밤: [80_000, 110_000, 180_000],
  전일: [100_000, 160_000, 270_000],
  밤샘: 30_000,
  보증금: 50_000,
  기준인원: 10, 인원추가: 5_000, 정원: 25,
  시간당: {
    낮타임: [6_000, 6_000, 40_000],
    밤타임: [16_000, 30_000, 60_000],
    "낮 연장": [6_000, 6_000, 10_000],
    "밤 연장": [10_000, 10_000, 10_000],
  },
  // 네이버 평일 낮 분류가 월~금이라 금요일도 같은 값
  예외: [{ platform: "네이버", pkg: "낮", day: 0, price: 50_000 }, { platform: "네이버", pkg: "낮", day: 1, price: 50_000 }],
};

type Legacy = { 기본?: Partial<Record<(typeof PKGS)[number], Triple>>; 플랫폼?: Partial<Record<(typeof PKGS)[number], Triple>> };
const isPlatformPrice = (x: PlatformPrice) => ["네이버", "스페이스클라우드"].includes(x?.platform) && PKGS.includes(x.pkg) && [0, 1, 2].includes(x.day) && x.price > 0;
const isTriple = (v: unknown): v is Triple => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number");

/** settings 값이 일부만 있거나 옛 형식(기본/플랫폼 2단)이어도 → 저가 기준 한 줄로 */
export function mergePrices(v: unknown): Prices {
  const p = (v ?? {}) as Partial<Prices> & Legacy;
  const pick = (pkg: (typeof PKGS)[number]): Triple => {
    if (isTriple(p[pkg])) return p[pkg];
    const a = p.기본?.[pkg], b = p.플랫폼?.[pkg];
    if (isTriple(a) && isTriple(b)) return [0, 1, 2].map((i) => Math.min(a[i], b[i])) as Triple;
    return isTriple(a) ? a : isTriple(b) ? b : DEFAULT_PRICES[pkg];
  };
  const num = (k: keyof Prices) => (typeof p[k] === "number" ? (p[k] as number) : (DEFAULT_PRICES[k] as number));
  return { 낮: pick("낮"), 밤: pick("밤"), 전일: pick("전일"), 밤샘: num("밤샘"), 보증금: num("보증금"), 기준인원: num("기준인원"), 인원추가: num("인원추가"), 정원: num("정원"),
    시간당: Object.fromEntries(HOURLY.map((h) => [h, isTriple(p.시간당?.[h]) ? p.시간당[h] : DEFAULT_PRICES.시간당[h]])) as Prices["시간당"],
    예외: Array.isArray(p.예외) ? p.예외.filter(isPlatformPrice) : DEFAULT_PRICES.예외 };
}

const won = (n: number) => n.toLocaleString("ko-KR");

/** 템플릿 자리표 → 값. {{평일 낮}} {{금 밤}} {{주말 전일}} {{밤샘}} {{보증금}} {{기준인원}} {{인원추가}} */
export function priceTokens(p: Prices): Record<string, string> {
  const out: Record<string, string> = { 밤샘: won(p.밤샘), 보증금: won(p.보증금), 기준인원: String(p.기준인원), 인원추가: won(p.인원추가) };
  for (const pkg of PKGS) DAYS.forEach((day, i) => { out[`${day} ${pkg}`] = won(p[pkg][i]); });
  return out;
}

/**
 * 본문의 {{자리표}}를 현재 값으로. 모르는 자리표는 그대로 둠.
 * extra 는 '핵심 정보' 표에서 온 값({{출입 비밀번호}} 등) — 같은 이름이면 요금표가 이긴다
 */
export function fillPrices(body: string, p: Prices, extra: Record<string, string> = {}): string {
  const t = { ...extra, ...priceTokens(p) };
  return body.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (whole, key: string) => t[key] ?? whole);
}
