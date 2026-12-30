import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { parseStatus, REQUEST_KEY, STATUS_KEY } from "@/lib/block-run";
import { createClient } from "@/lib/supabase/server";

/** PC 프로그램의 1분 신호: 상태를 저장하고, [지금 맞추기]를 누른 시각을 돌려준다. 로그인 쿠키 + RLS로 관리자만 */
export async function POST(req: Request) {
  const { isAdmin } = await getSession();
  if (!isAdmin) return NextResponse.json({ error: "관리자 로그인이 필요합니다" }, { status: 401 });
  const now = new Date().toISOString();
  // 받은 시각은 서버 시계로 적는다 (PC 시계가 틀려도 '꺼짐' 판정이 맞게)
  const body = (await req.json().catch(() => null)) as object | null;
  const status = parseStatus(body && { ...body, at: now }, now);
  if (!status) return NextResponse.json({ error: "잘못된 상태" }, { status: 400 });
  const supabase = await createClient();
  const { error } = await supabase.from("settings").upsert({ key: STATUS_KEY, value: status, updated_at: now });
  const { data, error: readError } = await supabase.from("settings").select("value").eq("key", REQUEST_KEY).maybeSingle();
  if (error || readError) return NextResponse.json({ error: (error ?? readError)?.message }, { status: 500 });
  return NextResponse.json({ request: (data?.value as { at?: string } | undefined)?.at ?? null });
}
