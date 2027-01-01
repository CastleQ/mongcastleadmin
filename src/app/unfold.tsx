"use client";

import { useEffect } from "react";

// 사장님 결정 2027-01: 0.7초, 가파르게 열려 0.4초에 90%를 넘고 끝만 서서히 멈춘다
const TIMING = { duration: 700, easing: "cubic-bezier(0.4, 0, 0, 1)" };

/**
 * 사이트의 모든 아코디언이 열릴 때 부드럽게 펼친다. 루트 레이아웃에 한 번만 둔다.
 * <details><summary> 는 저절로 적용되고(관리자가 쓴 글 속 것도), 버튼으로 만든 것은 감싸는 상자에 data-fold 를 붙인다.
 */
export function Unfold() {
  useEffect(() => {
    const running = new WeakMap<Element, Animation>();
    const onClick = (e: MouseEvent) => {
      const box = (e.target as Element).closest("summary, [data-fold] > button")?.parentElement;
      if (!box) return;
      running.get(box)?.cancel(); // 펼치는 중에 다시 누르면 바로 닫힌다
      const w = box.offsetWidth, h = box.offsetHeight;
      // 열린 뒤, 화면에 그려지기 전에 크기를 재서 그만큼 펼친다
      requestAnimationFrame(() => {
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const dw = box.offsetWidth - w, dh = box.offsetHeight - h;
        if (dh > 0) running.set(box, box.animate([{ height: `${h}px`, overflow: "hidden" }, { height: `${h + dh}px`, overflow: "hidden" }], TIMING));
        else if (dw > 0) running.set(box, box.animate([{ clipPath: `inset(0 ${dw}px 0 0)` }, { clipPath: "inset(0)" }], TIMING)); // 폰의 가로 메뉴는 옆으로
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
