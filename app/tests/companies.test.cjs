// ทดสอบบริษัท → อาคาร (โหมดในเครื่อง): รัน npm run build ก่อน แล้ว node tests/companies.test.cjs
const { chromium } = require('playwright');
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../dist/index.html');
const SAMPLE = path.resolve(__dirname, '../samples/con-infini.json');
const OUT = path.resolve(__dirname, '../screens');
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true })).newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const ws = () => p.evaluate(() => JSON.parse(localStorage.getItem('thought-section:v1')).state.ws);
  // งานเก่าที่เซฟไว้ก่อนมีบริษัท ต้องเปิดได้
  await p.goto(APP);
  await p.evaluate(() => localStorage.setItem('thought-section:v1', JSON.stringify({ state: { tourDone: true, started: true, ws: { version: 1, name: 'งานเก่า', nextNo: 2, layers: [{ id: 'L1', name: 'Program', color: '#333', order: 0 }], groups: [{ id: 'G1', name: 'เก่า', hatch: 'diag', x: 4, y: 4, w: 28, h: 40 }], thoughts: [{ id: 'T1', no: 1, title: 'ความคิดเก่า', layerId: 'L1', groupId: 'G1', x: 18, y: 20, createdAt: 1 }], links: [] } }, version: 0 })));
  await p.reload(); await p.waitForTimeout(800);
  ok((await p.locator('.grow', { hasText: 'เก่า' }).count()) === 1 && errors.length === 0, 'งานเก่า (ก่อนมีบริษัท) เปิดได้ไม่พัง');
  // เพิ่มบริษัท แล้วย้ายอาคารเข้า
  await p.getByRole('button', { name: '+ เพิ่มบริษัท' }).click(); await p.keyboard.type('บริษัททดสอบ'); await p.keyboard.press('Enter');
  ok((await ws()).companies.length === 1, 'เพิ่มบริษัทได้');
  await p.locator('.grow', { hasText: 'เก่า' }).hover();
  await p.locator('.grow', { hasText: 'เก่า' }).locator('select.move').selectOption({ label: 'บริษัททดสอบ' });
  ok((await ws()).groups[0].companyId === (await ws()).companies[0].id, 'ย้ายอาคารเข้าบริษัทได้');
  await p.locator('.crow', { hasText: 'บริษัททดสอบ' }).hover();
  await p.locator('.crow', { hasText: 'บริษัททดสอบ' }).getByRole('button', { name: /เพิ่มอาคารใน/ }).click();
  await p.keyboard.type('อาคารใหม่'); await p.keyboard.press('Enter');
  const w1 = await ws();
  ok(w1.groups.find(g => g.name === 'อาคารใหม่')?.companyId === w1.companies[0].id, 'เพิ่มอาคารในบริษัทจากปุ่ม + ได้');
  await p.keyboard.press('2'); await p.waitForTimeout(300);
  ok(await p.locator('svg.sheet text', { hasText: 'บริษัททดสอบ'.toUpperCase() }).count() >= 1, 'แปลนวาดย่านบริษัท');
  // ลบบริษัท: อาคารยังอยู่
  await p.locator('.crow', { hasText: 'บริษัททดสอบ' }).hover();
  await p.locator('.crow', { hasText: 'บริษัททดสอบ' }).getByRole('button', { name: 'ลบบริษัท' }).click();
  await p.getByRole('button', { name: 'ลบบริษัท', exact: true }).last().click();
  const w2 = await ws();
  ok(w2.companies.length === 0 && w2.groups.length === 2 && w2.groups.every(g => !g.companyId), 'ลบบริษัทแล้วอาคารยังอยู่ แค่ไม่สังกัด');
  await p.keyboard.press('Control+z');
  ok((await ws()).companies.length === 1, 'เลิกทำการลบบริษัทได้');
  // นำเข้าตัวอย่าง 4 บริษัท
  await p.getByRole('button', { name: 'ไฟล์ ▾' }).click();
  await p.setInputFiles('.menu-pop input[type=file]', SAMPLE); await p.waitForTimeout(800);
  const w3 = await ws();
  ok(w3.companies.length === 4 && w3.groups.every(g => g.companyId === 'C1'), 'นำเข้าตัวอย่าง: 4 บริษัท อาคารสังกัด CON INFINI');
  await p.keyboard.press('2'); await p.waitForTimeout(400); await p.screenshot({ path: OUT + '/b01-plan-company.png' });
  await p.keyboard.press('3'); await p.waitForTimeout(400); await p.screenshot({ path: OUT + '/b02-section-company.png' });
  await p.keyboard.press('1'); await p.waitForTimeout(2000); await p.screenshot({ path: OUT + '/b03-axon-company.png' });
  const before = await p.locator('.tl').count();
  await p.getByRole('button', { name: /ตัวกรอง/ }).click();
  await p.locator('.axon-tools .pill', { hasText: 'CON INFINI' }).click(); await p.waitForTimeout(400);
  const after = await p.locator('.tl').count();
  ok(before > 0 && after === 0, `กรองซ่อนบริษัทใน 3D ได้ (ป้าย ${before} → ${after})`);
  ok(errors.length === 0, 'ไม่มี error' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await b.close();
})();
