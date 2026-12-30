// 막지 못한 것마다 이유를 보여 주고 어떻게 할지 고르게 한다. [알아서 하기] = 아직 고르지 않은 것을 모두 추천대로.
import { reason } from "./reasons.js";
import { clock, getEvery, nextAt } from "./schedule.js";
import { el, item } from "./view.js";

const button = (className, onclick, ...kids) => Object.assign(el("button", className, ...kids), { onclick });

async function draw() {
  const { mem = {} } = await chrome.storage.local.get("mem");
  const next = nextAt(mem.last, await getEvery());
  const tip = next === null ? "자동막기가 꺼져 있어 [예약 막기]를 누를 때 합니다" : `다음 자동막기: ${next <= Date.now() ? "1분 안" : clock(next)}`;
  const groups = {};
  for (const [key, f] of Object.entries(mem.fails ?? {})) {
    const r = reason(f.code, f.n), booked = f.code === "customer", said = el("p", "said");
    said.setAttribute("aria-live", "polite");
    const send = async (type, more = {}) => { const error = await chrome.runtime.sendMessage({ type, key, ...more }); if (error) said.textContent = error; };
    const names = booked ? { skip: "무시하기", manual: "중복 예약 확인하기" } : { next: "다음 루틴에 하기", manual: "지금 수동으로 막기" };
    // 진한 버튼 = 고른 것, 아직 안 골랐으면 추천
    const row = el("div", "row", ...Object.entries(names).map(([choice, name]) => {
      const b = button((f.choice ?? r.pick) === choice ? "dark" : "", () => send("pick", { choice }), f.choice === choice ? "✓ " : "", name);
      b.setAttribute("aria-pressed", f.choice === choice);
      if (choice === "next") b.dataset.tip = tip;
      b.setAttribute("aria-description", [r.pick === choice && "추천", b.dataset.tip].filter(Boolean).join(". "));
      return b;
    }));
    if (f.choice === "manual") {
      if (f.cell) said.append(booked ? "그대로 두려면 [무시하기]를, 직접 막으셨으면 오른쪽을 눌러 주세요. " : "열린 탭에서 직접 막으신 뒤 눌러 주세요. ", button("", () => send("done"), "막았어요"));
      else said.textContent = "열린 탭에서 확인하신 뒤, 다시 자동으로 막으려면 [다음 루틴에 하기]를 눌러 주세요.";
    }
    const why = el("p", "why", `⚠️ ${r.cause} ${r.why}`, f.detail ? el("span", "sub", f.detail.slice(0, 120)) : "");
    const title = f.code === "record" ? "막기는 됐지만 admin 기록이 실패했습니다" : `${f.platform}에서 예약 막기가 실패했습니다`;
    (groups[title] ??= []).push(item(f.cell?.date, el("div", "", el("h3", "", f.cell ? `${f.cell.product} ${f.cell.hours}` : "모든 칸"), why, row, said)));
  }
  const all = Object.entries(groups).map(([title, items]) => el("div", "", el("h2", "band", title), ...items));
  const auto = button("accent", async () => { if (await chrome.runtime.sendMessage({ type: "auto" }) === "") window.close(); }, "알아서 하기");
  auto.disabled = !Object.values(mem.fails ?? {}).some((f) => !f.choice);
  document.getElementById("out").replaceChildren(...(all.length ? [...all, el("div", "end", auto)] : [el("div", "none", el("h1", "", "막지 못한 것이 없습니다."), el("p", "", "이 창은 닫으셔도 됩니다."))]));
}
draw();
chrome.storage.onChanged.addListener(draw);
