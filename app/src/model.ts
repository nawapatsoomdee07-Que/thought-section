import type { Hatch, Layer, LinkType, Thought, Workspace } from './types';

export const LINK: Record<LinkType, { th: string; en: string; color: string; pattern: string }> = {
  data: { th: 'ส่งข้อมูล', en: 'data', color: '#2F5D7C', pattern: 'ทึบ' },
  call: { th: 'เรียกใช้งาน', en: 'call', color: '#8B6A3E', pattern: 'ประ' },
  handoff: { th: 'ส่งต่องาน', en: 'handoff', color: '#8A3B4A', pattern: 'จุด' },
};
export const LINK_TYPES: LinkType[] = ['data', 'call', 'handoff'];

/** สีชั้น: น้ำหนักเทาอุ่นจากเข้มไปอ่อน (บอกลำดับ) + สีหม่นเผื่อเลือก — ไม่ชนสีเส้นเชื่อม */
export const LAYER_COLORS = ['#3F3A33', '#5E564A', '#7D7466', '#9A9183', '#B2AA9C', '#5F6B5A', '#55636E', '#7A6152', '#6E6A86'];
export const HATCHES: Hatch[] = ['diag', 'dots', 'horiz', 'cross', 'vert', 'back'];

export const PLATE_MIN_W = 100;
export const PLATE_MIN_H = 60;

export const uid = (p: string) => p + Math.random().toString(36).slice(2, 9);
export const code = (t: Pick<Thought, 'no'>) => 'TS-' + String(t.no).padStart(2, '0');

export const sortedLayers = (ws: Workspace) => [...ws.layers].sort((a, b) => a.order - b.order);
export const levelLabel = (l: Layer) => 'L' + (l.order + 1);

export function plateSize(ws: Workspace) {
  let w = PLATE_MIN_W, h = PLATE_MIN_H;
  for (const g of ws.groups) { w = Math.max(w, g.x + g.w + 4); h = Math.max(h, g.y + g.h + 16); }
  for (const t of ws.thoughts) if (t.layerId) { w = Math.max(w, t.x + 11); h = Math.max(h, t.y + 5); }
  return { w: Math.ceil(w / 10) * 10, h: Math.ceil(h / 10) * 10 };
}

export const groupAt = (ws: Workspace, x: number, y: number): string | null =>
  [...ws.groups].reverse().find(g => x >= g.x && x <= g.x + g.w && y >= g.y && y <= g.y + g.h)?.id ?? null;

/** หาที่ว่างบนแผ่นชั้นสำหรับความคิดที่ยังไม่มีตำแหน่ง (ในอาคารถ้าระบุ) */
export function freeSpot(ws: Workspace, layerId: string, groupId: string | null): { x: number; y: number } {
  const others = ws.thoughts.filter(t => t.layerId === layerId);
  const g = groupId ? ws.groups.find(x => x.id === groupId) : null;
  const { w, h } = plateSize(ws);
  const box = g ? { x0: g.x + 11, x1: g.x + g.w - 11, y0: g.y + 7, y1: g.y + g.h - 5 } : { x0: 11, x1: w - 11, y0: 8, y1: h - 5 };
  for (let y = box.y0; y <= box.y1; y += 8)
    for (let x = box.x0; x <= Math.max(box.x0, box.x1); x += 4) {
      if (!g && groupAt(ws, x, y)) continue;
      if (others.every(o => Math.abs(o.x - x) > 20 || Math.abs(o.y - y) > 7)) return { x, y };
    }
  return { x: box.x0 + Math.random() * 10, y: box.y0 + Math.random() * 10 };
}

export function freeGroupRect(ws: Workspace) {
  const right = ws.groups.reduce((m, g) => Math.max(m, g.x + g.w), 0);
  return { x: right ? right + 4 : 4, y: 4, w: 28, h: 40 };
}

export const templateB = (): Layer[] =>
  ['Program', 'Workflow', 'Feature', 'Function', 'Data'].map((name, i) => ({ id: uid('L'), name, color: LAYER_COLORS[i], order: i }));

export const emptyWorkspace = (name = 'พื้นที่ความคิดใหม่'): Workspace =>
  ({ version: 1, name, nextNo: 1, layers: [], groups: [], thoughts: [], links: [] });

/** ตรวจและเติมค่าที่ขาดเมื่อนำเข้าไฟล์ .json — ไฟล์เสียจะถูกปฏิเสธ ไม่ทับงานเดิม */
export function normalizeWorkspace(raw: unknown): Workspace {
  const r = raw as Partial<Workspace>;
  if (!r || typeof r !== 'object' || !Array.isArray(r.layers) || !Array.isArray(r.thoughts))
    throw new Error('ไฟล์นี้ไม่ใช่พื้นที่ความคิด (.json ของเครื่องมือนี้)');
  const layers: Layer[] = [...r.layers].sort((a, b) => (+a.order || 0) - (+b.order || 0))
    .map((l, i) => ({ id: String(l.id), name: String(l.name ?? 'ชั้น'), color: l.color || LAYER_COLORS[i % LAYER_COLORS.length], order: i }));
  const groups = (r.groups ?? []).map((g, i) => ({
    id: String(g.id), name: String(g.name ?? 'อาคาร'), hatch: (HATCHES as string[]).includes(g.hatch as string) ? g.hatch as Hatch : HATCHES[i % HATCHES.length],
    x: +g.x || 4, y: +g.y || 4, w: +g.w || 28, h: +g.h || 40,
  }));
  const lids = new Set(layers.map(l => l.id)), gids = new Set(groups.map(g => g.id));
  let n = 1;
  const thoughts = r.thoughts.map(t => ({
    ...t, id: String(t.id), no: +t.no || n, title: String(t.title ?? ''),
    layerId: t.layerId && lids.has(t.layerId) ? t.layerId : null,
    groupId: t.groupId && gids.has(t.groupId) ? t.groupId : null,
    x: +t.x || 0, y: +t.y || 0, createdAt: +t.createdAt || Date.now(),
  })).map(t => { n = Math.max(n, t.no + 1); return t; });
  const tids = new Set(thoughts.map(t => t.id));
  const links = (r.links ?? []).filter(k => tids.has(k.from) && tids.has(k.to) && k.from !== k.to)
    .map(k => ({ ...k, type: (['data', 'call', 'handoff'] as string[]).includes(k.type) ? k.type : 'data' }));
  return { version: 1, name: String(r.name ?? 'พื้นที่ความคิด'), nextNo: Math.max(n, +(r.nextNo ?? 0)), layers, groups, thoughts, links } as Workspace;
}

