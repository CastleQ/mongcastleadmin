import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { readKey, toRead } from "@/lib/platform-compare";
import { createClient } from "@/lib/supabase/server";

/** 확장프로그램이 읽은 플랫폼 수정 화면을 받아, 비교에 쓸 칸만 남긴다. 로그인 쿠키 + RLS로 관리자만 */
export async function POST(req: Request) {
  if (!(await getSession()).isAdmin) return NextResponse.json({ error: "관리자 로그인이 필요합니다" }, { status: 401 });
  const now = new Date().toISOString();
  const got = toRead(await req.json().catch(() => null), now);
  if (!got) return NextResponse.json({ error: "잘못된 내용" }, { status: 400 });
  const { error } = await (await createClient()).from("settings").upsert({ key: readKey(got.platform), value: got.read, updated_at: now });
  return error ? NextResponse.json({ error: error.message }, { status: 500 }) : NextResponse.json({ ok: true });
}
