// 두 화면(popup·fail)이 같이 쓰는 조각
export const el = (tag, className = "", ...kids) => { const e = Object.assign(document.createElement(tag), { className }); e.append(...kids); return e; };
/** 벽걸이 달력처럼 큰 날짜 */
const day = (date) => {
  const d = new Date(`${date}T00:00:00Z`);
  return el("div", "day", el("b", "", String(d.getUTCDate())), el("span", "", `${d.getUTCMonth() + 1}월 ${"일월화수목금토"[d.getUTCDay()]}`));
};
/** 날짜 + 내용 한 줄. 날짜가 없으면(플랫폼 전체의 문제) 내용만 */
export const item = (date, body) => date ? el("section", "item", day(date), body) : el("section", "item whole", body);
