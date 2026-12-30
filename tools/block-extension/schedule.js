// 자동으로 막는 간격
export const EVERY = { 10: "10분마다", 30: "30분마다", 60: "1시간마다", 120: "2시간마다", 300: "5시간마다", 720: "12시간마다", midnight: "자정마다", manual: "수동으로 하기" };
export const getEvery = async () => { const { every } = await chrome.storage.local.get("every"); return EVERY[every] ? String(every) : "midnight"; };
/** 마지막 확인 뒤 다음 자동 확인 시각(ms). 수동이면 null. 한 번도 안 했으면 지금 */
export const nextAt = (last, every) => {
  if (every === "manual") return null;
  if (!last) return Date.now();
  return every === "midnight" ? new Date(last).setHours(24, 0, 0, 0) : last + every * 60_000;
};
/** "오늘 23:10" 또는 "01/09 23:10" */
export const clock = (ms) => {
  const d = new Date(ms), two = (n) => String(n).padStart(2, "0");
  return `${d.toDateString() === new Date().toDateString() ? "오늘" : `${two(d.getMonth() + 1)}/${two(d.getDate())}`} ${two(d.getHours())}:${two(d.getMinutes())}`;
};
