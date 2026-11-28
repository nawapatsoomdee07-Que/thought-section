// ข้อมูลจำลอง: CON INFINI ตามต้นแบบ Towerlink ของพี่เจ
// สร้างไฟล์: node samples/make-con-infini.cjs samples/con-infini.json
const fs = require('fs');
const C = ['#3F3A33', '#5E564A', '#7D7466', '#9A9183', '#B2AA9C'];
const layers = ['Program', 'Workflow', 'Feature', 'Function', 'Data'].map((name, i) => ({ id: 'L' + (i + 1), name, color: C[i], order: i }));
// บริษัทในกลุ่ม INFINI (จากต้นแบบ Towerlink) — แตกเป็นโปรแกรมแล้วเฉพาะ CON INFINI
const companies = [
  { id: 'C1', name: 'CON INFINI', color: '#C9B994' },
  { id: 'C2', name: 'INFINI A.I.', color: '#A9B8A2' },
  { id: 'C3', name: 'INFINI DESTECH', color: '#B9AABB' },
  { id: 'C4', name: 'INFINI CHATIA', color: '#A8B4BF' },
];
const groups = [
  { id: 'G1', name: 'Project Hub', companyId: 'C1', hatch: 'diag', x: 4, y: 4, w: 28, h: 40 },
  { id: 'G2', name: 'Procurement', companyId: 'C1', hatch: 'dots', x: 36, y: 4, w: 28, h: 40 },
  { id: 'G3', name: 'Site Control', companyId: 'C1', hatch: 'horiz', x: 68, y: 4, w: 28, h: 40 },
];
const X = { G1: 18, G2: 50, G3: 82 };
const SRC = 'ต้นแบบ Towerlink (CON INFINI)';
let n = 0; const thoughts = []; const by = {};
const T = (key, title, layer, group, y, extra = {}) => {
  n++; const t = { id: 'T' + n, no: n, title, layerId: layer, groupId: group, x: group ? X[group] : 0, y: group ? y : 0, createdAt: Date.UTC(2026, 10, 26, 5, 53) + n * 60000, ...extra };
  thoughts.push(t); by[key] = t.id;
};
// Project Hub
T('ph.p', 'บริหารโครงการและทีมงาน', 'L1', 'G1', 22, { origin: SRC });
T('ph.w1', 'รับโครงการ', 'L2', 'G1', 14, { origin: SRC });
T('ph.w2', 'อนุมัติงบประมาณ', 'L2', 'G1', 30, { origin: SRC });
T('ph.f1', 'แดชบอร์ดโครงการ', 'L3', 'G1', 14, { origin: SRC });
T('ph.f2', 'ทะเบียนทีมงาน', 'L3', 'G1', 30, { origin: SRC });
T('ph.fn1', 'สร้างโครงการ', 'L4', 'G1', 14, { origin: SRC });
T('ph.fn2', 'กำหนดงบประมาณ', 'L4', 'G1', 30, { origin: SRC });
T('ph.d1', 'รหัสโครงการ', 'L5', 'G1', 14, { origin: SRC });
T('ph.d2', 'เจ้าของโครงการ', 'L5', 'G1', 30, { origin: SRC });
// Procurement
T('pr.p', 'จัดซื้อวัสดุและบริหารผู้ขาย', 'L1', 'G2', 22, { origin: SRC });
T('pr.w1', 'ขอซื้อวัสดุ', 'L2', 'G2', 12, { origin: SRC + ' · ลำดับงานขั้นที่ 1' });
T('pr.w2', 'อนุมัติใบสั่งซื้อ', 'L2', 'G2', 24, { origin: SRC + ' · ลำดับงานขั้นที่ 2' });
T('pr.w3', 'แจ้งกำหนดส่ง', 'L2', 'G2', 36, { origin: SRC + ' · ลำดับงานขั้นที่ 3' });
T('pr.f1', 'ตารางเปรียบเทียบราคา', 'L3', 'G2', 22, { origin: SRC });
T('pr.fn1', 'ออกใบสั่งซื้อ', 'L4', 'G2', 22, { origin: SRC });
T('pr.d1', 'รหัสโครงการ (อ้างอิงจาก Project Hub)', 'L5', 'G2', 14, { origin: SRC });
T('pr.d2', 'เลขที่ใบสั่งซื้อ', 'L5', 'G2', 30, { origin: 'สมมุติ: เกิดจาก “ออกใบสั่งซื้อ” แล้วส่งต่อให้ Site Control' });
// Site Control
T('sc.p', 'ควบคุมงานและตรวจรับหน้างาน', 'L1', 'G3', 22, { origin: SRC });
T('sc.w1', 'รับแผนส่งวัสดุ', 'L2', 'G3', 22, { origin: SRC });
T('sc.f1', 'เช็กลิสต์ตรวจรับ', 'L3', 'G3', 22, { origin: SRC });
T('sc.fn1', 'ตรวจรับวัสดุ', 'L4', 'G3', 22, { origin: SRC });
T('sc.d1', 'เลขที่ใบสั่งซื้อ (อ้างอิงจาก Procurement)', 'L5', 'G3', 22, { origin: SRC });
// โต๊ะร่าง: บริษัทอื่นในกลุ่มที่ยังไม่ได้แตกเป็นโปรแกรม
T('dr1', 'INFINI A.I. · ยังไม่ได้แตกเป็นโปรแกรม', null, null, 0);
T('dr2', 'INFINI DESTECH · ยังไม่ได้แตกเป็นโปรแกรม', null, null, 0);
T('dr3', 'INFINI CHATIA · ยังไม่ได้แตกเป็นโปรแกรม', null, null, 0);
T('dr4', 'ผลตรวจรับหน้างานควรย้อนกลับไปขึ้นแดชบอร์ดโครงการไหม?', null, null, 0);

