import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { readKey, toRead, type PlatformRead } from "@/lib/platform-compare";
import { finishJob, WRITES_KEY, type WriteJob } from "@/lib/platform-write";
import { createClient } from "@/lib/supabase/server";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** 확장프로그램이 일감을 마치고 보내는 것: 저장한 뒤 새로 읽은 화면과 못 한 칸. 로그인 쿠키 + RLS로 관리자만 */
export async function POST(req: Request) {
  if (!(await getSession()).isAdmin) return fail("관리자 로그인이 필요합니다", 401);
  const now = new Date().toISOString();
  const b = (await req.json().catch(() => null)) as { at?: string; pages?: object; fails?: Record<string, string> } | null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("value").eq("key", WRITES_KEY).maybeSingle();
  if (error) return fail(error.message, 500);
  const jobs = (data?.value ?? []) as WriteJob[], job = jobs.find((j) => j.at === b?.at && !j.done);
  const got = job && toRead({ platform: job.platform, pages: b?.pages }, now);
  if (!job || !got || Object.values(b?.fails ?? {}).some((v) => typeof v !== "string")) return fail("잘못된 내용", 400);
  const key = readKey(job.platform);
  const old = await supabase.from("settings").select("value").eq("key", key).maybeSingle();
  if (old.error) return fail(old.error.message, 500);
  const read = old.data?.value as PlatformRead;
  const saved = await supabase.from("settings").upsert([
    { key: WRITES_KEY, value: jobs.map((j) => (j === job ? finishJob(job, b?.fails ?? {}, got.read.values, now) : j)), updated_at: now },
    { key, value: { ...read, values: { ...read.values, ...got.read.values } }, updated_at: now },
  ]);
  return saved.error ? fail(saved.error.message, 500) : NextResponse.json({ ok: true });
}
