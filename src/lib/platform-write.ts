import type { Platform } from "./platform-blocks.ts";

/**
 * 사장님이 비교 화면에서 고른 것만 플랫폼에 적용하는 일감. settings 표의 이 키에 최근 것부터 담는다(되돌리기용).
 * 실제로 적는 일은 웨일 확장프로그램(tools/block-extension/write.js)이 한다.
 */
export const WRITES_KEY = "platform_writes";
/** 이 시간 안에 시작하지 못한 일감은 버린다: PC가 꺼져 있다가 한참 뒤에 저절로 바뀌지 않게 */
export const WRITE_WAIT = 30 * 60_000;
const KEEP = 30;

/** key = 비교에 쓰는 칸 이름. from = 사장님이 본 지금 값, 플랫폼 값이 이것과 다르면 손대지 않는다 */
export type WriteItem = { key: string; from: string; to: string };
/** done = 마친 시각. fails = 바뀌지 않은 칸 → 까닭 */
export type WriteJob = { at: string; platform: Platform; items: WriteItem[]; done: string | null; fails: Record<string, string> };

const KEYS: Partial<Record<Platform, RegExp>> = {
  스페이스클라우드: /^(공간명|한 줄 소개|공간 소개|시설 안내|예약 시 주의사항|(낮타임|밤타임|하루종일|시간당) (상품명|소개|최대인원|기준인원|추가요금|[월화수목금토일]요일|공휴일))$/,
};
export const canWrite = (platform: Platform, key: string) => !!KEYS[platform]?.test(key);
export const bare = (s: string) => s.replace(/\s/g, "");
export const isWaiting = (job: WriteJob | undefined, now: number) => !!job && !job.done && now - Date.parse(job.at) < WRITE_WAIT;

/** 고른 것 → 일감. 시간당 가격은 낮·밤을 따로 고를 수 있어 24칸 가운데 적힌 칸만 겹쳐 쓴다 */
export function makeJob(platform: Platform, values: Record<string, string>, picks: Record<string, string>[], at: string): WriteJob {
  const to: Record<string, string> = {};
  for (const pick of picks) for (const [key, v] of Object.entries(pick)) {
    if (!canWrite(platform, key) || typeof v !== "string" || values[key] === undefined) throw new Error("바꿀 수 없는 칸이 들어 있어요. 화면을 새로고침해 주세요.");
    const hours = /^시간당 .요일$|^시간당 공휴일$/.test(key) ? (to[key] ?? values[key]).split(",") : null;
    to[key] = hours ? v.split(",").map((x, i) => x || hours[i]).join(",") : v;
  }
  const items = Object.keys(to).filter((k) => to[k] !== values[k]).map((key) => ({ key, from: values[key], to: to[key] }));
  if (!items.length) throw new Error("바꿀 것을 골라 주세요.");
  return { at, platform, items, done: null, fails: {} };
}

/** 바뀐 칸만 원래 값으로 */
export const undoJob = (job: WriteJob, at: string): WriteJob =>
  ({ at, platform: job.platform, done: null, fails: {}, items: job.items.filter((i) => !job.fails[i.key]).map((i) => ({ key: i.key, from: i.to, to: i.from })) });

/** 새로 읽은 값이 바라던 값과 같은 칸만 '바뀜'으로 친다 */
export function finishJob(job: WriteJob, why: Record<string, string>, values: Record<string, string>, now: string): WriteJob {
  const fails: Record<string, string> = {};
  for (const { key, to } of job.items) {
    if (values[key] !== undefined && bare(values[key]) === bare(to)) continue;
    fails[key] = why[key] ?? (values[key] === undefined ? "저장한 뒤 다시 읽지 못해 확인하지 못함" : "저장했는데도 바뀌지 않음");
  }
  return { ...job, done: now, fails };
}

export const pushJob = (jobs: WriteJob[], job: WriteJob) => [job, ...jobs].slice(0, KEEP);
