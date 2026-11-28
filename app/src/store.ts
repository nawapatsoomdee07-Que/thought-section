import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import type { Company, Group, Layer, Link, LinkType, Thought, View, Workspace } from './types';
import { COMPANY_COLORS, HATCHES, LAYER_COLORS, emptyWorkspace, freeGroupRect, freeSpot, groupAt, templateB, uid } from './model';
import { sampleWorkspace } from './sample';
import { toast } from './ui';

const HISTORY_MAX = 100;

interface UI {
  view: View;
  planLayer: string | null;
  sel: string | null;
  expanded: boolean;
  started: boolean; // ผ่านหน้าเริ่มต้นแล้ว
  tourDone: boolean;
  lastPoured: string | null;
  focusDepth: FocusDepth;
  readOnly: boolean; // ผู้ชมแบบดูอย่างเดียว (บัญชีทีม)
}
export type FocusDepth = 'direct' | 'chain';

interface Actions {
  // history
  commit(): void;
  undo(): void;
  redo(): void;
  // ui
  setView(v: View): void;
  setPlanLayer(id: string): void;
  select(id: string | null): void;
  toggleExpanded(): void;
  setFocusDepth(d: FocusDepth): void;
  setTourDone(v: boolean): void;
  // workspace
  start(kind: 'B' | 'blank' | 'sample'): void;
  loadWorkspace(ws: Workspace): void;
  renameWorkspace(name: string): void;
  // thoughts
  pour(titles: string[]): string[];
  addThoughtAt(layerId: string, x: number, y: number, title: string): string;
  updateThought(id: string, patch: Partial<Thought>, commit?: boolean): void;
  moveThought(id: string, x: number, y: number): void; // ระหว่างลาก ไม่บันทึกประวัติ
  settleThought(id: string): void; // จบการลาก: คำนวณอาคารใหม่
  placeThought(id: string, layerId: string | null, at?: { x: number; y: number }, groupId?: string | null): void;
  setThoughtGroup(id: string, groupId: string | null): void;
  deleteThought(id: string): void;
  // layers
  addLayer(name: string): string;
  updateLayer(id: string, patch: Partial<Layer>): void;
  moveLayer(id: string, dir: -1 | 1): void;
  deleteLayer(id: string): void;
  // companies (ย่าน)
  addCompany(name: string): string;
  updateCompany(id: string, patch: Partial<Company>): void;
  deleteCompany(id: string): void;
  setGroupCompany(groupId: string, companyId: string | null): void;
  // groups
  addGroup(name: string, companyId?: string | null): string;
  updateGroup(id: string, patch: Partial<Group>, commit?: boolean): void;
  dragGroup(id: string, dx: number, dy: number): void;
  deleteGroup(id: string): void;
  // links
  addLink(from: string, to: string, type: LinkType): string | null;
  updateLink(id: string, patch: Partial<Link>): void;
  deleteLink(id: string): void;
}

export interface State extends UI, Actions {
  ws: Workspace;
  past: Workspace[];
  future: Workspace[];
}

