import { addDays, packageKind } from "./calendar.ts";
import { hhmm, isTime, packageTime } from "./hours.ts";

/**
 * 달력 맞추기: 장부 예약 → 네이버·스페이스클라우드에서 막아야 할 칸.
 * 규칙은 docs/운영규칙.md 4-1 (2026-12-06 사장님 확인). 상품마다 시간대를 두고,
 * 예약이 차지한 시간과 겹치는 상품은 다 막는다 — 그러면 표의 규칙이 저절로 나온다
 * (낮 예약 → 낮타임·하루종일, 하루종일 예약 → 다음날 0~9시까지 등).
 */
export type Platform = "네이버" | "스페이스클라우드";
export type Product = "낮타임" | "밤타임" | "하루종일" | "시간당";

/** 그날 0시 기준 시각(시). 24를 넘으면 다음 날 */
const PRODUCT_HOURS: Record<Exclude<Product, "시간당">, [number, number]> = {
  낮타임: [10, 17],
  밤타임: [18, 23],
  하루종일: [10, 33], // 오전 10시 ~ 다음날 9시
};
export const PLATFORM_PRODUCTS: Record<Platform, Product[]> = {
  네이버: ["낮타임", "밤타임", "하루종일"],
  스페이스클라우드: ["시간당", "낮타임", "밤타임", "하루종일"],
};
const CHANNEL_PLATFORM: Record<string, Platform> = { 네이버플레이스: "네이버", 스페이스클라우드: "스페이스클라우드" };
/** 이 패키지로 들어온 예약은 그 플랫폼의 이 상품을 이미 채우고 있다.
 *  밤+밤샘은 밤타임으로 팔린다 — 2026-12-12 네이버 밤+밤샘 예약이 네이버 밤타임 '확정'으로 보였다 */
const PACKAGE_PRODUCT: Record<string, Product> = { 낮: "낮타임", 밤: "밤타임", 전일: "하루종일", 기타: "시간당" };

/** platform_blocks.blocked_by — 누가 막았나 (supabase/platform-blocks.sql) */
export const BLOCKERS = ["AI", "사장님"];

/** platform_blocks 한 줄 */
export type BlockRecord = { id: number; date: string; platform: Platform; product: Product; hours: string; blocked_by: string };

/** 막을 칸 ↔ 기록을 맞대는 열쇠. 시간당은 시간 글자까지 같아야 같은 칸 (시간이 바뀌면 다시 막아야 함) */
export const blockKey = (b: { date: string; platform: string; product: string; hours: string }) =>
  `${b.date}|${b.platform}|${b.product}|${b.hours}`;
export const blockHours = (b: Block) => (b.hours ? hoursLabel(b.hours) : "");

export type BookingTime = { date: string; package: string | null; start_time?: string | null; end_time?: string | null };
export type BookingRow = BookingTime & { id: number; channel: string | null };

export type Block = {
  date: string;
  platform: Platform;
  product: Product;
  /** 시간당만: 막을 시각 구간들 [시작, 끝] (0~24). 겹치거나 맞닿은 구간은 합침 */
  hours?: [number, number][];
  /** 그 플랫폼에 이 예약으로 이미 차 있음 → 따로 막을 필요 없음 */
  filled: boolean;
  bookingIds: number[];
};

const DAY = 24;
const hour = (t: string) => +t.slice(0, 2) + +t.slice(3, 5) / 60;

/** 예약이 차지하는 시간 [시작, 끝] — 그날 0시 기준 시. 시각이 없으면 패키지 기본 시간, 모르면 하루종일 */
export function bookingSpan(r: BookingTime): [number, number] {
  const s = hhmm(r.start_time), e = hhmm(r.end_time);
  const t = isTime(s) && isTime(e) ? { start: s, end: e } : packageTime(r.package) ?? { start: "10:00", end: "09:00" };
  const a = hour(t.start), b = hour(t.end);
  return [a, b <= a ? b + DAY : b];
}

