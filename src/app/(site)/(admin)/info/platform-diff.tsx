import { RunPanel } from "../calendar-match/run-panel";
import { isOnline, parseStatus, STATUS_KEY } from "@/lib/block-run";
import { fmtDateTime } from "@/lib/markdown";
import type { Platform } from "@/lib/platform-blocks";
import { compare, READ_REQUEST_KEY, readKey, type Diff, type PlatformRead } from "@/lib/platform-compare";
import { isWaiting, WRITES_KEY, type WriteJob } from "@/lib/platform-write";
import type { PlatformText } from "@/lib/platform-texts";
import type { Prices } from "@/lib/prices";
import { createClient } from "@/lib/supabase/server";
import { requestRead } from "./actions";
import { UndoButton, WriteForm } from "./write-form";

type Props = { platform: Platform; prices: Prices; texts: PlatformText[]; tokens: Record<string, string>; today: string };
const GROUPS: Diff["group"][] = ["날짜별 가격", "가격", "인원", "글"];
const WAIT = 15 * 60_000; // 두 플랫폼을 다 읽는 데 넉넉한 시간

/** admin 과 플랫폼이 다른 곳만. 스페이스클라우드는 고른 것을 바로 적용할 수 있다 */
export async function PlatformDiff({ platform, prices, texts, tokens, today }: Props) {
  const supabase = await createClient();
  const keys = [readKey("네이버"), readKey("스페이스클라우드")];
  const { data, error } = await supabase.from("settings").select("key,value").in("key", [STATUS_KEY, READ_REQUEST_KEY, WRITES_KEY, ...keys]);
  if (error) return <p className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">비교 결과를 못 읽었어요: {error.message}</p>;
  const value = (key: string) => data.find((r) => r.key === key)?.value;
  const now = new Date();
  const online = isOnline(parseStatus(value(STATUS_KEY), now.toISOString()), now.getTime());
  const asked = (value(READ_REQUEST_KEY) as { at: string } | undefined)?.at;
  const waiting = !!asked && keys.some((k) => ((value(k) as PlatformRead | undefined)?.at ?? "") < asked);
  const late = waiting && now.getTime() - Date.parse(asked) > WAIT;
  const read = value(readKey(platform)) as PlatformRead | undefined;
  const jobs = ((value(WRITES_KEY) ?? []) as WriteJob[]), writing = isWaiting(jobs[0], now.getTime());
  const message = writing ? (online ? `PC의 웨일이 ${jobs[0].platform}를 고치고 있어요 (${jobs[0].items.length}칸). 끝나면 아래 목록에서 사라져요.` : "PC의 웨일이 꺼져 있어요. 30분 안에 웨일을 켜면 적용하고, 넘으면 취소돼요.")
    : waiting && !online ? "PC의 웨일이 꺼져 있어요. 웨일을 켜면 읽기 시작해요."
    : late ? "15분이 지나도 결과가 없어요. PC 웨일의 확장프로그램이 새 버전인지, admin에 로그인되어 있는지 확인한 뒤 다시 눌러 주세요."
    : waiting ? "PC의 웨일이 수정 화면을 읽고 있어요. 5분쯤 걸려요. 이 화면은 저절로 바뀌어요."
    : read ? `${fmtDateTime(read.at)}에 읽은 ${platform} 화면과 비교했어요.`
    : "누르면 PC의 웨일이 두 플랫폼을 읽고, admin과 다른 곳만 아래에 보여 줘요. 플랫폼은 고치지 않아요.";

  return (
    <>
      <RunPanel action={requestRead} label="플랫폼과 비교하기" busyLabel={writing ? "고치는 중…" : "읽는 중…"} busy={writing || waiting && online && !late} tone={writing && !online || waiting && (!online || late) ? "warn" : "ok"} message={message} />
      <History jobs={jobs.filter((j) => j.platform === platform)} busy={writing} now={now.getTime()} />
      {read && <Result busy={writing} read={read} platform={platform} {...compare(platform, read.values, { prices, texts, tokens, today })} />}
    </>
  );
}

