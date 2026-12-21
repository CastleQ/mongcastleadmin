import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { monthInfo, todayKST } from "@/lib/calendar";
import type { Ledger } from "@/lib/ledger";
import { DEFAULT_FIXED_COSTS, DEFAULT_INVESTMENT, assumeReserved, isReserved, byChannel, byContent, byDayType, byPackage, dailyCumulative, dailyEntries, extraBuys, monthBookings, monthNet, monthSales, monthStats, readTarget, recovery, totalBookings, type Bucket } from "@/lib/sales";
import { DailyChart } from "./daily-chart";
import { saveTargets } from "./actions";
import { must } from "@/lib/load";

const won = (n: number) => n.toLocaleString("ko-KR");
const signed = (n: number) => (n > 0 ? "+" : "") + won(n);

export default async function SalesPage({ searchParams }: PageProps<"/sales">) {
  const { m, r: rParam } = await searchParams;
  const today = todayKST();
  const month = typeof m === "string" && /^\d{4}-\d{2}$/.test(m) ? m : today.slice(0, 7);
  // 예약 포함 보기(기본값): 오늘 이후 미정산 매출도 들어온다고 가정. r=0 이면 정산 완료만
  // (옛 주소의 r=1 도 예약 포함으로 그대로 동작)
  const withReserved = rParam !== "0";
  const info = monthInfo(month);

  const supabase = await createClient();
  const [ledgerRes, settingsRes] = await Promise.all([
    supabase.from("ledger").select("*").eq("cancelled", false).order("date"), // 취소된 예약은 분석에서 뺀다
    supabase.from("settings").select("key,value"),
  ]);
  const [ledger, settings] = [must(ledgerRes), must(settingsRes)]; // 못 불러왔는데 매출 0원으로 보이면 안 된다
  const setting = Object.fromEntries((settings ?? []).map((r) => [r.key as string, r.value as unknown]));
  const real: Ledger[] = ledger ?? [];
  const rows = withReserved ? assumeReserved(real, today) : real; // 아래 계산은 전부 이 rows 기준
  const reservedRows = real.filter((r) => isReserved(r, today) && r.date.startsWith(month));
  const target = readTarget(setting.monthly_targets); // 월 순이익 목표 (시나리오 없이 하나)
  const investment = typeof setting.investment === "number" ? setting.investment : DEFAULT_INVESTMENT;
  const fixedCosts = typeof setting.fixed_costs === "number" ? setting.fixed_costs : DEFAULT_FIXED_COSTS;
  // 목표 매출 = 순이익 목표 + 고정비 + 이달 추가 매입(고정비 항목 제외)
  const extra = extraBuys(rows, month);
  const salesTarget = target + fixedCosts + extra;
  const st = monthStats(monthSales(rows, month), month, salesTarget, today);
  const rec = recovery(rows, investment, today);
  const daily = dailyCumulative(real, month); // 검정 실선은 항상 실제 정산 기준
  const reservedDaily = withReserved ? dailyCumulative(rows, month) : undefined; // 회색 점선: 예약 포함
  const entries = dailyEntries(rows, month);
  const net = monthNet(rows, month); // 이달 순이익 = 매출 실수령 − 매입 (같은 집계 기준)
  const bk = monthBookings(real, month); // 예약 건수는 '예약 포함' 바꾸기 전 원본으로 (확정/미정산 구분)
  const basis = withReserved ? "예약 포함" : "정산 기준";

  const btn = "rounded border border-zinc-300 px-3 py-1 text-sm whitespace-nowrap hover:bg-zinc-50";
  const q = (mm: string, rr = withReserved) => `/sales?m=${mm}${rr ? "" : "&r=0"}`;


  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg sm:text-xl font-bold whitespace-nowrap"><span className="hidden sm:inline">매출현황 · </span>{info.year}년 {info.month}월</h2>
        <div className="flex flex-wrap gap-1">
          <Link href={q(info.prev)} className={btn}>‹<span className="hidden sm:inline"> 이전달</span></Link>
          <Link href={q(today.slice(0, 7))} className={btn}>이번달</Link>
          <Link href={q(info.next)} className={btn}><span className="hidden sm:inline">다음달 </span>›</Link>
          <a href="/api/export" download className={btn} title="거래 전체를 CSV(엑셀)로 내려받기 — 백업용">CSV 백업</a>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-zinc-500">집계</span>
        <div className="inline-flex overflow-hidden rounded border border-zinc-900">
          <Link href={q(month, false)} className={`px-3 py-1 ${!withReserved ? "bg-zinc-900 text-white" : "hover:bg-zinc-50"}`}>정산 완료만</Link>
          <Link href={q(month, true)} className={`px-3 py-1 ${withReserved ? "bg-zinc-900 text-white" : "hover:bg-zinc-50"}`}>예약 포함</Link>
        </div>
      </div>

      <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded border border-zinc-200 bg-zinc-200 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="목표 매출" value={`${won(st.target)}원`} />
        <Tile label={`현재 매출 (${basis})`} value={`${won(st.actual)}원`} strong />
        <Tile label="현재 순이익" value={`${won(net)}원`} tone={net >= 0 ? "good" : "bad"} />
        <Tile label="달성도" value={`${st.achievement}%`} tone={st.achievement >= 100 ? "good" : st.achievement >= 50 ? "" : "bad"} />
        <Tile label="남은 목표 매출" value={st.gap >= 0 ? "목표 달성 ✓" : `${won(-st.gap)}원`} sub={`목표 대비 ${signed(st.gapPct)}%`} tone={st.gap >= 0 ? "good" : "bad"} />
        <Tile label="이번 달 예약" value={<>확정 예약 {bk.settled}건<span className="block text-base font-semibold text-zinc-500">예약 {bk.pending}건</span></>} strong />
      </dl>

      {/* 이달 일별 누적 */}
      <section className="mb-6 rounded border border-zinc-200 p-3">
        <h3 className="mb-2 text-sm font-medium">이달 누적 매출 vs 목표</h3>
        <DailyChart points={daily} reserved={reservedDaily} pendingIds={reservedRows.map((r) => r.id)} days={st.days} target={salesTarget} breakEven={fixedCosts + extra} entries={entries} />
      </section>

      {/* 투자금 회수 */}
      <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded border border-zinc-200 bg-zinc-200 sm:grid-cols-5">
        <Tile label="회수 대상 투자금" value={`${won(rec.investment)}원`} />
        <Tile label="누적 순이익" value={`${won(rec.total)}원`} sub={rec.since ? `${rec.since}~현재` : ""} strong />
        <Tile label="회수율" value={`${rec.rate}%`} sub={`남은 금액 ${won(rec.remaining)}원`} tone={rec.rate >= 100 ? "good" : ""} />
        <Tile label="예상 회수까지" value={rec.monthsLeft === 0 ? "회수 완료" : rec.monthsLeft === null ? "—" : `약 ${rec.monthsLeft}개월`} sub={rec.monthsLeft === null ? "월평균 순이익이 0 이하" : `월평균 ${won(Math.round(rec.total / rec.months))}원 기준`} />
        <Tile label="누적 예약" value={`확정 예약 ${won(totalBookings(real, today))}건`} sub="오늘까지 정산완료 기준" strong className="col-span-2 sm:col-span-1" />
      </dl>

      {/* 누적 분석 */}
      <div className="grid gap-4 md:grid-cols-2">
        <Breakdown title={`요일별 평균 매출 (누적, ${basis})`} rows={byDayType(rows)} showAvg />
        <Breakdown title="콘텐츠별 누적 매출" rows={byContent(rows)} />
        <Breakdown title="채널별 누적 매출" rows={byChannel(rows)} />
        <Breakdown title="패키지별 누적 매출" rows={byPackage(rows)} />
      </div>

      <details className="mt-6 max-w-xl rounded border border-zinc-200">
        <summary className="cursor-pointer select-none px-3 py-2 text-sm text-zinc-600">목표 수정 (월 순이익 목표 · 고정비 · 투자금)</summary>
        <form action={saveTargets} className="flex flex-wrap items-end gap-3 border-t border-zinc-200 p-3">
          <label className="text-sm">
            <span className="mb-1 block text-zinc-600">월 순이익 목표</span>
            <input name="monthly_target" type="text" inputMode="numeric" defaultValue={target} className="w-32 rounded border border-zinc-300 px-3 py-2 text-base focus:border-zinc-900 focus:outline-none" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-zinc-600">월 고정비</span>
            <input name="fixed_costs" type="text" inputMode="numeric" defaultValue={fixedCosts} className="w-32 rounded border border-zinc-300 px-3 py-2 text-base focus:border-zinc-900 focus:outline-none" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-zinc-600">회수 대상 투자금</span>
            <input name="investment" type="text" inputMode="numeric" defaultValue={investment} className="w-32 rounded border border-zinc-300 px-3 py-2 text-base focus:border-zinc-900 focus:outline-none" />
          </label>
          <button type="submit" className="rounded bg-zinc-900 px-4 py-2 text-sm text-white hover:bg-zinc-700">목표 저장</button>
        </form>
      </details>
    </>
  );
}

