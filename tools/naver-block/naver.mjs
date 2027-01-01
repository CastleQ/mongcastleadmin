// 네이버 스마트플레이스 예약현황: 날짜 × 상품 한 칸을 '예약불가'로 바꾼다.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ALREADY, CUSTOMER, DATA, label, Later, NEW, openTab, Skip, Stop, wait } from "./whale.mjs";

const ITEMS = { 낮타임: "7966502", 밤타임: "7966534", 하루종일: "7968289" }; // 네이버 상품 번호
const BASE = process.env.BLOCK_NAVER ?? "https://partner.booking.naver.com";
const HOME = `${BASE}/bizes/1718266`;

// 네이버엔 메모 칸이 없다 → 막은 직후 여기 적어 두면, admin 기록 전에 끊겨도 다음 실행 때 '자동으로 막음'으로 기록된다
const DONE = join(DATA, "ai-blocked.json");
const done = new Set(existsSync(DONE) ? JSON.parse(readFileSync(DONE, "utf8")) : []);

const HELPERS = `
  const panel = () => {
    const b = [...document.querySelectorAll("button,a")].filter((e) => vis(e) && txt(e) === "설정변경");
    if (b.length !== 1) return null;
    let p = b[0];
    while (p && !(p.innerText || "").includes("예약상태")) p = p.parentElement;
    return p && p !== document.body && p !== document.documentElement ? { p, save: b[0] } : null;
  };
  // 창 맨 위 탭에도 '예약불가' 글자가 있다 → '예약상태' 이름표가 든 줄 안에서만 찾는다 (2026-12-30 첫 시험에서 탭을 눌러 멈춤)
  const statusBox = (p) => {
    let g = [...p.querySelectorAll("*")].find((e) => !e.children.length && txt(e) === "예약상태");
    while (g && g !== p && !g.querySelector("button")) g = g.parentElement;
    if (!g || g === p) return null;
    const el = g.querySelector("button");
    return { g, el, now: txt(el) };
  };`;

export async function openNaver() {
  const tab = await openTab(HELPERS);
  const guard = async () => {
    tab.check();
    const s = await tab.run(`return { host: location.host, text: document.body.innerText.slice(0, 20000) };`);
    if (s.host === "nid.naver.com") throw new Later("네이버 로그인이 풀렸습니다.");
    const w = s.text.match(/자동입력 ?방지|자동 입력 방지|캡차|본인 ?확인이 필요|보호조치|비정상적인 (접근|활동)|이용이 제한되었|서비스 이용이 제한/);
    if (w) throw new Stop(`네이버 경고로 보이는 글이 있습니다: ${w[0]}`);
  };
  const read = async (c) => {
    await tab.go(`${HOME}/booking-calendar-view/schedule?bizItemId=${ITEMS[c.product]}&date=${c.date}&status=AVAILABLE`);
    const look = `const x = panel(); const s = x && statusBox(x.p); if (!s || !s.now) return null;
      return { now: s.now, text: txt(x.p) + " " + [...x.p.querySelectorAll("input")].map((e) => e.value).join(" ") };`;
    let r = await tab.until(look, 12);
    if (r) { await wait(700); r = await tab.run(look); } // 늦게 채워지는 값까지 기다린 뒤 읽는다
    await guard();
    if (!r) throw new Skip("설정 창을 찾지 못함");
    const dates = [...r.text.matchAll(/(20\d\d)\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})(?!\d)/g)].map((m) => `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`);
    if (!r.text.includes(c.product)) throw new Skip("설정 창의 상품이 다름");
    if (!dates.length || dates.some((d) => d !== c.date)) throw new Skip("설정 창의 날짜가 다름");
    if (r.now !== "예약가능" && r.now !== "예약불가") throw new Skip(`모르는 예약상태: ${r.now}`);
    const booked = r.text.match(/예약현황\s*(\d+)\s*\/\s*\d+/);
    if (!booked) throw new Skip("예약현황 숫자를 못 읽음");
    return { now: r.now, booked: +booked[1] };
  };
  const block = async (c) => {
    const picked = await tab.run(`const x = panel(); const s = x && statusBox(x.p); if (!s) return "";
      s.el.click(); await wait(700);
      const all = [...document.querySelectorAll("li,[role=option],button,a,label,span")].filter((e) => vis(e) && !s.el.contains(e) && txt(e) === "예약불가" && !e.closest('a[href*="schedule"]') && !e.querySelector('a[href*="schedule"]'));
      const inG = all.filter((e) => s.g.contains(e));
      const o = inG.length ? inG : all.filter((e) => panel()?.p.contains(e) || e.closest("[role=listbox]"));
      if (!o.length) return "";
      (o.find((e) => e.matches("button,a,[role=option]")) || o[o.length - 1]).click();
      await wait(700);
      const y = panel(); const z = y && statusBox(y.p); return z ? z.now : "";`);
    await guard();
    if (picked !== "예약불가") throw new Skip("'예약불가'를 고르지 못함 (저장 안 함)");
    if (!(await tab.run(`const x = panel(); if (!x || x.save.disabled) return false; x.save.click(); return true;`))) throw new Skip("[설정변경]을 누를 수 없음");
    await wait(2500);
    await tab.record(`네이버-${c.date}-${c.product}-저장뒤`);
    await guard();
    const after = await read(c).catch((e) => { throw e instanceof Skip ? new Stop(`${label(c)}: 저장을 눌렀는데 막혔는지 확인하지 못했습니다 (${e.message}).`) : e; });
    if (after.now !== "예약불가") throw new Stop(`${label(c)}: 저장했는데 '예약불가'로 바뀌지 않았습니다.`);
  };
  return {
    name: "네이버 스마트플레이스",
    tab,
    knows: (c) => !!ITEMS[c.product],
    open: async () => {
      await tab.go(`${HOME}/booking-calendar-view`);
      return tab.until(`return location.href.startsWith("${HOME}/") && document.body.innerText.includes("예약현황");`, 12);
    },
    /** 한 칸 처리 → { state, by } */
    handle: async (c) => {
      const key = `${c.date}|${c.product}`;
      const s = await read(c);
      if (s.now === "예약불가") return { state: ALREADY, by: done.has(key) ? "AI" : "사장님" };
      if (s.booked) return { state: CUSTOMER };
      await block(c);
      done.add(key);
      writeFileSync(DONE, JSON.stringify([...done]));
      return { state: NEW, by: "AI" };
    },
  };
}
