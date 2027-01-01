// 네이버 스마트플레이스: 날짜 × 상품 한 칸을 '예약불가'로 바꾼다.
import { Fail } from "./reasons.js";
import { ALREADY, CUSTOMER, NEW, PAST, reread, withTab } from "./tabs.js";

const ITEMS = { 낮타임: "7966502", 밤타임: "7966534", 하루종일: "7968289" };
const START = { 낮타임: 10, 밤타임: 18, 하루종일: 10 };
export const url = (c) => `https://partner.booking.naver.com/bizes/1718266/booking-calendar-view/schedule?bizItemId=${ITEMS[c.product]}&date=${c.date}&status=AVAILABLE`;

/** 설정 창의 날짜·상품이 맞는지 확인하고 { now, booked } */
async function check(run, c) {
  const r = await run(async () => {
    if (!(await bk.until(() => bk.panel()?.now, 15))) return null;
    await bk.wait(1000); // 늦게 채워지는 값까지
    const x = bk.panel();
    return x && { now: x.now, text: bk.txt(x.p) + " " + [...x.p.querySelectorAll("input")].map((e) => e.value).join(" ") };
  });
  if (!r) throw new Fail("slow", "설정 창이 뜨지 않음");
  const days = [...r.text.matchAll(/(20\d\d)\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})(?!\d)/g)].map((m) => `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`);
  const booked = r.text.match(/예약현황\s*(\d+)\s*\/\s*\d+/);
  if (!r.text.includes(c.product) || !days.length || days.some((d) => d !== c.date)) throw new Fail("changed", "설정 창의 날짜나 상품이 다름");
  if (!["예약가능", "예약불가"].includes(r.now) || !booked) throw new Fail("changed", "예약 상태를 읽지 못함");
  return { now: r.now, booked: +booked[1] };
}
const read = (c) => withTab(url(c), (run) => check(run, c));

/** 네이버엔 메모 칸이 없다 → 내가 막은 칸을 여기 적어 두면, admin 기록 전에 끊겨도 '자동으로 막음'으로 기록된다 */
const mine = async () => (await chrome.storage.local.get("naverDone")).naverDone ?? [];

export const knows = (c) => !!ITEMS[c.product];
/** 한 칸 처리 → { state, by } */
export async function handle(c) {
  // 오늘 이미 시작한 상품은 막을 수 없고, 막을 필요도 없다
  if (c.date === new Date().toLocaleDateString("sv-SE") && new Date().getHours() >= START[c.product]) return { state: PAST };
  const to = "예약불가", key = `${c.date}|${c.product}`;
  const r = await withTab(url(c), async (run, press) => {
    const now = await check(run, c);
    if (now.now === to) return { state: ALREADY, by: (await mine()).includes(key) ? "AI" : "사장님" };
    if (now.booked) return { state: CUSTOMER };
    const picked = await run(async (want) => {
      const x = bk.panel();
      x.el.click();
      const o = await bk.until(() => {
        const list = bk.all("li,[role=option],button,a,label,span").filter((e) => bk.vis(e) && !x.el.contains(e) && bk.txt(e) === want && !e.closest('a[href*="schedule"]') && !e.querySelector('a[href*="schedule"]'));
        const mine = list.filter((e) => x.g.contains(e));
        const ok = mine.length ? mine : list.filter((e) => x.p.contains(e) || e.closest("[role=listbox]"));
        return ok.find((e) => e.matches("button,a,[role=option]")) ?? ok.at(-1);
      });
      if (!o) return false;
      o.click();
      return !!(await bk.until(() => bk.panel()?.now === want));
    }, to);
    if (!picked) throw new Fail("changed", `'${to}'를 고르지 못함`);
    await chrome.storage.local.set({ naverDone: [...new Set([...(await mine()), key])].filter((k) => k.slice(0, 10) >= new Date().toLocaleDateString("sv-SE")) });
    await press(() => { const x = bk.panel(); if (!x || x.save.disabled) return false; x.save.click(); return true; }, "[설정변경]을 누를 수 없음");
    return { state: NEW, by: "AI" };
  });
  if (r.state === NEW && (await reread(read, c)).now !== to) throw new Fail("notsaved");
  return r;
}
