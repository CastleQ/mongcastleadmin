// 스페이스클라우드 호스트센터 달력: 하루의 예약 줄을 읽고, 모자란 시간에 '예약막기'를 추가한다.
import { Fail } from "./reasons.js";
import { ALREADY, close, CUSTOMER, loaded, NEW, open, PAST, reread, wait, withTab } from "./tabs.js";

const PRODUCTS = { 시간당: "138473", 하루종일: "138470", 밤타임: "138457", 낮타임: "138265" };
/** 그날 안에서 이만큼 차 있으면 못 파는 칸. 하루종일의 다음날 0~9시는 시간당 칸이 따로 막는다 */
const SPAN = { 낮타임: [10, 17], 밤타임: [18, 23], 하루종일: [10, 24] };
const NAME = "예약막기"; // 2027-01-02 전에 넣은 줄은 이름이 'AI막기'다 → 읽을 땐 둘 다 내 것으로 본다
export const url = (c) => `https://partner.spacecloud.kr/reservation-calendar?space=81323&product=${PRODUCTS[c.product]}`;
const monthOf = (c) => +c.date.slice(0, 4) * 12 + +c.date.slice(5, 7) - 1;
const dayOf = (c) => +c.date.slice(8);

/** 그 달까지 넘긴 뒤 그날 칸의 줄들을 돌려준다 */
async function goto(run, c) {
  const r = await run(async (goal, day, product) => {
    // 덜 받은 빈 달력을 '비었다'로 읽지 않게: 자료를 새로 받은 흔적이 있고 화면이 3초 그대로일 때까지 (흔적이 없으면 6초)
    const settle = async (before) => {
      let prev = "", since = Date.now();
      return bk.until(() => {
        const now = bk.all("td").map(bk.txt).join("|");
        if (now !== prev) { prev = now; since = Date.now(); }
        return prev && Date.now() - since > (bk.loads() > before ? 3000 : 6000);
      }, 20);
    };
    if (!(await bk.until(bk.next, 15)) || !(await settle(0))) return { code: "slow", why: "달력을 다 받지 못함" };
    for (let i = 0; bk.month(bk.next()?.parentElement) !== goal; i++) {
      const at = bk.month(bk.next()?.parentElement);
      if (!at || at > goal || i > 23) return { code: "changed", why: "달력에서 그 달을 찾지 못함" };
      const n = bk.loads();
      bk.next().click();
      if (!(await bk.until(() => bk.month(bk.next()?.parentElement) === at + 1, 10)) || !(await settle(n))) return { code: "slow", why: "달력을 다 받지 못함" };
    }
    const s = bk.all("select").find((x) => [...x.options].some((o) => o.value === product));
    const td = bk.cell(day);
    if (s?.value !== product || !td) return { code: "changed", why: "달력의 상품이나 날짜가 다름" };
    return { text: bk.txt(td) };
  }, monthOf(c), dayOf(c), PRODUCTS[c.product]);
  if (r.why) throw new Fail(r.code, r.why);
  return [...r.text.matchAll(/(\D)\s?(\d{1,2})~(\d{1,2}),\s?(예약막기|AI막기)?/g)].map((m) => ({ mark: m[1], s: +m[2], e: +m[3], ai: !!m[4] })).filter((x) => x.mark !== "취");
}
const read = (c) => withTab(url(c), (run) => goto(run, c));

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

/** 로그인이 자주 풀린다 → 사장님 요청(2026-12-30)으로 [카카오로 호스트 로그인] 버튼 하나만 대신 누른다.
 *  카카오가 비밀번호·동의·확인을 물으면 아무것도 누르지 않고 사장님께 넘긴다. 돌아오면 true */
export async function kakao() {
  const id = await open("https://partner.spacecloud.kr/auth/login");
  const at = async () => { const u = (await chrome.tabs.get(id)).url; return u ? new URL(u) : null; }; // 카카오 화면의 주소는 안 보인다(null)
  const back = async () => { const u = await at(); return u?.origin === "https://partner.spacecloud.kr" && !u.pathname.startsWith("/auth/"); };
  try {
    await loaded(id);
    if (await back()) return true;
    await chrome.scripting.executeScript({ target: { tabId: id }, files: ["page.js"] });
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: id }, func: async () => {
      const b = await bk.until(() => bk.all("a,button,[role=button]").find((e) => bk.vis(e) && bk.txt(e) === "카카오로 호스트 로그인"));
      b?.click();
      return !!b;
    } });
    for (let i = 0; result && i < 25; i++) { await wait(1000); if (await back()) { await wait(1500); return back(); } }
    return false;
  } catch { return false; } finally { await close(id); }
}

