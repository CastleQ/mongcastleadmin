/**
 * '달력 맞추기' PC 프로그램(tools/naver-block/watch.mjs)과 admin이 주고받는 쪽지.
 * settings 표의 두 줄을 쓴다: 버튼을 누른 시각(block_request)과 프로그램이 알려 온 상태(block_status).
 */
export const REQUEST_KEY = "block_request";
export const STATUS_KEY = "block_status";
export const RUN_STATES = ["대기", "작업 중", "로그인 필요", "멈춤"] as const;
export type RunState = (typeof RUN_STATES)[number];

/** at = 마지막 신호, next = 다음 자동 실행, handled = 처리를 마친 버튼 요청 시각 (모두 ISO) */
export type RunStatus = { state: RunState; note: string; at: string; next: string | null; handled: string | null };

const text = (o: object, k: string): string | null => {
  const v = (o as Record<string, string | null | undefined>)[k];
  return typeof v === "string" ? v : null;
};
const iso = (v: string | null) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);

/** 프로그램이 보낸 내용 → 저장할 상태. 모르는 상태면 null */
export function parseStatus(body: object | null | undefined, now: string): RunStatus | null {
  if (!body) return null;
  const state = RUN_STATES.find((s) => s === text(body, "state"));
  if (!state) return null;
  return { state, note: (text(body, "note") ?? "").slice(0, 300), at: iso(text(body, "at")) ?? now, next: iso(text(body, "next")), handled: iso(text(body, "handled")) };
}

/** 프로그램은 1분마다 신호를 보낸다 → 5분 넘게 없으면 PC나 프로그램이 꺼진 것 */
export const isOnline = (s: RunStatus | null, now: number) => !!s && now - Date.parse(s.at) < 5 * 60_000;
export const isPending = (request: string | null, s: RunStatus | null) =>
  !!request && (!s?.handled || Date.parse(request) > Date.parse(s.handled));
