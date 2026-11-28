/**
 * แปลงข้อมูลระหว่างแอป (Workspace) กับตารางในฐานข้อมูล และหาส่วนที่เปลี่ยน
 * ฟังก์ชันล้วน ไม่แตะเครือข่าย — ทดสอบได้ง่าย
 */
import type { Company, Group, Layer, Link, Thought, Workspace } from '../types';

export type Table = 'layers' | 'companies' | 'groups' | 'thoughts' | 'links';
export const TABLES: Table[] = ['layers', 'companies', 'groups', 'thoughts', 'links'];
export type Row = Record<string, unknown> & { id: string };

export const toRow = {
  layers: (l: Layer): Row => ({ id: l.id, name: l.name, color: l.color, ord: l.order }),
  companies: (c: Company): Row => ({ id: c.id, name: c.name, color: c.color }),
  groups: (g: Group): Row => ({ id: g.id, name: g.name, company_id: g.companyId ?? null, hatch: g.hatch, x: g.x, y: g.y, w: g.w, h: g.h }),
  thoughts: (t: Thought): Row => ({
    id: t.id, no: t.no, title: t.title, layer_id: t.layerId, group_id: t.groupId, x: t.x, y: t.y,
    origin: t.origin ?? null, tools: t.tools ?? null, how_to: t.howTo ?? null, hotlink: t.hotlink ?? null,
    created_at: new Date(t.createdAt).toISOString(),
  }),
  links: (k: Link): Row => ({ id: k.id, from_id: k.from, to_id: k.to, type: k.type, note: k.note ?? null }),
};

const opt = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : String(v));
export const fromRow = {
  layers: (r: Row): Layer => ({ id: r.id, name: String(r.name), color: String(r.color), order: Number(r.ord) }),
  companies: (r: Row): Company => ({ id: r.id, name: String(r.name), color: String(r.color) }),
  groups: (r: Row): Group => ({ id: r.id, name: String(r.name), companyId: (r.company_id as string) ?? null, hatch: r.hatch as Group['hatch'], x: +r.x!, y: +r.y!, w: +r.w!, h: +r.h! }),
  thoughts: (r: Row): Thought => ({
    id: r.id, no: Number(r.no), title: String(r.title), layerId: (r.layer_id as string) ?? null, groupId: (r.group_id as string) ?? null,
    x: Number(r.x), y: Number(r.y), origin: opt(r.origin), tools: opt(r.tools), howTo: opt(r.how_to), hotlink: opt(r.hotlink),
    createdAt: r.created_at ? Date.parse(String(r.created_at)) : Date.now(),
  }),
  links: (r: Row): Link => ({ id: r.id, from: String(r.from_id), to: String(r.to_id), type: r.type as Link['type'], note: opt(r.note) }),
};

const listOf = (ws: Workspace, t: Table): { id: string }[] => (ws[t] as { id: string }[] | undefined) ?? [];

export function rowsOf(ws: Workspace, t: Table): Row[] {
  return listOf(ws, t).map(x => (toRow[t] as (v: unknown) => Row)(x));
}

/** เทียบแถวแบบค่า (ไม่สนลำดับ key) */
const same = (a: Row, b: Row) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every(k => {
    const x = a[k], y = b[k];
    return typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) < 1e-6 : (x ?? null) === (y ?? null);
  });
};

export interface Diff {
  upserts: Partial<Record<Table, Row[]>>;
  deletes: Partial<Record<Table, string[]>>;
  meta: { name?: string; next_no?: number } | null;
  empty: boolean;
}

/** หาส่วนต่างระหว่างสิ่งที่ฐานข้อมูลมี (base) กับสิ่งที่อยู่บนจอ (next) */
export function diff(base: Workspace, next: Workspace): Diff {
  const d: Diff = { upserts: {}, deletes: {}, meta: null, empty: true };
  for (const t of TABLES) {
    const a = new Map(rowsOf(base, t).map(r => [r.id, r]));
    const b = rowsOf(next, t);
    const ups = b.filter(r => { const o = a.get(r.id); return !o || !same(o, r); });
    const keep = new Set(b.map(r => r.id));
    const dels = [...a.keys()].filter(id => !keep.has(id));
    if (ups.length) { d.upserts[t] = ups; d.empty = false; }
    if (dels.length) { d.deletes[t] = dels; d.empty = false; }
  }
  if (base.name !== next.name || base.nextNo !== next.nextNo) {
    d.meta = { name: next.name, next_no: next.nextNo }; d.empty = false;
  }
  return d;
}

/** การเปลี่ยนแปลงหนึ่งแถวจากเครื่องอื่น */
export type RemoteChange =
  | { kind: 'upsert'; table: Table; row: Row }
  | { kind: 'delete'; table: Table; id: string }
  | { kind: 'meta'; name: string; nextNo: number };

/** ใส่การเปลี่ยนแปลงจากเครื่องอื่นลงใน workspace (คืนค่าใหม่ ไม่แก้ของเดิม) */
export function applyChange(ws: Workspace, c: RemoteChange): Workspace {
  if (c.kind === 'meta') return { ...ws, name: c.name, nextNo: Math.max(ws.nextNo, c.nextNo) };
  const key = c.table;
  const list = (ws[key] as { id: string }[] | undefined) ?? [];
  let out: { id: string }[];
  if (c.kind === 'delete') out = list.filter(x => x.id !== c.id);
  else {
    const v = (fromRow[c.table] as (r: Row) => { id: string })(c.row);
    out = list.some(x => x.id === v.id) ? list.map(x => (x.id === v.id ? v : x)) : [...list, v];
  }
  const next = { ...ws, [key]: out } as Workspace;
  if (c.kind === 'upsert' && c.table === 'thoughts') next.nextNo = Math.max(next.nextNo, Number(c.row.no) + 1);
  return next;
}

/** แถวนี้บนจอยังเหมือนที่ฐานข้อมูลมีอยู่ไหม (ถ้าไม่ = มีการแก้ที่ยังไม่ได้ส่ง ให้ของบนจอชนะ) */
export function rowUnchanged(base: Workspace, cur: Workspace, table: Table, id: string): boolean {
  const a = rowsOf(base, table).find(r => r.id === id), b = rowsOf(cur, table).find(r => r.id === id);
  if (!a && !b) return true;
  if (!a || !b) return false;
  return same(a, b);
}

export function buildWorkspace(meta: { name: string; next_no: number }, rows: Record<Table, Row[]>): Workspace {
  const thoughts = rows.thoughts.map(fromRow.thoughts);
  return {
    version: 1, name: meta.name,
    nextNo: Math.max(meta.next_no, ...thoughts.map(t => t.no + 1), 1),
    layers: rows.layers.map(fromRow.layers).sort((a, b) => a.order - b.order),
    companies: (rows.companies ?? []).map(fromRow.companies),
    groups: rows.groups.map(fromRow.groups),
    thoughts, links: rows.links.map(fromRow.links),
  };
}
