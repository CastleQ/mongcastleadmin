import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { parseStatus, REQUEST_KEY, STATUS_KEY } from "@/lib/block-run";
import { loadMatch, saveMark } from "@/lib/calendar-match";
import { blockHours } from "@/lib/platform-blocks";
import { READ_REQUEST_KEY } from "@/lib/platform-compare";
import { isWaiting, WRITES_KEY, type WriteJob } from "@/lib/platform-write";
import { createClient } from "@/lib/supabase/server";

// 달력 맞추기 확장프로그램(tools/block-extension)이 쓰는 통로. 로그인 쿠키 + RLS로 관리자만
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const denied = async () => ((await getSession()).isAdmin ? null : fail("관리자 로그인이 필요합니다", 401));

/** 막을 칸(filled=false, 아직 기록 없음)과 '예약으로 참' 칸 */
export async function GET() {
  const no = await denied();
  if (no) return no;
  const { blocks, error, recordError } = await loadMatch();
  if (error || recordError) return fail((error ?? recordError)?.message ?? "장부를 못 읽었습니다", 500);
  return NextResponse.json({
    cells: blocks.filter((b) => b.filled || !b.record)
      .map((b) => ({ date: b.date, platform: b.platform, product: b.product, hours: b.filled ? "" : blockHours(b), filled: b.filled, ids: b.bookingIds })),
  });
}

/** 1분 신호: 상태를 저장하고, [예약 막기](request)와 [플랫폼과 비교하기](read)를 누른 시각, 플랫폼에 적용할 일감(write)을 돌려준다 */
export async function POST(req: Request) {
  const no = await denied();
  if (no) return no;
  const now = new Date().toISOString();
  // 받은 시각은 서버 시계로 적는다 (PC 시계가 틀려도 '꺼짐' 판정이 맞게)
  const body = (await req.json().catch(() => null)) as object | null;
  const status = parseStatus(body && { ...body, at: now }, now);
  if (!status) return fail("잘못된 상태", 400);
  const supabase = await createClient();
  const { error } = await supabase.from("settings").upsert({ key: STATUS_KEY, value: status, updated_at: now });
  const { data, error: readError } = await supabase.from("settings").select("key,value").in("key", [REQUEST_KEY, READ_REQUEST_KEY, WRITES_KEY]);
  if (error || readError) return fail((error ?? readError)?.message ?? "저장 실패", 500);
  const at = (key: string) => (data?.find((r) => r.key === key)?.value as { at?: string } | undefined)?.at ?? null;
  const job = (data?.find((r) => r.key === WRITES_KEY)?.value as WriteJob[] | undefined)?.[0];
  return NextResponse.json({ request: at(REQUEST_KEY), read: at(READ_REQUEST_KEY), write: job && isWaiting(job, Date.now()) ? { at: job.at, items: job.items } : null });
}

/** 막은 칸 기록 */
export async function PUT(req: Request) {
  const no = await denied();
  if (no) return no;
  const b = (await req.json().catch(() => null)) as Record<string, string | undefined> | null;
  const error = await saveMark({ date: String(b?.date ?? ""), platform: String(b?.platform ?? ""), product: String(b?.product ?? ""), hours: String(b?.hours ?? ""), blocked_by: String(b?.blocked_by ?? "") });
  return error ? fail(error, 400) : NextResponse.json({ ok: true });
}
