// 손으로 실행: 막을 칸을 보여 주고, y를 받은 뒤 막는다. (저절로 도는 것은 watch.mjs)
import { openAdmin, readCells, run } from "./core.mjs";
import { openNaver } from "./naver.mjs";
import { openSpace } from "./spacecloud.mjs";
import { ask, label, LOGS, onlyOne, say, startBrowser, Stop } from "./whale.mjs";

const results = new Map();

async function main() {
  if (!(await onlyOne())) throw new Stop("자동 맞추기 프로그램이 이미 돌고 있습니다. admin 달력 맞추기의 [지금 맞추기]를 눌러 주세요.");
  say("전용 웨일을 엽니다. (평소 쓰시는 웨일과 별개의 창입니다)");
  await startBrowser();
  const naver = await openNaver(), space = await openSpace(), admin = await openAdmin();
  const sites = { naver, space, admin };
  let left = [naver, space, admin];
  for (let i = 0; i < 4; i++) {
    // 한 탭씩 앞으로 꺼내서 연다 — admin은 뒤에 가려진 탭에선 내용을 그리지 않는다 (2026-12-30 마지막 확인에서 멈춤)
    const ok = [];
    for (const s of left) { await s.tab.front(); ok.push(await s.open()); }
    left = left.filter((_, k) => !ok[k]);
    if (!left.length || i === 3) break;
    await left[0].tab.front();
    say(`\n로그인이 필요합니다: ${left.map((s) => s.name).join(", ")}`);
    say("새로 열린 웨일 창의 탭에서 직접 로그인해 주세요. '로그인 상태 유지'가 보이면 켜 주세요.");
    if ((await ask("   로그인을 마쳤으면 Enter (그만두려면 n)")).toLowerCase() === "n") throw new Stop("로그인 전에 끝냈습니다.");
  }
  if (left.length) { await left[0].tab.record("화면을-못-엶", true); throw new Stop(`${left.map((s) => s.name).join(", ")} 화면을 열지 못했습니다.`); }
  for (const s of [naver, space, admin]) s.tab.armed = true;

  let { red, filled } = await readCells(sites);
  say(`\n막을 칸 ${red.length}개 (admin 달력 맞추기 기준)`);
  red.forEach((c, i) => {
    if (c.date !== red[i - 1]?.date) say(`\n  ${c.why}`);
    say(`   ${String(i + 1).padStart(2)}. ${label(c)}`);
  });
  say(`\n'예약으로 참' 칸 ${filled.length}개도 실제로 차 있는지 확인하고, 비어 있으면 막습니다.`);
  if (red.length) {
    const skip = (await ask("빼고 싶은 칸이 있으면 번호를 쓰고 Enter (예: 3 5). 없으면 그냥 Enter")).split(/[\s,]+/).filter(Boolean).map(Number);
    if (skip.some((x) => !Number.isInteger(x) || x < 1 || x > red.length)) throw new Stop("번호를 알아볼 수 없습니다. 아무것도 막지 않았습니다.");
    red = red.filter((_, i) => !skip.includes(i + 1));
  }
  if ((await ask(`${red.length}칸 막기와 ${filled.length}칸 확인을 시작할까요? 시작하려면 y 를 쓰고 Enter`)).toLowerCase() !== "y") throw new Stop("아무것도 막지 않고 끝냈습니다.");
  say("\n시작합니다. 끝날 때까지 웨일 창은 만지지 말아 주세요.");

  await run(sites, [...red, ...filled], results);
  await admin.tab.front();
  if (!(await admin.open())) throw new Stop("마지막에 admin 화면을 다시 열지 못했습니다.");
  say(`\nadmin을 새로 열어 확인: 아직 안 막은 칸 ${(await admin.cells()).filter((c) => !c.filled).length}개`);
  await admin.tab.record("admin-끝");
  say("끝까지 마쳤습니다.");
}

try {
  await main();
} catch (e) {
  say(`\n멈춤: ${e instanceof Stop ? e.message : `예상 못 한 오류 - ${e.message}`}`);
  process.exitCode = 1;
}
for (const [kind, list] of results) say(`\n[${kind}] ${list.length}칸\n  ${list.join("\n  ")}`);
say(`\n기록 폴더: ${LOGS}`);
say("이 창은 닫으셔도 됩니다. 클로드에게 '실행했어'라고 알려 주세요.");
process.exit();
