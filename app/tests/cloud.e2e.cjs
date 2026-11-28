// ทดสอบออนไลน์แบบใช้จริง 3 คน กับ Supabase ชุดในเครื่อง (supabase/local-stack/up.sh + node proxy.cjs + vite preview)
const { chromium } = require('playwright');
const OUT = __dirname + '/../screens';
const APP = 'http://127.0.0.1:4173/';
const MAIL = 'http://127.0.0.1:8025/api/v1';
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function linkFor(email) {
  for (let i = 0; i < 30; i++) {
    const list = await (await fetch(`${MAIL}/messages`)).json();
    const m = list.messages.find(x => x.To.some(t => t.Address === email));
    if (m) {
      const full = await (await fetch(`${MAIL}/message/${m.ID}`)).json();
      const link = (full.Text.match(/https?:\/\/\S+verify\S+/) || [])[0];
      await fetch(`${MAIL}/messages`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ IDs: [m.ID] }) });
      if (link) return link.replace(/&amp;/g, '&').replace(/[)\]>]+$/, '');
    }
    await sleep(500);
  }
  throw new Error('no mail for ' + email);
}

(async () => {
  await fetch(`${MAIL}/messages`, { method: 'DELETE' });
  const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const person = async (email) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('thought-section:v1', JSON.stringify({ state: { tourDone: true }, version: 0 })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    await page.goto(APP);
    await page.fill('#login-email', email);
    await page.getByRole('button', { name: 'ส่งลิงก์เข้าใช้งาน' }).click();
    await page.getByText('ส่งลิงก์เข้าใช้งานไปที่').waitFor();
    await page.goto(await linkFor(email));
    await page.getByRole('heading', { name: 'พื้นที่ความคิด' }).waitFor({ timeout: 15000 });
    return page;
  };
  const draftTitles = p => p.locator('.scrap').allInnerTexts();
  const waitFor = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(250); } return false; };

  // ── พี่เจ: ล็อกอิน สร้างพื้นที่ ──
  const jay = await person('jay@example.com');
  ok(true, 'พี่เจล็อกอินด้วยลิงก์ในอีเมลได้');
  await jay.screenshot({ path: `${OUT}/c01-picker.png` });
  await jay.fill('input[aria-label="ชื่อพื้นที่"]', 'งานพี่เจ');
  await jay.getByRole('button', { name: 'สร้างและเปิด' }).click();
  await jay.locator('.lrow').first().waitFor();
  ok(await jay.locator('.lrow').count() === 5, 'สร้างพื้นที่จากแม่แบบ B ได้ 5 ชั้น');
  await jay.fill('#quick', 'ระบบจองห้องประชุม'); await jay.press('#quick', 'Enter');
  ok(await waitFor(async () => (await jay.locator('.sync').innerText()).includes('บันทึกแล้ว')), 'เทความคิดแล้วขึ้น “บันทึกแล้ว”');

  // เชิญ
  await jay.getByRole('button', { name: 'แชร์' }).click();
  for (const [em, role] of [['team@example.com', 'viewer'], ['editor@example.com', 'editor']]) {
    await jay.fill('.invite input', em); await jay.selectOption('.invite select', role);
    await jay.getByRole('button', { name: 'เชิญ', exact: true }).click(); await sleep(400);
  }
  ok(await jay.locator('.people li.pending').count() === 2, 'เชิญ 2 คนแล้ว รอล็อกอิน');
  await jay.screenshot({ path: `${OUT}/c02-share.png` });
  await jay.getByRole('button', { name: 'ปิด' }).click();

  // ── คนที่แก้ได้ ──
  const ed = await person('editor@example.com');
  await ed.locator('.wsopen', { hasText: 'งานพี่เจ' }).click();
  await ed.locator('.lrow').first().waitFor();
  ok((await draftTitles(ed)).some(t => t.includes('ระบบจองห้องประชุม')), 'คนที่ถูกเชิญเห็นงานของพี่เจ');
  ok(await waitFor(async () => (await jay.locator('.peer').count()) >= 2), 'พี่เจเห็นว่ามีอีกคนเปิดอยู่');
  await ed.fill('#quick', 'จากทีม: ปฏิทินกลาง'); await ed.press('#quick', 'Enter');
  ok(await waitFor(async () => (await draftTitles(jay)).some(t => t.includes('จากทีม: ปฏิทินกลาง'))), 'ทีมเพิ่มความคิด พี่เจเห็นทันที (เรียลไทม์)');

  // บริษัท → อาคาร ซิงก์ข้ามเครื่อง
  await jay.getByRole('button', { name: '+ เพิ่มบริษัท' }).click(); await jay.keyboard.type('CON INFINI'); await jay.keyboard.press('Enter');
  await jay.locator('.crow', { hasText: 'CON INFINI' }).hover();
  await jay.locator('.crow', { hasText: 'CON INFINI' }).getByRole('button', { name: /เพิ่มอาคารใน/ }).click();
  await jay.keyboard.type('Procurement'); await jay.keyboard.press('Enter');
  ok(await waitFor(async () => (await ed.locator('.crow', { hasText: 'CON INFINI' }).count()) === 1 && (await ed.locator('.grow', { hasText: 'Procurement' }).count()) === 1), 'พี่เจเพิ่มบริษัทและอาคาร อีกเครื่องเห็นทันที');
  await jay.keyboard.press('Escape');

  // พี่เจจัดลงชั้น → อีกคนเห็นย้าย
  await jay.locator('.scrap', { hasText: 'ระบบจองห้องประชุม' }).click();
  await jay.locator('.bp select').first().selectOption({ label: 'L1 Program' });
  await jay.keyboard.press('Escape');
  ok(await waitFor(async () => !(await draftTitles(ed)).some(t => t.includes('ระบบจองห้องประชุม'))), 'พี่เจจัดลงชั้น อีกเครื่องเห็นย้ายออกจากโต๊ะร่าง');

  // Undo ของพี่เจ ต้องไม่ลบงานของคนอื่น
  await jay.fill('#quick', 'ของพี่เจ จะเลิกทำ'); await jay.press('#quick', 'Enter'); await jay.keyboard.press('Escape');
  await sleep(300);
  await ed.fill('#quick', 'ของทีม ต้องอยู่'); await ed.press('#quick', 'Enter');
  ok(await waitFor(async () => (await draftTitles(jay)).some(t => t.includes('ของทีม ต้องอยู่'))), 'พี่เจเห็นงานใหม่ของทีม');
  await jay.locator('body').click({ position: { x: 700, y: 400 } });
  await jay.keyboard.press('Control+z');
  ok(await waitFor(async () => !(await draftTitles(ed)).some(t => t.includes('ของพี่เจ จะเลิกทำ'))), 'เลิกทำของพี่เจ ลบเฉพาะของตัวเอง (อีกเครื่องเห็นหาย)');
  await sleep(1500);
  ok((await draftTitles(jay)).some(t => t.includes('ของทีม ต้องอยู่')) && (await draftTitles(ed)).some(t => t.includes('ของทีม ต้องอยู่')), 'งานของทีมยังอยู่ครบหลังพี่เจกดเลิกทำ');

  // ── ทีมดูอย่างเดียว ──
  const team = await person('team@example.com');
  await team.locator('.wsopen', { hasText: 'งานพี่เจ' }).click();
  await team.locator('.lrow').first().waitFor();
  ok(await team.locator('.ro-chip').isVisible(), 'ทีมเห็นป้าย “ดูอย่างเดียว”');
  ok(!(await team.locator('#quick').isVisible()), 'ทีมไม่มีช่องเทความคิด');
  await team.keyboard.press('2'); await sleep(500);
  await team.screenshot({ path: `${OUT}/c03-viewer.png` });
  await ed.fill('#quick', 'ทีมดูอยู่ก็เห็นสด'); await ed.press('#quick', 'Enter');
  ok(await waitFor(async () => (await draftTitles(team)).some(t => t.includes('ทีมดูอยู่ก็เห็นสด'))), 'คนดูอย่างเดียวเห็นการแก้สด');

  // รีโหลด = ข้อมูลมาจากฐานข้อมูล
  await jay.reload();
  await jay.locator('.lrow').first().waitFor({ timeout: 15000 });
  ok((await draftTitles(jay)).some(t => t.includes('ทีมดูอยู่ก็เห็นสด')) && !(await draftTitles(jay)).some(t => t.includes('ของพี่เจ จะเลิกทำ')), 'รีโหลดแล้วข้อมูลตรงกับฐานข้อมูล และเปิดพื้นที่ล่าสุดให้เอง');
  await jay.screenshot({ path: `${OUT}/c04-jay.png` });

  ok(errors.length === 0, 'ไม่มี error' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
})().catch(e => { console.error('ERROR', e.message); process.exitCode = 1; process.exit(1); });
