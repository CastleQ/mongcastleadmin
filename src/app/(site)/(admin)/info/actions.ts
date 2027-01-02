"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { HOURLY, PKGS, mergePrices, type Triple } from "@/lib/prices";
import { READ_REQUEST_KEY, readKey, type PlatformRead } from "@/lib/platform-compare";
import type { Platform } from "@/lib/platform-blocks";
import { isWaiting, makeJob, pushJob, undoJob, WRITES_KEY, type WriteJob } from "@/lib/platform-write";
import { EVENTS_KEY, EVENTS_PREV_KEY, findField, parseEvents, type PromoEvent } from "@/lib/platform-texts";

const clean = (s: FormDataEntryValue | string | null) => (typeof s === "string" ? s.replace(/\r\n/g, "\n").trim() : "");

/** [플랫폼과 비교하기] — 웨일 확장프로그램이 1분 안에 보고 읽기 시작하도록 누른 시각만 남긴다 */
export async function requestRead() {
  const now = new Date().toISOString();
  const supabase = await createClient();
  const { error } = await supabase.from("settings").upsert({ key: READ_REQUEST_KEY, value: { at: now }, updated_at: now });
  if (error) throw new Error(error.message);
  revalidatePath("/info");
}

/** 일감을 맨 앞에 넣는다. 확장프로그램이 1분 안에 보고 시작한다 */
async function addJob(make: (jobs: WriteJob[], at: string, values: (p: Platform) => Record<string, string>) => WriteJob) {
  const supabase = await createClient(), at = new Date().toISOString();
  const keys = { 네이버: readKey("네이버"), 스페이스클라우드: readKey("스페이스클라우드") };
  const { data, error } = await supabase.from("settings").select("key,value").in("key", [WRITES_KEY, ...Object.values(keys)]);
  if (error) throw new Error(error.message);
  const value = (key: string) => data.find((r) => r.key === key)?.value;
  const jobs = (value(WRITES_KEY) ?? []) as WriteJob[];
  if (isWaiting(jobs[0], Date.now())) throw new Error("앞서 누른 것을 아직 적용하고 있어요.");
  const job = make(jobs, at, (p) => (value(keys[p]) as PlatformRead | undefined)?.values ?? {});
  const saved = await supabase.from("settings").upsert({ key: WRITES_KEY, value: pushJob(jobs, job), updated_at: at });
  if (saved.error) throw new Error(saved.error.message);
  revalidatePath("/info");
}

/** [고른 N개 적용하기]. pick 에는 사장님이 화면에서 본 바꿀 내용이 그대로 들어 있다 */
export async function requestWrite(platform: string, form: FormData) {
  const picks = form.getAll("pick").map((v) => JSON.parse(String(v)) as Record<string, string>);
  await addJob((_, at, values) => makeJob(platform as Platform, values(platform as Platform), picks, at));
}

/** 그때 바꾼 칸을 바꾸기 전 값으로 */
export async function undoWrite(id: string) {
  await addJob((jobs, at) => {
    const job = jobs.find((j) => j.at === id && j.done);
    if (!job) throw new Error("되돌릴 기록이 없어요.");
    return undoJob(job, at);
  });
}

