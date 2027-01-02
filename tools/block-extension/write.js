// admin에서 사장님이 고른 것만 스페이스클라우드 수정 화면에 적고 저장한다. 사진은 건드리지 않는다.
// 지금 값이 사장님이 본 값(from)과 다르면 그 화면은 저장하지 않는다. 됐는지는 새로 열어 읽은 값으로 admin이 판정한다.
import { PAGES, readOne, settled } from "./read.js";
import { Fail } from "./reasons.js";
import { kakao } from "./space.js";
import { wait, withTab } from "./tabs.js";

const pageOf = (key) => (/^(공간|한 줄|시설|예약)/.test(key) ? "공간" : `${key.split(" ")[0]} ${/(상품명|소개|최대인원)$/.test(key) ? "정보" : "가격"}`);

/** 화면 안에서 돈다: 칸을 채우기까지만. 맨 아래 [저장]은 누르지 않는다. 답: 못 한 까닭, 다 했으면 "" */
async function fill(items) {
  const EN = { 월요일: "monday", 화요일: "tuesday", 수요일: "wednesday", 목요일: "thursday", 금요일: "friday", 토요일: "saturday", 일요일: "sunday", 공휴일: "holiday" };
  const q = (id) => document.getElementById(id), num = (s) => s.replace(/\D/g, "");
  const stop = (why) => { throw new Error(why); };
  const moved = () => stop("그 사이 플랫폼에서 내용이 바뀌어 손대지 않음");
  const put = async (e, from, to, read = (s) => s.trim()) => {
    if (!e) stop("적을 칸을 찾지 못함");
    if (read(e.value) === to) return;
    if (read(e.value) !== from) moved();
    if (e.maxLength > 0 && to.length > e.maxLength) stop(`${e.maxLength}자를 넘음`);
    e.focus(); bk.set(e, to); await bk.wait(300);
    e.blur(); await bk.wait(200);
    if (read(e.value) !== to) stop("입력한 값이 화면과 다름");
  };
  /** 가격 창을 열어 고치고 창의 [저장]을 누른다 */
  const popup = async (button, ready, edit) => {
    button?.click();
    const p = button && await bk.until(() => bk.all(".popup_wrap").find((x) => bk.vis(x) && ready(x)));
    if (!p) stop("가격 창을 열지 못함");
    await bk.wait(500);
    await edit(p);
    [...p.querySelectorAll("a,button")].find((x) => bk.txt(x) === "저장")?.click();
    const open = () => bk.all(".popup_wrap").filter(bk.vis);
    // 패키지 창은 저장하면 "시간대를 바꿨으면 예외 날짜 가격을 새로 등록하라"는 안내가 늘 뜬다. 시간대는 바꾸지 않으니 [확인]만 누른다
    const closed = () => { const note = open().find((x) => !x.querySelector("input") && /예외 날짜 가격/.test(bk.txt(x))); [...(note?.querySelectorAll("a,button") ?? [])].find((b) => bk.txt(b) === "확인")?.click(); return !open().length; };
    if (!(await bk.until(closed, 10))) stop(`가격 창이 저장되지 않음: ${open().filter((x) => !x.querySelector("input")).map(bk.txt).join(" ").slice(0, 100)}`);
  };
  /** 번호 붙은 안내 줄: 다른 줄만 고치고, 모자라면 더하고, 남으면 뒤에서부터 지운다 */
  const lines = async (id, from, to) => {
    let box = q(id);
    const btn = (t) => [...box.querySelectorAll("button")].filter((b) => bk.txt(b) === t);
    while (box && !btn("삭제").length) box = box.parentElement;
    if (!box) stop("안내 줄을 찾지 못함");
    const rows = () => [...box.innerText.matchAll(/^\d+\.(.+)$/gm)].map((m) => m[1].replace(/수정삭제$/, "").trim());
    if (rows().join("\n") === to) return;
    if (rows().join("\n") !== from) moved();
    const had = from.split("\n"), want = to.split("\n");
    for (const [i, line] of want.entries()) {
      if (had[i] === line) continue;
      if (i < had.length) {
        btn("수정")[i].click();
        await put(await bk.until(() => box.querySelector(`input:not(#${id})`)), had[i], line);
        btn("저장")[0]?.click();
      } else { await put(q(id), "", line); btn("추가")[0]?.click(); }
      if (!(await bk.until(() => rows()[i] === line))) stop(`안내 ${i + 1}번째 줄을 바꾸지 못함`);
    }
    for (let i = had.length - 1; i >= want.length; i--) { btn("삭제")[i].click(); if (!(await bk.until(() => rows().length === i))) stop("남는 안내 줄을 지우지 못함"); }
  };
  try {
    const week = [];
    for (const { key, from, to } of items) {
      const [product, what] = key.split(" ");
      const inputs = bk.all("input").filter(bk.vis), base = inputs.findIndex((e) => e.type === "number" && e.id === "exc_person");
      if (key === "공간명") await put(q("space_name"), from, to);
      else if (key === "한 줄 소개") await put(q("space_intro"), from, to);
      else if (what === "소개") await put(q("space_text"), from, to);
      else if (key === "시설 안내") await lines("space_guide", from, to);
      else if (key === "예약 시 주의사항") await lines("space_rsv_caution", from, to);
      else if (what === "상품명") await put(q("prdNm"), from, to);
      else if (what === "최대인원") { const tel = bk.all("input[type=tel]"); await put(tel.length === 4 && tel[3], from, to, num); }
      else if (what === "기준인원") await put(inputs[base], from, to, num);
      else if (what === "추가요금") await put(base >= 0 && inputs[base + 1], from, to, num);
      else if (product !== "시간당" && EN[what]) week.push({ en: EN[what], from, to });
      else if (EN[what]) {
        const b = bk.all("a,button").filter((x) => bk.vis(x) && bk.txt(x) === "수정하기").find((x) => { let row = x; while (row && bk.txt(row) === "수정하기") row = row.parentElement; return bk.txt(row) === `${what} 수정하기`; });
        const box = (p) => [...p.querySelectorAll("input")];
        await popup(b, (p) => box(p).length === 24 && bk.txt(p).includes(what) && box(p).some((i) => i.value), async (p) => {
          const a = from.split(","), z = to.split(",");
          if (box(p).some((e, h) => num(e.value) !== a[h] && num(e.value) !== z[h])) moved();
          // 0시 칸을 바꾸면 아래 칸이 모두 같은 금액으로 채워진다 → 위에서부터 다 적고 마지막에 24칸을 함께 확인한다
          for (let h = 0; h < 24; h++) { const e = box(p)[h]; if (num(e.value) !== z[h]) { e.focus(); bk.set(e, z[h]); e.blur(); if (!h) await bk.wait(400); } }
          await bk.wait(400);
          if (box(p).some((e, h) => num(e.value) !== z[h])) stop("입력한 값이 화면과 다름");
        });
      } else stop("모르는 칸");
    }
    if (week.length) {
      if (q("PkgUit_1_pkg_lb_monday")) stop("패키지가 둘 이상이라 손대지 않음");
      await popup(bk.all("a,button").find((x) => bk.vis(x) && bk.txt(x) === "수정"), (p) => p.querySelector("#popup_default_pkg_lb_monday")?.value, async (p) => {
        for (const w of week) await put(p.querySelector(`#popup_default_pkg_lb_${w.en}`), w.from, w.to, num);
      });
      if (!week.every((w) => num(q(`PkgUit_0_pkg_lb_${w.en}`)?.value ?? "") === w.to)) stop("가격 창의 값이 화면에 들어가지 않음");
    }
    return "";
  } catch (e) { return e.message; }
}

