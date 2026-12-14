"use client";

import { useEffect } from "react";

/** 목록을 못 불러왔을 때. 빈 화면이나 '가능'으로 보이는 대신 이 안내가 뜬다 (lib/load.ts 의 must) */
export default function LoadError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h2 className="text-lg font-bold">내용을 불러오지 못했어요</h2>
      <p className="mt-2 text-sm text-zinc-600">잠시 연결이 끊겼을 수 있어요. 다시 시도해도 안 되면 조금 뒤에 새로고침해 주세요.</p>
      <button onClick={retry} className="mt-5 rounded bg-zinc-900 px-4 py-2 text-sm font-semibold text-white">다시 시도</button>
    </div>
  );
}
