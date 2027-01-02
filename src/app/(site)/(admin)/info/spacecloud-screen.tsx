"use client";

import { useEffect, useRef, useState } from "react";
import { platformPrices } from "@/lib/platform-texts";
import type { Prices } from "@/lib/prices";

const PRODUCTS = ["낮타임", "밤타임", "시간당", "하루종일"] as const; // 손님 화면에 나오는 순서
const TAGS = ["성신여대파티룸", "혜화파티룸", "홀덤", "대형파티룸", "대학로파티룸"];
const won = (n: number) => `₩${n.toLocaleString("ko-KR")}`;

type Props = { text: (field: string) => string; prices: Prices; /** 방금 펼친 칸. 그 글이 있는 곳으로 옮겨 준다 */ focus: string; visible: boolean };

/**
 * 스페이스클라우드 고객 화면(휴대폰) 흉내. 글자 크기·색·간격은 2027-01-02에 실제 화면에서 잰 값.
 * 글·가격·최대 인원만 admin 값이고, 위치·태그·면적과 사진은 모양을 보이려고 적어 둔 고정값이다.
 */
export function SpacecloudScreen({ text, prices, focus, visible }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [seenFocus, setSeenFocus] = useState(focus);
  if (focus !== seenFocus) {
    setSeenFocus(focus);
    const product = PRODUCTS.find((p) => focus === `${p} 소개`);
    if (product) setPicked(product);
  }
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(`[data-field="${focus}"]`);
    if (el && box.current) box.current.scrollTop += el.getBoundingClientRect().top - box.current.getBoundingClientRect().top - 60;
  }, [focus, visible]);

  const sc = platformPrices(prices, "스페이스클라우드");
  const price = { 낮타임: Math.min(...sc.낮), 밤타임: Math.min(...sc.밤), 시간당: Math.min(...sc.시간당.낮타임), 하루종일: Math.min(...sc.전일) };
  const list = (field: string, title: string) => (
    <section data-field={field} className="mt-14">
      <h5 className="text-xs font-extrabold text-black">{title}</h5>
      <i className="mt-2 block h-[3px] w-[15px] bg-[#fbd046]" />
      <ol className="mt-6 space-y-[18px]">
        {text(field).split("\n").filter((l) => l.trim()).map((l, i) => (
          <li key={i} className="flex gap-4 text-[13px] leading-5"><b className="w-2.5 shrink-0 font-extrabold text-black">{i + 1}</b><span className="min-w-0 break-words">{l}</span></li>
        ))}
      </ol>
    </section>
  );

  return (
    <figure className="mx-auto max-w-[375px] lg:sticky lg:top-4">
      <div ref={box} className="relative h-[min(780px,85vh)] overflow-y-auto overflow-x-hidden rounded-2xl border border-zinc-300 bg-[#f6f6f6] text-[#656565]">
        <div className="sticky top-0 z-10 truncate border-b border-zinc-200 bg-white px-4 py-3 text-center text-base font-bold text-[#1f1f1f]">{text("공간명")}</div>
        <div className="flex h-[240px] items-center justify-center bg-zinc-300 text-sm text-zinc-600">대표 사진 자리</div>
        <div className="px-[15px] pb-10 pt-9">
          <span className="rounded-sm bg-[#704de4] px-1.5 py-1 text-xs font-semibold text-white">성신여대입구역 1번 출구 도보 4분</span>
          <h4 data-field="공간명" className="mt-2.5 break-words text-2xl font-extrabold leading-[30px] tracking-tight text-black">{text("공간명")}</h4>
          <p data-field="한 줄 소개" className="mt-1.5 break-words text-sm font-light">{text("한 줄 소개")}</p>
          <p className="mt-4 flex flex-wrap gap-1 text-[11px]">{TAGS.map((t) => <span key={t} className="rounded-full border border-zinc-300 bg-white px-2 py-0.5">#{t}</span>)}</p>

          <h5 className="mt-9 border-b-[3px] border-[#704de4] pb-2 text-base font-extrabold text-black">세부공간 선택</h5>
          {PRODUCTS.map((p) => {
            const on = picked === p;
            return (
              <div key={p}>
                <button type="button" data-field={`${p} 상품명`} aria-expanded={on} onClick={() => setPicked(on ? null : p)}
                  className={`flex w-full items-center gap-2 px-2.5 py-3 text-left text-sm ${on ? "bg-white text-black" : ""}`}>
                  <span className={`size-3.5 shrink-0 rounded-full border-2 ${on ? "border-[#704de4] bg-[#704de4] shadow-[inset_0_0_0_2px_#fff]" : "border-zinc-400"}`} />
                  <span className="min-w-0 flex-1 break-words">{text(`${p} 상품명`)}</span>
                  <b className={`font-extrabold ${on ? "text-[#6d3afb]" : "text-[#949494]"}`}>{won(price[p])} <small className="text-[10px] font-normal text-[#949494]">/{p === "시간당" ? "시간" : "패키지"}</small></b>
                </button>
                {on && (
                  <div data-field={`${p} 소개`} className="border border-[#704de4] bg-white p-5 text-xs leading-[18px] text-black">
                    <div className="mb-3 flex h-36 items-center justify-center bg-zinc-200 text-zinc-500">상품 사진 자리</div>
                    <p className="whitespace-pre-wrap break-words">{text(`${p} 소개`)}</p>
                    <dl className="mt-3 divide-y divide-zinc-200 border-t border-zinc-200">
                      {[["공간유형", "파티룸"], ["공간면적", "83㎡"], ["수용인원", `최소 1명 ~ 최대 ${prices.정원}명`]].map(([k, v]) => <div key={k} className="flex gap-6 py-2"><dt className="text-[#656565]">{k}</dt><dd>{v}</dd></div>)}
                    </dl>
                  </div>
                )}
              </div>
            );
          })}

          <p className="mt-12 break-words text-2xl font-light leading-8 text-black">{text("한 줄 소개")}</p>
          <section data-field="공간 소개" className="mt-14">
            <h5 className="text-xs font-extrabold text-black">공간 소개</h5>
            <i className="mt-2 block h-[3px] w-[15px] bg-[#fbd046]" />
            <p className="mt-6 whitespace-pre-wrap break-words text-[13px] leading-[21px]">{text("공간 소개")}</p>
          </section>
          {list("시설 안내", "시설 안내")}
          {list("예약 시 주의사항", "예약시 주의사항")}
        </div>
        <div aria-hidden className="sticky bottom-0 grid grid-cols-[3fr_3fr_4fr] bg-white text-center text-sm leading-[48px] text-[#333]">
          <span>전화</span><span>채팅</span><b className="bg-[#6a4bdc] text-base leading-[48px] text-white">바로 예약하기</b>
        </div>
      </div>
      <figcaption className="mt-2 text-xs text-zinc-500">저장 전 글도 바로 보여요. 상품을 누르면 상품 소개가 펼쳐져요. 사진·위치·태그는 예시이고, 줄이 바뀌는 곳은 실제와 조금 다를 수 있어요.</figcaption>
    </figure>
  );
}
