import infiniRaw from '../samples/con-infini.json';
import { normalizeWorkspace } from './model';
import type { Workspace } from './types';
import { LAYER_COLORS } from './model';

/** ไฟล์ตัวอย่าง: ระบบงานบริษัทก่อสร้าง (ข้อมูลสมมุติ) ใช้สาธิตทุกความสามารถ */
export function sampleWorkspace(): Workspace {
  const L = ['Program', 'Workflow', 'Feature', 'Function', 'Data'];
  const now = Date.now();
  const t = (no: number, title: string, layer: number | null, group: string | null, x: number, y: number, extra: Partial<Workspace['thoughts'][0]> = {}) => ({
    id: 'T' + no, no, title, layerId: layer === null ? null : 'L' + (layer + 1), groupId: group, x, y, createdAt: now - (30 - no) * 3600e3, ...extra,
  });
  return {
    version: 1,
    name: 'ตัวอย่าง · ระบบงานก่อสร้าง',
    nextNo: 20,
    layers: L.map((name, i) => ({ id: 'L' + (i + 1), name, color: LAYER_COLORS[i], order: i })),
    companies: [],
    groups: [
      { id: 'G1', name: 'Project Hub', hatch: 'diag', x: 4, y: 4, w: 28, h: 40 },
      { id: 'G2', name: 'Procurement', hatch: 'dots', x: 36, y: 4, w: 28, h: 40 },
      { id: 'G3', name: 'Site Control', hatch: 'horiz', x: 68, y: 4, w: 28, h: 40 },
    ],
    thoughts: [
      t(1, 'ระบบบริหารโครงการก่อสร้าง', 0, 'G1', 18, 18, { origin: 'ทุกโครงการตอนนี้กระจายอยู่ใน LINE กับ Excel คนละไฟล์' }),
      t(2, 'ระบบจัดซื้อวัสดุครบวงจร', 0, 'G2', 50, 24, { origin: 'ราคาวัสดุแต่ละไซต์ต่างกันจนคุมงบไม่ได้' }),
      t(3, 'คุมหน้างานแบบเรียลไทม์', 0, 'G3', 82, 30),
      t(4, 'อนุมัติแบบก่อนก่อสร้าง', 1, 'G1', 18, 28, { origin: 'แบบแก้หลายรอบ หน้างานใช้แบบผิดเวอร์ชัน', tools: 'Google Drive, LINE', howTo: 'สถาปนิกอัปโหลด → ผู้จัดการโครงการกดอนุมัติ → ล็อกเวอร์ชัน' }),
      t(5, 'ขอซื้อ → อนุมัติ → สั่งซื้อ', 1, 'G2', 50, 16, { origin: 'ใบขอซื้อตอนนี้เป็นกระดาษ เดินเรื่อง 3 วัน', tools: 'Google Form, Google Sheets', howTo: 'โฟร์แมนเปิดใบขอซื้อจากมือถือ ผจก. อนุมัติในแชต ฝ่ายจัดซื้อออก PO' }),
      t(6, 'รับของเข้าหน้างาน', 1, 'G3', 82, 22, { origin: 'ของมาไม่ครบแต่ไม่มีใครเช็กกับ PO' }),
      t(7, 'ถอดปริมาณ BOQ จากแบบ', 2, 'G2', 50, 34, { origin: 'ทีมประมาณราคาถอดแบบมือ ใช้เวลาหลายวันต่อโครงการ', tools: 'AutoCAD, Excel', howTo: 'เปิดแบบที่อนุมัติแล้ว เลือกหมวดงาน ระบบสรุปปริมาณเป็นตาราง', hotlink: 'https://www.figma.com/' }),
      t(8, 'ถ่ายรูปหน้างานพร้อมพิกัด', 2, 'G3', 82, 14, { origin: 'รูปในกลุ่ม LINE หาย ไม่รู้ว่าถ่ายจุดไหน', tools: 'กล้องมือถือ', howTo: 'ถ่ายแล้วแท็กโซนในแปลนอัตโนมัติ' }),
      t(9, 'แดชบอร์ดความคืบหน้า', 2, 'G1', 18, 36, { origin: 'ผู้บริหารอยากเห็นทุกไซต์ในหน้าเดียว', tools: 'Looker Studio' }),
      t(10, 'คำนวณปริมาณวัสดุ', 3, 'G2', 50, 22, { origin: 'สูตรเผื่อเศษวัสดุอยู่ในหัวช่างอาวุโส', tools: 'Excel', howTo: 'ปริมาณจาก BOQ × อัตราเผื่อ × ราคาต่อหน่วย' }),
      t(11, 'สรุปรายงานประจำวันด้วย AI', 3, 'G3', 82, 34, { origin: 'โฟร์แมนไม่มีเวลาเขียนรายงาน', tools: 'Claude, Faster-Whisper', howTo: 'พูดสรุปท้ายวัน + รูปของวันนั้น → ได้รายงานสั้น 5 บรรทัด' }),
      t(12, 'ฐานราคาวัสดุกลาง', 4, 'G2', 50, 28, { origin: 'ราคากลางจากซัพพลายเออร์ 12 เจ้า', tools: 'Google Sheets', howTo: 'อัปเดตทุกวันจันทร์', hotlink: 'https://docs.google.com/spreadsheets/' }),
      t(13, 'คลังรูปหน้างาน', 4, 'G3', 82, 18, { tools: 'Google Drive' }),
      t(14, 'ไทม์ไลน์โครงการ', 4, 'G1', 18, 26),
      t(15, 'มาตรฐานตั้งชื่อไฟล์แบบ', 3, null, 50, 52, { origin: 'ใช้ร่วมกันทุกบริษัท จึงไม่สังกัดอาคารไหน' }),
      t(16, 'ให้ซัพพลายเออร์เสนอราคาผ่าน LINE OA', null, null, 0, 0),
      t(17, 'ต่อ Wispr Flow ตอนพูดในรถ', null, null, 0, 0),
      t(18, 'สัญญาผู้รับเหมาช่วงควรเก็บที่ไหน?', null, null, 0, 0),
      t(19, 'ดัชนีเสี่ยงงานล่าช้า', null, null, 0, 0),
    ],
    links: [
      { id: 'K1', from: 'T4', to: 'T5', type: 'handoff', note: 'แบบอนุมัติแล้ว ส่งต่อให้จัดซื้อเปิดใบขอซื้อ' },
      { id: 'K2', from: 'T5', to: 'T7', type: 'call', note: 'ตอนเปิดใบขอซื้อ เรียกถอด BOQ' },
      { id: 'K3', from: 'T7', to: 'T10', type: 'call', note: 'ถอดแบบแล้วเรียกคำนวณปริมาณ' },
      { id: 'K4', from: 'T12', to: 'T10', type: 'data', note: 'ส่งราคาต่อหน่วยให้คำนวณ' },
      { id: 'K5', from: 'T5', to: 'T6', type: 'handoff', note: 'สั่งซื้อแล้ว ส่งต่อให้หน้างานรอรับของ' },
      { id: 'K6', from: 'T8', to: 'T13', type: 'data', note: 'รูปพร้อมพิกัดเก็บเข้าคลัง' },
      { id: 'K7', from: 'T13', to: 'T11', type: 'data', note: 'ดึงรูปของวันนั้นมาสรุป' },
      { id: 'K8', from: 'T11', to: 'T9', type: 'data', note: 'สรุปรายวันขึ้นแดชบอร์ด' },
    ],
  };
}

/** ตัวอย่างกลุ่ม INFINI 4 บริษัท ตามต้นแบบของพี่เจ (ไฟล์เดียวกับ samples/con-infini.json) */
export const infiniWorkspace = (): Workspace => normalizeWorkspace(JSON.parse(JSON.stringify(infiniRaw)));
