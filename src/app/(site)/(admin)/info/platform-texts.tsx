import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isMissingTable } from "@/lib/missing-column";
import { PLATFORM_PRODUCTS, type Platform } from "@/lib/platform-blocks";
import { platformTokens, type PlatformText, type PlatformTextVersion, type PromoEvent } from "@/lib/platform-texts";
import type { Prices } from "@/lib/prices";
import { PlatformDiff } from "./platform-diff";
import { TextEditor } from "./text-editor";

type Props = { platform: Platform; prices: Prices; events: PromoEvent[]; today: string };

/** [플랫폼 글] 탭: 플랫폼마다 나갈 글을 칸별로. 표는 supabase/platform-texts.sql 로 생긴다 */
export async function PlatformTexts({ platform, prices, events, today }: Props) {
  const supabase = await createClient();
  const [texts, history] = await Promise.all([
    supabase.from("platform_texts").select("*").eq("platform", platform),
    supabase.from("platform_text_versions").select("*").order("saved_at", { ascending: false }).order("id", { ascending: false }),
  ]);
  const error = texts.error ?? history.error;
  const notice = error && (isMissingTable(error)
      ? <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">이 탭을 쓰려면 <code>supabase/platform-texts.sql</code> 을 Supabase SQL Editor 에서 한 번 실행한 뒤 이 화면을 새로고침해 주세요. 그 전에는 글을 뺀 가격·인원만 비교해요.</p>
      : <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">글을 못 읽었어요: {error.message}</p>);
  const rows = (texts.data ?? []) as PlatformText[];
  const versions = (history.data ?? []) as PlatformTextVersion[];
  const tokens = platformTokens(prices, events, platform, today);

  return (
    <>
      <nav className="mb-3 flex gap-2 text-sm">
        {Object.keys(PLATFORM_PRODUCTS).map((name) => (
          <Link key={name} href={`/info?tab=texts&p=${encodeURIComponent(name)}`} aria-current={name === platform ? "page" : undefined}
            className={`rounded border px-3 py-1 ${name === platform ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 hover:border-zinc-900"}`}>{name}</Link>
        ))}
      </nav>
      <PlatformDiff platform={platform} prices={prices} texts={rows} tokens={tokens} today={today} />
      {notice || <>
      <p className="mb-3 text-sm text-zinc-600">여기서 저장해도 {platform}에는 바로 나가지 않아요.{platform === "스페이스클라우드" && " 저장한 뒤 위의 '다른 곳' 목록에서 골라 적용해야 나가요."} 칸을 누르면 고칠 수 있어요.</p>
      <details className="mb-4 rounded border border-zinc-200 text-sm">
        <summary className="cursor-pointer select-none px-3 py-2 text-zinc-600">글에 쓸 수 있는 자리표와 지금 값</summary>
        <ul className="grid gap-x-6 gap-y-1 border-t border-zinc-200 px-3 py-2 sm:grid-cols-2">
          {Object.entries(tokens).map(([k, v]) => <li key={k}><code className="text-xs text-zinc-500">{`{{${k}}}`}</code> {v || "(진행 중인 이벤트 없음)"}</li>)}
        </ul>
      </details>
      <TextEditor key={platform} platform={platform} rows={rows} versions={versions} tokens={tokens} prices={prices} />
      </>}
    </>
  );
}