/** 적용한 기록. 마지막 것은 펼쳐 둔다 */
function History({ jobs, busy, now }: { jobs: WriteJob[]; busy: boolean; now: number }) {
  const list = jobs.filter((j) => !isWaiting(j, now));
  if (!list.length) return null;
  return (
    <details open={Object.keys(list[0].fails).length > 0} className="mb-4 rounded border border-zinc-200 text-sm">
      <summary className="cursor-pointer select-none px-3 py-2">적용한 기록 <span className="text-zinc-500">{list.length}번</span></summary>
      <ul className="divide-y divide-zinc-100 border-t border-zinc-200">
        {list.map((j) => {
          const bad = Object.entries(j.fails), good = j.items.filter((i) => !j.fails[i.key]);
          return (
            <li key={j.at} className="px-3 py-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="flex-1">{fmtDateTime(j.at)} {j.done ? <>{good.length}칸 바꿈{bad.length > 0 && <span className="text-amber-700"> · {bad.length}칸 못 바꿈</span>}</> : "시작하지 못해 취소됨"}</p>
                {j.done && good.length > 0 && <UndoButton at={j.at} count={good.length} busy={busy} />}
              </div>
              {j.done && good.length > 0 && <p className="text-xs text-zinc-500">{good.map((i) => i.key).join(", ")}</p>}
              {bad.map(([k, why]) => <p key={k} className="text-xs text-amber-700">{k}: {why}</p>)}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function Result({ read, platform, busy, diffs, same, unread }: { read: PlatformRead; platform: Platform; busy: boolean } & ReturnType<typeof compare>) {
  return (
    <section className="mb-6 text-sm" aria-label={`${platform}에서 admin과 다른 곳`}>
      <h3 className="mb-2 font-bold">다른 곳 {diffs.length}개 <span className="font-normal text-zinc-500">· 같은 곳 {same}개</span></h3>
      {read.stop && <p className="mb-2 rounded bg-amber-50 px-3 py-2 text-amber-900">끝까지 읽지 못했어요: {read.stop}</p>}
      {unread.length > 0 && (
        <details className="mb-2 rounded bg-amber-50 px-3 py-2 text-amber-900">
          <summary className="cursor-pointer">읽지 못해 비교하지 못한 칸 {unread.length}개</summary>
          <p className="mt-1">{unread.join(", ")}</p>
        </details>
      )}
      {diffs.some((d) => d.set) ? <WriteForm key={read.at + diffs.length} platform={platform} busy={busy}><Groups platform={platform} diffs={diffs} /></WriteForm> : <Groups platform={platform} diffs={diffs} />}
    </section>
  );
}

function Groups({ platform, diffs }: { platform: Platform; diffs: Diff[] }) {
  return (
    <>
      {GROUPS.map((g) => [g, diffs.filter((d) => d.group === g)] as const).filter(([, list]) => list.length).map(([g, list]) => (
        <details key={g} open={g !== "글"} className="mb-2 rounded border border-zinc-200">
          <summary className="cursor-pointer select-none px-3 py-2 font-semibold">{g} <span className="font-normal text-zinc-500">{list.length}개</span></summary>
          <ul className="divide-y divide-zinc-100 border-t border-zinc-200">
            {list.map((d) => (
              <li key={d.name + d.now} className="px-3 py-2">
                {d.set
                  ? <label className="flex items-center gap-2 font-medium"><input type="checkbox" name="pick" value={JSON.stringify(d.set)} data-check={d.note} className="size-4 accent-zinc-900" />{d.name}</label>
                  : <p className="font-medium">{d.name}</p>}
                <dl className={`mt-0.5 grid gap-x-4 gap-y-1 ${g === "글" ? "sm:grid-cols-2" : "grid-cols-2"}`}>
                  <div><dt className="text-xs text-zinc-500">지금 {platform}</dt><dd className="whitespace-pre-wrap break-words text-zinc-600">{d.now}</dd></div>
                  <div><dt className="text-xs text-zinc-500">바꿀 내용</dt><dd className="whitespace-pre-wrap break-words font-semibold">{d.want}</dd></div>
                </dl>
                {d.note && <p className="mt-1 text-xs text-amber-700">{d.note}</p>}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </>
  );
}
