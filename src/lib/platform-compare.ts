import { dayType } from "./holidays.ts";
import type { Platform } from "./platform-blocks.ts";
import { platformPrices, renderText, TEXT_FIELDS, textProblem, type PlatformText } from "./platform-texts.ts";
import { bare, canWrite } from "./platform-write.ts";
import type { PKGS, Prices } from "./prices.ts";

/**
 * 플랫폼 수정 화면에서 읽은 것 → 칸별 값(parseRead) → admin 과 다른 곳(compare).
 * 화면을 여는 일은 웨일 확장프로그램(tools/block-extension/read.js)이 하고, 해석은 모두 여기서 한다.
 */
export const READ_REQUEST_KEY = "platform_read_request";
export const readKey = (p: Platform) => `platform_read:${p}`;

/** 확장프로그램이 보낸 화면 하나. hours = 스페이스클라우드 시간당 가격 창 (요일 → 0~23시 금액) */
export type PageRead = { text: string; fields: { type: string; id: string; name: string; hint: string; value: string }[]; hours?: Record<string, string[]> };
/** settings 에 남기는 결과. stop = 도중에 멈춘 까닭 (끝까지 했으면 "") */
export type PlatformRead = { at: string; values: Record<string, string>; stop: string };
/** set = 플랫폼에 적을 값(칸 이름 → 값). 없으면 프로그램이 고칠 수 없는 것 */
export type Diff = { group: "가격" | "날짜별 가격" | "인원" | "글"; name: string; now: string; want: string; note?: string; set?: Record<string, string> };

const PKG_OF = { 낮타임: "낮", 밤타임: "밤", 하루종일: "전일" } as const satisfies Record<string, (typeof PKGS)[number]>;
const PACKS = Object.keys(PKG_OF) as (keyof typeof PKG_OF)[];
const WEEK = ["월요일", "화요일", "수요일", "목요일", "금요일", "토요일", "일요일", "공휴일"];
/** 요금 칸(0 평일 · 1 금 · 2 주말)에 드는 요일 */
const DAY_GROUPS = [["월~목", WEEK.slice(0, 4)], ["금", WEEK.slice(4, 5)], ["토·일·공휴일", WEEK.slice(5)]] as const;
const CLASS = ["평일", "휴일 전날", "주말"];
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const digits = (s: string) => s.replace(/\D/g, "");
const between = (t: string, from: string, to: string) => { const i = t.indexOf(from), j = t.indexOf(to, i + 1); return i < 0 || j < 0 ? null : t.slice(i, j); };

