const GAP = 8; // 화면 끝과 띄울 최소 간격(px)

/**
 * 달력 칸의 설명 창을 칸 아래·위 어디에 띄울지. 아래가 기본이고, 아래에 다 안 들어가면서 위가 더 넓을 때만 위로.
 * 어느 쪽에도 다 안 들어가면 maxHeight 로 줄여 창 안에서 굴려 보게 한다 (다 들어가면 null).
 */
export function placePopover(boxTop: number, boxBottom: number, height: number, viewHeight: number): { up: boolean; maxHeight: number | null } {
  const above = boxTop - GAP;
  const below = viewHeight - boxBottom - GAP;
  const up = height > below && above > below;
  const room = up ? above : below;
  return { up, maxHeight: height > room ? Math.max(room, 0) : null };
}
