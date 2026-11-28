// ทดสอบตรรกะซิงก์แบบไม่ต้องต่อเน็ต: diff / applyChange / rowUnchanged
import assert from 'node:assert/strict';
import { applyChange, buildWorkspace, diff, rowUnchanged, rowsOf, TABLES } from '../src/cloud/rows';
import { sampleWorkspace } from '../src/sample';
import type { Workspace } from '../src/types';

const clone = (w: Workspace): Workspace => JSON.parse(JSON.stringify(w));
let n = 0; const t = (name: string, fn: () => void) => { fn(); n++; console.log('PASS', name); };

const base = sampleWorkspace();

t('ไม่มีอะไรเปลี่ยน = diff ว่าง', () => assert.equal(diff(base, clone(base)).empty, true));

t('แก้ชื่อความคิด ส่งแค่แถวเดียว', () => {
  const next = clone(base); next.thoughts[0].title = 'ชื่อใหม่';
  const d = diff(base, next);
  assert.equal(d.upserts.thoughts?.length, 1);
  assert.equal(d.upserts.layers, undefined);
});

t('ลบเส้น = delete แถวเดียว', () => {
  const next = clone(base); next.links = next.links.slice(1);
  assert.deepEqual(diff(base, next).deletes.links, [base.links[0].id]);
});

t('แปลงไป-กลับแถวแล้วได้ข้อมูลเดิม', () => {
  const rows = Object.fromEntries(TABLES.map(tb => [tb, rowsOf(base, tb)])) as never;
  const back = buildWorkspace({ name: base.name, next_no: base.nextNo }, rows);
  assert.equal(diff(base, back).empty, true);
});

t('รับการเปลี่ยนแปลงจากเครื่องอื่น: เพิ่ม/แก้/ลบ', () => {
  let w = clone(base);
  const row = { ...rowsOf(base, 'thoughts')[0], id: 'Tnew', no: 99, title: 'จากเพื่อน' };
  w = applyChange(w, { kind: 'upsert', table: 'thoughts', row });
  assert.ok(w.thoughts.find(x => x.id === 'Tnew'));
  assert.equal(w.nextNo, 100, 'เลขถัดไปขยับตามของเพื่อน');
  w = applyChange(w, { kind: 'upsert', table: 'thoughts', row: { ...row, title: 'แก้แล้ว' } });
  assert.equal(w.thoughts.filter(x => x.id === 'Tnew').length, 1);
  assert.equal(w.thoughts.find(x => x.id === 'Tnew')!.title, 'แก้แล้ว');
  w = applyChange(w, { kind: 'delete', table: 'thoughts', id: 'Tnew' });
  assert.ok(!w.thoughts.find(x => x.id === 'Tnew'));
});

t('แถวที่เรากำลังแก้ค้าง ถูกตรวจเจอ (ของบนจอชนะ)', () => {
  const cur = clone(base); cur.thoughts[0].x += 5;
  assert.equal(rowUnchanged(base, cur, 'thoughts', cur.thoughts[0].id), false);
  assert.equal(rowUnchanged(base, cur, 'thoughts', cur.thoughts[1].id), true);
});

t('ช่องว่างกับ null นับว่าเหมือนกัน (ไม่ส่งซ้ำไม่รู้จบ)', () => {
  const rows = Object.fromEntries(TABLES.map(tb => [tb, rowsOf(base, tb)])) as never;
  const back = buildWorkspace({ name: base.name, next_no: base.nextNo }, rows);
  const next = clone(back); next.thoughts[2].origin = undefined;
  const b2 = clone(back); (b2.thoughts[2] as { origin?: string }).origin = undefined;
  assert.equal(diff(b2, next).empty, true);
});

console.log(`\n${n} tests passed`);
