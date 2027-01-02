import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { renderMd, type InfoSection, type InfoVersion } from "@/lib/markdown";
import { SectionCard } from "./section-card";
import { PriceCard } from "./price-card";
import { EventCard } from "./event-card";
import { PlatformTexts } from "./platform-texts";
import { loadPrices } from "@/lib/settings";
import { EVENTS_KEY, EVENTS_PREV_KEY, parseEvents } from "@/lib/platform-texts";
import { todayKST } from "@/lib/calendar";

export default async function InfoPage({ searchParams }: PageProps<"/info">) {
  const { tab, p } = await searchParams;
  const supabase = await createClient();
  const tabs = (
    <nav className="mb-4 flex gap-4 border-b border-zinc-200 text-sm">
      {[["/info", "정보", tab !== "texts"], ["/info?tab=texts", "플랫폼 글", tab === "texts"]].map(([href, label, on]) => (
        <Link key={String(href)} href={String(href)} aria-current={on ? "page" : undefined}
          className={`-mb-px border-b-2 px-1 pb-2 ${on ? "border-zinc-900 font-bold" : "border-transparent text-zinc-500 hover:text-zinc-900"}`}>{label}</Link>
      ))}
    </nav>
  );
  const saved = await supabase.from("settings").select("key,value").in("key", [EVENTS_KEY, EVENTS_PREV_KEY]);
  const setting = (key: string) => saved.data?.find((r) => r.key === key)?.value;
  const events = parseEvents(setting(EVENTS_KEY));

  if (tab === "texts") {
    return (
      <>
        <h2 className="mb-4 text-xl font-bold">몽캐슬파티룸 정보</h2>
        {tabs}
        <PlatformTexts platform={p === "스페이스클라우드" ? p : "네이버"} prices={await loadPrices()} events={events} today={todayKST()} />
      </>
    );
  }

  const [{ data }, { data: vc }] = await Promise.all([
    supabase.from("info_sections").select("*").order("sort_order").order("id"),
    // ponytail: 기록을 전부 불러옴. 수백 개 넘어가면 섹션별 최근 N개로 제한
    supabase.from("info_versions").select("*").order("saved_at", { ascending: false }),
  ]);
  const sections: InfoSection[] = data ?? [];
  const prices = await loadPrices();
  const byId = new Map<number, InfoVersion[]>();
  for (const v of (vc ?? []) as InfoVersion[]) byId.set(v.section_id, [...(byId.get(v.section_id) ?? []), v]);

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-bold">몽캐슬파티룸 정보</h2>
        <Link href="/info/new" className="rounded bg-zinc-900 px-3 py-1 text-sm text-white hover:bg-zinc-700">+ 섹션 추가</Link>
      </div>

      {tabs}
      {sections.length > 1 && (
        <nav className="mb-4 flex flex-wrap gap-x-3 gap-y-1 text-sm text-zinc-500">
          {sections.map((s, i) => (
            <span key={s.id} className="contents">
              <a href={`#s${s.id}`} className="hover:text-zinc-900 hover:underline">{s.title}</a>
              {i === 0 && <a href="#prices" className="hover:text-zinc-900 hover:underline">📌 가격 정보</a>}
              {i === 0 && <a href="#events" className="hover:text-zinc-900 hover:underline">🎁 이벤트</a>}
            </span>
          ))}
        </nav>
      )}

      {sections.length === 0 ? (
        <p className="py-10 text-center text-zinc-500">아직 내용이 없어요. <Link href="/info/new" className="underline">첫 섹션을 추가</Link>하세요.</p>
      ) : (
        <div className="space-y-4">
          {sections.map((s, i) => (
            <div key={s.id} className="contents">
              <SectionCard s={s} html={renderMd(s.body)} versions={byId.get(s.id) ?? []} first={i === 0} last={i === sections.length - 1} />
              {i === 0 && <PriceCard prices={prices} />}
              {i === 0 && <EventCard key={JSON.stringify(events)} saved={events} previous={setting(EVENTS_PREV_KEY) ? parseEvents(setting(EVENTS_PREV_KEY)) : null} loadError={saved.error?.message ?? null} today={todayKST()} />}
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 text-xs text-zinc-500">저장할 때마다 이전 내용이 자동으로 기록돼요. ‘수정’을 누르면 아래에서 기록을 보고 되돌릴 수 있어요.</p>
    </>
  );
}
