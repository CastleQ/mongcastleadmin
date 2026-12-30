// 뒤에 탭을 하나 열어 일하고, 끝나면 닫는다. 상시로 켜 두는 탭은 없다.
import { Fail, known } from "./reasons.js";

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const WARN = "자동입력 ?방지|자동 입력 방지|캡차|본인 ?확인이 필요|보호조치|비정상적인 (접근|활동)|이용이 제한되었|서비스 이용이 제한";

/** 사장님이 탭을 끄는 동안 웨일은 탭 열기·닫기를 거절한다 → 놓을 때까지 최대 1분 기다렸다 한다 */
async function calm(work) {
  for (let i = 0; ; i++) {
    try { return await work(); } catch (e) {
      if (known(e.message) !== "drag") throw e;
      if (i >= 120) throw new Fail("drag");
      await wait(500);
    }
  }
}
/** 탭 하나를 뒤에 연다 */
export async function open(url) {
  const { id } = await calm(() => chrome.tabs.create({ url, active: false }));
  await chrome.storage.session.set({ workTab: id }); // 도중에 끊기면 다음 시작 때 닫는다
  return id;
}
export const close = (id) => calm(() => chrome.tabs.remove(id)).catch(() => {});
export async function loaded(id) {
  for (let i = 0; i < 40 && (await chrome.tabs.get(id)).status !== "complete"; i++) await wait(500);
  await wait(1500); // 로그인 화면으로 넘어가는 시간
}

export async function withTab(url, work) {
  const id = await open(url);
  const origin = new URL(url).origin;
  let saving = false;
  const inPage = async (func, args, world) => (await chrome.scripting.executeScript({ target: { tabId: id }, func, args, world }))[0]?.result;
  /** 로그인 화면·경고·예상 못 한 확인 창이면 멈춘다 */
  const guard = async () => {
    const t = await chrome.tabs.get(id);
    // 허락받은 주소를 벗어나면 url이 안 보인다 = 로그인 화면 등으로 넘어간 것
    if (!t.url || new URL(t.url).origin !== origin || new URL(t.url).pathname.startsWith("/auth/")) throw new Fail("login");
    const r = await inPage((w) => ({ warn: document.body.innerText.slice(0, 20000).match(new RegExp(w))?.[0], dialog: document.documentElement.dataset.bkDialog }), [WARN]);
    if (r.warn) throw new Fail("warn", r.warn);
    if (r.dialog) throw new Fail("dialog", r.dialog);
  };
  const run = async (func, ...args) => { await guard(); const r = await inPage(func, args); await guard(); return r; };
  /** 저장 버튼을 누르는 일. 여기부터의 오류는 '바뀌었을 수 있음'이다 */
  const press = async (func, what) => { await guard(); saving = true; if (!(await inPage(func, []))) { saving = false; throw new Fail("changed", what); } await wait(4000); await guard(); };
  try {
    await loaded(id);
    await guard();
    // 브라우저 확인 창은 뒤에 있는 탭을 멈추게 한다 → 뜨면 [취소]로 답하고 내용을 남긴다
    await inPage(() => { const no = (m) => { document.documentElement.dataset.bkDialog = String(m || "(내용 없음)"); return false; }; window.confirm = no; window.alert = no; }, [], "MAIN");
    await chrome.scripting.executeScript({ target: { tabId: id }, files: ["page.js"] });
    return await work(run, press);
  } catch (e) {
    if (saving && !["warn", "dialog"].includes(e.code)) throw new Fail("unsure", e.message);
    if (e instanceof Fail) throw e;
    throw new Fail(known(e.message) ?? "unknown", e.message);
  } finally {
    await close(id);
  }
}
/** 저장한 뒤 새로 열어 읽기. 못 읽으면 막혔는지 모르는 것이다 */
export const reread = (read, c) => read(c).catch((e) => { throw e.code === "warn" ? e : new Fail("unsure", e.message); });
export const NEW = "새로 막음", ALREADY = "이미 막혀 있어 기록만 함", CUSTOMER = "손님 예약이 있음", PAST = "이미 지난 시간";
