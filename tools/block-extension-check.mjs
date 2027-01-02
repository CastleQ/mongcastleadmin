// block-extension 점검용: 진짜 사이트 주소를 이 PC 안의 가짜 화면으로 돌려, 숨은 웨일에서 막기·기록·멈춤을 확인한다.
// 실행: node tools/block-extension-check.mjs   (일부만: node tools/block-extension-check.mjs 네이버)
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const EXT = join(dirname(fileURLToPath(import.meta.url)), "block-extension");
const ID = [...createHash("sha256").update(Buffer.from(EXT, "utf16le")).digest("hex").slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const pem = mkdtempSync(join(tmpdir(), "bxc-"));
execFileSync("C:\\Program Files\\Git\\mingw64\\bin\\openssl.exe", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(pem, "k"), "-out", join(pem, "c"), "-days", "2", "-subj", "/CN=test"], { stdio: "ignore" });

const NV = { 7966502: "낮타임", 7966534: "밤타임", 7968289: "하루종일" };
const SC = { 138473: "시간당", 138470: "하루종일", 138457: "밤타임", 138265: "낮타임" };
/** 가짜 스페이스클라우드: 달력을 늦게 받아 그리고, 앞뒤 달 날짜도 함께 보인다 */
const spacePage = (product) => `<body><select>${Object.entries(SC).map(([k, v]) => `<option value=${k} ${k === product ? "selected" : ""}>${v}`).join("")}</select>
<div><span id=h></span><a class=btn_next onclick="mv(1)">다음달</a></div><a class=add_reserve onclick="dlg.hidden=false">+ 예약추가</a><table><tbody id=t></tbody></table>
<div id=dlg hidden><input id=start_day value="2026. 12. 30 (수)"><a class=_miniCalOpen onclick="mc.hidden=false;dm()">달력</a>
<div id=mc hidden><div><b id=mh></b><a class=btn_month_next onclick="k++;dm()">다음</a></div><table><tbody id=mt></tbody></table></div>
<select id=shour>${[...Array(24)].map((_, i) => `<option value=${i - 1}>${i} 시</option>`).join("")}</select><select id=ehour>${[...Array(24)].map((_, i) => `<option value=${i}>${i + 1} 시</option>`).join("")}</select>
<input id=reserve_name><textarea id=reserve_memo></textarea><a>취소</a><a onclick="sv()"> 확인 </a></div>
<script>
const now=new Date();let cur=now.getFullYear()*12+now.getMonth(),k=cur;const p2=n=>String(n).padStart(2,"0"),lab=m=>Math.floor(m/12)+"."+(m%12+1);
const days=m=>{const y=Math.floor(m/12),f=new Date(y,m%12,1).getDay(),n=new Date(y,m%12+1,0).getDate(),q=new Date(y,m%12,0).getDate();return [...Array(f)].map((_,i)=>[q-f+1+i,0]).concat([...Array(n)].map((_,i)=>[i+1,1]))};
const rows=a=>{let o="";for(let i=0;i<a.length;i+=7)o+="<tr>"+a.slice(i,i+7).join("")+"</tr>";return o};let L=[];
async function mv(n){cur+=n;h.textContent=lab(cur);t.innerHTML=rows(days(cur).map(([d])=>"<td><span class=date>"+p2(d)+"</span></td>"));L=await (await fetch("/list?p="+document.querySelector("select").value)).json();
 t.innerHTML=rows(days(cur).map(([d,on])=>"<td><span class=date>"+p2(d)+"</span> "+(on?L.map((x,i)=>x.d===Math.floor(cur/12)+"-"+(cur%12+1)+"-"+d?"<p><i>"+x.m+"</i><a>"+x.s+"~"+x.e+","+x.n+"</a></p>":"").join(""):"")+"</td>"))}
function dm(){mh.textContent=lab(k);mt.innerHTML=rows(days(k).map(([d,on])=>"<td><a class='"+(on?"":"disable")+"' onclick=\\"start_day.value='"+Math.floor(k/12)+". "+(k%12+1)+". "+d+" (수)';mc.hidden=true\\">"+p2(d)+"</a></td>"))}
async function sv(){dlg.hidden=true;await fetch("/add?"+new URLSearchParams({p:document.querySelector("select").value,d:start_day.value.match(/\\d+/g).slice(0,3).join("-"),s:parseInt(shour.selectedOptions[0].text),e:parseInt(ehour.selectedOptions[0].text),n:reserve_name.value,memo:reserve_memo.value}));mv(0)}
mv(0)</script></body>`;
const naverPage = ({ product, now, booked, shift, extra, save }) => `<body>${extra}<button>예약불가</button><aside id=a hidden><h2>예약정보</h2><li><a href="schedule?x">${now}</a></li><p>상품 ${product} 예약하기</p>시작일 2027. 3. ${10 + shift}. (수)
<div><span>예약상태</span><div><button id=s onclick="setTimeout(()=>l.hidden=false,400)">${now}</button><ul id=l hidden>${["예약가능", "예약불가"].map((o) => `<li><a onclick="s.textContent='${o}';l.hidden=true">${o}</a></li>`).join("")}</ul></div></div>
<div>예약현황 <span>${booked}</span> / <span>1</span></div><button onclick="${save || `fetch('/save?p=${product}&s='+encodeURIComponent(s.textContent))`}">설정변경</button></aside><script>setTimeout(()=>a.hidden=false,1500)</script></body>`;

