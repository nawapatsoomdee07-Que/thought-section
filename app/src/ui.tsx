import { create } from 'zustand';
import { useEffect } from 'react';
import type { LinkType } from './types';
import { LINK } from './model';

/* ───── ตัวอย่างลายเส้น (ใช้ซ้ำใน legend / panel / picker) ───── */
export function LineSample({ type, w = 44 }: { type: LinkType; w?: number }) {
  const c = LINK[type].color;
  const dash = type === 'call' ? { strokeDasharray: '7 4' } : type === 'handoff' ? { strokeDasharray: '.5 5', strokeLinecap: 'round' as const, strokeWidth: 3 } : {};
  return (
    <svg className="ls" viewBox={`0 0 ${w} 10`} aria-hidden="true">
      <line x1="2" y1="5" x2={w - 8} y2="5" stroke={c} strokeWidth={2} {...dash} />
      <path d={`M${w - 9} 1.5L${w - 2} 5L${w - 9} 8.5z`} fill={c} />
    </svg>
  );
}

/** defs ที่ทุก svg ใช้ร่วม: ลายแรเงาอาคาร + หัวลูกศรของเส้น 3 ประเภท */
export function SheetDefs() {
  const s = '#2D2A25';
  return (
    <defs>
      <pattern id="h-diag" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke={s} strokeOpacity=".14" /></pattern>
      <pattern id="h-back" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="8" stroke={s} strokeOpacity=".14" /></pattern>
      <pattern id="h-dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r=".9" fill={s} fillOpacity=".22" /></pattern>
      <pattern id="h-horiz" width="8" height="7" patternUnits="userSpaceOnUse"><line x1="0" y1="3.5" x2="8" y2="3.5" stroke={s} strokeOpacity=".13" /></pattern>
      <pattern id="h-vert" width="7" height="8" patternUnits="userSpaceOnUse"><line x1="3.5" y1="0" x2="3.5" y2="8" stroke={s} strokeOpacity=".13" /></pattern>
      <pattern id="h-cross" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M5 2v6M2 5h6" stroke={s} strokeOpacity=".2" /></pattern>
      <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke={s} strokeOpacity=".06" /></pattern>
      <pattern id="grid5" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke={s} strokeOpacity=".12" /></pattern>
      {(Object.keys(LINK) as LinkType[]).map(k => (
        <marker key={k} id={'m-' + k} viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" fill={LINK[k].color} />
        </marker>
      ))}
    </defs>
  );
}

export function HatchSwatch({ hatch }: { hatch: string }) {
  return (
    <svg viewBox="0 0 22 15" aria-hidden="true">
      <SheetDefs />
      <rect x=".5" y=".5" width="21" height="14" fill={`url(#h-${hatch})`} stroke="#2D2A25" strokeDasharray="3 2" />
    </svg>
  );
}

/* ───── toast (มีปุ่ม "เลิกทำ" ได้) ───── */
interface Toast { id: number; msg: string; action?: { label: string; run: () => void } }
export const useToasts = create<{ list: Toast[]; push: (msg: string, action?: Toast['action']) => void; drop: (id: number) => void }>(set => ({
  list: [],
  push: (msg, action) => {
    const id = Date.now() + Math.random();
    set(s => ({ list: [...s.list.slice(-1), { id, msg, action }] }));
    setTimeout(() => set(s => ({ list: s.list.filter(t => t.id !== id) })), action ? 5000 : 2600);
  },
  drop: id => set(s => ({ list: s.list.filter(t => t.id !== id) })),
}));
export const toast = (msg: string, action?: Toast['action']) => useToasts.getState().push(msg, action);

export function Toasts() {
  const { list, drop } = useToasts();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map(t => (
        <div className="toast" key={t.id}>
          {t.msg}
          {t.action && <button onClick={() => { t.action!.run(); drop(t.id); }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  );
}

/** ปิดเมื่อคลิกข้างนอกหรือกด Esc */
export function useDismiss(open: boolean, ref: React.RefObject<HTMLElement>, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key, true); };
  }, [open, ref, close]);
}

export const isTyping = (e: Event) => !!(e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable="true"]');

/** ข้อความจากผู้ใช้ที่เป็นลิงก์: เปิดได้เฉพาะ http(s) */
export const safeUrl = (u?: string) => {
  if (!u) return null;
  const v = u.trim();
  const withProto = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : 'https://' + v;
  try { const url = new URL(withProto); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null; } catch { return null; }
};
