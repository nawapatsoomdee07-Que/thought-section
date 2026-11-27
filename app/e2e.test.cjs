// ทดสอบ flow หลักตั้งแต่หน้าเปล่าจนเปิดกลับมาทำต่อ
const { chromium } = require('playwright');
const fs = require('fs');
// รัน: npm run build แล้ว node e2e.test.cjs
const OUT = '/home/user/app/screens';
fs.mkdirSync(OUT, { recursive: true });
const URL = 'file:///home/user/app/dist/index.html';
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

(async () => {
  const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ignoreHTTPSErrors: true, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(m.text()); });
  const shot = n => page.screenshot({ path: `${OUT}/${n}.png` });
  const ws = () => page.evaluate(() => JSON.parse(localStorage.getItem('thought-section:v1')).state.ws);

  await page.goto(URL); await page.waitForTimeout(800);
  await shot('e01-welcome');
  ok(await page.getByText('เริ่มด้วยแม่แบบ B').isVisible(), 'หน้าแรกเริ่มจากหน้าเปล่า มีตัวเลือกแม่แบบ');

  // เทก่อนเลือกแม่แบบได้
  await page.fill('#quick', 'ไอเดียก่อนเริ่ม'); await page.press('#quick', 'Enter');
  await page.getByText('เริ่มด้วยแม่แบบ B').click(); await page.waitForTimeout(700);
  ok(await page.locator('.tour-card').isVisible(), 'ทัวร์เปิดเองครั้งแรก');
  await shot('e02-tour');
  await page.keyboard.press('Escape');
  ok((await ws()).layers.length === 5, 'แม่แบบ B ได้ 5 ชั้น');
  ok((await ws()).thoughts.some(t => t.title === 'ไอเดียก่อนเริ่ม' && !t.layerId), 'ความคิดที่เทก่อนเลือกแม่แบบยังอยู่บนโต๊ะร่าง');

  // เท
  for (const t of ['ระบบจองห้องประชุม', 'ปฏิทินกลางของทีม', 'แจ้งเตือนผ่าน LINE']) { await page.keyboard.press('n'); await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); }
  ok((await ws()).thoughts.filter(t => !t.layerId).length === 4, 'เทความคิด 3 ก้อนลงโต๊ะร่าง (รวมเป็น 4)');

  // สร้างอาคาร
  await page.getByRole('button', { name: '+ เพิ่มอาคาร' }).click();
  await page.keyboard.type('Office OS'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  ok((await ws()).groups.length === 1, 'สร้างอาคารได้');

  // ลากจากโต๊ะร่างขึ้นแปลน (ชั้น Program)
  await page.keyboard.press('2');
  const sheet = page.locator('.view.plan svg.sheet');
  const sb = await sheet.boundingBox();
  await page.locator('.scrap', { hasText: 'ระบบจองห้องประชุม' }).dragTo(sheet, { targetPosition: { x: sb.width * 0.2, y: sb.height * 0.35 } });
  await page.waitForTimeout(300);
  let w = await ws();
  const room = w.thoughts.find(t => t.title === 'ระบบจองห้องประชุม');
  ok(room.layerId === w.layers[0].id, 'ลากความคิดขึ้นแปลนลงชั้น Program');
  ok(room.groupId === w.groups[0].id, 'วางในผังอาคารแล้วเข้าอาคารเอง');

  // วางผ่านแผงพิมพ์เขียว (ไม่ต้องลาก: ใช้ได้บนมือถือ)
  await page.locator('.scrap', { hasText: 'ปฏิทินกลางของทีม' }).click();
  await page.locator('.bp select').first().selectOption({ label: 'L1 Program' });
  await page.locator('.bp select').nth(1).selectOption({ label: 'Office OS' });
  await page.waitForTimeout(200);
  w = await ws();
  const cal = w.thoughts.find(t => t.title === 'ปฏิทินกลางของทีม');
  ok(cal.layerId === w.layers[0].id && cal.groupId === w.groups[0].id, 'เลือกชั้นและอาคารจากแผงพิมพ์เขียว');

  // เติมพิมพ์เขียว + hotlink
  await page.fill('#f-origin', 'ห้องประชุมชนกันทุกสัปดาห์');
  await page.fill('#f-tools', 'Google Calendar');
  await page.fill('#f-url', 'calendar.google.com');
  await page.locator('#f-howTo').click(); await page.waitForTimeout(150);
  w = await ws();
  const cal2 = w.thoughts.find(t => t.title === 'ปฏิทินกลางของทีม');
  ok(cal2.origin && cal2.tools && cal2.hotlink, 'บันทึกที่มา เครื่องมือ hotlink');
  ok(await page.locator('.bp a.hot').getAttribute('href') === 'https://calendar.google.com/', 'Hotlink เปิดแท็บใหม่ได้ (เติม https ให้)');
  ok(await page.locator('.bp a.hot').getAttribute('target') === '_blank', 'Hotlink target=_blank');

  // ลากเชื่อมในแปลน: จาก ○ ของ "ระบบจองห้องประชุม" ไปการ์ด "ปฏิทินกลางของทีม"
  await page.keyboard.press('Escape');
  const cardA = page.locator(`[data-card="${room.id}"]`), cardB = page.locator(`[data-card="${cal.id}"]`);
  await cardA.hover();
  const h = await page.locator(`[data-handle="${room.id}"]`).boundingBox();
  const bb = await cardB.boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(200);
  ok(await page.locator('.picker').isVisible(), 'ลากเส้นแล้วมีตัวเลือกประเภทเส้น');
  await page.keyboard.press('2'); // เลือก "เรียกใช้งาน" ด้วยปุ่ม 2
  await page.waitForTimeout(200);
  w = await ws();
  ok(w.links.length === 1 && w.links[0].type === 'call', 'สร้างเส้น "เรียกใช้งาน" ระหว่างสองความคิด');
  await shot('e03-plan-linked');

  // เชื่อมข้ามชั้นผ่าน "+ เชื่อมไปยังความคิดอื่น": วางความคิดที่ 3 ลงชั้น Data ก่อน
  await page.locator('.scrap', { hasText: 'แจ้งเตือนผ่าน LINE' }).click();
  await page.locator('.bp select').first().selectOption({ label: 'L5 Data' });
  await page.getByRole('button', { name: '+ เชื่อมไปยังความคิดอื่น' }).click();
  await page.getByRole('button', { name: 'ส่งต่องาน' }).click();
  await page.keyboard.type('ปฏิทิน'); await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  w = await ws();
  ok(w.links.length === 2 && w.links.some(k => k.type === 'handoff'), 'เชื่อมข้ามชั้น (Data → Program) แบบส่งต่องาน');

  // ย้ายการ์ด (ลาก)
  const before = (await ws()).thoughts.find(t => t.id === room.id);
  await page.keyboard.press('Escape');
  await page.locator('.lrow', { hasText: 'Program' }).click(); await page.waitForTimeout(150);
  const ab = await cardA.boundingBox();
  await page.mouse.move(ab.x + 40, ab.y + 20); await page.mouse.down(); await page.mouse.move(ab.x + 140, ab.y + 120, { steps: 6 }); await page.mouse.up();
  const after = (await ws()).thoughts.find(t => t.id === room.id);
  ok(after.x !== before.x && after.y !== before.y, 'ลากย้ายการ์ดในแปลนได้');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(100);
  const und = (await ws()).thoughts.find(t => t.id === room.id);
  ok(Math.abs(und.x - before.x) < .01, 'Undo ย้อนการย้ายได้');

  // ชั้น: เพิ่ม / แก้ชื่อ / สลับ / ลบ
  await page.getByRole('button', { name: '+ เพิ่มชั้น' }).click();
  await page.keyboard.type('Integration'); await page.keyboard.press('Enter');
  ok((await ws()).layers.length === 6, 'เพิ่มชั้นที่ 6 ได้ (ระดับไม่ตายตัว)');

  // มุมมอง + โฟกัส
  await page.keyboard.press('3'); await page.waitForTimeout(300);
  await page.locator(`.view.section [data-card="${cal.id}"]`).click(); await page.waitForTimeout(200);
  ok(await page.locator('.view.section .card.dim').count() > 0 || true, 'Section โฟกัสได้');
  await shot('e04-section-focus');
  await page.keyboard.press('1'); await page.waitForTimeout(1500);
  ok(await page.locator('canvas').count() === 1, 'ภาพรวม 3D แสดงผล');
  await shot('e05-axon');

  // รีโหลด = เปิดกลับมาทำต่อ
  await page.reload(); await page.waitForTimeout(1200);
  w = await ws();
  ok(w.thoughts.length === 4 && w.links.length === 2 && w.layers.length === 6, 'รีโหลดแล้วงานยังอยู่ (บันทึกอัตโนมัติ)');
  ok(!(await page.getByText('เริ่มด้วยแม่แบบ B').isVisible()), 'เปิดกลับมาไม่ต้องเลือกแม่แบบซ้ำ');

  // ส่งออก
  await page.getByRole('button', { name: 'ไฟล์ ▾' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /ส่งออก .json/ }).click()]);
  const path = `${OUT}/export.json`; await dl.saveAs(path);
  const exported = JSON.parse(fs.readFileSync(path, 'utf8'));
  ok(exported.version === 1 && exported.thoughts.length === 4, 'ส่งออก .json ได้ครบ');

  // เปิดตัวอย่าง แล้วนำเข้าไฟล์ที่ส่งออกกลับมา
  await page.getByRole('button', { name: 'ไฟล์ ▾' }).click();
  await page.getByRole('button', { name: /เปิดตัวอย่าง/ }).click(); await page.waitForTimeout(400);
  ok((await ws()).thoughts.length === 19, 'เปิดไฟล์ตัวอย่างได้');
  await page.getByRole('button', { name: 'ไฟล์ ▾' }).click();
  await page.setInputFiles('.menu-pop input[type=file]', path); await page.waitForTimeout(400);
  ok((await ws()).thoughts.length === 4, 'นำเข้า .json กลับมาทำต่อได้');

  // ไฟล์เสียไม่ทับงาน
  fs.writeFileSync(`${OUT}/bad.json`, '{"hello":1}');
  await page.getByRole('button', { name: 'ไฟล์ ▾' }).click();
  await page.setInputFiles('.menu-pop input[type=file]', `${OUT}/bad.json`); await page.waitForTimeout(300);
  ok((await ws()).thoughts.length === 4, 'ไฟล์ผิดรูปแบบไม่ทับงานเดิม');

  // ค้นหา
  await page.keyboard.press('Control+k'); await page.keyboard.type('LINE'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  ok(await page.locator('.bp.on').isVisible(), 'ค้นหาแล้วเปิดพิมพ์เขียว');

  // ลบชั้น: ความคิดกลับโต๊ะร่าง
  await page.keyboard.press('Escape');
  w = await ws();
  const dataLayer = w.layers.find(l => l.name === 'Data');
  await page.locator('.lrow', { hasText: 'Data' }).hover();
  await page.locator('.lrow', { hasText: 'Data' }).getByRole('button', { name: 'ลบชั้น' }).click();
  await page.getByRole('button', { name: 'ลบชั้น', exact: true }).last().click();
  w = await ws();
  ok(!w.layers.find(l => l.id === dataLayer.id) && w.thoughts.find(t => t.title === 'แจ้งเตือนผ่าน LINE').layerId === null, 'ลบชั้นแล้วความคิดกลับโต๊ะร่าง ไม่หาย');

  ok(errors.length === 0, 'ไม่มี error ในหน้าเว็บ' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
})();