/** 섹션 저장 (기록은 DB 트리거가 자동으로 남김) */
export async function saveSection(id: number, title: string, body: string) {
  title = clean(title); body = clean(body);
  if (!title) throw new Error("제목은 비울 수 없어요");
  const supabase = await createClient();
  const { error } = await supabase.from("info_sections").update({ title, body, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function createSection(formData: FormData) {
  const title = clean(formData.get("title")); const body = clean(formData.get("body"));
  if (!title) throw new Error("제목은 비울 수 없어요");
  const supabase = await createClient();
  const { count } = await supabase.from("info_sections").select("*", { count: "exact", head: true });
  const { error } = await supabase.from("info_sections").insert({ title, body, sort_order: (count ?? 0) + 1 });
  if (error) throw new Error(error.message);
  redirect("/info");
}

export async function deleteSection(id: number) {
  const supabase = await createClient();
  const { error } = await supabase.from("info_sections").delete().eq("id", id);
  if (error) throw new Error(error.message);
  redirect("/info");
}

/** 순서 한 칸 이동 (기록 안 남음: 제목/본문이 안 바뀌므로 트리거 미발동) */
export async function moveSection(id: number, dir: "up" | "down") {
  const supabase = await createClient();
  const { data, error } = await supabase.from("info_sections").select("id").order("sort_order").order("id");
  if (error) throw new Error(error.message);
  const ids = data.map((r) => r.id as number);
  const i = ids.indexOf(id), j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await Promise.all(ids.map((sid, k) => supabase.from("info_sections").update({ sort_order: k + 1 }).eq("id", sid)));
}

/** 옛 버전으로 되돌리기 = 그 내용으로 다시 저장 (이것도 기록에 남음) */
export async function restoreVersion(sectionId: number, versionId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("info_versions").select("title,body").eq("id", versionId).eq("section_id", sectionId).single();
  if (error) throw new Error(error.message);
  await saveSection(sectionId, data.title, data.body);
}

/** 📌 가격 정보 저장 → settings.prices (거래 제안가·템플릿 자리표가 함께 바뀜) */
export async function savePrices(formData: FormData) {
  const supabase = await createClient();
  // 화면에 없던 칸(배포 전에 열어 둔 옛 화면)은 지금 값을 그대로 둔다
  const { data, error: readError } = await supabase.from("settings").select("value").eq("key", "prices").maybeSingle();
  if (readError) throw new Error(readError.message);
  const now = mergePrices(data?.value);
  const num = (k: string, old: number) => (formData.has(k) ? Number(clean(formData.get(k)).replace(/[^0-9]/g, "")) || 0 : old);
  const triple = (k: string, old: Triple) => old.map((v, i) => num(`${k}.${i}`, v)) as Triple;
  const all = (k: string) => formData.getAll(`예외.${k}`).map(clean);
  const [pkg, day, price] = [all("pkg"), all("day"), all("price")];
  const value = mergePrices({
    ...Object.fromEntries(PKGS.map((p) => [p, triple(p, now[p])])),
    시간당: Object.fromEntries(HOURLY.map((h) => [h, triple(`시간당.${h}`, now.시간당[h])])),
    밤샘: num("밤샘", now.밤샘), 보증금: num("보증금", now.보증금), 기준인원: num("기준인원", now.기준인원), 인원추가: num("인원추가", now.인원추가), 정원: num("정원", now.정원),
    예외: formData.has("예외") ? all("platform").map((platform, i) => ({ platform, pkg: pkg[i], day: Number(day[i]), price: Number(price[i].replace(/[^0-9]/g, "")) })) : now.예외,
  });
  const { error } = await supabase.from("settings").upsert({ key: "prices", value, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  revalidatePath("/info");
}

/** 이벤트 표 저장. 바로 전 내용은 따로 남겨 [바로 전으로 되돌리기]에 쓴다 */
export async function saveEvents(events: PromoEvent[]) {
  const value = parseEvents(events.map((e) => ({ ...e, name: clean(e.name), memo: clean(e.memo) })));
  if (value.length !== events.length) throw new Error("이벤트 이름은 비울 수 없어요");
  const supabase = await createClient();
  const { data, error: readError } = await supabase.from("settings").select("value").eq("key", EVENTS_KEY).maybeSingle();
  if (readError) throw new Error(readError.message);
  const updated_at = new Date().toISOString();
  const { error } = await supabase.from("settings").upsert([
    { key: EVENTS_KEY, value, updated_at },
    { key: EVENTS_PREV_KEY, value: parseEvents(data?.value), updated_at },
  ]);
  if (error) throw new Error(error.message);
  revalidatePath("/info");
}

/** 플랫폼 글 한 칸 저장 (옛 글은 DB 트리거가 기록으로 남김). admin 표만 바뀌고 플랫폼에는 아직 안 나간다 */
export async function savePlatformText(platform: string, field: string, body: string) {
  if (!findField(platform, field)) throw new Error("모르는 칸이에요");
  const supabase = await createClient();
  const { error } = await supabase.from("platform_texts")
    .upsert({ platform, field, body: clean(body), updated_at: new Date().toISOString() }, { onConflict: "platform,field" });
  if (error) throw new Error(error.message);
  revalidatePath("/info");
}
