"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { REQUEST_KEY } from "@/lib/block-run";
import { saveMark } from "@/lib/calendar-match";

/** [예약 막기] — 웨일 확장프로그램이 1분 안에 보고 시작하도록 누른 시각만 남긴다 */
export async function requestRun() {
  const now = new Date().toISOString();
  const supabase = await createClient();
  const { error } = await supabase.from("settings").upsert({ key: REQUEST_KEY, value: { at: now }, updated_at: now });
  if (error) throw new Error(error.message);
  revalidatePath("/calendar-match");
}

/** '막았음' 기록 */
export async function markBlock(f: FormData) {
  const v = (k: string) => String(f.get(k) ?? "");
  const error = await saveMark({ date: v("date"), platform: v("platform"), product: v("product"), hours: v("hours"), blocked_by: v("blocked_by") });
  if (error) throw new Error(error);
  revalidatePath("/calendar-match");
}

/** 기록 지우기 — 잘못 눌렀을 때 되돌리는 길 (작업 규칙 7). 플랫폼에서 실제로 여는 건 아니다 */
export async function unmarkBlock(f: FormData) {
  const id = Number(f.get("id"));
  if (!Number.isInteger(id)) throw new Error("잘못된 기록 번호");
  const supabase = await createClient();
  const { error } = await supabase.from("platform_blocks").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/calendar-match");
}
