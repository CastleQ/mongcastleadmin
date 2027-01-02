"use client";

import { useState } from "react";
import { DAYS, PKGS, type PlatformPrice } from "@/lib/prices";
import { PLATFORM_PRODUCTS } from "@/lib/platform-blocks";

const box = "rounded border border-zinc-300 px-2 py-1.5 text-sm focus:border-zinc-900 focus:outline-none";

/** 가격 수정 안의 '플랫폼 예외 가격' 줄들. 가격 저장 버튼으로 함께 저장된다 */
export function ExceptionRows({ initial }: { initial: PlatformPrice[] }) {
  const [rows, setRows] = useState(initial.map((x, i) => ({ ...x, key: i })));
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs text-zinc-500">플랫폼 예외 가격 (한 플랫폼에서만 다르게 받는 금액)</legend>
      <input type="hidden" name="예외" value="1" />
      {rows.map((x) => (
        <div key={x.key} className="flex flex-wrap items-center gap-2">
          <select name="예외.platform" aria-label="플랫폼" defaultValue={x.platform} className={box}>{Object.keys(PLATFORM_PRODUCTS).map((v) => <option key={v}>{v}</option>)}</select>
          <select name="예외.pkg" aria-label="패키지" defaultValue={x.pkg} className={box}>{PKGS.map((v) => <option key={v}>{v}</option>)}</select>
          <select name="예외.day" aria-label="요일" defaultValue={x.day} className={box}>{DAYS.map((v, i) => <option key={v} value={i}>{["월~목", "금 · 공휴일 전날", "토·일·공휴일"][i]}</option>)}</select>
          <input name="예외.price" aria-label="금액" type="text" inputMode="numeric" required defaultValue={x.price || ""} className={box + " w-28 text-right tabular-nums"} />
          <button type="button" onClick={() => setRows(rows.filter((r) => r.key !== x.key))} className="px-2 py-1 text-xs text-red-600 hover:underline">지우기</button>
        </div>
      ))}
      <button type="button" onClick={() => setRows([...rows, { platform: "네이버", pkg: "낮", day: 0, price: 0, key: Math.max(-1, ...rows.map((r) => r.key)) + 1 }])}
        className="rounded border border-zinc-300 px-2.5 py-1 text-xs hover:border-zinc-900">+ 예외 추가</button>
    </fieldset>
  );
}
