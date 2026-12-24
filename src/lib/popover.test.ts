import test from "node:test";
import assert from "node:assert/strict";
import { placePopover, shiftIntoView } from "./popover.ts";

test("아래에 다 들어가면 아래 (위가 더 넓어도)", () => {
  assert.deepEqual(placePopover(500, 520, 100, 900), { up: false, maxHeight: null });
});

test("맨 아랫줄: 아래가 모자라면 위로", () => {
  assert.deepEqual(placePopover(800, 820, 150, 917), { up: true, maxHeight: null });
});

test("아래가 모자라도 위가 더 좁으면 아래에 두고 높이를 줄인다", () => {
  assert.deepEqual(placePopover(100, 120, 400, 400), { up: false, maxHeight: 272 });
});

test("위로 띄워도 넘치면 위 공간만큼 줄인다", () => {
  assert.deepEqual(placePopover(300, 320, 500, 400), { up: true, maxHeight: 292 });
});

test("shiftIntoView: 오른쪽·왼쪽으로 나간 만큼만 안으로, 다 보이면 0", () => {
  assert.equal(shiftIntoView(174, 430, 390), -48);
  assert.equal(shiftIntoView(-20, 236, 390), 28);
  assert.equal(shiftIntoView(50, 306, 390), 0);
  assert.equal(shiftIntoView(20, 500, 390), -12); // 화면보다 넓은 창
});