function Tile({ label, value, sub, strong, tone = "", className = "" }: { label: string; value: React.ReactNode; sub?: string; strong?: boolean; tone?: "good" | "bad" | ""; className?: string }) {
  const color = tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-red-600" : "";
  return (
    <div className={`bg-white p-3 ${className}`}>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={`mt-0.5 text-lg font-bold tabular-nums ${strong ? "" : color}`}>{value}</dd>
      {sub && <dd className={`text-xs ${color}`}>{sub}</dd>}
    </div>
  );
}

function Breakdown({ title, rows, showAvg }: { title: string; rows: Bucket[]; showAvg?: boolean }) {
  const max = Math.max(...rows.map((r) => (showAvg ? r.avg : r.total)), 1);
  return (
    <section className="rounded border border-zinc-200 p-3">
      <h3 className="mb-2 text-sm font-medium">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-400">정산된 매출이 아직 없어요.</p>
      ) : (
        <table className="w-full text-sm">
          <tbody className="divide-y divide-zinc-100">
            {rows.map((r) => {
              const v = showAvg ? r.avg : r.total;
              return (
                <tr key={r.label}>
                  <td className="w-24 py-1.5 pr-2 whitespace-nowrap">{r.label}</td>
                  <td className="py-1.5"><div className="h-3 rounded bg-zinc-800" style={{ width: `${(v / max) * 100}%` }} title={`${won(v)}원`} /></td>
                  <td className="w-28 py-1.5 pl-2 text-right tabular-nums whitespace-nowrap">{won(v)}원</td>
                  <td className="w-12 py-1.5 pl-2 text-right text-xs text-zinc-400 whitespace-nowrap">{r.count}건</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