/** 이 예약이 date 의 그 상품 시간과 겹치나. 예약현황과 달력 맞추기가 함께 쓴다 */
export function overlaps(r: BookingTime, date: string, product: Exclude<Product, "시간당">): boolean {
  const [a, b] = bookingSpan(r);
  const [ps, pe] = PRODUCT_HOURS[product];
  const shift = (Date.parse(date) - Date.parse(r.date)) / 3_600_000; // 날짜 차이(시)
  return shift + ps < b && a < shift + pe;
}

/** 예약들 → 막을 칸 목록 (날짜·플랫폼·상품 순). fromDate 이전 날짜의 칸은 뺀다 */
export function platformBlocks(rows: BookingRow[], fromDate: string): Block[] {
  const map = new Map<string, Block>();
  const add = (date: string, platform: Platform, product: Product, id: number, filled: boolean, hours?: [number, number]) => {
    if (date < fromDate) return;
    const key = `${date}|${platform}|${product}`;
    const b = map.get(key) ?? { date, platform, product, filled: false, bookingIds: [] };
    if (!b.bookingIds.includes(id)) b.bookingIds.push(id);
    // 시간당: 그 플랫폼 시간당 예약이 이미 채운 시간은 빼고, 다른 예약 시간만 막는다
    if (hours) { if (!filled) b.hours = mergeRanges([...(b.hours ?? []), hours]); }
    else if (filled) b.filled = true;
    map.set(key, b);
  };

  for (const r of rows) {
    const [a, b] = bookingSpan(r);
    const source = CHANNEL_PLATFORM[r.channel ?? ""];
    let own = PACKAGE_PRODUCT[packageKind(r.package)];
    // 네이버엔 시간당 상품이 없다 → '기타'로 적힌 네이버 예약은 그 시간을 품는 상품으로 들어온 것 (2027-01-03 18~21시 = 밤타임)
    if (source === "네이버" && own === "시간당") {
      own = PLATFORM_PRODUCTS.네이버.find((p) => p !== "시간당" && PRODUCT_HOURS[p][0] <= a && b <= PRODUCT_HOURS[p][1]) ?? own;
    }
    for (const platform of Object.keys(PLATFORM_PRODUCTS) as Platform[]) {
      const filledBy = (p: Product) => platform === source && p === own;
      // 고정 상품: 전날·그날 상품 중 예약 시간과 겹치는 것 (전날 하루종일은 그날 9시까지)
      for (const shift of [-1, 0, 1]) {
        const date = addDays(r.date, shift);
        for (const p of PLATFORM_PRODUCTS[platform]) {
          if (p === "시간당") continue;
          if (overlaps(r, date, p)) add(date, platform, p, r.id, filledBy(p));
        }
      }
      // 시간당: 날짜마다 자른 시간
      if (PLATFORM_PRODUCTS[platform].includes("시간당")) {
        for (let d = Math.floor(a / DAY); d * DAY < b; d++) {
          const s = Math.max(a, d * DAY) - d * DAY, e = Math.min(b, (d + 1) * DAY) - d * DAY;
          add(addDays(r.date, d), platform, "시간당", r.id, filledBy("시간당"), [s, e]);
        }
      }
    }
  }

  for (const b of map.values()) if (b.product === "시간당") b.filled = !b.hours;
  const platformOrder = Object.keys(PLATFORM_PRODUCTS);
  return [...map.values()].sort((x, y) =>
    x.date.localeCompare(y.date)
    || platformOrder.indexOf(x.platform) - platformOrder.indexOf(y.platform)
    || PLATFORM_PRODUCTS[x.platform].indexOf(x.product) - PLATFORM_PRODUCTS[y.platform].indexOf(y.product));
}

function mergeRanges(list: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [s, e] of [...list].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

/** "0~9시, 18~24시" 처럼 */
export const hoursLabel = (ranges: [number, number][]) => {
  const f = (h: number) => (Number.isInteger(h) ? String(h) : `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`);
  return ranges.map(([s, e]) => `${f(s)}~${f(e)}시`).join(", ");
};
