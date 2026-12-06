// 7단계: admin '달력 맞추기'의 빨간 칸을 네이버·스페이스클라우드에서 막고, admin에 기록한다.
// 막을 칸은 계산하지 않는다 — admin 화면이 보여 주는 칸만 처리한다 (규칙은 docs/운영규칙.md 4-1).
// '예약으로 참' 칸도 실제로 차 있는지 보고, 비어 있으면 막는다 — 플랫폼에서 환불하고 장부로만 진행하는 예약이 있다 (2026-12-31 낮).
// 로그인 풀림·보안 확인·경고·저장 확인 실패면 바로 멈춘다.
import { openNaver } from "./naver.mjs";
import { openSpace } from "./spacecloud.mjs";
import { ALREADY, ask, CUSTOMER, label, LOGS, NEW, openTab, PAST, say, Skip, startBrowser, Stop } from "./whale.mjs";

const ADMIN = process.env.BLOCK_ADMIN ?? "https://mongcastleadmin.vercel.app";
const results = new Map();

async function openAdmin() {
  const tab = await openTab(`
    const val = (f, n) => f.querySelector('input[name="' + n + '"]')?.value;
    const form = (c, by) => [...document.querySelectorAll("form")].find((f) => ["date", "platform", "product", "hours"].every((k) => val(f, k) === c[k]) && val(f, "blocked_by") === by);`);
  const open = async () => {
    await tab.go(`${ADMIN}/calendar-match`);
    return tab.until(`return location.pathname === "/calendar-match" && document.body.innerText.includes("아직 안 막은 칸");`, 12);
  };
  return {
    name: "몽캐슬 admin", tab, open,
    /** 빨간 칸 + '예약으로 참' 칸 */
    cells: async () => {
      const p = await tab.run(`return { bad: ["장부를 못 읽었어요", "platform-blocks.sql"].find((t) => document.body.innerText.includes(t)),
        cells: [...document.querySelectorAll("section")].filter((s) => s.querySelector("h3 a")).flatMap((s) => {
          const why = [...s.querySelectorAll("h3 a")].map(txt).join(" / "), ids = [...s.querySelectorAll("h3 a")].map((a) => a.getAttribute("href").split("/").pop());
          const day = txt(s.querySelector("h3")).match(/^(\\d+)\\/(\\d+)/);
          return [...s.querySelectorAll("li")].map((li) => {
            const f = [...li.querySelectorAll("form")].find((x) => val(x, "blocked_by") === "AI");
            if (f) return { date: val(f, "date"), platform: val(f, "platform"), product: val(f, "product"), hours: val(f, "hours"), filled: false, why, ids };
            const m = txt(li).match(/^(\\S+)( .*)? \\(예약으로 참\\)$/);
            return m && { day: [+day[1], +day[2]], platform: txt(li.closest("div").querySelector("p")), product: m[1], hours: "", filled: true, why, ids };
          }).filter(Boolean);
        }) };`);
      if (p.bad) throw new Stop(`admin 화면에 안내가 떠 있습니다: ${p.bad}`);
      const today = new Date().toLocaleDateString("sv-SE");
      for (const c of p.cells) if (c.day) {
        const md = c.day.map((x) => String(x).padStart(2, "0")).join("-");
        const y = +today.slice(0, 4);
        c.date = `${md < today.slice(5) ? y + 1 : y}-${md}`; // 화면엔 해가 없다 — 오늘 이후 칸만 나온다
      }
      return p.cells;
    },
    /** 기록 버튼을 누르고, 그 칸의 버튼이 사라졌는지 본다 */
    mark: async (c, by) => {
      const k = JSON.stringify({ date: c.date, platform: c.platform, product: c.product, hours: c.hours });
      await tab.front();
      if (!(await tab.run(`const f = form(${k}, "${by}"); if (!f) return false; f.querySelector("button").click(); return true;`))) return false;
      return !!(await tab.until(`return document.body.innerText.includes("아직 안 막은 칸") && !form(${k}, "${by}");`, 10));
    },
  };
}

