"use client";

import { useState } from "react";
import type { Platform } from "@/lib/platform-blocks";
import { TEXT_FIELDS, renderText, type PlatformText, type PlatformTextVersion } from "@/lib/platform-texts";
import type { Prices } from "@/lib/prices";
import { SpacecloudScreen } from "./spacecloud-screen";
import { TextCard } from "./text-card";

type Props = { platform: Platform; rows: PlatformText[]; versions: PlatformTextVersion[]; tokens: Record<string, string>; prices: Prices };

/** 글 칸 목록 + (스페이스클라우드는) 고객 화면 미리보기. 저장 전 글도 미리보기에 바로 보인다 */
export function TextEditor({ platform, rows, versions, tokens, prices }: Props) {
  const [drafts, setDrafts] = useState<Record<string, string | null>>({});
  const [focus, setFocus] = useState("");
  const [screen, setScreen] = useState(false); // 좁은 화면에서 '고객 화면'을 보는 중인지
  const hasScreen = platform === "스페이스클라우드"; // 네이버는 고객 화면 캡처를 받은 뒤 만든다
  const row = (field: string) => rows.find((r) => r.field === field);
  const body = (field: string) => drafts[field] ?? row(field)?.body ?? "";

  return (
    <>
      {hasScreen && (
        <div className="mb-3 grid grid-cols-2 gap-1 rounded border border-zinc-300 p-1 text-sm lg:hidden">
          {[false, true].map((v) => (
            <button key={String(v)} type="button" aria-pressed={screen === v} onClick={() => setScreen(v)}
              className={`rounded py-1.5 ${screen === v ? "bg-zinc-900 text-white" : "text-zinc-600"}`}>{v ? "고객 화면으로 보기" : "글 고치기"}</button>
          ))}
        </div>
      )}
      <div className={hasScreen ? "lg:grid lg:grid-cols-[minmax(0,1fr)_375px] lg:items-start lg:gap-4" : ""}>
        <div className={`divide-y divide-zinc-200 rounded-lg border border-zinc-200 ${hasScreen && screen ? "hidden lg:block" : ""}`}>
          {TEXT_FIELDS.filter((f) => f.platform === platform).map((f) => (
            <TextCard key={f.field} field={f} saved={row(f.field)?.body ?? ""} body={body(f.field)} onChange={(v) => setDrafts((d) => ({ ...d, [f.field]: v }))}
              tokens={tokens} versions={versions.filter((v) => v.text_id === row(f.field)?.id)} hasScreen={hasScreen} onOpen={() => setFocus(f.field)} />
          ))}
        </div>
        {hasScreen && (
          <div className={screen ? "" : "hidden lg:block"}>
            <SpacecloudScreen text={(field) => renderText(body(field), tokens)} prices={prices} focus={focus} visible={screen} />
          </div>
        )}
      </div>
    </>
  );
}
