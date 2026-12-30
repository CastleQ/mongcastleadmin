// 8단계: PC가 켜져 있는 동안 저절로 돈다. 2시간마다, 또는 admin [지금 맞추기]를 누르면 1분 안에 막을 칸을 막는다.
// 평소엔 admin만 본다. 막을 칸이 있을 때와 하루 한 번 점검 때만 네이버·스페이스클라우드에 들어간다.
// 전체 화면(게임·영상) 중에는 미루고, 끝나면 바로 한다. [지금 맞추기]는 미루지 않는다.
// 네이버 경고·저장 확인 실패로 멈추면, 사장님이 [지금 맞추기]를 누를 때까지 다시 시도하지 않는다.
import { execFile, spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openAdmin, readCells, run } from "./core.mjs";
import { openNaver } from "./naver.mjs";
import { openSpace } from "./spacecloud.mjs";
import { alive, DATA, Later, onlyOne, say, startBrowser, Stop, wait } from "./whale.mjs";

const EVERY = Number(process.env.BLOCK_EVERY ?? 2 * 60 * 60_000); // 자동 확인 간격
const BEAT = Number(process.env.BLOCK_BEAT ?? 60_000);
const FILE = join(DATA, "watch.json");
/** last = 마지막 확인, day = 하루 점검을 한 날, halted = 멈춘 이유, handled = 처리한 버튼 요청, note = 화면에 보일 말 */
const mem = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : { last: 0, day: "", halted: "", handled: null, note: "시작했어요." };
const remember = (x) => writeFileSync(FILE, JSON.stringify(Object.assign(mem, x)));

/** 윈도우 알림. 같은 말은 되풀이하지 않는다 */
let told = "";
const tell = (m) => {
  if (m === told) return;
  told = m;
  say(`알림: ${m}`);
  if (process.env.BLOCK_SILENT) return;
  const ps = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $n = New-Object System.Windows.Forms.NotifyIcon; $n.Icon = [System.Drawing.SystemIcons]::Warning; $n.Visible = $true; $n.ShowBalloonTip(10000, '몽캐슬 달력 맞추기', $env:BLOCK_MSG, 'Warning'); Start-Sleep 12; $n.Dispose()`;
  spawn("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", ps], { env: { ...process.env, BLOCK_MSG: m }, stdio: "ignore", windowsHide: true }).on("error", () => {});
};

/** 윈도우가 알려 주는 전체 화면 상태 (2 전체 화면, 3 전체 화면 게임, 4 발표 중). 못 읽으면 아닌 것으로 본다 */
const PS = `Add-Type -Namespace W -Name S -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int s);'; $s = 0; [void][W.S]::SHQueryUserNotificationState([ref]$s); $s`;
const fullscreen = () => process.env.BLOCK_FULL !== undefined ? Promise.resolve(existsSync(process.env.BLOCK_FULL)) // 점검용
  : new Promise((ok) => execFile("powershell.exe", ["-NoProfile", "-Command", PS], { windowsHide: true, timeout: 20000 }, (e, out) => ok(!e && ["2", "3", "4"].includes(out.trim()))));
const LONG = 2 * 60 * 60_000;
let since = 0; // 미루기 시작한 시각

let sites = null;
/** 탭을 새로 열 땐 웨일 창이 잠깐 튀어나온다 → 전체 화면이면 끝날 때까지 기다리고, 연 뒤엔 최소화한다 */
async function connect() {
  if (sites && Object.values(sites).every((s) => s.tab.isOpen())) return true;
  if (await fullscreen()) return false;
  if (sites && await alive()) await Promise.all(Object.values(sites).map((s) => s.tab.isOpen() && s.tab.close()));
  await startBrowser();
  sites = { naver: await openNaver(), space: await openSpace(), admin: await openAdmin() };
  await sites.admin.tab.minimize();
  return true;
}
const time = () => new Date().toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
const status = (state, note) => ({ state, note, next: mem.halted ? null : new Date(mem.last + EVERY).toISOString(), handled: mem.handled });