/** localStorage อาจใช้ไม่ได้ (โหมดส่วนตัว / ถูกบล็อก) — ห่อไว้ไม่ให้แอปพัง */
const safeStorage: StateStorage = {
  getItem: k => { try { return localStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  removeItem: k => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

const clone = (ws: Workspace): Workspace => JSON.parse(JSON.stringify(ws));

export const useStore = create<State>()(persist((set, get) => {
  /** แก้ workspace แบบไม่ทับของเดิม (copy-on-write) พร้อมบันทึกประวัติสำหรับ Undo */
  const mut = (fn: (ws: Workspace) => void, commit = true) => {
    if (get().readOnly) { if (commit) toast('พื้นที่นี้ดูได้อย่างเดียว · ขอสิทธิ์แก้จากเจ้าของ'); return; }
    if (commit) get().commit();
    const ws = clone(get().ws);
    fn(ws);
    set({ ws });
  };
  const regroup = (ws: Workspace, t: Thought) => { if (t.layerId) t.groupId = groupAt(ws, t.x, t.y); };

  return {
    ws: emptyWorkspace(),
    past: [], future: [],
    view: 'plan', planLayer: null, sel: null, expanded: true, started: false, tourDone: false, lastPoured: null, focusDepth: 'direct', readOnly: false,

    commit: () => set(s => ({ past: [...s.past.slice(-HISTORY_MAX + 1), clone(s.ws)], future: [] })),
    undo: () => set(s => {
      if (!s.past.length || s.readOnly) return s;
      const ws = s.past[s.past.length - 1];
      return { ws, past: s.past.slice(0, -1), future: [clone(s.ws), ...s.future], sel: ws.thoughts.some(t => t.id === s.sel) ? s.sel : null };
    }),
    redo: () => set(s => {
      if (!s.future.length || s.readOnly) return s;
      const [ws, ...rest] = s.future;
      return { ws, future: rest, past: [...s.past, clone(s.ws)], sel: ws.thoughts.some(t => t.id === s.sel) ? s.sel : null };
    }),

    setView: view => set({ view }),
    setPlanLayer: planLayer => set({ planLayer }),
    select: sel => {
      const t = sel ? get().ws.thoughts.find(x => x.id === sel) : null;
      set(t?.layerId ? { sel, planLayer: t.layerId } : { sel });
    },
    toggleExpanded: () => set(s => ({ expanded: !s.expanded })),
    setFocusDepth: focusDepth => set({ focusDepth }),
    setTourDone: tourDone => set({ tourDone }),

    start: kind => {
      const prev = get().ws;
      if (prev.thoughts.length || prev.layers.length) get().commit();
      let ws: Workspace;
      if (kind === 'sample') ws = sampleWorkspace();
      else {
        ws = emptyWorkspace();
        if (kind === 'B') ws.layers = templateB();
        // ความคิดที่เทไว้ก่อนเลือกแม่แบบ ไม่หาย: ยกมาไว้บนโต๊ะร่าง
        ws.thoughts = prev.layers.length ? [] : prev.thoughts.map(t => ({ ...t, layerId: null, groupId: null }));
        ws.nextNo = ws.thoughts.reduce((m, t) => Math.max(m, t.no + 1), 1);
      }
      const first = [...ws.layers].sort((a, b) => a.order - b.order)[0];
      set({ ws, started: true, sel: null, planLayer: first?.id ?? null, view: kind === 'sample' ? 'axon' : 'plan' });
    },
    loadWorkspace: ws => {
      get().commit();
      const first = [...ws.layers].sort((a, b) => a.order - b.order)[0];
      set({ ws, started: true, sel: null, planLayer: first?.id ?? null });
    },
    renameWorkspace: name => mut(ws => { ws.name = name; }),

    pour: titles => {
      const ids: string[] = [];
      mut(ws => {
        for (const title of titles) {
          const id = uid('T');
          ws.thoughts.push({ id, no: ws.nextNo++, title, layerId: null, groupId: null, x: 0, y: 0, createdAt: Date.now() });
          ids.push(id);
        }
      });
      set({ lastPoured: ids[ids.length - 1] ?? null });
      return ids;
    },
    addThoughtAt: (layerId, x, y, title) => {
      const id = uid('T');
      mut(ws => {
        const t: Thought = { id, no: ws.nextNo++, title, layerId, groupId: null, x, y, createdAt: Date.now() };
        regroup(ws, t); ws.thoughts.push(t);
      });
      set({ sel: id, planLayer: layerId });
      return id;
    },
    updateThought: (id, patch, commit = true) => mut(ws => { const t = ws.thoughts.find(x => x.id === id); if (t) Object.assign(t, patch); }, commit),
    moveThought: (id, x, y) => mut(ws => { const t = ws.thoughts.find(x => x.id === id); if (t) { t.x = x; t.y = y; } }, false),
    settleThought: id => mut(ws => { const t = ws.thoughts.find(x => x.id === id); if (t) regroup(ws, t); }, false),
    placeThought: (id, layerId, at, groupId) => {
      mut(ws => {
        const t = ws.thoughts.find(x => x.id === id); if (!t) return;
        t.layerId = layerId;
        if (!layerId) { t.groupId = null; return; }
        const p = at ?? freeSpot(ws, layerId, groupId ?? t.groupId);
        t.x = p.x; t.y = p.y;
        if (at || groupId === undefined) regroup(ws, t); else t.groupId = groupId;
      });
      if (layerId) set({ planLayer: layerId });
    },
    setThoughtGroup: (id, groupId) => mut(ws => {
      const t = ws.thoughts.find(x => x.id === id); if (!t) return;
      t.groupId = groupId;
      if (t.layerId) { const p = freeSpot({ ...ws, thoughts: ws.thoughts.filter(o => o.id !== id) }, t.layerId, groupId); t.x = p.x; t.y = p.y; }
    }),
    deleteThought: id => {
      mut(ws => { ws.thoughts = ws.thoughts.filter(t => t.id !== id); ws.links = ws.links.filter(k => k.from !== id && k.to !== id); });
      if (get().sel === id) set({ sel: null });
    },

    addLayer: name => {
      const id = uid('L');
      mut(ws => { ws.layers.push({ id, name, color: LAYER_COLORS[Math.min(ws.layers.length, LAYER_COLORS.length - 1)], order: ws.layers.length }); });
      if (!get().planLayer) set({ planLayer: id });
      return id;
    },
    updateLayer: (id, patch) => mut(ws => { const l = ws.layers.find(x => x.id === id); if (l) Object.assign(l, patch); }),
    moveLayer: (id, dir) => mut(ws => {
      const ls = [...ws.layers].sort((a, b) => a.order - b.order);
      const i = ls.findIndex(l => l.id === id), j = i + dir;
      if (i < 0 || j < 0 || j >= ls.length) return;
      [ls[i], ls[j]] = [ls[j], ls[i]];
      ls.forEach((l, k) => { ws.layers.find(x => x.id === l.id)!.order = k; });
    }),
    deleteLayer: id => {
      // ลบชั้นแล้ว ความคิดในชั้นไม่หาย: กลับไปอยู่บนโต๊ะร่าง (เส้นเชื่อมยังอยู่)
      mut(ws => {
        ws.thoughts.forEach(t => { if (t.layerId === id) { t.layerId = null; t.groupId = null; } });
        ws.layers = ws.layers.filter(l => l.id !== id).sort((a, b) => a.order - b.order).map((l, i) => ({ ...l, order: i }));
      });
      const s = get();
      if (s.planLayer === id) set({ planLayer: [...s.ws.layers].sort((a, b) => a.order - b.order)[0]?.id ?? null });
    },

    addCompany: name => {
      const id = uid('C');
      mut(ws => { ws.companies.push({ id, name, color: COMPANY_COLORS[ws.companies.length % COMPANY_COLORS.length] }); });
      return id;
    },
    updateCompany: (id, patch) => mut(ws => { const c = ws.companies.find(x => x.id === id); if (c) Object.assign(c, patch); }),
    deleteCompany: id => mut(ws => {
      // ลบบริษัทแล้ว อาคารยังอยู่ แค่ไม่สังกัดบริษัท
      ws.companies = ws.companies.filter(c => c.id !== id);
      ws.groups.forEach(g => { if (g.companyId === id) g.companyId = null; });
    }),
    setGroupCompany: (groupId, companyId) => mut(ws => { const g = ws.groups.find(x => x.id === groupId); if (g) g.companyId = companyId; }),

    addGroup: (name, companyId = null) => {
      const id = uid('G');
      mut(ws => { ws.groups.push({ id, name, companyId, hatch: HATCHES[ws.groups.length % HATCHES.length], ...freeGroupRect(ws) }); });
      return id;
    },
    updateGroup: (id, patch, commit = true) => mut(ws => {
      const g = ws.groups.find(x => x.id === id); if (!g) return;
      Object.assign(g, patch);
      g.w = Math.max(14, g.w); g.h = Math.max(12, g.h);
    }, commit),
    dragGroup: (id, dx, dy) => mut(ws => {
      // ย้ายอาคาร = ย้ายทั้งผังพื้นและความคิดในอาคารทุกชั้นไปด้วย
      const g = ws.groups.find(x => x.id === id); if (!g) return;
      g.x = Math.max(0, g.x + dx); g.y = Math.max(0, g.y + dy);
      ws.thoughts.forEach(t => { if (t.groupId === id && t.layerId) { t.x += dx; t.y += dy; } });
    }, false),
    deleteGroup: id => mut(ws => {
      ws.groups = ws.groups.filter(g => g.id !== id);
      ws.thoughts.forEach(t => { if (t.groupId === id) t.groupId = null; });
    }),

    addLink: (from, to, type) => {
      if (from === to) return null;
      const ws = get().ws;
      const dup = ws.links.find(k => k.from === from && k.to === to && k.type === type);
      if (dup) return dup.id;
      const id = uid('K');
      mut(w => { w.links.push({ id, from, to, type }); });
      return id;
    },
    updateLink: (id, patch) => mut(ws => { const k = ws.links.find(x => x.id === id); if (k) Object.assign(k, patch); }),
    deleteLink: id => mut(ws => { ws.links = ws.links.filter(k => k.id !== id); }),
  };
}, {
  name: 'thought-section:v1',
  storage: createJSONStorage(() => safeStorage),
  // งานที่เซฟไว้ก่อนมีเรื่องบริษัท: เติมช่องที่ขาดให้ ไม่ให้แอปพัง
  merge: (persisted, current) => {
    const p = (persisted ?? {}) as Partial<State>;
    const ws = p.ws ? { ...p.ws, companies: p.ws.companies ?? [] } : current.ws;
    return { ...current, ...p, ws };
  },
  partialize: s => ({ ws: s.ws, view: s.view, planLayer: s.planLayer, expanded: s.expanded, started: s.started, tourDone: s.tourDone, focusDepth: s.focusDepth }),
}));

/* ───── selectors ───── */
export const useWs = () => useStore(s => s.ws);
export const linksOf = (ws: Workspace, id: string) => ws.links.filter(k => k.from === id || k.to === id);
/** โฟกัส: ตัวที่เลือก + ทุกตัวที่เชื่อมตรง ('direct')
 *  หรือไล่ทั้งสาย ('chain'): ตามลูกศรไปข้างหน้าจนสุด และย้อนกลับไปหาต้นทางจนสุด (ไม่กระจายไปทุกทิศ จึงไม่สว่างทั้งภาพ) */
export interface Focus { nodes: Set<string>; links: Set<string> }
export function focusOf(ws: Workspace, sel: string | null, depth: FocusDepth = 'direct'): Focus | null {
  if (!sel) return null;
  const nodes = new Set([sel]), links = new Set<string>();
  if (depth === 'direct') {
    linksOf(ws, sel).forEach(k => { nodes.add(k.from); nodes.add(k.to); links.add(k.id); });
    return { nodes, links };
  }
  const walk = (dir: 'down' | 'up') => {
    const seen = new Set([sel]); const q = [sel];
    while (q.length) {
      const id = q.shift()!;
      for (const k of ws.links) {
        const [a, b] = dir === 'down' ? [k.from, k.to] : [k.to, k.from];
        if (a !== id) continue;
        links.add(k.id); nodes.add(b);
        if (!seen.has(b)) { seen.add(b); q.push(b); }
      }
    }
  };
  walk('down'); walk('up');
  return { nodes, links };
}
/** ใช้ในจุดที่ต้องการแค่ชุดความคิด */
export const relatedSet = (ws: Workspace, sel: string | null, depth: FocusDepth = 'direct') => focusOf(ws, sel, depth)?.nodes ?? null;
