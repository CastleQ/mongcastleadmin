import type { Metadata } from "next";
import Link from "next/link";
import { loadPublishedGuide, PRICE_TAB } from "@/lib/guide";
import { loadPublicSettings } from "@/lib/settings";
import { renderMd } from "@/lib/markdown";
import { fillPrices } from "@/lib/prices";
import { ContactButton } from "../reservations/public-cells";
import { GuidePrices } from "./prices-table";
import { GuideTabs } from "./guide-tabs";

export const metadata: Metadata = {
  title: "몽캐슬 파티룸 - 이용 가이드",
  description: "시설 사용법, 가격, 오시는 길, 주차, 보증금 환급 받는 법을 안내해 드려요.",
};

/**
 * 공개 이용 가이드. 탭 하나 = guide_sections 섹션 하나(제목이 탭 이름, 순서대로).
 * '가격' 탭은 요금표가 자동으로 들어가고, 제목이 '가격'인 섹션이 있으면 그 아래에 붙는다.
 * 그 섹션의 순서가 곧 가격 탭의 자리다(없으면 맨 앞).
 * 본문의 {{평일 낮}} 같은 자리표는 현재 요금으로 채워진다.
 */
export default async function GuidePage({ searchParams }: PageProps<"/guide">) {
  const { tab } = await searchParams;
  const [sections, { prices, contact }] = await Promise.all([loadPublishedGuide(), loadPublicSettings()]);
  const md = (body: string) => <div className="md guide" dangerouslySetInnerHTML={{ __html: renderMd(fillPrices(body, prices)) }} />;
  const priceNote = sections.find((s) => s.title === PRICE_TAB);
  const tabs = priceNote ? sections : [{ title: PRICE_TAB, body: "" }, ...sections];

  const pricePanel = (
    <div className="space-y-4">
      <GuidePrices prices={prices} />
      {priceNote && md(priceNote.body)}
      <div className="flex flex-wrap gap-2">
        <Link href="/reservations" className="rounded border border-zinc-900 px-3 py-1 text-sm font-semibold hover:bg-zinc-50">빈 날짜 보기 (예약현황)</Link>
        <ContactButton contact={contact} />
      </div>
    </div>
  );

  return (
    <>
      <div className="mb-4 flex items-start justify-between gap-2">
        <h2 className="text-[22px] font-bold sm:text-3xl">이용 가이드</h2>
        <ContactButton contact={contact} />
      </div>
      <GuideTabs
        tabs={tabs.map((s) => s.title)}
        // ?tab=4 처럼 섹션 번호로도 연다 — 문자 링크가 짧고, 탭 이름을 바꿔도 안 깨진다
        initial={typeof tab === "string" ? sections.find((s) => String(s.id) === tab)?.title ?? tab : PRICE_TAB}
        panels={tabs.map((s) => (s.title === PRICE_TAB ? pricePanel : md(s.body)))}
        contact={contact}
      />
    </>
  );
}
