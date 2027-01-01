import { packageTime, timeRange } from "@/lib/hours";
import { DAYS, MAX_PEOPLE, PKGS, type Prices } from "@/lib/prices";

const won = (n: number) => n.toLocaleString("ko-KR");
const DAY_LABEL = { 평일: "월~목", 금: "금 · 공휴일 전날", 주말: "토·일·공휴일" } as const;

/** 손님용 요금표. 관리자 "몽캐슬파티룸 정보 › 📌 가격 정보"에서 고친 값이 그대로 나옴 */
export function GuidePrices({ prices }: { prices: Prices }) {
  return (
    <section id="prices" className="rounded-lg border border-zinc-200">
      <h3 className="border-b border-zinc-100 px-4 py-2.5 font-bold">이용 요금</h3>
      <div className="overflow-x-auto px-3 py-3 sm:px-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-zinc-500">
              <th className="py-1.5 text-left font-medium">패키지</th>
              {DAYS.map((d) => <th key={d} className="py-1.5 pl-1.5 text-right font-medium break-keep">{DAY_LABEL[d]}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {PKGS.map((pkg) => (
              <tr key={pkg}>
                <td className="py-2 pr-2 font-semibold">{pkg}<span className="block text-xs font-normal text-zinc-500">{timeRange(packageTime(pkg)?.start, packageTime(pkg)?.end)}</span></td>
                {prices[pkg].map((v, i) => <td key={i} className="py-2 pl-1.5 text-right whitespace-nowrap tabular-nums">{won(v)}원</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-3 space-y-1 text-sm text-zinc-600">
          <li>· 밤샘 옵션: 밤 패키지에 +{won(prices.밤샘)}원</li>
          <li>· 청소보증금 +{won(prices.보증금)}원 — 보증금 입금이 완료되어야 예약이 확정됩니다. 정상이용 확인 후 환급해드려요.</li>
          <li>· 기준 {prices.기준인원}인, 초과 1인당 +{won(prices.인원추가)}원 (모든 패키지 동일, 최대 {MAX_PEOPLE}인까지)</li>
        </ul>
      </div>
    </section>
  );
}
