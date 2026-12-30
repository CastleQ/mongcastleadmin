import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayKST } from "@/lib/calendar";
import { addDays } from "@/lib/calendar-push";
import { timeRange } from "@/lib/hours";
import { isMissingColumn, isMissingTable } from "@/lib/missing-column";
import {
  blockHours, blockKey, platformBlocks, PLATFORM_PRODUCTS,
  type Block, type BlockRecord, type BookingRow, type Platform,
} from "@/lib/platform-blocks";
import { isOnline, isPending, parseStatus, REQUEST_KEY, STATUS_KEY } from "@/lib/block-run";
import { markBlock, unmarkBlock } from "./actions";
import { RunPanel } from "./run-panel";

type Row = BookingRow & { customer_name: string | null };

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const dayLabel = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}(${DOW[new Date(d + "T00:00:00Z").getUTCDay()]})`;
const clock = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
const small = "rounded border px-1.5 py-0.5 text-xs hover:bg-zinc-50";

/**
 * 달력 맞추기 — 장부 예약을 보고 네이버·스페이스클라우드에서 막아야 할 칸을 보여주고,
 * 막은 칸은 [AI가 막음]·[손으로 막음]으로 기록한다 (platform_blocks 표, supabase/platform-blocks.sql).
 * 표가 아직 없으면 기록 버튼만 숨기고 계산은 그대로 보여준다 (작업 규칙 0-1).
 */
export default async function CalendarMatchPage() {
  const today = todayKST();
  const supabase = await createClient();
  const COLS = "id,date,package,channel,customer_name";
  // 전날 하루종일·밤샘이 오늘 아침까지 이어지므로 하루 앞부터 읽는다
  const load = (cols: string) =>
    supabase.from("ledger").select(cols)
      .eq("kind", "매출").eq("category", "대여").eq("cancelled", false)
      .gte("date", addDays(today, -1)).order("date");
  const [withTime, rec, run] = await Promise.all([
    load(`${COLS},start_time,end_time`),
    supabase.from("platform_blocks").select("id,date,platform,product,hours,blocked_by").gte("date", today).order("date"),
    supabase.from("settings").select("key,value").in("key", [REQUEST_KEY, STATUS_KEY]),
  ]);
  const runValue = (key: string) => run.data?.find((r) => r.key === key)?.value as { at?: string } | undefined;
  const now = new Date();
  const status = parseStatus(runValue(STATUS_KEY), now.toISOString());
  const pending = isPending(runValue(REQUEST_KEY)?.at ?? null, status);
  const online = isOnline(status, now.getTime());
  const working = online && status?.state === "작업 중";
  const message = !status ? "PC 프로그램이 아직 등록되지 않았어요."
    : !online ? `PC 프로그램이 꺼져 있어요 (마지막 신호 ${clock(status.at)}). ${pending ? "PC를 켜면 바로 시작해요." : "지금 눌러 두면 PC를 켰을 때 시작해요."}`
    : pending && !working ? "요청했어요. 1분 안에 시작해요."
    : `${status.state === "대기" ? "" : `${status.state}: `}${status.note}${status.state !== "작업 중" && status.next ? ` · 다음 자동 확인 ${clock(status.next)}` : ""}`;
  const { data, error } = isMissingColumn(withTime.error) ? await load(COLS) : withTime;
  const tableReady = !isMissingTable(rec.error);
  const records = (rec.data ?? []) as BlockRecord[];
  const recordOf = new Map(records.map((r) => [blockKey(r), r]));

  const rows = (data ?? []) as unknown as Row[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const blocks = platformBlocks(rows, today);
  const needed = new Set(blocks.filter((b) => !b.filled).map((b) => blockKey({ ...b, hours: blockHours(b) })));
  const stale = records.filter((r) => !needed.has(blockKey(r))); // 기록은 있는데 지금은 막을 필요 없는 칸

  const days = new Map<string, Block[]>();
  for (const b of blocks) days.set(b.date, [...(days.get(b.date) ?? []), b]);
  const todo = blocks.filter((b) => !b.filled && !recordOf.has(blockKey({ ...b, hours: blockHours(b) }))).length;

  return (
    <>
      <h2 className="mb-2 text-xl font-bold">달력 맞추기</h2>
      <p className="mb-4 text-sm text-zinc-600">
        장부의 오늘 이후 예약을 보고 네이버·스페이스클라우드에서 <b>막아야 할 칸</b>을 계산했어요 (규칙: <code>docs/운영규칙.md</code> 4-1).
        플랫폼에서 막은 뒤 칸 옆 버튼으로 <b>누가 막았는지</b> 기록해 두면, 예약이 취소됐을 때 AI는 자기가 막은 칸만 다시 열어요.
      </p>
      {error && <p className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">장부를 못 읽었어요: {error.message}</p>}
      {!tableReady && (
        <p className="mb-4 rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">
          기록 버튼을 쓰려면 <code>supabase/platform-blocks.sql</code> 을 Supabase SQL Editor 에서 한 번 실행해 주세요. 실행 전에도 계산은 그대로 보여요.
        </p>
      )}
      <RunPanel busy={online && (pending || working)} tone={online && (status?.state === "대기" || working) ? "ok" : "warn"} message={message} />
      <p className="mb-4 text-sm">아직 안 막은 칸 <b>{todo}</b>개 · 날짜 {days.size}일</p>

      {days.size === 0 && <p className="py-10 text-center text-zinc-500">오늘 이후 예약이 없어요.</p>}

      <div className="space-y-3">
        {[...days].map(([date, list]) => {
          const ids = [...new Set(list.flatMap((b) => b.bookingIds))];
          return (
            <section key={date} className="rounded-lg border border-zinc-200">
              <h3 className="flex flex-wrap items-baseline gap-x-3 border-b border-zinc-100 px-4 py-2.5">
                <span className="font-bold">{dayLabel(date)}</span>
                <span className="text-sm text-zinc-600">
                  {ids.map((id) => {
                    const r = byId.get(id);
                    if (!r) return null;
                    const time = timeRange(r.start_time, r.end_time);
                    return (
                      <Link key={id} href={`/ledger/${id}`} className="mr-3 hover:underline">
                        {r.date !== date && `${dayLabel(r.date)} `}{r.package ?? "패키지 없음"}{time && ` ${time}`} · {r.channel ?? "채널 없음"}{r.customer_name && ` · ${r.customer_name}`}
                      </Link>
                    );
                  })}
                </span>
              </h3>
              <div className="grid gap-3 px-4 py-3 text-sm sm:grid-cols-2">
                {(Object.keys(PLATFORM_PRODUCTS) as Platform[]).map((p) => {
                  const mine = list.filter((b) => b.platform === p);
                  return (
                    <div key={p}>
                      <p className="mb-1 font-semibold">{p}</p>
                      {mine.length === 0 ? <p className="text-zinc-400">막을 칸 없음</p> : (
                        <ul className="space-y-1">
                          {mine.map((b) => <BlockItem key={b.product} block={b} record={recordOf.get(blockKey({ ...b, hours: blockHours(b) }))} canRecord={tableReady} />)}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {stale.length > 0 && (
        <section className="mt-6 rounded-lg border border-amber-300">
          <h3 className="border-b border-amber-200 px-4 py-2.5 font-bold">막은 기록은 있는데 지금은 막을 필요 없는 칸 {stale.length}개</h3>
          <p className="px-4 pt-2 text-sm text-zinc-600">예약이 취소됐거나 시간이 바뀐 경우예요. 플랫폼에서 다시 열었다면 기록을 지워 주세요.</p>
          <ul className="space-y-1 px-4 py-3 text-sm">
            {stale.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2">
                <span>{dayLabel(r.date)} {r.platform} {r.product}{r.hours && ` ${r.hours}`} · {r.blocked_by === "AI" ? "AI가 막음" : "사장님이 막음"}</span>
                <form action={unmarkBlock}><input type="hidden" name="id" value={r.id} /><button className={small}>기록 지우기</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function BlockItem({ block: b, record, canRecord }: { block: Block; record?: BlockRecord; canRecord: boolean }) {
  const hours = blockHours(b);
  const label = `${b.product}${hours && ` ${hours}`}`;
  if (b.filled) return <li><span className="rounded bg-zinc-100 px-2 py-0.5 text-zinc-500">{label} (예약으로 참)</span></li>;
  if (record) {
    return (
      <li className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-green-100 px-2 py-0.5 text-green-900">✓ {label} · {record.blocked_by === "AI" ? "AI가 막음" : "사장님이 막음"}</span>
        <form action={unmarkBlock}><input type="hidden" name="id" value={record.id} /><button className={small}>기록 지우기</button></form>
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="rounded bg-red-100 px-2 py-0.5 text-red-900">{label}</span>
      {canRecord && (["AI", "사장님"] as const).map((by) => (
        <form key={by} action={markBlock}>
          <input type="hidden" name="date" value={b.date} />
          <input type="hidden" name="platform" value={b.platform} />
          <input type="hidden" name="product" value={b.product} />
          <input type="hidden" name="hours" value={hours} />
          <input type="hidden" name="blocked_by" value={by} />
          <button className={small}>{by === "AI" ? "AI가 막음" : "손으로 막음"}</button>
        </form>
      ))}
    </li>
  );
}