async function main() {
  say("전용 웨일을 엽니다. (평소 쓰시는 웨일과 별개의 창입니다)");
  await startBrowser();
  const naver = await openNaver(), space = await openSpace(), admin = await openAdmin();
  const sites = [naver, space, admin];
  let left = sites;
  for (let i = 0; i < 4; i++) {
    // 한 탭씩 앞으로 꺼내서 연다 — admin은 뒤에 가려진 탭에선 내용을 그리지 않는다 (2026-12-30 마지막 확인에서 멈춤)
    const ok = [];
    for (const s of left) { await s.tab.front(); ok.push(await s.open()); }
    left = left.filter((_, k) => !ok[k]);
    if (!left.length || i === 3) break;
    await left[0].tab.front();
    say(`\n로그인이 필요합니다: ${left.map((s) => s.name).join(", ")}`);
    say("새로 열린 웨일 창의 탭에서 직접 로그인해 주세요. '로그인 상태 유지'가 보이면 켜 주세요.");
    if ((await ask("   로그인을 마쳤으면 Enter (그만두려면 n)")).toLowerCase() === "n") throw new Stop("로그인 전에 끝냈습니다.");
  }
  if (left.length) { await left[0].tab.record("화면을-못-엶", true); throw new Stop(`${left.map((s) => s.name).join(", ")} 화면을 열지 못했습니다.`); }
  for (const s of sites) s.tab.armed = true;

  const all = await admin.cells();
  const siteOf = (c) => ({ 네이버: naver, 스페이스클라우드: space })[c.platform];
  if (all.some((c) => !/^\d{4}-\d\d-\d\d$/.test(c.date) || !siteOf(c)?.knows(c))) throw new Stop("admin 화면에서 모르는 칸을 읽었습니다.");
  let red = all.filter((c) => !c.filled);
  const filled = all.filter((c) => c.filled);
  say(`\n막을 칸 ${red.length}개 (admin 달력 맞추기 기준)`);
  red.forEach((c, i) => {
    if (c.date !== red[i - 1]?.date) say(`\n  ${c.why}`);
    say(`   ${String(i + 1).padStart(2)}. ${label(c)}`);
  });
  say(`\n'예약으로 참' 칸 ${filled.length}개도 실제로 차 있는지 확인하고, 비어 있으면 막습니다.`);
  if (red.length) {
    const skip = (await ask("빼고 싶은 칸이 있으면 번호를 쓰고 Enter (예: 3 5). 없으면 그냥 Enter")).split(/[\s,]+/).filter(Boolean).map(Number);
    if (skip.some((x) => !Number.isInteger(x) || x < 1 || x > red.length)) throw new Stop("번호를 알아볼 수 없습니다. 아무것도 막지 않았습니다.");
    red = red.filter((_, i) => !skip.includes(i + 1));
  }
  if ((await ask(`${red.length}칸 막기와 ${filled.length}칸 확인을 시작할까요? 시작하려면 y 를 쓰고 Enter`)).toLowerCase() !== "y") throw new Stop("아무것도 막지 않고 끝냈습니다.");
  say("\n시작합니다. 끝날 때까지 웨일 창은 만지지 말아 주세요.");

  const missed = new Map();
  const cells = [...red, ...filled].sort((a, b) => a.platform.localeCompare(b.platform)); // 네이버 먼저
  for (const [i, c] of cells.entries()) {
    const site = siteOf(c);
    const put = (kind, note = "") => { results.set(kind, [...(results.get(kind) ?? []), label(c) + note]); say(`  ${i + 1}/${cells.length} ${label(c)}: ${kind}${note}`); };
    try {
      await site.tab.front();
      const r = await site.handle(c);
      missed.set(site, 0);
      if (r.state === PAST) put("이미 지난 시간이라 그대로 둠");
      else if (c.filled) put(r.state === NEW ? "장부엔 예약이 있는데 플랫폼은 비어 있어 막음" : "예약으로 찬 것 확인");
      else if (r.state === CUSTOMER) put("플랫폼에 손님 예약이 이미 있어 그대로 둠 (중복 예약인지 확인 필요)");
      else if (await admin.mark(c, r.by)) put(r.state === ALREADY ? "이미 막혀 있어 기록만 함" : "새로 막음");
      else { await admin.tab.record(`${c.date}-${c.product}-기록실패`, true); put("막혔지만 admin 기록 실패"); }
    } catch (e) {
      if (!(e instanceof Skip)) throw e;
      await site.tab.record(`${c.platform}-${c.date}-${c.product}-못읽음`, true);
      put("확인 못 해 그대로 둠", ` (${e.message})`);
      missed.set(site, (missed.get(site) ?? 0) + 1);
      if (missed.get(site) >= 3) throw new Stop(`${site.name}에서 연속 3칸을 처리하지 못했습니다. 화면이 바뀌었을 수 있습니다.`);
    }
  }
  await admin.tab.front();
  if (!(await admin.open())) throw new Stop("마지막에 admin 화면을 다시 열지 못했습니다.");
  say(`\nadmin을 새로 열어 확인: 아직 안 막은 칸 ${(await admin.cells()).filter((c) => !c.filled).length}개`);
  await admin.tab.record("admin-끝");
  say("끝까지 마쳤습니다.");
}

try {
  await main();
} catch (e) {
  say(`\n멈춤: ${e instanceof Stop ? e.message : `예상 못 한 오류 - ${e.message}`}`);
  process.exitCode = 1;
}
for (const [kind, list] of results) say(`\n[${kind}] ${list.length}칸\n  ${list.join("\n  ")}`);
say(`\n기록 폴더: ${LOGS}`);
say("이 창은 닫으셔도 됩니다. 클로드에게 '실행했어'라고 알려 주세요.");
process.exit();
