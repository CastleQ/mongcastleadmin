// block.mjs·watch.mjs 점검용: 진짜 사이트가 아니라 이 PC 안의 가짜 화면으로 막기·기록·멈춤 조건을 확인한다.
// 실행: node tools/naver-block/check.mjs        (일부만: node tools/naver-block/check.mjs 카카오)
import assert from "node:assert";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const NAMES = { 7966502: "낮타임 예약하기(10시~17시)", 7966534: "밤타임 예약하기(18시~23시)", 7968289: "하루종일 예약하기(오전10시~다음날 09시)" };
const SC = { 138473: "시간당", 138470: "하루종일", 138457: "밤타임", 138265: "낮타임" };
const D = "2027-03-10";
const NAVER = [["네이버", "낮타임", ""], ["네이버", "밤타임", ""], ["네이버", "하루종일", ""]];
const [N, S] = ["네이버", "스페이스클라우드"];

/** 가짜 스페이스클라우드 달력: 진짜처럼 자료를 늦게 받아 그리고, 앞달 날짜도 함께 보인다 */
const spacePage = (product, delay) => `<body>
<select><option value=81323>공간</option></select><select id=p>${Object.keys(SC).map((k) => `<option value=${k} ${k === product ? "selected" : ""}>${SC[k]}</option>`).join("")}</select>
<div><span id=h></span><a class=btn_next onclick="mv(1)">다음달</a></div><a class=add_reserve onclick="dlg.hidden=false">+ 예약추가</a><table><tbody id=t></tbody></table>
<div id=dlg hidden><input id=start_day value="2026. 12. 30 (수)"><a class=_miniCalOpen onclick="mc.hidden=false;dm()">달력</a>
<div id=mc hidden><div><b id=mh></b><a class=btn_month_next onclick="k++;dm()">다음</a></div><table><tbody id=mt></tbody></table></div>
<select id=shour>${[...Array(24)].map((_, i) => `<option value=${i - 1}>${i} 시</option>`).join("")}</select><select id=ehour>${[...Array(24)].map((_, i) => `<option value=${i}>${i + 1} 시</option>`).join("")}</select>
<input id=reserve_name><textarea id=reserve_memo></textarea><a>취소</a><a class=btn onclick="sv()"> 확인 </a></div>
<script>
const now=new Date();let cur=now.getFullYear()*12+now.getMonth(),k=cur;const p2=n=>String(n).padStart(2,"0");const lab=m=>Math.floor(m/12)+"."+(m%12+1);
const days=m=>{const y=Math.floor(m/12),f=new Date(y,m%12,1).getDay(),n=new Date(y,m%12+1,0).getDate(),q=new Date(y,m%12,0).getDate();return [...Array(f)].map((_,i)=>[q-f+1+i,0]).concat([...Array(n)].map((_,i)=>[i+1,1]))};
const rows=a=>{let o="";for(let i=0;i<a.length;i+=7)o+="<tr>"+a.slice(i,i+7).join("")+"</tr>";return o};
async function mv(n){cur+=n;h.textContent=lab(cur);t.innerHTML=rows(days(cur).map(([d])=>"<td><span class=date>"+p2(d)+"</span></td>"));
 const L=await (await fetch("/list?p="+p.value+"&delay=${delay}")).json();
 t.innerHTML=rows(days(cur).map(([d,on])=>"<td><span class=date>"+p2(d)+"</span> 공휴일 "+(on?L.filter(x=>x.d===Math.floor(cur/12)+"-"+(cur%12+1)+"-"+d).map(x=>"<p><i>"+x.m+"</i>"+x.s+"~"+x.e+","+x.n+"</p>").join(""):"")+"</td>"))}
function dm(){mh.textContent=lab(k);mt.innerHTML=rows(days(k).map(([d,on])=>"<td><a class='"+(on?"":"disable")+"' onclick=\\"start_day.value='"+Math.floor(k/12)+". "+(k%12+1)+". "+d+" (수)';mc.hidden=true\\">"+p2(d)+"</a></td>"))}
async function sv(){dlg.hidden=true;await fetch("/add?"+new URLSearchParams({p:p.value,d:start_day.value.match(/\\d+/g).slice(0,3).join("-"),s:parseInt(shour.selectedOptions[0].text),e:parseInt(ehour.selectedOptions[0].text),n:reserve_name.value,memo:reserve_memo.value}));mv(0)}
mv(0);</script></body>`;

