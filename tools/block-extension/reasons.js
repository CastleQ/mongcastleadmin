// 막지 못한 이유 → 예상 원인·추천·이유 한 문장. 추천: next = 다음 루틴에 다시, manual = 사장님이 직접, skip = 무시하기.
// whole = 그 칸만이 아니라 플랫폼 전체의 문제 (남은 칸도 하지 않는다)
const REASONS = {
  slow: { cause: "인터넷이 느리거나 화면이 늦게 떴습니다.", pick: "next", why: "잠깐의 문제라 다시 하면 대부분 됩니다." },
  tab: { cause: "작업하던 탭이 도중에 닫혔습니다.", pick: "next", why: "탭만 닫히지 않으면 다시 할 수 있습니다." },
  drag: { cause: "웨일에서 탭을 끌고 있어 새 탭을 열지 못했습니다.", pick: "next", why: "탭을 놓고 [예약 막기]를 누르면 바로 다시 막습니다. 그냥 두시면 다음 루틴에 저절로 합니다.", whole: true },
  unsure: { cause: "저장을 눌렀지만 막혔는지 확인하지 못했습니다.", pick: "next", why: "다시 읽으면 막혔는지 알 수 있고, 두 번 막지는 않습니다." },
  record: { cause: "막기는 됐지만 admin에 기록하지 못했습니다.", pick: "next", why: "다음에 기록만 다시 하면 됩니다." },
  unknown: { cause: "원인을 알 수 없습니다.", pick: "next", why: "한 번은 다시 해 볼 만합니다." },
  customer: { cause: "그 시간에 손님 예약이 이미 있습니다.", pick: "skip", why: "중복 예약인지 확인하세요." },
  half: { cause: "30분 단위 예약인데, 스페이스클라우드는 1시간 단위로만 막을 수 있습니다.", pick: "manual", why: "몇 시까지 막을지 직접 정하셔야 합니다." },
  empty: { cause: "장부에는 시간당 예약이 있는데 달력이 비어 있습니다.", pick: "manual", why: "취소된 예약인지 확인하셔야 합니다." },
  changed: { cause: "사이트 화면이 평소와 다릅니다.", pick: "manual", why: "화면이 바뀌었다면 다시 해도 안 됩니다." },
  notsaved: { cause: "저장했는데도 막히지 않았습니다.", pick: "manual", why: "사이트가 저장을 받아 주지 않은 것 같습니다.", whole: true },
  many: { cause: "연속으로 3칸을 막지 못했습니다. 사이트 화면이 바뀌었을 수 있습니다.", pick: "manual", why: "화면이 바뀌었다면 다시 해도 안 됩니다.", whole: true },
  login: { cause: "로그인이 풀렸습니다.", pick: "next", why: "로그인만 해 두시면 다음 루틴에 저절로 막습니다.", whole: true },
  warn: { cause: "사이트가 경고나 보안 확인을 띄웠습니다.", pick: "manual", why: "계정 문제일 수 있으니 먼저 확인하세요.", whole: true },
  dialog: { cause: "예상하지 못한 확인 창이 떠서 [취소]를 눌렀습니다.", pick: "manual", why: "무엇을 묻는 창인지 확인하셔야 합니다.", whole: true },
};
/** n = 같은 이유로 연속 실패한 횟수. 세 번이면 '다시 하기'를 더 권하지 않는다 */
export const reason = (code, n = 1) => {
  const r = REASONS[code] ?? REASONS.unknown;
  return n >= 3 && r.pick === "next" && code !== "login" ? { ...r, pick: "manual", why: `같은 이유로 ${n}번 연속 실패해 다시 해도 어려워 보입니다.` } : r;
};
/** 웨일이 영어로 알려 준 오류 → 이유. 모르는 오류면 undefined */
export const known = (message) => [["drag", /cannot be edited right now/], ["slow", /error page|Failed to fetch|ERR_/], ["tab", /No tab|No frame|closed|removed/]].find(([, x]) => x.test(message))?.[0];
/** 막기 실패. detail = 화면에 덧붙일 자세한 말 */
export class Fail extends Error {
  constructor(code, detail = "") { super(detail || reason(code).cause); this.code = code; this.detail = detail; }
}
