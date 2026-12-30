// 스페이스클라우드 호스트센터 캘린더: 상품·날짜·시간에 '외부예약'을 추가해 막는다 (예약자명 'AI막기').
import { ALREADY, CUSTOMER, label, Later, NEW, openTab, PAST, say, Skip, Stop } from "./whale.mjs";

const PRODUCTS = { 시간당: "138473", 하루종일: "138470", 밤타임: "138457", 낮타임: "138265" };
/** 그날 안에서 이만큼 차 있으면 못 파는 칸. 하루종일의 다음날 0~9시는 시간당 칸이 따로 막는다 */
const SPAN = { 낮타임: [10, 17], 밤타임: [18, 23], 하루종일: [10, 24] };
const BASE = process.env.BLOCK_SPACE ?? "https://partner.spacecloud.kr";
const calendar = (product) => `${BASE}/reservation-calendar?space=81323&product=${PRODUCTS[product]}`;
const NAME = "AI막기";

const HELPERS = `
  const next = () => [...document.querySelectorAll("a.btn_next")].find(vis);
  const month = (e) => { const m = (e?.innerText || "").match(/(20\\d\\d)\\.\\s*(\\d{1,2})/); return m ? +m[1] * 12 + +m[2] - 1 : 0; };
  const button = (t) => [...document.querySelectorAll("a,button")].find((e) => vis(e) && txt(e) === t);
  const mini = () => { let b = [...document.querySelectorAll("a.btn_month_next")].find(vis); while (b && !b.querySelector("td")) b = b.parentElement; return b; };
  const set = (e, v) => {
    const P = { SELECT: HTMLSelectElement, INPUT: HTMLInputElement, TEXTAREA: HTMLTextAreaElement }[e.tagName].prototype;
    Object.getOwnPropertyDescriptor(P, "value").set.call(e, v);
    e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true }));
  };`;

/** need 에서 list 가 덮지 못한 시간 */
const uncovered = (need, list) => {
  const out = [];
  for (const [s, e] of need) for (let h = s; h < e; h++) {
    if (list.some((x) => x.s <= h && h + 1 <= x.e)) continue;
    if (out.at(-1)?.[1] === h) out.at(-1)[1] = h + 1;
    else out.push([h, h + 1]);
  }
  return out;
};

