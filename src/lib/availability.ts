import { packageKind } from "./calendar.ts";
import { overlaps, type BookingTime } from "./platform-blocks.ts";

export const SLOTS = ["낮", "밤", "전일"] as const;
export type Slot = (typeof SLOTS)[number];
export type SlotState = "가능" | "예약" | "불가";

/** 손님 달력: 예약 가능한 슬롯 색 (낮 노랑 · 밤 파랑 · 전일 초록). 불가·예약은 모두 회색 */
export const OPEN_COLOR: Record<Slot, string> = {
  낮: "bg-yellow-200 text-yellow-950 hover:bg-yellow-300",
  밤: "bg-sky-200 text-sky-950 hover:bg-sky-300",
  전일: "bg-green-200 text-green-950 hover:bg-green-300",
};

/**
 * 손님 달력용: 하루에 잡힌 패키지들 → 낮·밤·전일 슬롯 상태. 손님 쪽 자료(public_reservations)엔 시각이 없어 이름으로 본다
 * (사장님 결정 2027-01: 손님 화면은 지금대로 유지).
 * 전일 = 낮+밤이므로 둘 다 비어야 가능. 전일(또는 알 수 없는 기타) 예약은 하루 전체를 막음.
 */
export function slotStates(packages: (string | null)[]): Record<Slot, SlotState> {
  const kinds = packages.map(packageKind);
  const full = kinds.includes("전일") || kinds.includes("기타");
  const 낮: SlotState = full || kinds.includes("낮") ? "예약" : "가능";
  const 밤: SlotState = full || kinds.includes("밤") ? "예약" : "가능";
  const 전일: SlotState = full ? "예약" : 낮 === "가능" && 밤 === "가능" ? "가능" : "불가";
  return { 낮, 밤, 전일 };
}

const SLOT_PRODUCT = { 낮: "낮타임", 밤: "밤타임", 전일: "하루종일" } as const;

/**
 * 관리자 달력용: 실제 시작·종료 시각으로 본 그날 슬롯 상태. 달력 맞추기와 같은 계산(overlaps).
 * rows 에는 전날·다음 날 예약도 넣는다 — 밤샘이 다음 날 낮까지 이어질 수 있다.
 */
export function slotStatesByTime(rows: BookingTime[], date: string): Record<Slot, SlotState> {
  const byName = slotStates(rows.filter((r) => r.date === date).map((r) => r.package)); // '예약'·'불가' 글자만 빌려 쓴다
  const state = (s: Slot): SlotState => {
    if (!rows.some((r) => overlaps(r, date, SLOT_PRODUCT[s]))) return "가능";
    return byName[s] === "가능" ? "불가" : byName[s];
  };
  return { 낮: state("낮"), 밤: state("밤"), 전일: state("전일") };
}
