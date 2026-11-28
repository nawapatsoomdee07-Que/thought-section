const { chromium } = require('playwright');
const OUT = '/home/user/app/screens';
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(m.text()); });
  const ws = () => page.evaluate(() => JSON.parse(localStorage.getItem('thought-section:v1')).state.ws);
  const shot = async n => { await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/${n}.png` }); };
  await page.goto('file:///home/user/app/dist/index.html');
  await page.evaluate(() => localStorage.setItem('thought-section:v1', JSON.stringify({ state: { tourDone: true }, version: 0 })));
  await page.reload(); await page.waitForTimeout(500);
  await page.getByText('เปิดตัวอย่าง').first().click(); await page.waitForTimeout(2500);
  await shot('a01-axon');

  // ชี้ = เห็นเส้นของก้อนนั้น
  await page.locator('.tl', { hasText: 'คลังรูปหน้างาน' }).hover(); await page.waitForTimeout(300);
  ok(await page.locator('.tl.hov').count() === 1, 'ชี้ความคิดแล้วป้ายเด่นขึ้น');
  await shot('a02-hover');
  await page.mouse.move(5, 300);

  // โฟกัสทั้งสาย
  await page.locator('.tl', { hasText: 'ถอดปริมาณ BOQ' }).click(); await page.waitForTimeout(300);
  const directDim = await page.locator('.tl.dim').count();
  await page.getByRole('button', { name: 'ทั้งสาย' }).click(); await page.waitForTimeout(300);
  const chainDim = await page.locator('.tl.dim').count();
  ok(chainDim < directDim, `ทั้งสาย เห็นมากกว่าเชื่อมตรง (จาง ${directDim} → ${chainDim})`);
  await shot('a03-chain');
  await page.getByRole('button', { name: 'เชื่อมตรง' }).click();
  await page.keyboard.press('Escape');

  // มุมกล้อง
  await page.getByRole('button', { name: 'มองบน' }).click(); await shot('a04-top');
  await page.getByRole('button', { name: 'มองหน้า' }).click(); await shot('a05-front');
  await page.getByRole('button', { name: 'ภาพรวม', exact: true }).first().click(); await page.waitForTimeout(800);

  // เชื่อมใน 3D: มาตรฐานตั้งชื่อไฟล์แบบ (Function) → ระบบบริหารโครงการ (Program)
  const before = (await ws()).links.length;
  await page.locator('.tl', { hasText: 'มาตรฐานตั้งชื่อไฟล์แบบ' }).click();
  await page.getByRole('button', { name: '+ เชื่อมในภาพ 3D' }).click();
  ok(await page.locator('.axon-action.on').isVisible(), 'เข้าโหมดเชื่อมใน 3D');
  await shot('a06-linkmode');
  await page.locator('.tl', { hasText: 'ระบบบริหารโครงการก่อสร้าง' }).click(); await page.waitForTimeout(200);
  ok(await page.locator('.picker').isVisible(), 'คลิกปลายทางแล้วเลือกประเภทเส้น');
  await page.keyboard.press('3'); await page.waitForTimeout(300);
  const w = await ws();
  ok(w.links.length === before + 1 && w.links.at(-1).type === 'handoff', 'สร้างเส้นข้ามชั้นใน 3D ได้');
  await page.keyboard.press('Escape');

  // ซ่อนชั้น + กรองเส้น
  await page.getByRole('button', { name: /ตัวกรอง/ }).click();
  await page.locator('.axon-tools .pill', { hasText: 'Workflow' }).click(); await page.waitForTimeout(300);
  ok(!(await page.locator('.tl', { hasText: 'รับของเข้าหน้างาน' }).count()), 'ซ่อนชั้น Workflow แล้วความคิดในชั้นนั้นหาย');
  await page.locator('.axon-tools .pill', { hasText: 'ส่งข้อมูล' }).click();
  await shot('a07-filtered');
  await page.getByRole('button', { name: 'แสดงทั้งหมด' }).click();

  // หมุนรอบตัวได้ (มุมใต้แผ่น)
  const box = await page.locator('.view.axon canvas').boundingBox();
  await page.mouse.move(box.x + box.width * .7, box.y + box.height * .6); await page.mouse.down();
  await page.mouse.move(box.x + box.width * .45, box.y + box.height * .2, { steps: 12 }); await page.mouse.up();
  await shot('a08-orbit');

  ok(errors.length === 0, 'ไม่มี error' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
})();
