import test from "node:test";
import assert from "node:assert/strict";
import { placePopover } from "./popover.ts";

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
