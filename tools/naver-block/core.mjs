// 공용 순서: admin '달력 맞추기'에서 칸을 읽고 → 네이버·스페이스클라우드에서 막고 → admin에 기록한다.
// 막을 칸은 계산하지 않는다 — admin 화면이 보여 주는 칸만 처리한다 (규칙은 docs/운영규칙.md 4-1).
// '예약으로 참' 칸도 실제로 차 있는지 보고, 비어 있으면 막는다 — 플랫폼에서 환불하고 장부로만 진행하는 예약이 있다 (2026-12-31 낮).
// 로그인 풀림·보안 확인·경고·저장 확인 실패면 바로 멈춘다.
import { ALREADY, CUSTOMER, label, NEW, openTab, PAST, say, Skip, Stop } from "./whale.mjs";

const ADMIN = process.env.BLOCK_ADMIN ?? "https://mongcastleadmin.vercel.app";

export async function openAdmin() {
  const tab = await openTab(`
    const val = (f, n) => f.querySelector('input[name="' + n + '"]')?.value;
    const form = (c, by) => [...document.querySelectorAll("form")].find((f) => ["date", "platform", "product", "hours"].every((k) => val(f, k) === c[k]) && val(f, "blocked_by") === by);`);
  const open = async () => {
    await tab.go(`${ADMIN}/calendar-match`);
    return tab.until(`return location.pathname === "/calendar-match" && document.body.innerText.includes("아직 안 막은 칸");`, 12);
  };
  return {
    name: "몽캐슬 admin", tab, open,
    /** 1분 신호: 상태를 알리고 [지금 맞추기]를 누른 시각을 받는다. 로그인이 풀렸으면 null */
    beat: async (status) => {
      const at = await tab.run(`return location.origin === "${ADMIN}" ? "admin" : location.protocol.startsWith("http") ? "login" : "";`);
      if (at === "login") return null; // 사장님이 구글 로그인 중일 수 있다 → 화면을 옮기지 않는다
      if (!at) await open();
      return tab.run(`const r = await fetch("/api/block-run", { method: "POST", headers: { "Content-Type": "application/json" }, body: ${JSON.stringify(JSON.stringify(status))} });
        if (r.redirected || r.status === 401 || location.origin !== "${ADMIN}") return null;
        if (!r.ok) throw new Error("admin 신호 실패 " + r.status);
        return { request: (await r.json()).request };`);
    },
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
      if (!(await tab.run(`const f = form(${k}, "${by}"); if (!f) return false; f.querySelector("button").click(); return true;`))) return false;
      return !!(await tab.until(`return document.body.innerText.includes("아직 안 막은 칸") && !form(${k}, "${by}");`, 10));
    },
  };
}

/** 칸마다 읽기 → 막기 → 확인 → 기록. 결과별 칸 목록을 results 에 쌓는다 */
export async function run({ naver, space, admin }, cells, results) {
  const siteOf = (c) => (c.platform === "네이버" ? naver : space);
  cells = [...cells].sort((a, b) => a.platform.localeCompare(b.platform)); // 네이버 먼저
  const missed = new Map();
  for (const [i, c] of cells.entries()) {
    const site = siteOf(c);
    const put = (kind, note = "") => { results.set(kind, [...(results.get(kind) ?? []), label(c) + note]); say(`  ${i + 1}/${cells.length} ${label(c)}: ${kind}${note}`); };
    try {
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
}

/** admin 칸 읽기 + 모르는 칸이 섞이면 멈춤 */
export async function readCells({ naver, space, admin }) {
  const all = await admin.cells();
  if (all.some((c) => !/^\d{4}-\d\d-\d\d$/.test(c.date) || !{ 네이버: naver, 스페이스클라우드: space }[c.platform]?.knows(c))) throw new Stop("admin 화면에서 모르는 칸을 읽었습니다.");
  return { red: all.filter((c) => !c.filled), filled: all.filter((c) => c.filled) };
}