/** 가짜 수정 화면: 저장·지우기를 누르면 기록에 남는다. 시간당 가격은 요일 창을 열어야 보인다 */
const editPage = (path) => `<body>${["예약 시 주의사항", "최대 수용인원", "추가인원 요금 설정", "옵션수량", "찾아오는 길 설명", "반려동물 동반이", "이용가능 연령을", "예매 수량", "추가 옵션을 선택하세요"].map((x) => `<p>${x}</p>`).join("")}
<input id=space_name value="${path}"><a onclick="fetch('/save?p=저장')">저장</a>${path.endsWith("/time") ? ["월", "화", "수", "목", "금", "토", "일"].map((d) => d + "요일").concat("공휴일").map((d, i) => `<div><span>${d}</span><div><a onclick="t.textContent='${d}';document.querySelectorAll('#w input').forEach((x,h)=>x.value=h+${i}*100+' 원');w.hidden=false">수정하기</a></div></div>`).join("") + `<div class=popup_wrap id=w hidden><b id=t></b>${"<input>".repeat(24)}<a onclick="fetch('/save?p=창저장')">저장</a><a class=btn_pop_close onclick="w.hidden=true">레이어팝업닫기</a></div>` : ""}`;

/** 고칠 수 있는 가짜 스페이스클라우드 수정 화면. 진짜처럼 창의 [저장]은 화면에만 넣고, 맨 아래 [저장]을 눌러야 sc 에 남는다 */
const EN = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "holiday"], KO = ["월", "화", "수", "목", "금", "토", "일"].map((d) => d + "요일").concat("공휴일");
const startSc = () => ({ space_name: "옛 이름", space_intro: "옛 소개", space_text: "옛 글\n둘째 줄", guide: ["최대 22명", "단독 화장실", "지울 줄"], caution: ["보증금"], prdNm: "낮타임 예약하기", tel: "22", week: [40, 40, 40, 40, 40, 110, 110, 110].map((n) => n * 1000), person: "10000", hours: KO.map(() => [...Array(24)].map((_, h) => (h >= 4 && h < 17 ? 6000 : 20000))) });
const spaceEdit = (path, sc, ask) => `<body><p>예약 시 주의사항</p><p>최대 수용인원</p><p>추가인원 요금 설정</p><main></main><a onclick="${ask || "send()"}">저장</a><script>
const S=${JSON.stringify(sc)},EN=${JSON.stringify(EN)},KO=${JSON.stringify(KO)},M=document.querySelector("main"),won=n=>(+String(n).replace(/\\D/g,"")).toLocaleString("ko-KR")+" 원",num=v=>+v.replace(/\\D/g,"");
const send=()=>fetch("/scsave",{method:"POST",body:JSON.stringify(S)});
const f=(tag,id,k,more="")=>{M.insertAdjacentHTML("beforeend","<p><"+tag+" id="+id+" "+more+"></"+tag+"></p>");const e=M.lastElementChild.firstElementChild;e.value=S[k];e.addEventListener("input",()=>S[k]=e.value)};
function list(id,item,k){const d=document.createElement("div");M.append(d);const draw=(on=-1)=>{d.innerHTML="<div><input id="+id+" maxlength=100><button>추가</button></div>"+S[k].map((t,i)=>i===on?"<div><div>"+(i+1)+".<input id="+item+" maxlength=100></div><div><button>저장</button><button>삭제</button></div></div>":"<div><div>"+(i+1)+"."+t+"</div><div><button>수정</button><button>삭제</button></div></div>").join("");
 if(on>=0)d.querySelector("#"+item).value=S[k][on];d.querySelectorAll("button").forEach(b=>b.onclick=()=>{const i=[...d.children].indexOf(b.parentElement.parentElement)-1;if(b.textContent==="추가")S[k].push(d.querySelector("#"+id).value);if(b.textContent==="삭제")S[k].splice(i,1);if(b.textContent==="저장")S[k][i]=d.querySelector("#"+item).value;draw(b.textContent==="수정"?i:-1)})};draw()}
function pop(body,ok){const w=document.createElement("div");w.className="popup_wrap";w.innerHTML=body+"<a class=ok>저장</a><a class=btn_pop_close>레이어팝업닫기</a>";document.body.append(w);w.querySelectorAll("input").forEach(e=>e.addEventListener("input",()=>{e.value=won(e.value);if(w.querySelectorAll("input").length===24&&e===w.querySelector("input"))w.querySelectorAll("input").forEach(x=>x.value=e.value)}));w.querySelector(".ok").onclick=()=>{ok(w);w.remove();if(w.querySelector("#pop_specific_time_name")){const n=document.createElement("div");n.className="popup_wrap";n.innerHTML="<p>패키지의 시간대를 변경한 경우, 반드시 예외 날짜 가격을 삭제 후 새로 등록해주세요.</p><a>확인</a>";n.querySelector("a").onclick=()=>n.remove();document.body.append(n)}};w.querySelector(".btn_pop_close").onclick=()=>w.remove()}
const person=()=>{M.insertAdjacentHTML("beforeend","<p><input type=number id=exc_person value=10><input id=exc_person></p>");const e=M.lastElementChild.lastElementChild;e.value=S.person;e.addEventListener("input",()=>S.person=e.value)};
if("${path}".endsWith("/space/basic_info")){f("input","space_name","space_name","maxlength=18");f("input","space_intro","space_intro","maxlength=27");f("textarea","space_text","space_text","maxlength=500");list("space_guide","space_guide_item","guide");list("space_rsv_caution","space_caution_item","caution")}
else if("${path}".endsWith("/basic_info")){f("input","prdNm","prdNm","maxlength=17");f("textarea","space_text","space_text");M.insertAdjacentHTML("beforeend","<input type=tel><input type=tel><input type=tel>");f("input","t4","tel","type=tel")}
else if("${path}".endsWith("/time")){M.insertAdjacentHTML("beforeend",KO.map((d,i)=>"<div><span>"+d+"</span><div><a data-i="+i+">수정하기</a></div></div>").join(""));M.querySelectorAll("a").forEach(a=>a.onclick=()=>setTimeout(()=>pop("<b>"+KO[a.dataset.i]+"</b>"+S.hours[a.dataset.i].map(n=>'<input value="'+won(n)+'">').join(""),w=>{S.hours[a.dataset.i]=[...w.querySelectorAll("input")].map(e=>num(e.value))}),300));person()}
else{const draw=()=>{M.innerHTML="<a>수정</a><a>삭제</a>"+EN.map((d,i)=>"<input readonly id=PkgUit_0_pkg_lb_"+d+' value="'+won(S.week[i])+'">').join("");M.querySelector("a").onclick=()=>setTimeout(()=>pop("<input id=pop_specific_time_name value=낮타임>"+EN.map((d,i)=>"<input id=popup_default_pkg_lb_"+d+' value="'+won(S.week[i])+'">').join(""),w=>{S.week=EN.map(d=>num(w.querySelector("#popup_default_pkg_lb_"+d).value));draw()}),300);person()};draw()}
</script>`;

