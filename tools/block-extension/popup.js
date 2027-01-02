import { clock, EVERY, getEvery, nextAt } from "./schedule.js";
import { el, item } from "./view.js";
import { readNaver } from "./naver-read.js";

const $ = (id) => document.getElementById(id);
$("every").append(...["10", "30", "60", "120", "300", "720", "midnight", "manual"].map((k) => new Option(EVERY[k], k)));
const draw = async () => {
  const { mem = {} } = await chrome.storage.local.get("mem");
  const { busy } = await chrome.storage.session.get("busy");
  const every = await getEvery(), next = nextAt(mem.last, every), list = Object.values(mem.fails ?? {}), fails = list.length;
  $("go").disabled = !!busy;
  $("go").textContent = busy ? (busy.endsWith("읽는 중") ? "읽는 중…" : "막는 중…") : "예약 막기";
  $("care").hidden = !busy;
  $("note").textContent = busy || mem.note || "아직 확인하지 않았어요.";
  $("fails").hidden = !fails;
  $("fails").textContent = `⚠️ 못 막은 ${fails}건 보기`;
  $("fails").className = list.some((f) => !f.choice || f.again) ? "dark" : ""; // 아직 고르지 않은 것이 있을 때만 진하게
  $("every").value = every;
  $("next").textContent = next === null ? "자동으로 하지 않아요. [예약 막기]를 누를 때만 막아요." : next <= Date.now() ? "1분 안에 확인을 시작해요." : `다음 자동막기: ${clock(next)}`;
  // 날짜마다 한 묶음. 날짜 없는 줄(플랫폼 전체의 문제)이 맨 위
  const rows = mem.rows ?? [], dates = [...new Set(rows.map((r) => r.date))].sort();
  $("out").replaceChildren(...dates.map((date) => item(date, el("div", "",
    ...rows.filter((r) => r.date === date).map((r) => el("div", "cell", el("span", "", el("b", "", r.name), ` ${r.platform}`), el("span", r.ok ? "ok" : "no", r.state)))))));
};
draw();
chrome.storage.onChanged.addListener(draw);
$("every").onchange = async () => {
  const every = $("every").value, toast = $("toast");
  await chrome.storage.local.set({ every });
  toast.textContent = "";
  void toast.offsetWidth; // 연달아 바꿔도 처음부터 다시 보이게
  if (every !== "manual") toast.textContent = "💡 이 시각에 PC와 브라우저가 켜져 있고, admin·플랫폼에 로그인되어 있어야 해요.";
};
$("toast").onanimationend = () => { $("toast").textContent = ""; };
$("go").onclick = () => chrome.runtime.sendMessage({ type: "run" });
$("fails").onclick = async () => { await chrome.runtime.sendMessage({ type: "fails" }); window.close(); };
$("read").onclick = async () => {
  $("read").disabled = true;
  $("readout").textContent = "읽는 중…";
  try {
    const { text, done, failed, skipped } = await readNaver();
    if (done) {
      const a = el("a"), url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
      a.href = url;
      a.download = "몽캐슬-네이버-읽기.txt";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
    $("readout").textContent = [done ? `화면 ${done}개를 다운로드 폴더에 저장했어요.` : "읽은 화면이 없어요. 네이버 수정 화면을 탭으로 열고 다시 눌러 주세요.", failed && `${failed}개는 못 읽었어요. 그 탭을 한 번씩 눌러 화면이 뜬 뒤 다시 눌러 주세요.`, skipped && `손님 정보가 있을 수 있는 ${skipped}개는 건너뛰었어요.`].filter(Boolean).join(" ");
  } catch (e) { $("readout").textContent = `읽지 못했어요: ${e.message}`; }
  $("read").disabled = false;
};
