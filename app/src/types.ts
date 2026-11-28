// โครงข้อมูลแบบตาราง (Table): ชั้น / อาคาร / ความคิด / เส้นเชื่อม แยกกัน
// เพิ่มชั้นได้ไม่จำกัดโดยไม่ต้องแก้โครงสร้าง และส่งออกเป็น JSON ได้ตรงๆ

export type LinkType = 'data' | 'call' | 'handoff'; // ส่งข้อมูล | เรียกใช้งาน | ส่งต่องาน
export type Hatch = 'diag' | 'dots' | 'horiz' | 'cross' | 'vert' | 'back';

export interface Layer {
  id: string;
  name: string;
  color: string;
  order: number; // 0 = ชั้นบนสุด
}

/** บริษัท = กลุ่มของอาคาร (ย่าน) เช่น CON INFINI, INFINI A.I. — ไม่บังคับ */
export interface Company {
  id: string;
  name: string;
  color: string; // สีพื้นย่าน (อ่อนมาก) แยกบริษัทออกจากกัน
}

/** อาคาร = โปรแกรม เป็นผังพื้นที่ทะลุทุกชั้น สังกัดบริษัทหรือไม่ก็ได้ */
export interface Group {
  id: string;
  name: string;
  companyId?: string | null; // null = ไม่สังกัดบริษัท
  hatch: Hatch; // อาคารแยกกันด้วยลายแรเงา เพื่อสงวนสีไว้ให้เส้นเชื่อม
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Thought {
  id: string;
  no: number; // เลขที่อ่านง่าย เช่น TS-07
  title: string;
  layerId: string | null; // null = ยังอยู่บนโต๊ะร่าง
  groupId: string | null; // null = ไม่สังกัดอาคาร
  x: number; // ตำแหน่งบนแผ่นชั้น (หน่วยแปลน)
  y: number;
  origin?: string; // คิดจากอะไร
  tools?: string; // ใช้เครื่องมืออะไร
  howTo?: string; // ใช้อย่างไร
  hotlink?: string; // URL ภายนอก
  createdAt: number;
}

export interface Link {
  id: string;
  from: string;
  to: string;
  type: LinkType;
  note?: string;
}

export interface Workspace {
  version: 1;
  name: string;
  nextNo: number;
  layers: Layer[];
  companies: Company[];
  groups: Group[];
  thoughts: Thought[];
  links: Link[];
}

export type View = 'axon' | 'plan' | 'section';