export function parseRead(platform: Platform, pages: Record<string, PageRead>): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (key: string, v: string | null | undefined) => { if (v !== null && v !== undefined) out[key] = v.trim(); };
  const field = (page: string, f: (x: PageRead["fields"][number]) => boolean) => pages[page]?.fields.find(f)?.value;
  if (platform === "스페이스클라우드") {
    for (const [name, id] of [["공간명", "space_name"], ["한 줄 소개", "space_intro"], ["공간 소개", "space_text"]]) put(name, field("공간", (x) => x.id === id));
    for (const name of ["시설 안내", "예약 시 주의사항"]) {
      const t = pages.공간?.text, i = t?.lastIndexOf(`\n${name}`) ?? -1, rows: string[] = [];
      for (const m of i < 0 ? [] : t!.slice(i).matchAll(/^(\d+)\.(.+)$/gm)) { if (+m[1] !== rows.length + 1) break; rows.push(m[2].replace(/수정삭제$/, "").trim()); }
      if (rows.length) put(name, rows.join("\n"));
    }
    for (const p of [...PACKS, "시간당"]) {
      put(`${p} 상품명`, field(`${p} 정보`, (x) => x.id === "prdNm"));
      put(`${p} 소개`, field(`${p} 정보`, (x) => x.id === "space_text"));
      const tel = pages[`${p} 정보`]?.fields.filter((x) => x.type === "tel"); // 면적·최소 시간·최소 인원·최대 인원
      if (tel?.length === 4) put(`${p} 최대인원`, digits(tel[3].value));
      const price = pages[`${p} 가격`], from = price?.fields.findIndex((x) => x.type === "number" && x.id === "exc_person") ?? -1;
      if (from >= 0) { put(`${p} 기준인원`, digits(price.fields[from].value)); put(`${p} 추가요금`, digits(price.fields[from + 1]?.value ?? "")); }
      const week = price?.fields.filter((x) => /^[\d,]+ 원$/.test(x.value)) ?? [];
      if (p !== "시간당" && week.length === WEEK.length) WEEK.forEach((d, i) => put(`${p} ${d}`, digits(week[i].value)));
    }
    for (const [d, list] of Object.entries(pages["시간당 가격"]?.hours ?? {})) if (WEEK.includes(d) && list.length === 24) put(`시간당 ${d}`, list.map(digits).join(","));
    put("밤샘 요금", pages["밤타임 옵션"]?.text.match(/밤샘이용권[^원]{0,40}?([\d,]{5,})원/)?.[1].replace(/,/g, ""));
    return out;
  }
  put("업체 상세설명", field("업체", (x) => x.hint.startsWith("우리 업체를 고객들에게")));
  put("찾아오는 길", field("업체", (x) => x.hint.startsWith("예) 역삼역")));
  put("반려동물 안내", field("부가", (x) => x.hint.startsWith("소형견만")));
  for (const p of PACKS) {
    const info = pages[`${p} 정보`], name = field(`${p} 정보`, (x) => x.hint.startsWith("공연명"));
    put(`${p} 상품명`, name);
    put(`${p} 소개`, field(`${p} 정보`, (x) => x.hint.startsWith("어떤 상품인지")));
    put(`${p} 이용 시간 안내`, field(`${p} 정보`, (x) => x.hint.startsWith("이용 시간관련")));
    // 항목은 '제목+내용'이 붙어 읽힌다. 제목은 지금 상품명과 같다
    for (const [key, from, to] of [["추가 설명", "더 자세히 소개하고 싶다면?", "예매 및 방문 관련 유의사항"], ["유의사항", "예매 및 방문 관련 유의사항", "이용가능 연령을"]]) {
      const body = info && between(info.text, from, to)?.split("순서/삭제\n")[1]?.trim();
      if (body && name) put(`${p} ${key}`, body.startsWith(name) ? body.slice(name.length) : body);
    }
    const plan = pages[`${p} 일정`]?.text ?? "";
    for (const m of between(plan, "순서/삭제\n", "예매 수량")?.matchAll(/^(.+?)(?:\d+%할인)?([\d,]+)원$/gm) ?? []) {
      const c = classOf(m[1]);
      if (c >= 0) put(`${p} ${CLASS[c]}`, digits(m[2]));
    }
    // shortcut: 열자마자 보이는 이번 달 달력만 본다, 다음 달까지 봐야 하면 '다음 달' 누르기를 추가
    const month = plan.match(/(20\d\d)\.(\d\d)[^\n]*\n일월화수목금토\n/);
    if (month) {
      let day = 0;
      const sold: number[][] = [];
      for (const line of plan.slice(month.index! + month[0].length).split("\n")) {
        if (line.startsWith("기본 운영")) break;
        if (line === String(day + 1)) { sold[++day] = []; continue; }
        const c = /[\d,]{5,}$/.test(line) ? classOf(line) : -1;
        if (day && c >= 0) sold[day].push(c);
      }
      sold.forEach((c, d) => { if (c.length) put(`${p} ${month[1]}-${month[2]}-${String(d).padStart(2, "0")}`, c.sort().join(",")); });
    }
    const opt = pages[`${p} 옵션`]?.text, seen = opt?.split("추가 옵션을 선택하세요")[1];
    if (!opt || !seen) continue;
    put(`${p} 인원 옵션`, [/^인원 추가금/m, /^무료 인원추가/m].map((r, i) => (r.test(seen) ? ["인원 추가금", "무료 인원추가"][i] : "")).filter(Boolean).join("·") || "없음");
    put("인원 추가금", opt.match(/^인원 추가금.*\n상시운영\n([\d,]+)원/m)?.[1].replace(/,/g, ""));
    put("밤샘 요금", opt.match(/^밤샘이용권\n상시운영\n([\d,]+)원/m)?.[1].replace(/,/g, ""));
    put("옵션: 인원 추가금", seen.match(/^인원 추가금(?:\([^)]*\))?(.+)$/m)?.[1]);
    put("옵션: 무료 인원추가", seen.match(/^무료 인원추가(.+)$/m)?.[1]);
    put("옵션: 생일자", seen.match(/^오늘 생일이신분\?(.+)$/m)?.[1]);
  }
  return out;
}
/** 네이버 가격 분류 이름 → 요금 칸. '휴일전'에도 '휴일'이 들어 있어 먼저 본다 */
const classOf = (name: string) => (/휴일 ?전/.test(name) ? 1 : /주말/.test(name) ? 2 : /평일/.test(name) ? 0 : -1);

