import Link from "next/link";
import { loadGuideForAdmin } from "@/lib/guide";
import { loadPrices } from "@/lib/settings";
import { renderMd } from "@/lib/markdown";
import { fillPrices } from "@/lib/prices";
import { GuideCard } from "./guide-card";

/** 관리자: 손님용 이용 가이드(/guide)에 실릴 섹션을 쓰고 공개 여부를 정하는 화면 */
export default async function GuideManagePage() {
  const [{ sections, versions }, prices] = await Promise.all([loadGuideForAdmin(), loadPrices()]);
  const publishedCount = sections.filter((s) => s.published).length;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">이용 가이드 편집</h2>
        <div className="flex items-center gap-2">
          <Link href="/guide" className="rounded border border-zinc-300 px-3 py-1 text-sm hover:border-zinc-900">손님 화면 보기</Link>
          <Link href="/guide/manage/new" className="rounded bg-zinc-900 px-3 py-1 text-sm text-white hover:bg-zinc-700">+ 섹션 추가</Link>
        </div>
      </div>

      <p className="mb-4 text-sm text-zinc-500">
        섹션 하나가 <Link href="/guide" className="underline hover:text-zinc-900">이용 가이드</Link>의 <b>탭 하나</b>예요. 제목이 탭 이름, ▲▼ 순서가 탭 순서.
        <b>가격</b> 탭은 요금표가 자동으로 들어가요. 제목을 &lsquo;가격&rsquo;으로 쓴 섹션은 요금표 아래에 붙고, 그 섹션의 순서가 가격 탭의 자리예요.
        새 섹션은 <b>비공개</b>로 시작하니 다 쓴 뒤 공개로 바꿔주세요.
        <code>&gt; 내용</code>은 상자, <code>![설명](사진 주소)</code>는 사진,
        <code>&lt;details&gt;&lt;summary&gt;제목&lt;/summary&gt; … &lt;/details&gt;</code>는 펼치기 메뉴(<code>class=&quot;green&quot;</code>이면 번호가 초록),
        <code>&lt;button data-copy=&quot;복사할 글자&quot;&gt;복사&lt;/button&gt;</code>는 복사 버튼,
        <code>&lt;button data-contact&gt;파티룸에 연락하기&lt;/button&gt;</code>는 연락처 창 버튼이 돼요.
        문자에 넣는 탭 링크는 제목 옆 <b>링크 /guide?tab=번호</b>예요 — 탭 이름을 바꿔도 안 깨져요.
      </p>

      {sections.length === 0 ? (
        <p className="py-10 text-center text-zinc-500">
          아직 섹션이 없어요. <Link href="/guide/manage/new" className="underline">첫 섹션을 추가</Link>하세요.
          <br />
          <span className="text-sm">예: 오시는 길 · 주차 안내 · 예약 방법 · 이용 수칙</span>
        </p>
      ) : (
        <div className="space-y-4">
          {sections.map((s, i) => (
            <GuideCard
              key={s.id}
              s={s}
              html={renderMd(fillPrices(s.body, prices))}
              versions={versions.get(s.id) ?? []}
              first={i === 0}
              last={i === sections.length - 1}
            />
          ))}
        </div>
      )}

      <p className="mt-4 text-xs text-zinc-500">
        공개 중인 섹션 {publishedCount}개 / 전체 {sections.length}개 · 저장할 때마다 이전 내용이 자동으로 기록돼요(‘수정’ 안에서 되돌리기 가능).
      </p>
    </>
  );
}
