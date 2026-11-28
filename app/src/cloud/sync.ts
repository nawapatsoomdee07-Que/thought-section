/**
 * ตัวซิงก์: หน้าจอทำงานกับข้อมูลในเครื่องเหมือนเดิม (เร็ว, Undo ได้)
 * - ส่งขึ้น: ทุกครั้งที่ข้อมูลบนจอเปลี่ยน รอ 0.4 วินาที แล้วส่งเฉพาะแถวที่ต่างจากที่ฐานข้อมูลมี (diff)
 * - รับลง: ฟังการเปลี่ยนแปลงของเครื่องอื่นแบบเรียลไทม์ แล้วใส่ลงจอ
 *   ถ้าแถวนั้นเรากำลังแก้ค้างอยู่ ของบนจอชนะ (จะถูกส่งขึ้นไปทับในรอบถัดไป)
 * - Undo: การเปลี่ยนแปลงของคนอื่นถูกใส่ลงในประวัติด้วย เลิกทำจึงย้อนแค่สิ่งที่เราทำเอง
 */
import { create } from 'zustand';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { cloud, CLIENT_ID, type Role } from './client';
import { useStore } from '../store';
import type { Workspace } from '../types';
import { TABLES, applyChange, buildWorkspace, diff, rowUnchanged, rowsOf, type RemoteChange, type Row, type Table } from './rows';
import { sortedLayers } from '../model';

export type SyncStatus = 'idle' | 'loading' | 'pending' | 'saving' | 'saved' | 'offline';
export interface Peer { key: string; email: string }

interface CloudState {
  ready: boolean;                // รู้แล้วว่าล็อกอินหรือยัง
  email: string | null;
  userId: string | null;
  workspaceId: string | null;
  role: Role | null;
  status: SyncStatus;
  peers: Peer[];
}
export const useCloud = create<CloudState>(() => ({ ready: false, email: null, userId: null, workspaceId: null, role: null, status: 'idle', peers: [] }));
const setStatus = (status: SyncStatus) => useCloud.setState({ status });

let base: Workspace | null = null;     // สิ่งที่ฐานข้อมูลมีอยู่ (ตามที่เรารู้)
let wsId: string | null = null;
let channel: RealtimeChannel | null = null;
let unsub: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let applying = false;
let flushing = false;
let heardDuringFlush: RemoteChange[] | null = null;
let backoff = 0;

export const LAST_WS_KEY = 'thought-section:last-workspace';

function apply(c: RemoteChange) {
  if (!base) return;
  const st = useStore.getState();
  const table = c.kind === 'meta' ? null : c.table;
  const id = c.kind === 'meta' ? null : c.kind === 'delete' ? c.id : c.row.id;
  const untouched = table && id ? rowUnchanged(base, st.ws, table, id) : base.name === st.ws.name;
  base = applyChange(base, c);
  if (flushing && heardDuringFlush) heardDuringFlush.push(c);
  if (!untouched) return; // เรากำลังแก้แถวนี้อยู่: ของบนจอชนะ
  applying = true;
  useStore.setState(s => ({
    ws: applyChange(s.ws, c),
    past: s.past.map(w => applyChange(w, c)),
    future: s.future.map(w => applyChange(w, c)),
    sel: c.kind === 'delete' && s.sel === c.id ? null : s.sel,
  }));
  applying = false;
}

function schedule(delay = 400) {
  if (timer) clearTimeout(timer);
  if (useCloud.getState().status !== 'offline') setStatus('pending');
  timer = setTimeout(flush, delay);
}

async function flush() {
  timer = null;
  if (!cloud || !wsId || !base) return;
  if (flushing) { schedule(); return; }
  const cur = useStore.getState().ws;
  const d = diff(base, cur);
  if (d.empty) { setStatus('saved'); return; }
  flushing = true; heardDuringFlush = [];
  setStatus('saving');
  const stamp = { workspace_id: wsId, client_id: CLIENT_ID, updated_at: new Date().toISOString() };
  try {
    const jobs: PromiseLike<{ error: unknown }>[] = [];
    if (d.meta) jobs.push(cloud.from('workspaces').update(d.meta).eq('id', wsId));
    for (const t of TABLES) {
      const ups = d.upserts[t];
      if (ups?.length) jobs.push(cloud.from(t).upsert(ups.map(r => ({ ...r, ...stamp })), { onConflict: 'workspace_id,id' }));
      const dels = d.deletes[t];
      if (dels?.length) jobs.push(cloud.from(t).delete().eq('workspace_id', wsId).in('id', dels));
    }
    const res = await Promise.all(jobs);
    const err = res.find(r => r.error)?.error as { message?: string } | undefined;
    if (err) throw new Error(err.message ?? 'บันทึกไม่สำเร็จ');
    base = (heardDuringFlush ?? []).reduce(applyChange, cur);
    backoff = 0;
    setStatus('saved');
  } catch (e) {
    console.warn('sync failed', e);
    setStatus('offline');
    backoff = Math.min(backoff ? backoff * 2 : 2000, 30000);
    schedule(backoff);
  } finally {
    flushing = false; heardDuringFlush = null;
    if (useStore.getState().ws !== cur && !timer) schedule();
  }
}

export function closeWorkspace() {
  if (timer) { clearTimeout(timer); timer = null; }
  unsub?.(); unsub = null;
  if (channel && cloud) cloud.removeChannel(channel);
  channel = null; base = null; wsId = null;
  useCloud.setState({ workspaceId: null, role: null, status: 'idle', peers: [] });
  useStore.setState({ readOnly: false });
}

