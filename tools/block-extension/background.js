// 달력 맞추기: 1분마다 admin에 신호를 보내고, 고른 간격마다 또는 [예약 막기]를 누르면 막을 칸을 막고 admin에 기록한다.
// 막을 칸은 계산하지 않는다 — admin이 알려 주는 칸만 처리한다 (규칙은 docs/운영규칙.md 4-1).
// '예약으로 참' 칸도 하루 한 번 실제로 차 있는지 보고, 비어 있으면 막는다 — 플랫폼에서 환불하고 장부로만 진행하는 예약이 있다.
// 막지 못하면 이유와 추천을 알리고 사장님이 고른다. 답이 없으면 추천대로 한다 (reasons.js).
import * as naver from "./naver.js";
import { readPlatform } from "./read.js";
import * as space from "./space.js";
import { Fail, reason } from "./reasons.js";
import { getEvery, nextAt } from "./schedule.js";
import { writeSpace } from "./write.js";
import { ALREADY, close, CUSTOMER, NEW, PAST } from "./tabs.js";

const ADMIN = "https://mongcastleadmin.vercel.app";
const SITES = { 네이버: naver, 스페이스클라우드: space };
const HOME = { 네이버: "https://partner.booking.naver.com/bizes/1718266/booking-calendar-view", 스페이스클라우드: "https://partner.spacecloud.kr/reservation-calendar" };
const today = () => new Date().toLocaleDateString("sv-SE");
const label = (c) => `${+c.date.slice(5, 7)}/${+c.date.slice(8)}(${"일월화수목금토"[new Date(`${c.date}T00:00:00Z`).getUTCDay()]}) ${c.product}${c.hours && ` ${c.hours}`}`;
const keyOf = (c) => [c.date, c.platform, c.product, c.hours].join("|");

/** last 마지막 확인 · handled 처리한 버튼 요청 · login admin 로그인 필요 · note 화면에 보일 말 · rows 화면에 보일 결과 { key, date, name, platform, ok, state }
 *  checked 오늘 확인한 '예약으로 참'·손님 예약 칸 · fails 막지 못한 것 { 열쇠: { platform, cell, code, detail, n, choice, again } } (cell 없음 = 플랫폼 전체) */
const load = async () => ({ last: 0, handled: null, login: false, note: "", rows: [], checked: { day: "", keys: [] }, fails: {}, ...(await chrome.storage.local.get("mem")).mem });
let queue = Promise.resolve();
/** 읽고 고쳐 쓰기. 막는 중에 사장님이 버튼을 눌러도 서로 덮어쓰지 않게 차례로 한다 */
const update = (f) => (queue = queue.catch(() => {}).then(async () => {
  const mem = await load();
  f(mem);
  await chrome.storage.local.set({ mem });
  const open = Object.values(mem.fails).filter((x) => !x.choice || x.again).length;
  await chrome.action.setBadgeBackgroundColor({ color: "#d32f2f" });
  await chrome.action.setBadgeText({ text: open || mem.login ? "!" : "" });
  return mem;
}));
/** 고르신 것, 아직이면 추천: next 다음 루틴에 · manual 직접 · skip 무시(하루 한 번만 조용히 다시 봐서, 손님 예약이 빠졌으면 막는다) */
const plan = (f) => f.choice ?? reason(f.code, f.n).pick;

const notify = (id, title, message) => chrome.notifications.create(id, { type: "basic", iconUrl: "icon.png", title, message, requireInteraction: true });
const showFails = () => chrome.windows.create({ url: "fail.html", type: "popup", width: 700, height: 600 });
chrome.notifications.onClicked.addListener((id) => { chrome.notifications.clear(id); if (id === "fail") showFails(); else chrome.tabs.create({ url: id }); });

