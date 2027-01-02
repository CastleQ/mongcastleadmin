// admin의 [플랫폼과 비교하기]: 두 플랫폼의 수정 화면을 하나씩 뒤에서 열어 읽기만 한다. [저장]은 어디서도 누르지 않는다.
// 무슨 뜻인지는 여기서 풀지 않고 읽은 그대로 admin에 보낸다 (해석은 src/lib/platform-compare.ts).
import { readPage } from "./naver-read.js";
import { Fail } from "./reasons.js";
import { kakao } from "./space.js";
import { withTab } from "./tabs.js";

const NV = { 낮타임: 7966502, 밤타임: 7966534, 하루종일: 7968289 };
const SC = { 낮타임: 138265, 밤타임: 138457, 하루종일: 138470, 시간당: 138473 };
const place = (menu) => `https://new.smartplace.naver.com/bizes/place/12004310/details?bookingBusinessId=1718266&menu=${menu}`;
const item = (p, menu) => `https://partner.booking.naver.com/bizes/1718266/biz-items/${NV[p]}/${menu}`;
const space = (p, menu) => `https://partner.spacecloud.kr/space/81323/product/${SC[p]}/${menu}`;
/** [이름, 주소, 다 뜨면 보이는 글] */
export const PAGES = {
  스페이스클라우드: [
    ["공간", "https://partner.spacecloud.kr/space/basic_info?spaceId=81323", "예약 시 주의사항"],
    ...Object.keys(SC).map((p) => [`${p} 정보`, space(p, "basic_info"), "최대 수용인원"]),
    ...Object.keys(SC).map((p) => [`${p} 가격`, space(p, `price_info/${p === "시간당" ? "time" : "package"}`), "추가인원 요금 설정"]),
    ["밤타임 옵션", space("밤타임", "price_info"), "옵션수량"],
  ],
  네이버: [
    ["업체", place("basic"), "찾아오는 길 설명"],
    ["부가", place("additional"), "반려동물 동반이"],
    ...Object.keys(NV).flatMap((p) => [[`${p} 정보`, item(p, "detail"), "이용가능 연령을"], [`${p} 일정`, item(p, "schedules"), "예매 수량"], [`${p} 옵션`, item(p, "options"), "추가 옵션을 선택하세요"]]),
  ],
};

/** 시간당 가격은 요일마다 [수정하기] 창 안에만 보인다 → 열어서 읽고 X로 닫는다 */
async function readHours() {
  const out = {}, days = ["월요일", "화요일", "수요일", "목요일", "금요일", "토요일", "일요일", "공휴일"];
  const box = () => bk.all(".popup_wrap").find((x) => bk.vis(x) && x.querySelectorAll("input").length === 24);
  for (const day of days) {
    const b = bk.all("a,button").filter((x) => bk.vis(x) && bk.txt(x) === "수정하기").find((x) => {
      let row = x;
      while (row && bk.txt(row) === "수정하기") row = row.parentElement;
      return bk.txt(row) === `${day} 수정하기`;
    });
    b?.click();
    const p = b && await bk.until(() => { const x = box(); return x && bk.txt(x).includes(day) && [...x.querySelectorAll("input")].some((i) => i.value) && x; });
    if (!p) return { why: `${day} 시간당 가격 창을 열지 못함` };
    await bk.wait(500);
    out[day] = [...p.querySelectorAll("input")].map((i) => i.value);
    p.querySelector(".btn_pop_close")?.click();
    if (!(await bk.until(() => !box()))) return { why: `${day} 시간당 가격 창을 닫지 못함` };
  }
  return { out };
}

/** 화면이 다 뜰 때까지 기다렸다 읽는다 */
export async function settled(run, mark) {
  let last = "";
  for (let i = 0; i < 12; i++) { // 덜 뜬 화면을 읽지 않게: 기다리는 글이 있고 2초 사이 그대로일 때까지
    const { text, fields } = await run(readPage), now = text + JSON.stringify(fields);
    if (text.includes(mark) && now === last) return { text, fields };
    last = now;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Fail("slow", "화면을 다 받지 못함");
}

export const readOne = ([name, url, mark]) => withTab(url, async (run) => {
  const page = await settled(run, mark);
  if (name !== "시간당 가격") return page;
  const { out, why } = await run(readHours);
  if (why) throw new Fail("changed", why);
  return { ...page, hours: out };
});

/** 한 플랫폼 → { pages, stop }. 못 읽은 화면은 한 번 더 해 보고 까닭을 stop 에 적는다. 로그인·경고거나 3번 연속 안 되면 멈춘다 */
export async function readPlatform(platform, say) {
  const pages = {}, list = PAGES[platform];
  const lost = [];
  let missed = 0, asked = false, tried = -1;
  for (let i = 0; i < list.length; i++) {
    await say(`${platform} ${i + 1}/${list.length} 읽는 중`);
    try { pages[list[i][0]] = await readOne(list[i]); missed = 0; } catch (e) {
      if (e.code === "login" && platform === "스페이스클라우드" && !asked) { asked = true; if (await kakao()) { i--; continue; } }
      if (["login", "warn", "dialog", "drag"].includes(e.code)) return { pages, stop: e.message };
      if (tried !== i) { tried = i--; continue; }
      lost.push(`${list[i][0]} 화면 (${e.message})`);
      if (++missed >= 3) break;
    }
  }
  return { pages, stop: lost.join(", ") };
}