let k = 0; const links = [];
const L = (a, b, type, note) => links.push({ id: 'K' + (++k), from: by[a], to: by[b], type, note });
// ข้ามโปรแกรม (จากต้นแบบ)
L('ph.d1', 'pr.d1', 'data', 'ต้นแบบ: Project Hub ส่งรหัสโครงการให้ Procurement (L1→L1)');
L('pr.d2', 'sc.d1', 'data', 'ต้นแบบ: Procurement ส่งเลขที่ใบสั่งซื้อให้ Site Control');
L('pr.w3', 'sc.w1', 'handoff', 'ต้นแบบ: แจ้งกำหนดส่งแล้ว ส่งต่อให้หน้างานรับแผนส่งวัสดุ');
// ลำดับงานใน Procurement
L('pr.w1', 'pr.w2', 'handoff', 'ลำดับงานขั้นที่ 1 → 2');
L('pr.w2', 'pr.w3', 'handoff', 'ลำดับงานขั้นที่ 2 → 3');
// ในตึกเดียวกัน (สมมุติให้เห็นวิธีคิดแนวดิ่ง)
L('ph.w1', 'ph.w2', 'handoff', 'สมมุติ: รับโครงการแล้วส่งต่อให้อนุมัติงบ');
L('ph.w1', 'ph.fn1', 'call', 'สมมุติ: ขั้นรับโครงการ เรียกใช้การสร้างโครงการ');
L('ph.fn1', 'ph.d1', 'data', 'สมมุติ: สร้างโครงการแล้วได้รหัสโครงการ');
L('ph.w2', 'ph.fn2', 'call', 'สมมุติ: อนุมัติงบ เรียกใช้การกำหนดงบประมาณ');
L('ph.d1', 'ph.f1', 'data', 'สมมุติ: แดชบอร์ดอ่านจากรหัสโครงการ');
L('pr.w1', 'pr.f1', 'call', 'สมมุติ: ตอนขอซื้อ เปิดตารางเปรียบเทียบราคา');
L('pr.w2', 'pr.fn1', 'call', 'สมมุติ: อนุมัติแล้วออกใบสั่งซื้อ');
L('pr.fn1', 'pr.d2', 'data', 'สมมุติ: ออกใบสั่งซื้อแล้วได้เลขที่ใบสั่งซื้อ');
L('sc.w1', 'sc.fn1', 'call', 'สมมุติ: ของมาถึง เรียกใช้การตรวจรับ');
L('sc.fn1', 'sc.f1', 'call', 'สมมุติ: ตรวจรับตามเช็กลิสต์');
L('sc.d1', 'sc.fn1', 'data', 'สมมุติ: ตรวจรับเทียบกับเลขที่ใบสั่งซื้อ');

const ws = { version: 1, name: 'กลุ่ม INFINI · ระบบโปรแกรม (ตัวอย่างตามต้นแบบพี่เจ)', nextNo: n + 1, layers, companies, groups, thoughts, links };
fs.writeFileSync(process.argv[2], JSON.stringify(ws, null, 2));
console.log(thoughts.length, 'thoughts', links.length, 'links');