async function loadRows(id: string) {
  const [meta, ...rest] = await Promise.all([
    cloud!.from('workspaces').select('name,next_no').eq('id', id).single(),
    ...TABLES.map(t => cloud!.from(t).select('*').eq('workspace_id', id)),
  ]);
  const bad = [meta, ...rest].find(r => r.error);
  if (bad?.error) throw new Error(bad.error.message);
  const rows = Object.fromEntries(TABLES.map((t, i) => [t, rest[i].data as Row[]])) as Record<Table, Row[]>;
  return buildWorkspace(meta.data as { name: string; next_no: number }, rows);
}

export async function openWorkspace(id: string, role: Role) {
  if (!cloud) return;
  closeWorkspace();
  setStatus('loading');
  const ws = await loadRows(id);
  wsId = id; base = ws;
  applying = true;
  useStore.setState({
    ws, past: [], future: [], sel: null, started: true, readOnly: role === 'viewer',
    planLayer: sortedLayers(ws)[0]?.id ?? null,
  });
  applying = false;
  useCloud.setState({ workspaceId: id, role, status: 'saved' });
  try { localStorage.setItem(LAST_WS_KEY, id); } catch { /* ignore */ }

  unsub = useStore.subscribe((s, prev) => { if (s.ws !== prev.ws && !applying) schedule(); });

  const ch = cloud.channel('ws:' + id, { config: { presence: { key: CLIENT_ID } } });
  for (const t of TABLES) {
    ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `workspace_id=eq.${id}` }, p => {
      const n = p.new as Row & { client_id?: string }, o = p.old as Row & { client_id?: string };
      if (p.eventType === 'DELETE') { if (o?.id) apply({ kind: 'delete', table: t, id: o.id }); return; }
      if (n?.client_id === CLIENT_ID) return; // ของเราเองสะท้อนกลับมา
      apply({ kind: 'upsert', table: t, row: n });
    });
  }
  ch.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'workspaces', filter: `id=eq.${id}` }, p => {
    const n = p.new as { name: string; next_no: number };
    if (n && (n.name !== base?.name || n.next_no > (base?.nextNo ?? 0))) apply({ kind: 'meta', name: n.name, nextNo: n.next_no });
  });
  ch.on('presence', { event: 'sync' }, () => {
    const state = ch.presenceState<{ email: string }>();
    const peers = Object.entries(state).map(([key, v]) => ({ key, email: v[0]?.email ?? '' }));
    useCloud.setState({ peers });
  });
  ch.subscribe(async st => {
    if (st === 'SUBSCRIBED') {
      await ch.track({ email: useCloud.getState().email ?? '' });
      // ช่องเรียลไทม์เพิ่งต่อติด: ดึงซ้ำหนึ่งครั้ง กันพลาดสิ่งที่เกิดระหว่างโหลดกับต่อติด
      resync().catch(() => setStatus('offline'));
    }
    // หลุดแล้วกลับมาเชื่อมใหม่: โหลดใหม่ทั้งชุดเพื่อไม่พลาดสิ่งที่เกิดระหว่างหลุด
    if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') setStatus('offline');
  });
  channel = ch;
}

/** โหลดใหม่จากฐานข้อมูล (เช่น กลับมาที่แท็บ หรือเน็ตกลับมา) โดยไม่ทิ้งงานที่ยังไม่ได้ส่ง:
 *  เอาของใหม่จากฐานข้อมูลเป็นหลัก แล้ววางเฉพาะแถวที่เราแก้ค้างทับลงไป */
export async function resync() {
  if (!wsId || !cloud || !base || flushing) return;
  const fresh = await loadRows(wsId);
  const cur = useStore.getState().ws;
  const pending = diff(base, cur);
  let merged = fresh;
  for (const t of TABLES) {
    for (const r of pending.upserts[t] ?? []) merged = applyChange(merged, { kind: 'upsert', table: t, row: r });
    for (const id of pending.deletes[t] ?? []) merged = applyChange(merged, { kind: 'delete', table: t, id });
  }
  if (pending.meta) merged = { ...merged, name: cur.name, nextNo: Math.max(merged.nextNo, cur.nextNo) };
  base = fresh;
  applying = true;
  useStore.setState(s => ({ ws: merged, sel: merged.thoughts.some(t => t.id === s.sel) ? s.sel : null }));
  applying = false;
  if (pending.empty) setStatus('saved'); else schedule(0);
}

export const hasPending = () => !!(base && !diff(base, useStore.getState().ws).empty);
export const flushNow = () => { if (timer) { clearTimeout(timer); flush(); } };

/** สร้างพื้นที่ใหม่บนฐานข้อมูลจากเนื้อหาที่ให้มา (แม่แบบ / ตัวอย่าง / ไฟล์ที่นำเข้า) */
export async function createWorkspace(content: Workspace): Promise<string> {
  if (!cloud) throw new Error('ยังไม่ได้ตั้งค่า Supabase');
  const { data, error } = await cloud.from('workspaces').insert({ name: content.name, next_no: content.nextNo }).select('id').single();
  if (error) throw new Error(error.message);
  const id = (data as { id: string }).id;
  for (const t of TABLES) {
    const rows = rowsOf(content, t).map(r => ({ ...r, workspace_id: id, client_id: CLIENT_ID }));
    if (!rows.length) continue;
    const { error: e } = await cloud.from(t).insert(rows);
    if (e) throw new Error(e.message);
  }
  return id;
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', e => { if (hasPending()) { flushNow(); e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); else if (wsId) resync().catch(() => setStatus('offline')); });
  window.addEventListener('online', () => { if (wsId) resync().catch(() => setStatus('offline')); });
}
