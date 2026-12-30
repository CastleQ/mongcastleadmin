import { todayKST } from "./calendar";
import { addDays } from "./calendar-push";
import { isMissingColumn, isMissingTable } from "./missing-column";
import { blockHours, blockKey, BLOCKERS, platformBlocks, PLATFORM_PRODUCTS, type BlockRecord, type BookingRow, type Platform, type Product } from "./platform-blocks";
import { createClient } from "./supabase/server";

export type MatchRow = BookingRow & { customer_name: string | null };

/** 달력 맞추기의 자료 한 벌: 장부 → 막을 칸, 막았다는 기록. 화면과 확장프로그램(api/block-run)이 같은 것을 쓴다 */
export async function loadMatch() {
  const today = todayKST();
  const supabase = await createClient();
  const COLS = "id,date,package,channel,customer_name";
  // 전날 하루종일·밤샘이 오늘 아침까지 이어지므로 하루 앞부터 읽는다
  const load = (cols: string) =>
    supabase.from("ledger").select(cols)
      .eq("kind", "매출").eq("category", "대여").eq("cancelled", false)
      .gte("date", addDays(today, -1)).order("date");
  const [withTime, rec] = await Promise.all([
    load(`${COLS},start_time,end_time`),
    supabase.from("platform_blocks").select("id,date,platform,product,hours,blocked_by").gte("date", today).order("date"),
  ]);
  const { data, error } = isMissingColumn(withTime.error) ? await load(COLS) : withTime;
  const records = (rec.data ?? []) as BlockRecord[];
  const recordOf = new Map(records.map((r) => [blockKey(r), r]));
  const rows = (data ?? []) as unknown as MatchRow[];
  const blocks = platformBlocks(rows, today).map((b) => ({ ...b, record: recordOf.get(blockKey({ ...b, hours: blockHours(b) })) }));
  return { rows, blocks, records, error, recordError: rec.error, tableReady: !isMissingTable(rec.error) };
}

export type MarkInput = { date: string; platform: string; product: string; hours: string; blocked_by: string };

/** '막았음' 기록 (supabase/platform-blocks.sql). 같은 칸을 두 번 기록해도 한 줄만 남는다. 잘못된 요청이면 오류 글 */
export async function saveMark({ date, platform, product, hours, blocked_by }: MarkInput): Promise<string | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !PLATFORM_PRODUCTS[platform as Platform]?.includes(product as Product) || !BLOCKERS.includes(blocked_by)) return "잘못된 기록 요청";
  const supabase = await createClient();
  const { error } = await supabase.from("platform_blocks").insert({ date, platform, product, hours, blocked_by });
  return error && error.code !== "23505" ? error.message : null; // 23505 = 이미 기록됨
}
