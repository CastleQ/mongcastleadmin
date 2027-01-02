// 사장님이 열어 둔 네이버 수정 화면을 읽기만 한다. 누르거나 적는 일은 하지 않고, 결과는 이 PC의 파일로만 남긴다.
const SITES = ["https://new.smartplace.naver.com/*", "https://partner.booking.naver.com/*"];
const PEOPLE = /booking-list|booking-calendar|customer|review|statistic|talk/i; // 손님 정보가 나오는 화면은 건너뛴다

/** 전화·계좌·사업자 번호, 이메일, 비밀번호 뒤의 숫자는 파일에 남기지 않는다 */
export const mask = (t) => t
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "(가림)")
  .replace(/(?<![\d-])(?!(?:19|20)\d\d-\d\d?-\d\d?(?!\d))\d{2,6}-\d{2,6}-\d{2,8}(?:-\d+)*/g, "(가림)")
  .replace(/(?<!\d)01[016789]\d{7,8}(?!\d)/g, "(가림)")
  .replace(/((?:비밀번호|비번|암호|도어락|출입|계좌|password)[^\d\n]{0,20})[\d*#][\d*# -]{2,}/gi, "$1(가림)");

/** 화면 안에서 돈다: 보이는 글을 차례대로, 입력 칸은 이름·글자 수 제한·값과 함께 */
export function readPage() {
  const out = [], fields = [], BLOCK = /^(DIV|P|LI|TR|H\d|SECTION|LABEL|BUTTON|DT|DD|UL|TABLE)$/;
  const walk = (n) => {
    if (n.nodeType === 3) { out.push(n.data.replace(/\s+/g, " ")); return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|SVG)$/i.test(n.tagName)) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName)) {
      if (/^(hidden|password|file)$/.test(n.type)) return;
      const value = /^(checkbox|radio)$/.test(n.type) ? (n.checked ? "켜짐" : "꺼짐") : n.tagName === "SELECT" ? n.selectedOptions[0]?.text : n.value;
      if (!/^(checkbox|radio)$/.test(n.type)) fields.push({ type: n.type, id: n.id, name: n.name, hint: n.placeholder ?? "", value: value ?? "" });
      const about = [n.type, n.id && `id=${n.id}`, n.name && `name=${n.name}`, n.maxLength > 0 && `최대=${n.maxLength}`, n.placeholder && `안내=${n.placeholder}`, n.disabled && "잠김", n.checkVisibility() || "숨음"].filter((x) => x && x !== true);
      out.push(`\n[칸 ${about.join(" ")}] ${value ?? ""}\n`);
      return;
    }
    if (!n.checkVisibility()) { if (n.querySelector("input,textarea,select")) n.querySelectorAll("input,textarea,select").forEach(walk); return; }
    const on = ["aria-checked", "aria-selected", "aria-pressed", "aria-expanded"].filter((a) => n.hasAttribute(a)).map((a) => `${a.slice(5)}=${n.getAttribute(a)}`);
    if (on.length) out.push(`\n{${on.join(" ")}} `);
    (n.shadowRoot ?? n).childNodes.forEach(walk);
    if (n.tagName === "BR" || BLOCK.test(n.tagName)) out.push("\n");
  };
  walk(document.body);
  return { url: location.href, fields, text: out.join("").replace(/[ \t]*\n\s*/g, "\n").trim() };
}

/** 열린 탭마다 안쪽 틀까지 읽는다 → { text, done, failed, skipped } */
export async function readNaver() {
  const parts = [];
  let done = 0, failed = 0, skipped = 0;
  for (const t of await chrome.tabs.query({ url: SITES })) {
    if (PEOPLE.test(new URL(t.url).pathname)) { skipped++; continue; }
    try {
      if (t.discarded) throw new Error("잠든 탭");
      const frames = (await chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, func: readPage })).map((f) => f.result).filter((f) => f?.text && !PEOPLE.test(new URL(f.url, t.url).pathname));
      if (!frames.length) throw new Error("빈 화면");
      parts.push(...frames.map((f) => `##### ${f.url}\n${f.text}`));
      done++;
    } catch (e) { failed++; parts.push(`##### 못 읽음 ${t.url}\n${e.message}`); }
  }
  return { text: mask(parts.join("\n\n")), done, failed, skipped };
}
