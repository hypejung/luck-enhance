// 🎞️ 횡스크롤 사냥 화면: 사냥터별 장면 캡처(tools/test/out/scene-*.png) + 훅(피해 숫자·처치·보스) + 끄기 토글 확인
const env = require('./env.js');
const dev = require('./devlib.js');
const fs = require('fs');
const { chromium } = require(env.playwright);
const FLOORS = [0, 1, 9, 13, 16, 19, 22, 27, 31, 35, 39, 40, 45, 49, 51, 54, 56, 58, 59];
(async () => {
  fs.mkdirSync(__dirname + '/out', { recursive: true });
  const browser = await chromium.launch({ executablePath: env.chrome, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 760, height: 900 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route(env.firebase, r => r.fulfill({ status: 200, body: 'null' }));
  await page.goto(env.url); await page.waitForSelector('#floorbtns button'); await dev.unlock(page);
  await dev.run(page, () => { hideSyncModal(); S.unlocked = 60; S.auto = true; switchTab('hunt'); return true; });
  const shot = name => page.locator('#sceneCanvas').screenshot({ path: `${__dirname}/out/scene-${name}.png` });
  // 사냥터별 장면 — 무기 종류도 돌려가며 바꿔 본다
  const types = ['검', '활', '지팡이', '도끼', '창', '단검', '쌍검', '둔기'];
  for (let k = 0; k < FLOORS.length; k++) {
    const f = FLOORS[k];
    await dev.run(page, a => {
      const w = getEquipped(); w.type = a.type; w.grade = Math.min(6, a.k % 7); w.enhance = 10 + a.k;
      S.floor = a.f; spawnMonster(); renderFloorBtns(); renderFloorUI();
      return true;
    }, { f, type: types[k % types.length], k });
    await page.waitForTimeout(1300);
    await shot(`f${String(f + 1).padStart(2, '0')}`);
  }
  // 훅: 공격하면 피해 숫자, 처치하면 쓰러지는 몬스터 + 새 몬스터
  const hook = await dev.run(page, () => {
    S.floor = 0; spawnMonster();
    const before = { nums: scene.nums.length, mons: scene.mons.length };
    const hp0 = mon.hp, seq0 = scene.killSeq;
    mon.hp = BN.sub(mon.hp, 1); sceneOnAttack(hp0, seq0);
    const numAfter = scene.nums.length;
    handleKill();
    return { live: sceneLive(), numAdded: numAfter > before.nums, dying: scene.mons.some(m => m.dying && !m.leave), alive: !!sceneFront() };
  });
  await page.waitForTimeout(300);
  // 보스전: 보스가 들어오고 가장자리가 붉어진다
  await dev.run(page, () => { S.floor = 44; spawnMonster(); S.bossCooldowns = {}; startBossFight(); return true; });
  await page.waitForTimeout(1500);
  await shot('boss45');
  const boss = await dev.run(page, () => ({ active: bossFight.active, front: sceneFront() && sceneFront().boss }));
  await dev.run(page, () => { endBossFight(false); return { after: !bossFight.active }; });
  // 끄기 토글: 예전 이모지 화면으로
  const toggle = await dev.run(page, () => {
    $('sceneToggle').click();
    const off = $('sceneCanvas').style.display === 'none' && $('monemoji').style.display === '';
    $('sceneToggle').click();
    const on = $('sceneCanvas').style.display === '' && $('monemoji').style.display === 'none';
    return { off, on, saved: S.sideScene === true };
  });
  // 실제 틱 몇 초 + 휴대폰 폭
  await dev.run(page, () => { for (let i = 0; i < 100; i++) tick(0.1); return true; });
  await page.waitForTimeout(500);
  await page.locator('#monbox').screenshot({ path: `${__dirname}/out/scene-monbox.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);
  await page.locator('#tab-hunt').screenshot({ path: `${__dirname}/out/scene-mobile.png` });
  const mobile = await dev.run(page, () => ({ px: scene.px, w: $('sceneCanvas').clientWidth, noScroll: document.documentElement.scrollWidth <= window.innerWidth }));
  console.log(JSON.stringify({ hook, boss, toggle, mobile }), errors.length ? errors : 'no errors');
  await browser.close();
})();