export const knows = (c) => !!PRODUCTS[c.product];
/** 한 칸 처리 → { state, by }. 로그인이 풀려 있으면 카카오 버튼을 한 번 누르고 다시 한다 */
export async function handle(c) {
  try { return await fill(c); } catch (e) {
    if (e.code !== "login" || !(await kakao())) throw e;
    return fill(c);
  }
}
async function fill(c) {
  let need = SPAN[c.product] ? [SPAN[c.product]] : [...c.hours.matchAll(/([\d:]+)~([\d:]+)/g)].map((m) => [m[1], m[2]]);
  if (need.flat().some((h) => String(h).includes(":"))) throw new Fail("half");
  need = need.map(([s, e]) => [+s, +e]);
  const now = new Date();
  if (need.length && c.date === now.toLocaleDateString("sv-SE")) {
    // 오늘은 이미 시작한 상품·지난 시간을 막을 수 없고, 막을 필요도 없다
    const h = now.getHours() + 1;
    need = SPAN[c.product] ? need.filter(([s]) => s >= h) : need.map(([s, e]) => [Math.max(s, h), e]).filter(([s, e]) => s < e);
    if (!need.length) return { state: PAST };
  }
  const list = await read(c);
  if (!need.length) { // 시간당 '예약으로 참' 칸은 시간이 안 적혀 온다
    if (list.length) return { state: CUSTOMER };
    throw new Fail("empty");
  }
  const missing = uncovered(need, list);
  if (!missing.length) {
    const own = list.filter((x) => x.mark === "추" && need.some(([s, e]) => x.s < e && s < x.e));
    return own.length ? { state: ALREADY, by: own.every((x) => x.ai) ? "AI" : "사장님" } : { state: CUSTOMER };
  }
  const memo = `${now.toLocaleDateString("sv-SE")} 장부#${c.ids.join(",")}`;
  const whole = !list.length && (c.product === "낮타임" || c.product === "밤타임");
  let saved = false;
  try {
    for (const [s, e] of whole ? [[0, 24]] : missing) { await add(c, s, e, memo); saved = true; }
  } catch (e) {
    throw saved && !["warn", "dialog", "notsaved"].includes(e.code) ? new Fail("unsure", `일부 시간만 막힘 - ${e.message}`) : e; // 다시 하면 모자란 시간만 채운다
  }
  return { state: NEW, by: "AI" };
}

/** s~e시에 '예약막기' 추가. 새로 열어 확인한다 */
async function add(c, s, e, memo) {
  await withTab(url(c), async (run, press) => {
    if ((await goto(run, c)).some((x) => x.s < e && s < x.e)) throw new Fail("customer");
    const f = await run(async (goal, day, s, e, name, memo) => {
      const open = async (sel) => { const b = await bk.until(() => bk.all(sel).find(bk.vis)); b?.click(); return !!b; };
      if (!(await open("a.add_reserve")) || !(await open("a._miniCalOpen")) || !(await bk.until(bk.mini))) return { why: "예약추가 창을 열지 못했습니다" };
      for (let i = 0; i < 24 && bk.month(bk.mini()) < goal; i++) { const at = bk.month(bk.mini()); bk.all("a.btn_month_next").find(bk.vis).click(); await bk.until(() => bk.month(bk.mini()) > at); }
      const d = bk.month(bk.mini()) === goal && [...bk.mini().querySelectorAll("td a")].find((a) => !a.classList.contains("disable") && +a.textContent.trim() === day);
      if (!d) return { why: "작은 달력에서 날짜를 고르지 못했습니다" };
      d.click(); await bk.wait(800);
      const q = (i) => document.getElementById(i);
      for (const [i, h] of [["shour", s], ["ehour", e]]) { const o = [...q(i).options].find((x) => parseInt(x.text) === h); if (!o) return { why: "시간을 고르지 못했습니다" }; bk.set(q(i), o.value); await bk.wait(400); }
      bk.set(q("reserve_name"), name); bk.set(q("reserve_memo"), memo); await bk.wait(400);
      return { got: [q("start_day").value.match(/\d+/g).slice(0, 3).map(Number).join("-"), parseInt(q("shour").selectedOptions[0].text), parseInt(q("ehour").selectedOptions[0].text), q("reserve_name").value].join(" ") };
    }, monthOf(c), dayOf(c), s, e, NAME, memo);
    if (f.why) throw new Fail("changed", f.why);
    if (f.got !== `${c.date.split("-").map(Number).join("-")} ${s} ${e} ${NAME}`) throw new Fail("changed", "입력한 값이 화면과 다름");
    await press(() => { const b = bk.all("a,button").find((x) => bk.vis(x) && bk.txt(x) === "확인"); b?.click(); return !!b; }, "[확인]을 찾지 못함");
  });
  if (!(await reread(read, c)).some((x) => x.ai && x.s === s && x.e === e)) throw new Fail("notsaved");
}