const writeOne = ([, url, mark], items) => withTab(url, async (run, press) => {
  await settled(run, mark);
  const why = await run(fill, items);
  if (why !== "") throw new Fail("changed", why ?? "화면이 도중에 바뀜");
  await press(() => { const b = bk.all("a,button").filter((x) => bk.vis(x) && !x.closest(".popup_wrap") && bk.txt(x) === "저장").at(-1); b?.click(); return !!b; }, "[저장]을 찾지 못함");
  const asked = await run(() => globalThis.bk?.all(".popup_wrap,[role=dialog]").filter(bk.vis).map(bk.txt).join(" ").slice(0, 200));
  if (asked) throw new Fail("dialog", `저장한 뒤 창이 떴어요: ${asked}`);
  await wait(5000); // 저장이 10초 가까이 걸리는 화면이 있다. 일찍 닫거나 다시 읽으면 옛 값이 보인다
});

/** 고른 것들 → { pages: 저장한 뒤 새로 읽은 화면, fails: { 칸: 까닭 } }. 로그인·경고면 남은 화면은 하지 않는다 */
export async function writeSpace(items, say) {
  const pages = {}, fails = {}, groups = Object.entries(Object.groupBy(items, (i) => pageOf(i.key)));
  let halt = "";
  for (const [n, [name, list]] of groups.entries()) {
    await say(`스페이스클라우드 ${n + 1}/${groups.length} 고치는 중`);
    const page = PAGES.스페이스클라우드.find(([x]) => x === name);
    let why = halt;
    for (let again = false; !halt; again = true) {
      try { await writeOne(page, list); } catch (e) {
        if (e.code === "login" && !again && await kakao()) continue;
        why = e.message;
        if (["login", "warn", "drag"].includes(e.code)) halt = why;
      }
      break;
    }
    if (why) for (const i of list) fails[i.key] = why;
    if (!halt) await readOne(page).then((p) => { pages[name] = p; }, () => {});
  }
  return { pages, fails };
}
