"use client";

import { useEffect } from "react";

// 사장님 결정 2027-01: 열 때도 접을 때도 0.7초, 가파르게 움직여 0.4초에 90%를 넘고 끝만 서서히 멈춘다
const TIMING: KeyframeAnimationOptions = { duration: 700, easing: "cubic-bezier(0.4, 0, 0, 1)", fill: "forwards" };

/**
 * 이 사이트 아코디언의 정의: <details><summary>. 여닫는 움직임은 여기 한 곳에서 모두 입힌다(관리자가 쓴 글 속 것도).
 * 루트 레이아웃에 한 번만 둔다. 접히는 동안엔 <details data-closing> 이 붙는다(내용은 다 접힌 뒤에 숨는다).
 */
export function Unfold() {
  useEffect(() => {
    const running = new WeakMap<Element, Animation>();
    const onClick = (e: MouseEvent) => {
      const box = (e.target as Element).closest("summary")?.parentElement;
      if (!(box instanceof HTMLDetailsElement) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      e.preventDefault(); // 여닫기를 아래에서 직접 한다
      const opening = !box.open || "closing" in box.dataset;
      const size = () => ({ w: box.offsetWidth, h: box.offsetHeight });
      const before = running.get(box); // 움직이는 중에 또 누르면 지금 자리에서 거꾸로 간다
      const now = size(), clip = before && getComputedStyle(box).clipPath;
      before?.cancel();
      box.open = false;
      const shut = size();
      box.open = true;
      const full = size();
      box.toggleAttribute("data-closing", !opening);
      const inset = (x: number) => `inset(0 ${x}px 0 0)`;
      const side = full.w - shut.w;
      const a = full.h > shut.h
        ? box.animate([{ height: `${before || !opening ? now.h : shut.h}px`, overflow: "hidden" }, { height: `${(opening ? full : shut).h}px`, overflow: "hidden" }], TIMING)
        : box.animate([{ clipPath: before ? clip : inset(opening ? side : 0) }, { clipPath: inset(opening ? 0 : side) }], TIMING); // 폰의 가로 메뉴는 옆으로
      running.set(box, a);
      a.onfinish = () => {
        if (!opening) box.open = false;
        box.removeAttribute("data-closing");
        running.delete(box);
        a.cancel();
      };
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
