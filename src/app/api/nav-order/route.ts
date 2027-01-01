import { NextResponse } from "next/server";
import { arrangeNav, NAV_ORDER_KEY } from "@/app/(site)/nav-items";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** 사이드바 메뉴 순서 저장. 서버 액션이 아닌 이유: 창을 닫는 순간에도 끝까지 보내려면 fetch keepalive 가 필요하다 */
export async function PUT(req: Request) {
  if (!(await getSession()).isAdmin) return NextResponse.json({ error: "관리자 로그인이 필요합니다" }, { status: 401 });
  const { public: pub, admin, etc } = arrangeNav(await req.json().catch(() => null)); // 모르는 주소는 걸러진다
  const supabase = await createClient();
  const value = { public: pub.map((n) => n.href), admin: admin.map((n) => n.href), etc: etc.map((n) => n.href) };
  const { error } = await supabase.from("settings").upsert({ key: NAV_ORDER_KEY, value, updated_at: new Date().toISOString() });
  return error ? NextResponse.json({ error: error.message }, { status: 500 }) : NextResponse.json({ ok: true });
}