type Admin = { prices: Prices; texts: PlatformText[]; tokens: Record<string, string>; today: string };

/** unread = 읽지 못해 비교하지 못한 칸. '같음'으로 세지 않는다 */
export function compare(platform: Platform, values: Record<string, string>, { prices, texts, tokens, today }: Admin): { diffs: Diff[]; same: number; unread: string[] } {
  const diffs: Diff[] = [], unread: string[] = [], p = platformPrices(prices, platform), sc = platform === "스페이스클라우드";
  let same = 0;
  const check = (group: Diff["group"], name: string, keys: string[], want: string, show: (v: string) => string, note?: string, now = keys.map((k) => values[k]), to = want) => {
    if (now.some((v) => v === undefined)) unread.push(name);
    else if (now.every((v) => v === want)) same++;
    else diffs.push({ group, name, now: [...new Set(now)].map((v) => (v ? show(v) : "빈칸")).join("·"), want: show(want), note: note ?? (group === "가격" && now.some((v) => +v > 2 * +want || 2 * +v < +want) ? "금액 차이가 커요. 어느 쪽이 맞는지 확인해 주세요" : undefined), set: keys.every((k) => canWrite(platform, k)) ? Object.fromEntries(keys.map((k) => [k, to])) : undefined });
  };
  const money = (v: string) => won(+v), people = (v: string) => `${v}명`;
  const ASK = "하루종일도 추가금을 받을지 먼저 정해야 해요";

  for (const pack of PACKS) for (const [i, [day, days]] of DAY_GROUPS.entries()) {
    const want = String(p[PKG_OF[pack]][i]);
    if (sc) check("가격", `${pack} ${day}`, days.map((d) => `${pack} ${d}`), want, money);
    else if (i !== 1 || pack !== "낮타임") check("가격", `${pack} ${CLASS[i]}`, [`${pack} ${CLASS[i]}`], want, money);
  }
  if (sc) {
    // admin 은 낮·밤 두 금액만 정한다 → 낮은 4~17시, 밤은 그 밖. 스페이스클라우드에 지금 나뉘어 있는 그대로
    for (const [i, [day, days]] of DAY_GROUPS.entries()) for (const [part, is] of [["낮타임", true], ["밤타임", false]] as const) {
      const mine = (_: string | undefined, h: number) => (h >= 4 && h < 17) === is, want = String(prices.시간당[part][i]);
      const now = days.flatMap((d) => values[`시간당 ${d}`]?.split(",").filter(mine) ?? [undefined!]);
      check("가격", `시간당 ${day} ${is ? "낮(4~17시)" : "밤(17~4시)"}`, days.map((d) => `시간당 ${d}`), want, money, undefined, now, Array.from({ length: 24 }, (_, h) => (mine(undefined, h) ? want : "")).join(","));
    }
    for (const pack of [...PACKS, "시간당"]) {
      const note = pack === "하루종일" ? ASK : undefined;
      check("인원", `${pack} 최대 인원`, [`${pack} 최대인원`], String(prices.정원), people);
      check("인원", `${pack} 기준 인원`, [`${pack} 기준인원`], String(prices.기준인원), people, note);
      check("인원", `${pack} 1인 추가금`, [`${pack} 추가요금`], String(prices.인원추가), money, note);
    }
  } else {
    check("인원", "인원 추가금 옵션", ["인원 추가금"], String(prices.인원추가), money);
    for (const pack of PACKS) check("인원", `${pack}에 연결된 인원 옵션`, [`${pack} 인원 옵션`], "인원 추가금", (v) => v, pack === "하루종일" ? ASK : undefined);
    for (const pack of PACKS) {
      // 날짜마다 그날 팔아야 할 분류 하나만 팔고 있는지. 잘못된 모양이 같은 날끼리 한 줄로 묶는다
      const wrong = new Map<string, string[]>(), dates = Object.keys(values).filter((k) => k.startsWith(`${pack} 20`)).sort();
      if (!dates.length) unread.push(`${pack} 날짜별 가격`);
      for (const k of dates) {
        const date = k.slice(pack.length + 1), t = dayType(date);
        if (date < today) continue;
        const want = t === "주말" ? 2 : t === "금요일" && pack !== "낮타임" ? 1 : 0; // 네이버 낮타임은 금요일도 평일 분류
        if (values[k] === String(want)) { same++; continue; }
        const key = `${values[k]}>${want}`;
        wrong.set(key, [...(wrong.get(key) ?? []), `${+date.slice(5, 7)}/${+date.slice(8)}(${"일월화수목금토"[new Date(`${date}T00:00:00Z`).getUTCDay()]})`]);
      }
      for (const [key, days] of wrong) {
        const [now, want] = key.split(">");
        diffs.push({ group: "날짜별 가격", name: `${pack} ${days.join(" ")}`, now: `${now.split(",").map((c) => CLASS[+c]).join("·")} 가격`, want: `${CLASS[+want]} 가격만` });
      }
    }
  }
  check("가격", "밤샘 옵션", ["밤샘 요금"], String(prices.밤샘), money);

  for (const f of TEXT_FIELDS) {
    const row = texts.find((t) => t.platform === platform && t.field === f.field), now = values[f.field];
    if (f.platform !== platform || !row) continue;
    const want = renderText(row.body, tokens).trim();
    if (now === undefined) unread.push(f.field);
    else if (bare(now) === bare(want)) same++; // 네이버 설명은 줄바꿈이 빠진 채 읽힌다
    else {
      const problem = textProblem(f, want);
      diffs.push({ group: "글", name: f.field, ...changed(now, want), note: problem ? `${problem} — 이대로는 못 올려요` : undefined,
        set: problem || !canWrite(platform, f.field) ? undefined : { [f.field]: f.line ? want.split("\n").map((l) => l.trim()).filter(Boolean).join("\n") : want } });
    }
  }
  return { diffs, same, unread };
}