async function scenario({ answers = "\ny\n", extra = "", shift = 0, broken = false, save = "", login = false, kakao = "", logoutAt = 0, prior = [], cells = NAVER, filled = [], list = [], watch = null }, port) {
  // 네이버: 낮=비어 있음, 밤=사장님이 손으로 막음, 하루종일=네이버 손님 예약 있음
  const st = { 낮타임: "예약가능", 밤타임: "예약불가", 하루종일: "예약가능", saves: [], adds: [], marks: [], beats: [], request: null, needLogin: login, out: !!kakao, opens: 0, clicks: 0, list: list.map(([p, m, s, e, n]) => ({ p, d: "2027-3-10", m, s, e, n })) };
  const srv = createServer(async (q, r) => {
    const u = new URL(q.url, "http://x");
    const g = (k) => u.searchParams.get(k);
    r.setHeader("content-type", "text/html; charset=utf-8");
    if (u.pathname === "/save") { st.saves.push(g("p")); if (!broken) st[g("p")] = g("s"); return r.end("ok"); }
    if (u.pathname === "/list") { await new Promise((ok) => setTimeout(ok, +g("delay"))); return r.end(JSON.stringify(st.list.filter((x) => x.p === SC[g("p")]))); }
    if (u.pathname === "/add") { st.adds.push(`${SC[g("p")]} ${g("d")} ${g("s")}~${g("e")} ${g("n")} ${g("memo").replace(/\d{4}-\d\d-\d\d/, "")}`); if (!broken) st.list.push({ p: SC[g("p")], d: g("d"), m: "추", s: g("s"), e: g("e"), n: g("n") }); return r.end("ok"); }
    if (u.pathname === "/api/block-run") {
      let b = ""; for await (const x of q) b += x;
      st.beats.push(JSON.parse(b)); r.setHeader("content-type", "application/json");
      return r.end(JSON.stringify({ request: st.request }));
    }
    if (u.pathname === "/reservation-calendar" && ++st.opens === logoutAt) st.out = true;
    if (u.pathname === "/reservation-calendar" && st.out) { r.statusCode = 302; r.setHeader("location", "/auth/login"); return r.end(); }
    if (u.pathname === "/auth/login") return r.end(`<h1>호스트 로그인</h1><button>네이버로 호스트 로그인</button><button onclick="location.href='/kakao'"><i></i>카카오로 호스트 로그인</button>`);
    if (u.pathname === "/kakao") { st.clicks++; if (kakao === "stuck") return r.end("<script>location.pathname='/auth/kakao'</script>"); st.out = false; r.statusCode = 302; r.setHeader("location", "/home"); return r.end(); }
    if (u.pathname === "/auth/kakao") return r.end("카카오 비밀번호 <input type=password><button>로그인</button>");
    if (u.pathname === "/home") return r.end("호스트 홈");
    if (u.pathname === "/reservation-calendar") return r.end(spacePage(g("product"), 1500));
    if (u.pathname === "/mark") { st.marks.push([g("platform"), g("product"), g("hours"), g("blocked_by")].filter(Boolean).join(" ")); r.statusCode = 302; r.setHeader("location", "/calendar-match"); return r.end(); }
    if (u.pathname === "/calendar-match") {
      if (st.needLogin) { st.needLogin = false; return r.end("<h1>로그인</h1>"); }
      const red = cells.filter(([p, x]) => !st.marks.some((m) => m.startsWith(`${p} ${x}`)));
      const li = (pf) => red.filter(([p]) => p === pf).map(([p, x, h]) => `<li><span>${x} ${h}</span>${["AI", "사장님"].map((by) =>
        `<form action="/mark">${Object.entries({ date: D, platform: p, product: x, hours: h, blocked_by: by }).map(([k, v]) => `<input type=hidden name=${k} value="${v}">`).join("")}<button>${by}</button></form>`).join("")}</li>`).join("")
        + filled.filter(([p]) => p === pf).map(([, x]) => `<li><span>${x} (예약으로 참)</span></li>`).join("");
      return r.end(`<script>const f=()=>{if(!document.hidden)w.hidden=false};document.addEventListener("visibilitychange",f);addEventListener("load",f)</script><div id=w hidden><h2>달력 맞추기</h2>아직 안 막은 칸 ${red.length}개<section><h3><span>3/10(수)</span><span><a href="/ledger/77">낮 · 가짜손님</a></span></h3><div>${[N, S].map((p) => `<div><p>${p}</p><ul>${li(p)}</ul></div>`).join("")}</div></section></div>`);
    }
    if (!u.pathname.endsWith("schedule")) return r.end("예약현황 달력");
    const product = NAMES[g("bizItemId")].split(" ")[0], now = st[product];
    const [y, m, d] = g("date").split("-").map(Number), date = `${y}. ${m}. ${d + shift}. (수)`;
    r.end(`<body>${extra}<button>예약불가</button><aside><h2>예약정보</h2><ul><li><a href="schedule?status=AVAILABLE">${now}</a></li></ul>
      <p>상품 ${NAMES[g("bizItemId")]}</p>시작일 ${date} 종료일 ${date}
      <div><span>예약상태</span><div><button id=s type=button onclick="l.hidden=false">${now}</button><ul id=l hidden>${["예약가능", "예약불가"].map((o) => `<li><a onclick="s.textContent='${o}';l.hidden=true">${o}</a></li>`).join("")}</ul></div></div>
      <div>예약현황 <span>${product === "하루종일" ? 1 : 0}</span> / <span>1</span></div>
      <button onclick="${save || `fetch('/save?p=${encodeURIComponent(product)}&s='+encodeURIComponent(s.textContent))`}">설정변경</button></aside></body>`);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const data = mkdtempSync(join(tmpdir(), "nb-"));
  if (prior.length) writeFileSync(join(data, "ai-blocked.json"), JSON.stringify(prior));
  const full = join(data, "full");
  if (watch?.startFull) writeFileSync(full, "");
  if (watch?.mem) writeFileSync(join(data, "watch.json"), JSON.stringify(watch.mem));
  const p = spawn(process.execPath, [join(here, watch ? "watch.mjs" : "block.mjs")], { env: { ...process.env, BLOCK_BEAT: "1000", BLOCK_EVERY: watch?.every ?? "7200000", BLOCK_SILENT: "1", BLOCK_FULL: full, BLOCK_NAVER: base, BLOCK_SPACE: base, BLOCK_ADMIN: base, BLOCK_PORT: String(port), BLOCK_DATA: data, BLOCK_ARGS: "--headless=new" } });
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (out += d));
  p.stdin.write(answers);
  const done = new Promise((ok) => p.on("close", ok));
  if (watch) {
    const until = async (f) => { for (let i = 0; i < 240 && !f(); i++) await new Promise((ok) => setTimeout(ok, 250)); return f(); };
    await watch.play({ st, until, full: (on) => (on ? writeFileSync(full, "") : rmSync(full)), last: () => st.beats.at(-1) }).catch((e) => { out += `\n점검 오류: ${e.message}`; });
    p.kill();
  }
  const code = await done;
  // 이 점검이 띄운 숨은 웨일만 닫는다
  const ws = new WebSocket((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl);
  await new Promise((ok) => (ws.onopen = ok));
  ws.send(JSON.stringify({ id: 1, method: "Browser.close" }));
  srv.closeAllConnections(); srv.close();
  return { code, ...st, out, log: out };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const untouched = (r) => r.code === 1 && !r.saves.length && !r.adds.length && !r.marks.length;
const only = process.argv[2] ?? "";
const cases = [
  ["네이버: 빈 칸은 막고, 손으로 막은 칸은 기록만, 손님 예약 칸은 그대로", {}, (r) => r.code === 0 && same(r.saves, ["낮타임"]) && same(r.marks, ["네이버 낮타임 AI", "네이버 밤타임 사장님"]) && r.out.includes("아직 안 막은 칸 1개")],
  ["스클: 빈 칸만 추가하고 AI로 기록 (낮은 종일, 하루종일은 10~24)", { cells: [[S, "낮타임", ""], [S, "하루종일", ""]], list: [["하루종일", "확", 0, 9, "김**"]] }, (r) => r.code === 0 && same(r.adds, ["낮타임 2027-3-10 0~24 AI막기 AI 달력맞추기  장부#77", "하루종일 2027-3-10 10~24 AI막기 AI 달력맞추기  장부#77"]) && same(r.marks, [`${S} 낮타임 AI`, `${S} 하루종일 AI`])],
  ["스클: 시간당은 모자란 시간만 채움", { cells: [[S, "시간당", "0~9시, 18~24시"]], list: [["시간당", "추", 0, 9, "AI막기"], ["시간당", "확", 18, 20, "박**"]] }, (r) => r.code === 0 && r.adds.length === 1 && r.adds[0].startsWith("시간당 2027-3-10 20~24") && same(r.marks, [`${S} 시간당 0~9시, 18~24시 AI`])],
  ["스클: 이미 막힌 칸은 누가 막았는지 구분, 손님 예약은 그대로", { cells: [[S, "낮타임", ""], [S, "밤타임", ""], [S, "하루종일", ""]], list: [["낮타임", "추", 0, 24, "AI막기"], ["밤타임", "추", 0, 24, "사장"], ["하루종일", "확", 10, 24, "이**"]] }, (r) => r.code === 0 && !r.adds.length && same(r.marks, [`${S} 낮타임 AI`, `${S} 밤타임 사장님`])],
  ["'예약으로 참'인데 비어 있으면 막고, 차 있으면 둠 (기록 버튼 없음)", { cells: [], answers: "y\n", filled: [[S, "낮타임"], [S, "밤타임"], [N, "하루종일"], [N, "낮타임"]], list: [["밤타임", "확", 18, 23, "정**"]] }, (r) => r.code === 0 && same(r.saves, ["낮타임"]) && r.adds.length === 1 && r.adds[0].startsWith("낮타임") && !r.marks.length],
  ["스클: 저장이 안 먹으면 기록하지 않고 멈춤", { cells: [[S, "낮타임", ""]], broken: true }, (r) => r.code === 1 && r.adds.length === 1 && !r.marks.length && r.out.includes("보이지 않습니다")],
  ["뺀 번호는 안 건드림", { answers: "1\ny\n" }, (r) => r.code === 0 && !r.saves.length && same(r.marks, ["네이버 밤타임 사장님"])],
  ["y가 아니면 아무것도 안 함", { answers: "\nn\n" }, untouched],
  ["번호를 잘못 쓰면 아무것도 안 함", { answers: "abc\ny\n" }, untouched],
  ["네이버: 보안 확인이 뜨면 바로 멈춤", { extra: "<p>자동입력 방지 문자를 입력하세요</p>" }, (r) => untouched(r) && r.out.includes("경고")],
  ["네이버: 날짜가 다르면 안 누르고, 3칸 연속이면 멈춤", { shift: 1 }, (r) => untouched(r) && r.out.includes("연속 3칸")],
  ["네이버: 저장이 안 먹으면 기록하지 않고 멈춤", { broken: true }, (r) => r.code === 1 && r.saves.length === 1 && !r.marks.length && r.out.includes("바뀌지 않았습니다")],
  ["네이버: 확인 창이 뜨면 취소하고 멈춤", { save: "if(confirm('정말?'))fetch('/save?p=x&s=x')" }, (r) => untouched(r) && r.out.includes("예상 못 한 창")],
  ["로그인이 필요하면 기다렸다 이어서 함", { login: true, answers: "\n\ny\n" }, (r) => r.code === 0 && r.out.includes("로그인이 필요합니다: 몽캐슬 admin") && r.saves.length === 1],
  ["스클: 로그인이 풀려 있으면 카카오 버튼만 누르고 이어서 함", { kakao: "ok", cells: [[S, "낮타임", ""]] }, (r) => r.code === 0 && r.clicks === 1 && r.adds.length === 1 && !r.out.includes("로그인이 필요합니다")],
  ["스클: 도중에 로그인이 풀려도 카카오로 다시 이어서 함", { logoutAt: 2, cells: [[S, "낮타임", ""]] }, (r) => r.code === 0 && r.clicks === 1 && r.adds.length === 1],
  ["스클: 카카오가 비밀번호를 물으면 안 누르고 사장님께 넘김", { kakao: "stuck", answers: "n\n", cells: [[S, "낮타임", ""]] }, (r) => untouched(r) && r.clicks === 1 && r.log.includes("로그인이 필요합니다: 스페이스클라우드")],
  ["네이버: 지난번 막고 기록 못 한 칸은 AI로 기록", { prior: [`${D}|밤타임`] }, (r) => r.code === 0 && r.marks.includes("네이버 밤타임 AI")],
  ["저절로: 시간이 되면 막고, 다음엔 버튼을 눌러야 또 함", { cells: [NAVER[0]], watch: { play: async ({ st, until, last }) => {
    st.first = await until(() => st.marks.length === 1 && last()?.state === "대기" && last().note.includes("1칸을 새로"));
    const opens = st.beats.length;
    await until(() => st.beats.length > opens + 3); // 2시간이 안 됐으니 가만히 있어야 한다
    st.quiet = st.saves.length === 1 && !st.beats.slice(opens).some((b) => b.state === "작업 중");
    st.request = "2027-01-05T03:00:00.000Z";
    st.again = await until(() => last()?.handled === st.request && last().state === "대기" && last().note.includes("막을 칸이 없어요"));
  } } }, (r) => r.first && r.quiet && r.again && same(r.saves, ["낮타임"])],
  ["저절로: 전체 화면이면 미루고, 끝나면 바로 함", { cells: [NAVER[0]], watch: { every: "1000", play: async ({ st, until, full, last }) => {
    const again = () => { st.marks.length = 0; st.낮타임 = "예약가능"; };
    await until(() => last()?.state === "대기" && st.marks.length === 1);
    full(true); await until(() => last().note.includes("미루고")); again(); // 1초마다 시간이 되는데도
    const n = st.beats.length; await until(() => st.beats.length > n + 3);
    st.held = !st.marks.length;
    st.request = "2027-01-05T03:00:00.000Z"; // 버튼은 전체 화면이어도 바로
    st.pressed = await until(() => st.marks.length === 1 && last().note.includes("미루고")); again();
    full(false); st.resumed = await until(() => st.marks.length === 1);
  } } }, (r) => r.held && r.pressed && r.resumed],
  ["저절로: 네이버 경고로 멈추면 버튼을 누를 때까지 다시 안 함", { cells: [NAVER[0]], extra: "<p>자동입력 방지 문자를 입력하세요</p>", watch: { play: async ({ st, until, last }) => {
    st.halted = await until(() => last()?.state === "멈춤");
    const n = st.beats.length; await until(() => st.beats.length > n + 3);
    st.still = !st.beats.slice(n).some((b) => b.state === "작업 중") && last().next === null;
  } } }, (r) => r.halted && r.still && !r.saves.length && !r.marks.length],
  ["저절로: 멈춘 상태는 다시 켜도 남아 있음", { cells: [NAVER[0]], watch: { mem: { last: 0, day: "", halted: "경고", handled: null, note: "경고" }, play: async ({ st, until }) => { await until(() => st.beats.length > 3); } } }, (r) => r.beats.length > 3 && r.beats.every((b) => b.state === "멈춤") && !r.saves.length],
  ["저절로: 켤 때 전체 화면이면 웨일을 열지 않고, 끝나면 염", { cells: [NAVER[0]], watch: { startFull: true, play: async ({ st, until, full }) => {
    await new Promise((ok) => setTimeout(ok, 4000)); st.closed = !st.beats.length; full(false);
    st.opened = await until(() => st.marks.length === 1);
  } } }, (r) => r.closed && r.opened],
].filter(([name]) => name.includes(only));
// 한 번에 6개씩. 끝나는 대로 다음 것을 시작한다
const res = [];
let turn = 0;
await Promise.all([...Array(6)].map(async () => {
  for (let i = turn++; i < cases.length; i = turn++) {
    res[i] = await scenario(cases[i][1], 9400 + i);
    const good = cases[i][2](res[i]);
    console.log(good ? "통과" : "실패", cases[i][0]);
    if (!good) console.log(res[i]);
  }
}));
assert(cases.every(([, , ok], i) => ok(res[i])));
process.exit();
