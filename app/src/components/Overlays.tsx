import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { useStore } from '../store';
import { LINK, LINK_TYPES, code, sortedLayers, levelLabel } from '../model';
import type { LinkType, Thought, Workspace } from '../types';
import { LineSample, toast, useDismiss } from '../ui';

interface OverlayState {
  typePick: { from: string; to: string; x: number; y: number } | null;
  connect: { from: string } | null;
  search: boolean;
  set: (p: Partial<Omit<OverlayState, 'set'>>) => void;
}
export const useOverlay = create<OverlayState>(set => ({ typePick: null, connect: null, search: false, set: p => set(p) }));

const where = (ws: Workspace, t: Thought) => {
  if (!t.layerId) return 'โต๊ะร่าง';
  const l = ws.layers.find(x => x.id === t.layerId)!;
  const g = ws.groups.find(x => x.id === t.groupId);
  const c = g?.companyId ? ws.companies.find(x => x.id === g.companyId) : null;
  return `${levelLabel(l)} ${l.name}${g ? ' · ' + g.name : ''}${c ? ' · ' + c.name : ''}`;
};

/** หลังลากเส้นในแปลน: เลือกว่าเส้นนี้หมายถึงอะไร */
export function TypePicker() {
  const { typePick, set } = useOverlay();
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(!!typePick, ref, () => set({ typePick: null }));
  useEffect(() => { ref.current?.querySelector('button')?.focus(); }, [typePick]);
  if (!typePick) return null;
  const choose = (type: LinkType) => {
    const s = useStore.getState();
    s.addLink(typePick.from, typePick.to, type);
    const a = s.ws.thoughts.find(t => t.id === typePick.from), b = s.ws.thoughts.find(t => t.id === typePick.to);
    toast(`เชื่อม “${a?.title}” → “${b?.title}” · ${LINK[type].th}`, { label: 'เลิกทำ', run: () => useStore.getState().undo() });
    s.select(typePick.from);
    set({ typePick: null });
  };
  const x = Math.min(typePick.x + 8, innerWidth - 220), y = Math.min(typePick.y + 8, innerHeight - 160);
  return (
    <div className="picker" ref={ref} style={{ left: x, top: y }} role="dialog" aria-label="เลือกประเภทเส้น">
      <div className="h">เส้นนี้หมายถึงอะไร?</div>
      {LINK_TYPES.map((k, i) => (
        <button key={k} onClick={() => choose(k)}><LineSample type={k} />{LINK[k].th} <kbd style={{ marginLeft: 'auto' }}>{i + 1}</kbd></button>
      ))}
    </div>
  );
}

/** ค้นหาความคิด (Ctrl/⌘ K) และหน้าต่างเลือกปลายทางเส้นเชื่อม ใช้รายการเดียวกัน */
function ThoughtFinder({ title, exclude, onPick, onClose, header }: {
  title: string; exclude?: string; onPick: (t: Thought) => void; onClose: () => void; header?: React.ReactNode;
}) {
  const ws = useStore(s => s.ws);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(true, ref, onClose);
  const order = useMemo(() => new Map(sortedLayers(ws).map(l => [l.id, l.order])), [ws]);
  const list = useMemo(() => {
    const k = q.trim().toLowerCase();
    return ws.thoughts
      .filter(t => t.id !== exclude)
      .filter(t => !k || [t.title, t.origin, t.tools, t.howTo, code(t)].some(v => v?.toLowerCase().includes(k)))
      .sort((a, b) => (order.get(a.layerId ?? '') ?? 999) - (order.get(b.layerId ?? '') ?? 999) || a.no - b.no)
      .slice(0, 60);
  }, [ws, q, exclude, order]);
  useEffect(() => setI(0), [q]);
  return (
    <div className="scrim">
      <div className="modal" ref={ref} role="dialog" aria-label={title}>
        <div className="mhd">
          <span aria-hidden="true" style={{ color: 'var(--ink-3)' }}>⌕</span>
          <input autoFocus value={q} placeholder={title} onChange={e => setQ(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setI(v => Math.min(v + 1, list.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setI(v => Math.max(v - 1, 0)); }
              if (e.key === 'Enter' && list[i]) onPick(list[i]);
            }} />
          <kbd>Esc</kbd>
        </div>
        {header}
        {list.length ? (
          <ul>
            {list.map((t, k) => (
              <li key={t.id}>
                <button className={k === i ? 'on' : ''} onMouseEnter={() => setI(k)} onClick={() => onPick(t)}>
                  <span className="c">{code(t)}</span><span>{t.title}</span><span className="w">{where(ws, t)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <div className="none">{ws.thoughts.length ? 'ไม่พบความคิดที่ตรงกับคำค้น' : 'ยังไม่มีความคิด · เทความคิดแรกที่ช่องด้านล่าง'}</div>}
      </div>
    </div>
  );
}

export function SearchModal() {
  const { search, set } = useOverlay();
  if (!search) return null;
  return <ThoughtFinder title="ค้นหาความคิด ชื่อ ที่มา หรือเครื่องมือ…" onClose={() => set({ search: false })}
    onPick={t => {
      const s = useStore.getState();
      s.select(t.id);
      if (t.layerId && s.view === 'axon') { /* อยู่ที่ภาพรวมต่อ เห็นโฟกัสใน 3D */ }
      set({ search: false });
    }} />;
}

export function ConnectModal() {
  const { connect, set } = useOverlay();
  const [type, setType] = useState<LinkType>('data');
  if (!connect) return null;
  return <ThoughtFinder title="เชื่อมไปยังความคิด… พิมพ์ค้นหา" exclude={connect.from} onClose={() => set({ connect: null })}
    header={
      <div className="types" role="radiogroup" aria-label="ประเภทเส้น">
        {LINK_TYPES.map(k => (
          <button key={k} className="typebtn" aria-pressed={type === k} onClick={() => setType(k)}><LineSample type={k} w={32} />{LINK[k].th}</button>
        ))}
      </div>
    }
    onPick={t => {
      const s = useStore.getState();
      s.addLink(connect.from, t.id, type);
      toast(`เชื่อมไปยัง “${t.title}” · ${LINK[type].th}`, { label: 'เลิกทำ', run: () => useStore.getState().undo() });
      set({ connect: null });
    }} />;
}