/** 두 글에서 똑같은 줄을 뺀 나머지. 줄바꿈 없이 읽힌 글도 되게 '빈칸을 무시하고 들어 있는지'로 찾는다 */
export function changed(now: string, want: string): { now: string; want: string } {
  const lines = want.split("\n").map((l) => l.trim()).filter(Boolean), kept = new Set<string>();
  let rest = now;
  for (const l of [...lines].sort((a, b) => b.length - a.length)) {
    const same = new RegExp([...bare(l)].map((c) => c.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&")).join("\\s*"));
    if (same.test(rest)) { kept.add(l); rest = rest.replace(same, "\n"); }
  }
  return { now: rest.split("\n").map((l) => l.trim()).filter(Boolean).join("\n") || "(없음)", want: lines.filter((l) => !kept.has(l)).join("\n") || "(지우기)" };
}

const isText = (v: unknown): v is string => typeof v === "string";
/** 확장프로그램이 보낸 것 → 저장할 결과. 모양이 다르면 null */
export function toRead(body: unknown, at: string): { platform: Platform; read: PlatformRead } | null {
  const b = body as { platform?: Platform; pages?: Record<string, PageRead>; stop?: string } | null;
  const ok = (x: PageRead) => x && isText(x.text) && Array.isArray(x.fields) && x.fields.every((f) => f && [f.type, f.id, f.name, f.hint, f.value].every(isText))
    && Object.values(x.hours ?? {}).every((h) => Array.isArray(h) && h.every(isText));
  if (!b || (b.platform !== "네이버" && b.platform !== "스페이스클라우드") || !b.pages || !Object.values(b.pages).every(ok)) return null;
  return { platform: b.platform, read: { at, values: parseRead(b.platform, b.pages), stop: isText(b.stop) ? b.stop.slice(0, 300) : "" } };
}
