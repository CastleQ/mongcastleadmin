/**
 * 불러오기 실패를 빈 목록으로 삼키지 않는다. 삼키면 손님 달력이 전부 '가능', 매출이 0원으로 보인다.
 * 던지면 (site)/error.tsx 가 "불러오지 못했어요 · 다시 시도" 화면을 띄운다.
 */
export function must<T>(res: { data: T | null; error: { message: string } | null }): T | null {
  if (res.error) throw new Error(`불러오기 실패: ${res.error.message}`);
  return res.data;
}