export async function openSpace() {
  const tab = await openTab(HELPERS);
  const show = async (product) => {
    await tab.go(calendar(product));
    return tab.until(`if (location.pathname.startsWith("/auth/")) return "login"; return location.pathname === "/reservation-calendar" && !!next() && "ok";`, 12);
  };
  // 스페이스클라우드는 로그인이 자주 풀린다 → 사장님 요청(2026-12-30)으로 [카카오로 호스트 로그인] 버튼 하나만 대신 누른다.
  // 카카오가 비밀번호·동의·확인을 물으면 아무것도 누르지 않고 사장님께 넘긴다.
  let kakao = 0;
  const openCalendar = async (product) => {
    const r = await show(product);
    if (r !== "login" || kakao >= 2) return r === "ok";
    kakao++;
    say("   스페이스클라우드 로그인이 풀려 있어 [카카오로 호스트 로그인]을 누릅니다.");
    const clicked = await tab.until(`const b = [...document.querySelectorAll("a,button,[role=button]")].find((e) => vis(e) && txt(e) === "카카오로 호스트 로그인"); if (!b) return false; b.click(); return true;`, 5);
    if (!clicked) return false;
    if (!(await tab.until(`return location.origin === "${BASE}" && !location.pathname.startsWith("/auth/");`, 20))) return false;
    return (await show(product)) === "ok";
  };
  const monthOf = (c) => +c.date.slice(0, 4) * 12 + +c.date.slice(5, 7) - 1;

  /** 그날 칸에 적힌 줄들. 달력을 새로 열어 읽는다 */
  const read = async (c) => {
    if (!(await openCalendar(c.product))) throw new Later("스페이스클라우드 캘린더를 열지 못했습니다. 로그인이 풀렸을 수 있습니다.");
    if (!(await tab.quiet())) throw new Skip("달력 자료를 다 받지 못함");
    for (let i = 0; i < 24; i++) {
      const at = await tab.run(`return month(next()?.parentElement);`);
      if (at === monthOf(c)) break;
      if (!at || at > monthOf(c) || i === 23) throw new Skip("달력에서 그 달을 찾지 못함");
      await tab.run(`next().click();`);
      if (!(await tab.quiet())) throw new Skip("달력 자료를 다 받지 못함");
    }
    tab.check();
    // 앞뒤 달 날짜도 함께 보이므로 첫 '01'부터 센다
    const r = await tab.run(`const tds = [...document.querySelectorAll("td")].filter((e) => vis(e) && e.querySelector("span.date"));
      const day = (e) => +txt(e.querySelector("span.date"));
      const td = tds[tds.findIndex((e) => day(e) === 1) + ${+c.date.slice(8)} - 1];
      const s = [...document.querySelectorAll("select")].find((x) => [...x.options].some((o) => o.value === "${PRODUCTS.낮타임}"));
      return { product: s?.value, day: td && day(td), text: td && txt(td) };`);
    if (r.product !== PRODUCTS[c.product]) throw new Skip("달력의 상품이 다름");
    if (r.day !== +c.date.slice(8)) throw new Skip("달력에서 날짜 칸을 찾지 못함");
    return [...r.text.matchAll(/(\D)\s?(\d{1,2})~(\d{1,2}),\s?(AI막기)?/g)]
      .map((m) => ({ mark: m[1], s: +m[2], e: +m[3], ai: !!m[4] })).filter((x) => x.mark !== "취");
  };

  const add = async (c, [s, e]) => {
    const today = new Date().toLocaleDateString("sv-SE");
    const step = async (what, body) => { const r = await tab.run(body); tab.check(); if (!r) throw new Skip(`${what} (저장 안 함)`); return r; };
    await step("[예약추가]를 못 찾음", `const b = [...document.querySelectorAll("a.add_reserve")].find(vis); if (!b) return false; b.click(); await wait(1000);
      const o = [...document.querySelectorAll("a._miniCalOpen")].find(vis); if (!o) return false; o.click(); await wait(700); return !!mini();`);
    await step("작은 달력에서 날짜를 못 고름", `for (let i = 0; i < 24 && month(mini()) < ${monthOf(c)}; i++) { [...document.querySelectorAll("a.btn_month_next")].find(vis).click(); await wait(400); }
      if (month(mini()) !== ${monthOf(c)}) return false;
      const d = [...mini().querySelectorAll("td a")].find((a) => !a.classList.contains("disable") && +a.textContent.trim() === ${+c.date.slice(8)}); if (!d) return false; d.click(); await wait(500); return true;`);
    const memo = `AI 달력맞추기 ${today} 장부#${c.ids.join(",")}`;
    const f = await step("입력 칸을 못 채움", `const q = (i) => document.getElementById(i);
      const pick = (i, h) => { const o = [...q(i).options].find((x) => parseInt(x.text) === h); if (o) set(q(i), o.value); return !!o; };
      if (!pick("shour", ${s})) return null; await wait(200); if (!pick("ehour", ${e})) return null; await wait(200);
      set(q("reserve_name"), "${NAME}"); await wait(100); set(q("reserve_memo"), ${JSON.stringify(memo)}); await wait(300);
      return { day: q("start_day").value.match(/\\d+/g).slice(0, 3).map(Number).join("-"), s: parseInt(q("shour").selectedOptions[0].text), e: parseInt(q("ehour").selectedOptions[0].text), name: q("reserve_name").value };`);
    const [y, m, d] = c.date.split("-").map(Number);
    if (f.day !== `${y}-${m}-${d}` || f.s !== s || f.e !== e || f.name !== NAME) throw new Skip("입력한 값이 화면과 다름 (저장 안 함)");
    await step("[확인]을 못 찾음", `const b = button("확인"); if (!b) return false; b.click(); return true;`);
    await tab.quiet();
    tab.check();
  };

  return {
    name: "스페이스클라우드",
    tab,
    knows: (c) => !!PRODUCTS[c.product],
    open: () => { kakao = 0; return openCalendar("낮타임"); },
    /** 한 칸 처리 → { state, by } */
    handle: async (c) => {
      let need = SPAN[c.product] ? [SPAN[c.product]] : [...c.hours.matchAll(/([\d:]+)~([\d:]+)/g)].map((m) => [m[1], m[2]]);
      if (need.flat().some((h) => String(h).includes(":"))) throw new Skip("30분 단위 예약이라 손으로 막아야 함");
      need = need.map(([s, e]) => [+s, +e]);
      const now = new Date();
      if (c.date === now.toLocaleDateString("sv-SE")) {
        // 오늘은 이미 시작한 상품·지난 시간을 막을 수 없고, 막을 필요도 없다
        const h = now.getHours() + 1;
        need = SPAN[c.product] ? need.filter(([s]) => s >= h) : need.map(([s, e]) => [Math.max(s, h), e]).filter(([s, e]) => s < e);
        if (!need.length) return { state: PAST };
      }
      const list = await read(c);
      if (!need.length) { // 시간당 '예약으로 참' 칸은 admin에 시간이 안 적혀 있다
        if (list.length) return { state: CUSTOMER };
        throw new Skip("시간당 예약이 있어야 하는데 달력이 비어 있음 — 직접 확인 필요");
      }
      const missing = uncovered(need, list);
      if (!missing.length) {
        const mine = list.filter((x) => x.mark === "추" && need.some(([s, e]) => x.s < e && s < x.e));
        return mine.length ? { state: ALREADY, by: mine.every((x) => x.ai) ? "AI" : "사장님" } : { state: CUSTOMER };
      }
      const whole = !list.length && (c.product === "낮타임" || c.product === "밤타임");
      let saved = false;
      try {
        for (const range of whole ? [[0, 24]] : missing) { await add(c, range); saved = true; }
      } catch (e) {
        throw saved && e instanceof Skip ? new Stop(`${label(c)}: 일부 시간만 막혔습니다 (${e.message}).`) : e;
      }
      const after = await read(c).catch((e) => { throw e instanceof Skip ? new Stop(`${label(c)}: 저장을 눌렀는데 막혔는지 확인하지 못했습니다 (${e.message}).`) : e; });
      await tab.record(`스클-${c.date}-${c.product}-저장뒤`);
      if (uncovered(need, after).length) throw new Stop(`${label(c)}: 저장했는데 달력에 막힌 것이 보이지 않습니다.`);
      return { state: NEW, by: "AI" };
    },
  };
}