/** cells = admin이 알려 주는 칸 [플랫폼, 상품, 시간, 예약으로 참] · naver = 상품별 [상태, 예약 수] · play = 누른 뒤 더 할 일 */
async function scenario({ cells = [], naver = {}, shift = 0, extra = "", save = "", broken = false, list = [], kakao = "", adminOut = false, putFails = false, auto = false, setup = "", worker = "", sc = null, ask = "", play }, port) {
  const st = { naver: Object.fromEntries(Object.values(NV).map((p) => [p, naver[p] ?? ["예약가능", 0]])), log: [], marks: [], beats: [], request: null, visits: 0, out: !!kakao, list: list.map(([p, m, s, e, n]) => ({ d: "2027-3-10", p, m, s, e, n })) };
  const srv = createServer({ key: readFileSync(join(pem, "k")), cert: readFileSync(join(pem, "c")) }, async (q, r) => {
    const host = q.headers.host, u = new URL(q.url, `https://${host}`), g = (k) => u.searchParams.get(k);
    const go = (to) => { r.statusCode = 302; r.setHeader("location", to); r.end(); };
    r.setHeader("content-type", "text/html; charset=utf-8");
    if (u.pathname === "/api/block-run") {
      if (adminOut) return go("/login");
      let b = ""; for await (const x of q) b += x;
      r.setHeader("content-type", "application/json");
      if (q.method === "POST") { st.beats.push(JSON.parse(b)); return r.end(JSON.stringify({ request: st.request, read: st.ask ?? null, write: st.job ?? null })); }
      if (q.method === "PUT") { if (putFails && !st.fixed) { r.statusCode = 400; return r.end("{}"); } const x = JSON.parse(b); st.marks.push([x.platform, x.product, x.hours, x.blocked_by].filter(Boolean).join(" ")); return r.end("{}"); }
      return r.end(JSON.stringify({ cells: cells.filter(([p, x]) => !st.marks.some((m) => m.startsWith(`${p} ${x}`))).map(([platform, product, hours = "", filled = false]) => ({ date: "2027-03-10", platform, product, hours, filled, ids: [77] })) }));
    }
    if (u.pathname === "/api/platform-read") { let b = ""; for await (const x of q) b += x; (st.sent ??= []).push(JSON.parse(b)); return r.end("{}"); }
    if (u.pathname === "/api/platform-write") { let b = ""; for await (const x of q) b += x; (st.wrote ??= []).push(JSON.parse(b)); return r.end("{}"); }
    if (u.pathname === "/scsave") { let b = ""; for await (const x of q) b += x; (st.saves ??= []).push(JSON.parse(b)); Object.assign(sc, JSON.parse(b)); st.sc = sc; return r.end("ok"); }
    if (sc && /^\/space\//.test(u.pathname) && !st.out) return r.end(spaceEdit(u.pathname, sc, ask));
    if (u.pathname === "/favicon.ico") return r.end("");
    if (u.pathname === "/save") { st.log.push(`${g("p")} ${g("s")}`); if (!broken) st.naver[g("p")][0] = g("s"); return r.end("ok"); }
    if (u.pathname === "/list") { await W(1200); return r.end(JSON.stringify(st.list.filter((x) => x.p === SC[g("p")]))); }
    if (u.pathname === "/add") { st.log.push(`${SC[g("p")]} ${g("d")} ${g("s")}~${g("e")} ${g("n")} ${g("memo").replace(/\d{4}-\d\d-\d\d /, "")}`); if (!broken) st.list.push({ p: SC[g("p")], d: g("d"), m: "추", s: g("s"), e: g("e"), n: g("n") }); return r.end("ok"); }
    if (/^\/bizes\/(place\/|\d+\/biz-items\/)|^\/space\//.test(u.pathname) && !(st.out && host === "partner.spacecloud.kr")) { (st.seen ??= []).push(u.pathname); return r.end(editPage(u.pathname)); }
    if (host === "new.smartplace.naver.com") return r.end(`<h2>업체명</h2><input id=nm maxlength=30 value="몽캐슬"><input type=password value=secret1><textarea>문의 010-0000-0000, 출입 비밀번호는 0000* 입니다. 2027-01-02부터</textarea><input type=radio checked style="opacity:0">${u.pathname === "/item" ? "<iframe src=https://partner.booking.naver.com/edit></iframe>" : ""}<button onclick="fetch('/save?s=x')">저장</button>`);
    if (u.pathname === "/edit") return r.end("낮타임 <input name=price value=50000>");
    if (host === "partner.booking.naver.com") { st.visits++; const product = NV[g("bizItemId")]; return r.end(naverPage({ product, now: st.naver[product][0], booked: st.naver[product][1], shift, extra, save })); }
    if (host === "accounts.kakao.com") { st.log.push("카카오"); if (kakao === "stuck") return r.end("비밀번호 <input type=password><button>로그인</button>"); st.out = false; return go("https://partner.spacecloud.kr/home"); }
    if (host === "partner.spacecloud.kr") {
      if (u.pathname === "/auth/login") return r.end("<button>네이버로 호스트 로그인</button><a href='https://accounts.kakao.com/login'>카카오로 호스트 로그인</a>");
      if (u.pathname === "/home") return r.end("호스트 홈");
      return st.out ? go("/auth/login") : r.end(spacePage(g("product")));
    }
    r.end("");
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const whale = spawn("C:\\Program Files\\Naver\\Naver Whale\\Application\\whale.exe", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "bx-"))}`, "--no-first-run", "--ignore-certificate-errors", `--host-resolver-rules=MAP * 127.0.0.1:${srv.address().port}, EXCLUDE 127.0.0.1`, `--load-extension=${EXT}`, `--disable-extensions-except=${EXT}`, "about:blank"], { stdio: "ignore" });
  process.on("exit", () => whale.kill()); // 점검이 중간에 끊겨도 숨은 웨일을 남기지 않는다
  const api = async (x, method = "GET") => (await fetch(`http://127.0.0.1:${port}/json${x}`, { method })).json();
  const link = async (u) => { const s = new WebSocket(u); await new Promise((ok) => (s.onopen = ok)); let id = 0; const P = new Map(); s.onmessage = (e) => { const m = JSON.parse(e.data); P.get(m.id)?.(m.result); }; return (method, params = {}) => new Promise((ok) => { P.set(++id, ok); s.send(JSON.stringify({ id, method, params })); }); };
  for (let i = 0; i < 40 && !(await api("/list").catch(() => [])).some((t) => t.url === `chrome-extension://${ID}/background.js`); i++) await W(500);
  await (await link((await api("/version")).webSocketDebuggerUrl))("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: pem }); // 진짜 다운로드 폴더에 남기지 않는다
  const pop = await link((await api(`/new?chrome-extension://${ID}/popup.html`, "PUT")).webSocketDebuggerUrl);
  const ev = async (x) => (await pop("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result?.value;
  await W(800);
  const state = () => ev("(async () => ({ busy: (await chrome.storage.session.get('busy')).busy, mem: (await chrome.storage.local.get('mem')).mem }))()");
  const until = async (f, sec = 200) => { for (let i = 0; i < sec * 2; i++) { const s = await state(); if (await f(s ?? {})) return true; await W(500); } return false; };
  if (setup) await ev(setup);
  if (worker) await (await link((await api("/list")).find((t) => t.url === `chrome-extension://${ID}/background.js`).webSocketDebuggerUrl))("Runtime.evaluate", { expression: worker });
  if (!auto) await ev("document.getElementById('go').click()");
  /** 다음 루틴이 된 것처럼 하고, 끝날 때까지 기다린다 */
  const routine = async () => { await ev("(async () => { const { mem } = await chrome.storage.local.get('mem'); await chrome.storage.local.set({ mem: { ...mem, last: 1 } }); await chrome.alarms.create('tick', { delayInMinutes: 0.02, periodInMinutes: 1 }); })()"); return until((s) => !s.busy && s.mem.last > 1, 90); };
  /** 실패 창을 열어 글자를 읽고 버튼을 누른다 */
  const failPage = async (...names) => {
    const t = await api(`/new?chrome-extension://${ID}/fail.html`, "PUT"), page = await link(t.webSocketDebuggerUrl);
    const run = async (x) => (await page("Runtime.evaluate", { expression: x, returnByValue: true })).result?.value;
    await W(800);
    const text = await run("document.body.innerText"), advice = await run("document.querySelector('.row .dark')?.textContent");
    for (const n of names) { await run(`[...document.querySelectorAll('button')].find((b) => b.textContent.endsWith('${n}')).click()`); await W(1200); }
    const after = await run("document.body.innerText");
    await fetch(`http://127.0.0.1:${port}/json/close/${t.id}`);
    return { text, after, advice };
  };
  const care = () => ev("getComputedStyle(document.getElementById('care')).display !== 'none'");
  const during = !auto && !adminOut && await until(async (s) => s.busy && await care(), 20);
  const badge = () => ev("chrome.action.getBadgeText({})");
  const ended = await until((s) => !s.busy && (s.mem?.last || adminOut && s.mem?.note));
  if (play) st.played = await play({ st, until, state, ev, routine, failPage, badge, press: () => ev("document.getElementById('go').click()") });
  const { mem } = await state();
  const careAfter = await care();
  const every = await ev("document.getElementById('next').textContent");
  const tabs = (await api("/list")).filter((t) => t.type === "page" && !t.url.startsWith("chrome-extension://") && t.url !== "about:blank").map((t) => t.url);
  await (await link((await api("/version")).webSocketDebuggerUrl))("Browser.close");
  srv.closeAllConnections(); srv.close();
  return { ...st, care: [during, careAfter], tabs, every, ended, mem, codes: Object.values(mem.fails).map((x) => `${x.code}${x.n > 1 ? x.n : ""}`).sort().join(" "), text: mem.note };
}

const pick = process.argv[2] ?? "";
const [N, S] = ["네이버", "스페이스클라우드"];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const still = (r) => !r.log.length && !r.marks.length;
const day = [[S, "낮타임"]];
const MANUAL = "chrome.storage.local.set({ every: 'manual', mem: { last: 1 } })";
/** 탭 열기·닫기를 n번씩 거절하는 웨일 흉내 (탭을 끌고 있을 때) */
const drag = (n) => `for (const k of ["create", "remove"]) { const real = chrome.tabs[k].bind(chrome.tabs); let left = ${n}; chrome.tabs[k] = (...a) => left-- > 0 ? Promise.reject(new Error("Tabs cannot be edited right now (user may be dragging a tab).")) : real(...a); }`;
// 간격 계산과 추천 규칙
const { getEvery, nextAt } = await import("./block-extension/schedule.js"), { known, reason } = await import("./block-extension/reasons.js");
const t = new Date(2027, 2, 10, 21, 5).getTime();
assert.equal(nextAt(t, "10"), t + 600_000);
assert.equal(nextAt(t, "midnight"), new Date(2027, 2, 11).getTime());
assert.equal(nextAt(t, "manual"), null);
globalThis.chrome = { storage: { local: { get: async () => ({}) } } };
assert.equal(await getEvery(), "midnight");
assert.ok(nextAt(0, "720") <= Date.now());
assert.deepEqual([reason("slow", 2).pick, reason("slow", 3).pick, reason("login", 9).pick, reason("모름").pick], ["next", "manual", "next", "next"]);
assert.deepEqual(["Tabs cannot be edited right now (user may be dragging a tab).", "Frame with ID 0 is showing error page", "No tab with id: 3.", "x"].map(known), ["drag", "slow", "tab", undefined]);
const cases = [
  ["네이버: 빈 칸은 막고, 손으로 막은 칸은 기록만, 손님 예약 칸은 알림", { cells: [[N, "낮타임"], [N, "밤타임"], [N, "하루종일"]], naver: { 밤타임: ["예약불가", 0], 하루종일: ["예약가능", 1] } }, (r) => same(r.care, [true, false]) && same(r.log, ["낮타임 예약불가"]) && same(r.marks, ["네이버 낮타임 AI", "네이버 밤타임 사장님"]) && /^\d+\/\d+ \d\d:\d\d에 네이버에서 1건, 스페이스클라우드에서 0건\n1건은 막지 못했어요\.$/.test(r.text) && r.codes === "customer"],
  ["네이버: '예약으로 참'인데 비어 있으면 막고 기록은 안 함", { cells: [[N, "낮타임", "", true], [N, "밤타임", "", true]], naver: { 밤타임: ["예약가능", 1] } }, (r) => same(r.log, ["낮타임 예약불가"]) && !r.marks.length && !r.codes && r.mem.checked.keys.length === 2],
  ["네이버: 날짜가 다르면 안 누르고, 3칸 연속이면 멈춤", { cells: [[N, "낮타임"], [N, "밤타임"], [N, "하루종일"]], shift: 1 }, (r) => still(r) && r.codes === "changed changed changed many"],
  ["네이버: 경고가 보이면 답할 때까지 다시 안 가고, [다음 루틴에 하기]를 누르면 다시 함", { cells: [[N, "낮타임"]], extra: "<p>자동입력 방지 문자를 입력하세요</p>", play: async ({ st, routine, failPage, badge }) => { const v = st.visits, red = await badge(); await routine(); const quiet = st.visits === v; const { advice } = await failPage("다음 루틴에 하기"); const clear = await badge(); await routine(); return red === "!" && quiet && clear === "" && advice === "지금 수동으로 막기" && st.visits > v; } }, (r) => still(r) && r.played && r.codes === "warn2" && r.beats.some((b) => b.state === "멈춤")],
  ["실패 창: [중복 예약 확인하기] → 그 화면이 열리고, [막았어요] → 사장님이 막음으로 기록", { cells: [[N, "낮타임"]], naver: { 낮타임: ["예약가능", 1] }, play: async ({ st, routine, failPage }) => { const v = st.visits; await routine(); const quiet = st.visits === v; const a = await failPage("중복 예약 확인하기"), b = await failPage("막았어요"); return quiet && a.text.includes("손님 예약이 이미") && a.after.includes("막았어요") && b.after.includes("막지 못한 것이 없습니다"); } }, (r) => !r.log.length && same(r.marks, ["네이버 낮타임 사장님"]) && r.played && !r.codes && r.tabs[0].includes("partner.booking.naver.com"), 1],
  ["실패 창: 답이 없으면 추천대로 다시 하고, 되면 실패 표시가 사라짐", { cells: [[N, "낮타임"]], putFails: true, play: async ({ st, routine, failPage }) => { const { text, advice } = await failPage(); st.fixed = true; await routine(); return text.includes("admin 기록이 실패") && advice === "다음 루틴에 하기"; } }, (r) => r.log.length === 1 && same(r.marks, ["네이버 낮타임 AI"]) && r.played && !r.codes],
  ["실패 창: [막았어요]를 누르면 결과 목록도 바뀜", { cells: [[N, "낮타임"]], naver: { 낮타임: ["예약가능", 1] }, play: async ({ failPage, state }) => { const was = (await state()).mem.rows[0].state; await failPage("중복 예약 확인하기"); await failPage("막았어요"); return was === "못 막음"; } }, (r) => r.played && r.mem.rows[0].state === "직접 막음" && !r.codes, 1],
  ["실패 창: [무시하기]는 그날 다시 안 보고, 다음 날 손님 예약이 빠졌으면 막음", { cells: [[N, "낮타임"]], naver: { 낮타임: ["예약가능", 1] }, play: async ({ st, ev, state, routine, failPage, badge }) => {
    const nextDay = () => ev("(async () => { const { mem } = await chrome.storage.local.get('mem'); mem.checked.day = ''; await chrome.storage.local.set({ mem }); })()");
    await failPage("무시하기"); const v = st.visits, clear = await badge() === ""; await routine(); const quiet = st.visits === v;
    await nextDay(); await routine(); const still = st.visits > v && !st.log.length && await badge() === "" && (await state()).mem.note.includes("네이버에서 0건, 스페이스클라우드에서 0건\n예약 막기가 성공적으로 끝났어요.");
    st.naver.낮타임 = ["예약가능", 0]; await nextDay(); await routine(); return clear && quiet && still; } }, (r) => r.played && same(r.log, ["낮타임 예약불가"]) && same(r.marks, ["네이버 낮타임 AI"]) && !r.codes],
  ["실패 창: [알아서 하기]는 고르지 않은 것을 모두 추천대로", { cells: [[N, "낮타임"], [S, "시간당", "18:30~21시"]], naver: { 낮타임: ["예약가능", 1] }, play: async ({ state, failPage, badge }) => { const { after } = await failPage("알아서 하기"); const f = Object.values((await state()).mem.fails); return after.includes("막았어요") && await badge() === "" && same(f.map((x) => `${x.code} ${x.choice}`).sort(), ["customer skip", "half manual"]); } }, (r) => r.played && !r.log.length && !r.marks.length && r.tabs[0].includes("spacecloud"), 1],
  ["탭: 끄는 동안엔 기다렸다가 이어서 막고, 일하던 탭도 닫음", { cells: [[N, "낮타임"], [N, "밤타임"], [S, "낮타임"]], worker: drag(4) }, (r) => r.log.length === 3 && r.marks.length === 3 && !r.codes],
  ["탭: 1분 넘게 못 열면 칸마다가 아니라 한 번만 알림", { cells: [[N, "낮타임"], [N, "밤타임"]], worker: drag(1e9) }, (r) => still(r) && r.codes === "drag"],
  ["간격: 수동이면 저절로 안 하고, 고르면 다음 시각이 바뀜", { cells: [[N, "낮타임"]], auto: true, setup: "chrome.storage.local.set({ every: 'manual', mem: { last: 1 } })", play: async ({ st, ev, until }) => { await until(() => st.beats.length > 1, 100); const quiet = !st.visits && st.beats.every((b) => b.next === null), said = await ev("document.getElementById('next').textContent"); await ev("(() => { const e = document.getElementById('every'); e.value = '30'; e.dispatchEvent(new Event('change')); })()"); await until((s) => !s.busy && s.mem.last > 1, 100); return quiet && said.includes("누를 때만"); } }, (r) => r.played && r.log.length === 1 && r.every.includes("다음 자동막기: ") && Math.abs(Date.parse(r.beats.at(-1).next) - r.mem.last - 30 * 60_000) < 1000],
  ["화면 읽기: 열린 수정 화면만 안쪽 틀까지 읽고, 번호는 가리고, 아무것도 누르지 않음", { play: async ({ ev, st }) => {
    await ev("(async () => { for (const p of ['info', 'item', 'customer/list']) await chrome.tabs.create({ url: 'https://new.smartplace.naver.com/' + p, active: false }); })()"); await W(3000);
    const r = await ev("import('./naver-read.js').then((m) => m.readNaver())"); st.read = r;
    await ev("document.getElementById('read').click()"); await W(2500); st.said = await ev("document.getElementById('readout').textContent");
    const file = join(pem, "몽캐슬-네이버-읽기.txt");
    return existsSync(file) && readFileSync(file, "utf8").includes("name=price] 50000") && r.done === 2 && r.skipped === 1 && !r.failed && ["최대=30] 몽캐슬", "name=price] 50000", "켜짐", "2027-01-02부터"].every((x) => r.text.includes(x)) && !/010-|0000\*|secret1/.test(r.text) && st.said.includes("화면 2개를") && st.said.includes("1개는 건너뛰"); } }, (r) => r.played && still(r), 3],
  ["비교 읽기: admin이 부탁하면 수정 화면을 모두 읽어 보내고, 저장은 누르지 않고, 두 번 하지 않음", { auto: true, setup: "chrome.storage.local.set({ every: 'manual', mem: { last: 1 } })", play: async ({ st, until }) => {
    st.ask = "2027-01-05T03:00:00.000Z"; await until(() => st.sent?.length === 2, 280); const n = st.beats.length; await until(() => st.beats.length > n + 1, 130);
    const [b, a] = st.sent, hours = a.pages["시간당 가격"]?.hours ?? {};
    return a.platform === S && b.platform === N && !a.stop && !b.stop && Object.keys(a.pages).length === 10 && Object.keys(b.pages).length === 11 && st.seen.length === 21
      && Object.keys(hours).length === 8 && hours.공휴일[23] === "723 원" && a.pages.공간.fields[0].value === "/space/basic_info" && st.beats.some((x) => x.note.endsWith("읽는 중")); } }, (r) => r.played && still(r)],
  ["비교 읽기: 로그인이 풀린 플랫폼은 멈춘 까닭을 보내고 다른 플랫폼은 읽음", { auto: true, kakao: "stuck", setup: "chrome.storage.local.set({ every: 'manual', mem: { last: 1 } })", play: async ({ st, until }) => {
    st.ask = "2027-01-05T03:00:00.000Z"; return await until(() => st.sent?.length === 2, 280) && /로그인/.test(st.sent[1].stop) && !Object.keys(st.sent[1].pages).length && !st.sent[0].stop; } }, (r) => r.played && same(r.log, ["카카오"])],
  ["고치기: 고른 칸만 바꿔 저장하고, 새로 읽은 화면을 보내고, 두 번 하지 않음", { auto: true, sc: startSc(), setup: MANUAL, play: async ({ st, until }) => {
    const h = (d, n) => [...Array(24)].map((_, i) => (i >= 4 && i < 17 ? d : n)).join(",");
    st.job = { at: "2027-01-05T03:00:00.000Z", items: [["공간명", "옛 이름", "새 이름"], ["공간 소개", "옛 글\n둘째 줄", "새 글\n둘째 줄"], ["시설 안내", "최대 22명\n단독 화장실\n지울 줄", "최대 25명\n단독 화장실"], ["예약 시 주의사항", "보증금", "보증금 5만원\n금연"],
      ["낮타임 최대인원", "22", "25"], ["낮타임 토요일", "110000", "120000"], ["낮타임 추가요금", "10000", "5000"], ["시간당 월요일", h(6000, 20000), h(6000, 16000)], ["시간당 공휴일", h(6000, 20000), h(7000, 20000)]].map(([key, from, to]) => ({ key, from, to })) };
    if (!(await until(() => st.wrote?.length, 280))) return false; const n = st.beats.length; await until(() => st.beats.length > n + 1, 130);
    const { pages, fails } = st.wrote[0], now = startSc();
    now.hours[0] = h(6000, 16000).split(",").map(Number); now.hours[7] = h(7000, 20000).split(",").map(Number); now.week[5] = 120000;
    Object.assign(now, { space_name: "새 이름", space_text: "새 글\n둘째 줄", guide: ["최대 25명", "단독 화장실"], caution: ["보증금 5만원", "금연"], tel: "25", person: "5000" });
    return same(st.sc, now) && st.saves.length === 4 && st.wrote.length === 1 && !Object.keys(fails).length && same(Object.keys(pages).sort(), ["공간", "낮타임 가격", "낮타임 정보", "시간당 가격"]) && pages["시간당 가격"].hours.월요일[0] === "16,000 원"; } }, (r) => r.played && still(r)],
  ["고치기: 그 사이 내용이 바뀌었거나 한도를 넘으면 그 화면은 저장하지 않고 까닭을 보냄", { auto: true, sc: startSc(), setup: MANUAL, play: async ({ st, until }) => {
    st.job = { at: "2027-01-05T03:00:00.000Z", items: [{ key: "한 줄 소개", from: "사장님이 본 소개", to: "새 소개" }, { key: "낮타임 상품명", from: "낮타임 예약하기", to: "가".repeat(18) }, { key: "낮타임 토요일", from: "110000", to: "120000" }] };
    if (!(await until(() => st.wrote?.length, 280))) return false; const { fails, pages } = st.wrote[0];
    return st.saves.length === 1 && st.sc.week[5] === 120000 && /바뀌어/.test(fails["한 줄 소개"]) && /17자/.test(fails["낮타임 상품명"]) && Object.keys(fails).length === 2 && pages.공간.fields[1].value === "옛 소개"; } }, (r) => r.played],
  ["고치기: 저장할 때 확인 창이 뜨면 취소하고 그 말을 보냄", { auto: true, sc: startSc(), ask: "if(confirm('검수를 다시 받을까요?'))send()", setup: MANUAL, play: async ({ st, until }) => {
    st.job = { at: "2027-01-05T03:00:00.000Z", items: [{ key: "공간명", from: "옛 이름", to: "새 이름" }] };
    return await until(() => st.wrote?.length, 200) && !st.saves && st.wrote[0].fails.공간명.includes("검수를 다시"); } }, (r) => r.played],
  ["네이버: 확인 창이 뜨면 취소하고 멈춤", { cells: [[N, "낮타임"]], save: "if(confirm('정말?'))fetch('/save?s=x')" }, (r) => still(r) && r.codes === "dialog" && Object.values(r.mem.fails)[0].detail.includes("정말?")],
  ["네이버: 저장이 안 먹으면 기록하지 않고 멈춤", { cells: [[N, "낮타임"]], broken: true }, (r) => r.log.length === 1 && !r.marks.length && r.codes === "notsaved"],
  ["저절로: 버튼 없이 시작해 막고, 자정까진 쉬고, admin 버튼을 누르면 또 함", { cells: [[N, "낮타임"]], auto: true, play: async ({ st, until }) => { const n = st.beats.length, v = st.visits; await until(() => st.beats.length > n, 70); const quiet = st.visits === v && !st.beats.slice(n).some((b) => b.state === "작업 중"); st.request = "2027-01-05T03:00:00.000Z"; return quiet && until((s) => s.mem?.handled === st.request && !s.busy, 80); } }, (r) => r.log.length === 1 && same(r.marks, ["네이버 낮타임 AI"]) && r.played && r.beats[0].state === "대기"],
  ["admin 로그인이 풀려 있으면 아무것도 안 하고 알림", { cells: [[N, "낮타임"]], adminOut: true }, (r) => still(r) && !r.visits && r.mem.login && r.mem.note.includes("로그인이 필요")],
  ["스클: 빈 낮은 종일로, 하루종일은 10~24로 막음", { cells: [[S, "낮타임"], [S, "하루종일"]], list: [["하루종일", "확", 0, 9, "김**"]] }, (r) => same(r.log, ["낮타임 2027-3-10 0~24 예약막기 장부#77", "하루종일 2027-3-10 10~24 예약막기 장부#77"]) && same(r.marks, [`${S} 낮타임 AI`, `${S} 하루종일 AI`])],
  ["스클: 시간당은 모자란 시간만 채움", { cells: [[S, "시간당", "0~9시, 18~24시"]], list: [["시간당", "추", 0, 9, "AI막기"], ["시간당", "확", 18, 20, "박**"]] }, (r) => r.log.length === 1 && r.log[0].startsWith("시간당 2027-3-10 20~24") && same(r.marks, [`${S} 시간당 0~9시, 18~24시 AI`])],
  ["스클: 이미 막힌 칸은 누가 막았는지 구분, 손님 예약은 그대로", { cells: [[S, "낮타임"], [S, "밤타임"], [S, "하루종일"]], list: [["낮타임", "추", 0, 24, "예약막기"], ["밤타임", "추", 0, 24, "사장"], ["하루종일", "확", 10, 24, "이**"]] }, (r) => !r.log.length && same(r.marks, [`${S} 낮타임 AI`, `${S} 밤타임 사장님`]) && r.codes === "customer"],
  ["스클: 저장이 안 먹으면 기록하지 않고 멈춤", { cells: day, broken: true }, (r) => r.log.length === 1 && !r.marks.length && r.codes === "notsaved"],
  ["스클: 로그인이 풀려 있으면 카카오 버튼만 누르고 이어서 함", { cells: day, kakao: "ok" }, (r) => r.log[0] === "카카오" && r.log.length === 2 && same(r.marks, [`${S} 낮타임 AI`])],
  ["스클: 카카오가 비밀번호를 물으면 사장님께 넘김", { cells: day, kakao: "stuck" }, (r) => same(r.log, ["카카오"]) && !r.marks.length && r.codes === "login" && r.beats.at(-1).state === "로그인 필요"],
  ["스클: 30분 단위 예약은 손대지 않고 수동을 권함", { cells: [[S, "시간당", "18:30~21시"]] }, (r) => still(r) && r.codes === "half"],
].filter(([n]) => n.includes(pick));
let turn = 0, bad = 0;
await Promise.all([...Array(4)].map(async () => {
  for (let i = turn++; i < cases.length; i = turn++) {
    const r = await scenario(cases[i][1], 20000 + Math.floor(Math.random() * 20000) + i).catch((e) => ({ error: e.message }));
    const ok = !r.error && r.ended && cases[i][2](r) && r.tabs.length === (cases[i][3] ?? 0);
    console.log(ok ? "통과" : "실패", cases[i][0]);
    if (!ok) { bad++; console.log(r); }
  }
}));
process.exit(bad ? 1 : 0);