async function match() {
  const { naver, space, admin } = sites;
  for (const s of [naver, space, admin]) { s.tab.dialog = ""; s.tab.armed = false; }
  if (!(await admin.open())) throw new Later("몽캐슬 admin 로그인이 필요해요.");
  const { red, filled } = await readCells(sites);
  const today = new Date().toLocaleDateString("sv-SE");
  const cells = mem.day === today ? red : [...red, ...filled];
  if (!cells.length) return "막을 칸이 없어요";
  for (const s of [naver, space]) if (cells.some((c) => (s === naver) === (c.platform === "네이버")) && !(await s.open())) throw new Later(`${s.name} 로그인이 필요해요.`);
  for (const s of [naver, space, admin]) s.tab.armed = true;
  const results = new Map();
  const pulse = setInterval(() => admin.beat(status("작업 중", "칸을 막고 있어요.")).catch(() => {}), BEAT); // 오래 걸려도 '꺼짐'으로 보이지 않게
  try {
    await run(sites, cells, results);
  } finally {
    clearInterval(pulse);
    for (const [kind, list] of results) say(`[${kind}] ${list.join(", ")}`);
    for (const s of [naver, space]) { s.tab.armed = false; await s.tab.go("about:blank").catch(() => {}); }
  }
  remember({ day: today });
  const n = (k) => [...results].filter(([kind]) => kind.includes(k)).reduce((a, [, l]) => a + l.length, 0);
  const blocked = n("새로 막음") + n("비어 있어 막음"), bad = n("확인 못 해") + n("기록 실패"), twice = n("손님 예약이 이미 있어");
  if (bad || twice) tell(`직접 확인해 주세요: ${[...results].filter(([k]) => /확인 못 해|기록 실패|손님 예약이 이미/.test(k)).flatMap(([, l]) => l).join(", ").slice(0, 200)}`);
  return [blocked ? `${blocked}칸을 새로 막았어요` : "새로 막은 칸은 없어요", bad && `${bad}칸은 처리하지 못했어요`, twice && `${twice}칸은 손님 예약이 이미 있어 확인이 필요해요`].filter(Boolean).join(", ");
}

if (!(await onlyOne())) { say("이미 돌고 있습니다. 이 창은 닫으셔도 됩니다."); await wait(5000); process.exit(1); }
say("자동 맞추기를 시작합니다. 이 창은 최소화해 두세요. 닫으면 자동 맞추기가 꺼집니다.");
for (;;) {
  try {
    if (!(await connect())) { await wait(BEAT); continue; }
    const state = mem.halted ? "멈춤" : "대기";
    const b = await sites.admin.beat(status(state, mem.note));
    if (!b) tell("시험용 웨일에서 몽캐슬 admin에 로그인해 주세요.");
    else {
      const asked = b.request && (!mem.handled || Date.parse(b.request) > Date.parse(mem.handled));
      const due = !mem.halted && Date.now() - mem.last >= EVERY;
      if (!asked && due && await fullscreen()) {
        since ||= Date.now();
        remember({ note: "전체 화면을 쓰고 계셔서 미루고 있어요. 끝나면 바로 확인해요." });
        if (Date.now() - since >= LONG) tell("전체 화면이 2시간 넘게 켜져 있어 달력 맞추기를 미루고 있어요.");
      } else if (asked || due) {
        since = 0;
        say(asked ? "[지금 맞추기]를 받아 시작합니다." : "정해진 시각이라 확인합니다.");
        await sites.admin.beat(status("작업 중", "막을 칸을 확인하고 있어요."));
        let login = false;
        try {
          const note = await match();
          told = note.includes("필요") || note.includes("못했") ? told : "";
          remember({ halted: "", note: `${time()} 확인 — ${note}.` });
        } catch (e) {
          const why = e instanceof Stop ? e.message : `예상 못 한 오류 - ${e.message}`;
          login = e instanceof Later;
          remember({ halted: login ? "" : why, note: `${time()} ${why}` });
          tell(login ? why : `멈췄습니다: ${why} 확인한 뒤 [지금 맞추기]를 눌러 주세요.`);
        }
        remember({ last: Date.now(), handled: asked ? b.request : mem.handled });
        say(mem.note);
        await sites.admin.beat(status(mem.halted ? "멈춤" : login ? "로그인 필요" : "대기", mem.note));
      }
    }
  } catch (e) {
    say(`(다시 연결합니다: ${e.message})`); // 웨일 창이 닫혔거나 인터넷이 끊긴 경우 — 1분 뒤 다시
    if (e instanceof Later && sites) { await Promise.all(Object.values(sites).map((x) => x.tab.close())); sites = null; }
  }
  await wait(BEAT);
}
