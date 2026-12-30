// 공용: 기록·질문, 그리고 사장님이 직접 로그인한 전용 웨일에 붙어 화면을 읽고 누르는 도구.
// 비밀번호는 다루지 않는다. 로그인 정보·기록은 저장소(공개) 밖 폴더에만 둔다.
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const PORT = Number(process.env.BLOCK_PORT ?? 9333);
export const DATA = process.env.BLOCK_DATA ?? join(homedir(), "mongcastle-naver");
const BROWSER = process.env.BLOCK_BROWSER ?? "C:\\Program Files\\Naver\\Naver Whale\\Application\\whale.exe";
const EXTRA = (process.env.BLOCK_ARGS ?? "").split(" ").filter(Boolean);
export const LOGS = join(DATA, "logs", new Date().toLocaleString("sv-SE").replace(/[: ]/g, "-"));
mkdirSync(LOGS, { recursive: true });

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const say = (m) => {
  console.log(m);
  appendFileSync(join(LOGS, "log.txt"), `${new Date().toLocaleTimeString("ko-KR")} ${m}\n`);
};
const lines = [];
const waiters = [];
let closed = false;
const rl = createInterface({ input: process.stdin });
rl.on("line", (l) => (waiters.length ? waiters.shift()(l) : lines.push(l)));
rl.on("close", () => { closed = true; waiters.splice(0).forEach((w) => w("")); });
export const ask = async (q) => {
  say(q);
  const a = (lines.length ? lines.shift() : closed ? "" : await new Promise((r) => waiters.push(r))).trim();
  appendFileSync(join(LOGS, "log.txt"), `  답: ${a}\n`);
  return a;
};
/** 전부 멈춰야 하는 일 */
export class Stop extends Error {}
/** 이 칸만 건너뛰는 일 (아무것도 저장하지 않은 상태) */
export class Skip extends Error {}

/** 화면 안에서 쓰는 공용 함수 */
const IN_PAGE = `
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const txt = (e) => (e.innerText || e.textContent || "").replace(/\\s+/g, " ").trim();
`;

// ---- 전용 웨일에 붙기 (브라우저 원격 조종 규약을 직접 사용, 추가 설치 없음) ----
const api = async (path, method = "GET") => (await fetch(`http://127.0.0.1:${PORT}/json${path}`, { method })).json();
const alive = () => api("/version").then(() => true, () => false);
export async function startBrowser() {
  if (await alive()) return;
  if (!existsSync(BROWSER)) throw new Stop(`웨일을 찾지 못했습니다: ${BROWSER}`);
  spawn(BROWSER, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${join(DATA, "whale")}`, "--no-first-run", "--no-default-browser-check", ...EXTRA, "about:blank"], { detached: true, stdio: "ignore" }).unref();
  for (let i = 0; i < 40 && !(await alive()); i++) await wait(500);
  if (!(await alive())) throw new Stop("전용 웨일을 열지 못했습니다.");
}

let shots = 0;
/** 새 탭을 열고 조종 도구를 돌려준다. helpers = 그 사이트 화면에서 쓸 함수들 */
export async function openTab(helpers = "") {
  const t = await api("/new?about:blank", "PUT");
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Stop("전용 웨일 창에 연결하지 못했습니다.")); });
  let id = 0;
  const pending = new Map();
  const loading = new Set();
  let quietSince = Date.now();
  const tab = { dialog: "", armed: false };
  const send = (method, params = {}) => new Promise((ok, no) => {
    const n = ++id;
    const timer = setTimeout(() => { pending.delete(n); no(new Stop(`웨일이 응답하지 않습니다 (${method}). 창을 닫으셨다면 다시 실행해 주세요.`)); }, 20000);
    pending.set(n, (m) => { clearTimeout(timer); if (m.error) no(new Error(m.error.message)); else ok(m.result); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  ws.onclose = () => { tab.dialog ||= "웨일 창이 닫혔습니다"; };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); return; }
    const p = m.params;
    if (m.method === "Network.requestWillBeSent" && ["XHR", "Fetch", "Document"].includes(p.type) && /spacecloud\.kr|127\.0\.0\.1/.test(new URL(p.request.url).host)) loading.add(p.requestId);
    if (m.method === "Network.loadingFinished" || m.method === "Network.loadingFailed") { if (loading.delete(p.requestId)) quietSince = Date.now(); }
    // 일하는 중에 뜬 확인 창은 [취소]로 닫고 멈춘다. 로그인 중에 뜬 창은 사장님 몫이라 두고 본다
    if (m.method === "Page.javascriptDialogOpening" && tab.armed) {
      tab.dialog = p.message;
      send("Page.handleJavaScriptDialog", { accept: false }).catch(() => {});
    }
  };
  await send("Page.enable");
  await send("Network.enable");
  tab.front = () => send("Page.bringToFront");
  tab.run = async (body) => {
    const r = await send("Runtime.evaluate", { expression: `(async()=>{${IN_PAGE}${helpers}${body}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  // 옛 화면을 새 화면으로 착각하지 않게 표시를 남기고 이동한다
  tab.go = async (url) => { await tab.run("window.__old = 1;").catch(() => {}); loading.clear(); await send("Page.navigate", { url }); };
  tab.until = async (body, sec) => {
    for (let i = 0; i < sec * 2; i++) {
      await wait(500);
      const r = await tab.run(`if (window.__old) return null; ${body}`).catch((e) => { if (e instanceof Stop) throw e; return null; });
      if (r) return r;
    }
    return null;
  };
  /** 자료를 다 받을 때까지 기다린다. 덜 받은 빈 달력을 '비었다'로 읽지 않기 위해 (못 기다리면 false) */
  tab.quiet = async (sec = 15) => {
    await wait(1000);
    for (let i = 0; i < sec * 5; i++) {
      if (!loading.size && Date.now() - quietSince > 800) return true;
      await wait(200);
    }
    return false;
  };
  tab.check = () => { if (tab.dialog) throw new Stop(`예상 못 한 창이 떴습니다: ${tab.dialog}`); };
  tab.record = async (name, html = false) => {
    const f = join(LOGS, `${String(++shots).padStart(2, "0")}-${name}`);
    try {
      writeFileSync(`${f}.png`, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
      if (html) writeFileSync(`${f}.html`, await tab.run(`return location.href + "\\n" + document.body.outerHTML;`));
    } catch (e) { say(`(화면 기록 실패: ${e.message})`); }
  };
  return tab;
}

/** 두 플랫폼이 돌려주는 결과 */
export const NEW = "새로 막음", ALREADY = "이미 막혀 있음", CUSTOMER = "손님 예약 있음", PAST = "이미 지난 시간";
export const label = (c) => `${+c.date.slice(5, 7)}/${+c.date.slice(8)}(${"일월화수목금토"[new Date(`${c.date}T00:00:00Z`).getUTCDay()]}) ${c.platform} ${c.product}${c.hours && ` ${c.hours}`}`;
