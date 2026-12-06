// 예약 화면 안에 먼저 넣는 공용 도구 (bk). 화면을 읽고 누르는 일은 모두 이 안에서 한다.
globalThis.bk ??= (() => {
  const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const txt = (e) => (e?.innerText || e?.textContent || "").replace(/\s+/g, " ").trim();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** f 가 참이 될 때까지 기다린다. 가려진 탭은 시계가 1초 단위로 느려진다 */
  const until = async (f, sec = 6) => {
    for (const end = Date.now() + sec * 1000; ;) {
      const r = f();
      if (r) return r;
      if (Date.now() > end) return null;
      await wait(300);
    }
  };
  const set = (e, v) => {
    const P = { SELECT: HTMLSelectElement, INPUT: HTMLInputElement, TEXTAREA: HTMLTextAreaElement }[e.tagName].prototype;
    Object.getOwnPropertyDescriptor(P, "value").set.call(e, v);
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const all = (s) => [...document.querySelectorAll(s)];

  // ---- 네이버 설정 창 ----
  const panel = () => {
    const b = all("button,a").filter((e) => vis(e) && txt(e) === "설정변경");
    let p = b.length === 1 ? b[0] : null;
    while (p && !(p.innerText || "").includes("예약상태")) p = p.parentElement;
    if (!p || p === document.body || p === document.documentElement) return null;
    // 맨 위 탭에도 '예약불가' 글자가 있다 → '예약상태' 이름표가 든 줄 안에서만 찾는다
    let g = [...p.querySelectorAll("*")].find((e) => !e.children.length && txt(e) === "예약상태");
    while (g && g !== p && !g.querySelector("button")) g = g.parentElement;
    if (!g || g === p) return null;
    const el = g.querySelector("button");
    return { p, g, el, save: b[0], now: txt(el) };
  };

  // ---- 스페이스클라우드 달력 ----
  const next = () => all("a.btn_next").find(vis);
  const month = (e) => { const m = (e?.innerText || "").match(/(20\d\d)\.\s*(\d{1,2})/); return m ? +m[1] * 12 + +m[2] - 1 : 0; };
  const mini = () => { let b = all("a.btn_month_next").find(vis); while (b && !b.querySelector("td")) b = b.parentElement; return b; };
  const day = (e) => +txt(e.querySelector("span.date"));
  /** 앞뒤 달 날짜도 함께 보이므로 첫 '01'부터 센다 */
  const cell = (d) => { const t = all("td").filter((e) => vis(e) && e.querySelector("span.date")); const x = t[t.findIndex((e) => day(e) === 1) + d - 1]; return x && day(x) === d ? x : null; };
  /** 이 조건에 맞는 가장 안쪽 상자 */
  const box = (f) => all("div,section,article,dl").filter((e) => vis(e) && f(txt(e))).at(-1);
  const loads = () => performance.getEntriesByType("resource").filter((r) => /xmlhttprequest|fetch/.test(r.initiatorType)).length;

  return { vis, txt, wait, until, set, all, panel, next, month, mini, cell, box, loads };
})();