class AdminLogin extends Error {}
async function api(method, body, path = "block-run") {
  const r = await fetch(`${ADMIN}/api/${path}`, { method, credentials: "include", cache: "no-store", ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  if (r.redirected || r.status === 401) throw new AdminLogin("몽캐슬 admin 로그인이 필요해요.");
  if (!r.ok) throw new Error(`admin 응답 ${r.status}`);
  return r.json();
}
const mark = (c, by) => api("PUT", { date: c.date, platform: c.platform, product: c.product, hours: c.hours, blocked_by: by });
/** 1분 신호 → admin에서 [예약 막기](request)·[플랫폼과 비교하기](read)를 누른 시각과 플랫폼에 적용할 일감(write) */
async function beat(working) {
  const m = await load(), next = nextAt(m.last, await getEvery()), whole = Object.values(m.fails).filter((f) => !f.cell);
  const state = working ? "작업 중" : whole.some((f) => f.code !== "login") ? "멈춤" : whole.length ? "로그인 필요" : "대기";
  return (await api("POST", { state, note: working || m.note || "처음 확인을 기다리고 있어요.", next: next && new Date(next).toISOString(), handled: m.handled }));
}
const busy = (text) => chrome.storage.session.set({ busy: text });

/** 칸마다 읽기 → 막기 → 확인 → 기록. pressed = 사장님이 눌렀으니 지난번에 막지 못한 것도 모두 다시 */
async function match(pressed) {
  const { cells } = await api("GET");
  if (cells.some((c) => !/^\d{4}-\d\d-\d\d$/.test(c.date) || !SITES[c.platform]?.knows(c))) throw new Error("admin에서 모르는 칸을 받았어요");
  const keys = new Set(cells.map(keyOf));
  // 기록됐거나 장부에서 사라진 칸의 실패 기록은 치운다
  let m = await update((x) => {
    for (const [k, f] of Object.entries(x.fails)) if (f.cell ? !keys.has(k) : f.code === "login" && !cells.some((c) => c.platform === f.platform && !c.filled)) delete x.fails[k];
    if (x.checked.day !== today()) x.checked = { day: today(), keys: [] };
  });
  const skip = (k) => { const p = !pressed && m.fails[k] && plan(m.fails[k]); return p === "manual" || p === "skip" && m.checked.keys.includes(k); };
  const list = cells.filter((c) => !(c.filled && m.checked.keys.includes(keyOf(c))) && !skip(keyOf(c)) && !skip(c.platform)).sort((a, b) => a.platform.localeCompare(b.platform));
  const rows = [], fresh = [], missed = {}, stopped = new Set();
  const made = Object.fromEntries(Object.keys(SITES).map((p) => [p, 0]));
  const show = (platform, c, ok, state) => rows.push({ key: c ? keyOf(c) : platform, date: c?.date ?? "", name: c ? `${c.product} ${c.hours}`.trim() : "모든 칸", platform, ok, state });
  const failed = async (platform, cell, code, detail) => {
    const k = cell ? keyOf(cell) : platform;
    await update((x) => {
      const old = x.fails[k], n = old?.code === code ? old.n + 1 : 1;
      const same = n > 1 && reason(code, n).pick === reason(code, n - 1).pick; // 같은 이유로 또 실패 → 고르신 대로 두고 표시만 남긴다
      x.fails[k] = { platform, cell, label: cell ? label(cell) : "", code, detail, n, choice: same ? old.choice : null, again: !(same && old.choice === "skip") };
      if (code === "customer" && !x.checked.keys.includes(k)) x.checked.keys.push(k);
      if (!same) fresh.push({ platform, code, label: cell ? label(cell) : "모든 칸" });
    });
    show(platform, cell, false, code === "record" ? "기록 못 함" : "못 막음");
  };
  for (const [i, c] of list.entries()) {
    if (stopped.has(c.platform)) continue;
    await busy(`${i + 1}/${list.length} ${c.platform} ${label(c)} 확인 중`);
    try {
      const r = await SITES[c.platform].handle(c);
      if (!c.filled && r.state === CUSTOMER) throw new Fail("customer");
      if (r.state === NEW) made[c.platform]++;
      if (!c.filled && r.state !== PAST) await mark(c, r.by).catch((e) => { throw e instanceof AdminLogin ? e : new Fail("record", e.message); });
      missed[c.platform] = 0;
      await update((x) => { delete x.fails[keyOf(c)]; delete x.fails[c.platform]; if (c.filled) x.checked.keys.push(keyOf(c)); });
      if (r.state === NEW || !c.filled && r.state === ALREADY) show(c.platform, c, true, c.filled ? "비어 있어 막음" : r.state === NEW ? NEW : "이미 막혀 있음");
    } catch (e) {
      if (e instanceof AdminLogin) throw e;
      const code = e.code ?? "unknown", { whole } = reason(code);
      await failed(c.platform, whole && code !== "notsaved" ? null : c, code, e.detail ?? e.message);
      if (whole) stopped.add(c.platform);
      else if (!["customer", "half", "empty", "record"].includes(code) && (missed[c.platform] = (missed[c.platform] ?? 0) + 1) >= 3) { stopped.add(c.platform); await failed(c.platform, null, "many", ""); }
    }
  }
  if (fresh.length) {
    const where = [...new Set(fresh.map((f) => f.platform))].join("·");
    await notify("fail", `⚠️ ${where}에서 예약 막기가 실패했습니다`, `${fresh.slice(0, 3).map((f) => `${f.label}: ${reason(f.code).cause}`).join("\n")}${fresh.length > 3 ? `\n외 ${fresh.length - 3}건` : ""}\n눌러서 어떻게 할지 골라 주세요.`);
  }
  m = await load();
  const left = Object.values(m.fails).filter((f) => f.choice !== "skip").length;
  return { rows, note: `${Object.entries(made).map(([p, n]) => `${p}에서 ${n}건`).join(", ")}\n${left ? `${left}건은 막지 못했어요.` : "예약 막기가 성공적으로 끝났어요."}` };
}

/** 두 플랫폼의 수정 화면을 읽어 admin에 보낸다. 고치지는 않는다 */
async function look(at) {
  await update((x) => { x.read = at; }); // 먼저 적는다: 도중에 안 되면 1분마다 되풀이하지 않고, 사장님이 다시 누를 때 한다
  const say = async (text) => { await busy(text); await beat(text).catch(() => {}); };
  for (const platform of Object.keys(SITES)) await api("POST", { platform, ...(await readPlatform(platform, say)) }, "platform-read");
}

/** admin에서 고른 것을 스페이스클라우드에 적고, 저장한 뒤 새로 읽은 화면을 보낸다 */
async function apply({ at, items }) {
  await update((x) => { x.write = at; }); // 먼저 적는다: 같은 일감을 두 번 하지 않는다
  const say = async (text) => { await busy(text); await beat(text).catch(() => {}); };
  await api("POST", { at, ...(await writeSpace(items, say)) }, "platform-write");
}

let running = false;
async function tick(pressed) {
  if (running) { if (!pressed) await beat((await chrome.storage.session.get("busy")).busy ?? "칸을 확인하고 있어요.").catch(() => {}); return; }
  running = true;
  // 일하는 동안 웨일이 이 프로그램을 재우지 않게 한다 (30초 쉬면 잔다)
  const awake = setInterval(() => chrome.runtime.getPlatformInfo(), 20_000);
  const askLogin = async (e) => {
    const { login } = await load();
    await update((x) => { x.login = true; x.note = e.message; });
    if (!login) await notify(`${ADMIN}/login`, "몽캐슬 admin 로그인이 필요합니다", "이 알림을 누르면 로그인 화면이 열려요. 로그인하시면 저절로 이어서 합니다.");
  };
  try {
    const { workTab } = await chrome.storage.session.get("workTab"); // 지난번에 끊겨 남은 탭
    if (workTab) await close(workTab);
    await chrome.storage.session.remove(["workTab", "busy"]);
    let request, read, write;
    try {
      ({ request, read, write } = await beat());
      if ((await load()).login) await update((x) => { x.login = false; });
    } catch (e) {
      if (e instanceof AdminLogin) await askLogin(e);
      else if (pressed) await update((x) => { x.note = `admin에 연결하지 못했어요 (${e.message}).`; });
      return; // 인터넷이 끊겼거나 admin이 응답하지 않으면 1분 뒤 다시
    }
    const m = await load(), next = nextAt(m.last, await getEvery());
    const asked = request && (!m.handled || Date.parse(request) > Date.parse(m.handled));
    const time = () => { const d = new Date(); return `${d.getMonth() + 1}/${d.getDate()} ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`; };
    if (!pressed && !asked && (next === null || Date.now() < next)) {
      const todo = write && write.at !== m.write ? () => apply(write) : read && read !== m.read ? () => look(read) : null;
      if (!todo) return;
      try { await todo(); } catch (e) {
        if (e instanceof AdminLogin) return askLogin(e);
        await update((x) => { x.note = `${time()} 플랫폼 화면을 끝까지 읽거나 고치지 못했어요 (${e.message}).`; });
      }
      await beat().catch(() => {});
      return;
    }
    await busy("막을 칸을 확인하고 있어요.");
    await beat("막을 칸을 확인하고 있어요.").catch(() => {});
    try {
      const { rows, note } = await match(pressed || asked);
      await update((x) => { x.rows = rows; x.note = `${time()}에 ${note}`; });
    } catch (e) {
      if (e instanceof AdminLogin) return askLogin(e); // 로그인하면 바로 이어서 한다
      await update((x) => { x.note = `${time()} 끝까지 하지 못했어요 (${e.message}).`; });
    }
    await update((x) => { x.last = Date.now(); if (asked) x.handled = request; });
    await beat().catch(() => {});
  } finally {
    clearInterval(awake);
    await chrome.storage.session.remove(["workTab", "busy"]);
    running = false;
  }
}

const openSite = (f) => chrome.tabs.create({ url: f.cell ? SITES[f.platform].url(f.cell) : HOME[f.platform] });
/** 화면에서 온 말: run 예약 막기 · fails 실패 창 열기 · pick 고르기 · auto 고르지 않은 것 모두 추천대로 · done 직접 막았음 */
const on = {
  run: () => tick(true),
  fails: showFails,
  pick: async ({ key, choice }) => {
    const f = (await update((x) => { if (x.fails[key]) Object.assign(x.fails[key], { choice, again: false }); })).fails[key];
    if (f && choice === "manual") await openSite(f);
  },
  // 직접 하셔야 하는 것이 있으면 플랫폼마다 탭 하나씩만 연다. 답: 사장님이 할 일이 남았으면 "남음"
  auto: async () => {
    const mine = {};
    await update((x) => { for (const f of Object.values(x.fails)) if (!f.choice) { Object.assign(f, { choice: plan(f), again: false }); if (f.choice === "manual") mine[f.platform] ??= f; } });
    for (const f of Object.values(mine)) await openSite(f);
    return Object.keys(mine).length ? "남음" : "";
  },
  done: async ({ key }) => {
    const f = (await load()).fails[key];
    if (!f?.cell) return "";
    try { if (!f.cell.filled) await mark(f.cell, "사장님"); } catch (e) { return `admin에 기록하지 못했습니다. 잠시 뒤 다시 눌러 주세요. (${e.message})`; }
    await update((x) => { delete x.fails[key]; if (f.cell.filled) x.checked.keys.push(key); const row = x.rows.find((r) => r.key === key); if (row) Object.assign(row, { ok: true, state: "직접 막음" }); });
    return "";
  },
};
chrome.runtime.onMessage.addListener((m, _, reply) => {
  if (!on[m.type]) return;
  if (m.type === "run") { on.run(); return; } // 오래 걸리므로 답을 기다리게 하지 않는다
  on[m.type](m).then((r) => reply(r ?? ""), (e) => reply(e.message));
  return true;
});
chrome.alarms.onAlarm.addListener(() => { tick(false); });
chrome.alarms.get("tick").then((a) => a || chrome.alarms.create("tick", { periodInMinutes: 1, delayInMinutes: 0.5 }));
