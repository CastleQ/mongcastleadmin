"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { REQUEST_KEY } from "@/lib/block-run";
import { BLOCKERS, PLATFORM_PRODUCTS, type Platform, type Product } from "@/lib/platform-blocks";

/** [지금 맞추기] — PC 프로그램이 1분 안에 보고 시작하도록 누른 시각만 남긴다 */
export async function requestRun() {
  const now = new Date().toISOString();
  const supabase = await createClient();
  const { error } = await supabase.from("settings").upsert({ key: REQUEST_KEY, value: { at: now }, updated_at: now });
  if (error) throw new Error(error.message);
  revalidatePath("/calendar-match");
}

/** '막았음' 기록 (supabase/platform-blocks.sql). 같은 칸을 두 번 눌러도 한 줄만 남는다 */
export async function markBlock(f: FormData) {
  const date = String(f.get("date") ?? "");
  const platform = String(f.get("platform") ?? "") as Platform;
  const product = String(f.get("product") ?? "") as Product;
  const hours = String(f.get("hours") ?? "");
  const blockedBy = String(f.get("blocked_by") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !PLATFORM_PRODUCTS[platform]?.includes(product) || !BLOCKERS.includes(blockedBy)) {
    throw new Error("잘못된 기록 요청");
  }
  const supabase = await createClient();
  const { error } = await supabase.from("platform_blocks").insert({ date, platform, product, hours, blocked_by: blockedBy });
  if (error && error.code !== "23505") throw new Error(error.message); // 23505 = 이미 기록됨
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
