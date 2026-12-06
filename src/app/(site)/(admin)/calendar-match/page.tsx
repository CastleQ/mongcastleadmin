import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayKST } from "@/lib/calendar";
import { addDays } from "@/lib/calendar-push";
import { timeRange } from "@/lib/hours";
import { isMissingColumn } from "@/lib/missing-column";
import { hoursLabel, platformBlocks, PLATFORM_PRODUCTS, type Block, type BookingRow, type Platform } from "@/lib/platform-blocks";

type Row = BookingRow & { customer_name: string | null };

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const dayLabel = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}(${DOW[new Date(d + "T00:00:00Z").getUTCDay()]})`;

/**
 * 달력 맞추기 (3단계) — 장부 예약을 보고 네이버·스페이스클라우드에서 막아야 할 칸을 보여준다.
 * 읽기만 한다. 실제로 막는 건 아직 사장님 손으로 (AI 자동 막기·기록은 4단계).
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
  const withTime = await load(`${COLS},start_time,end_time`);
  const { data, error } = isMissingColumn(withTime.error) ? await load(COLS) : withTime;
  const rows = (data ?? []) as unknown as Row[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const blocks = platformBlocks(rows, today);

  const days = new Map<string, Block[]>();
  for (const b of blocks) days.set(b.date, [...(days.get(b.date) ?? []), b]);
  const toBlock = blocks.filter((b) => !b.filled).length;

  return (
    <>
      <h2 className="mb-2 text-xl font-bold">달력 맞추기</h2>
      <p className="mb-4 text-sm text-zinc-600">
        장부의 오늘 이후 예약을 보고 네이버·스페이스클라우드에서 <b>막아야 할 칸</b>을 계산했어요.
        규칙은 <code>docs/운영규칙.md</code> 4-1. 취소된 예약은 빠져요. 이 화면은 보기만 하고 아무것도 바꾸지 않아요.
      </p>
      {error && <p className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">장부를 못 읽었어요: {error.message}</p>}
      <p className="mb-4 text-sm">막을 칸 <b>{toBlock}</b>개 · 날짜 {days.size}일</p>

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
              <div className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-2">
                {(Object.keys(PLATFORM_PRODUCTS) as Platform[]).map((p) => {
                  const mine = list.filter((b) => b.platform === p);
                  return (
                    <div key={p}>
                      <p className="mb-1 font-semibold">{p}</p>
                      {mine.length === 0 ? <p className="text-zinc-400">막을 칸 없음</p> : (
                        <ul className="flex flex-wrap gap-1.5">
                          {mine.map((b) => (
                            <li key={b.product}
                              className={b.filled ? "rounded bg-zinc-100 px-2 py-0.5 text-zinc-500" : "rounded bg-red-100 px-2 py-0.5 text-red-900"}>
                              {b.product}{b.hours && ` ${hoursLabel(b.hours)}`}{b.filled && " (예약으로 참)"}
                            </li>
                          ))}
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
    </>
  );
}
