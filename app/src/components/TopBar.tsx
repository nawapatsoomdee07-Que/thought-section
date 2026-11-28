import { useRef, useState } from 'react';
import { useStore } from '../store';
import type { View } from '../types';
import { normalizeWorkspace } from '../model';
import { saveFile } from '../platform';
import { toast, useDismiss } from '../ui';
import { useOverlay } from './Overlays';
import { cloudEnabled } from '../cloud/client';
import { CloudBar } from '../cloud/CloudUI';
import { closeWorkspace, createWorkspace, openWorkspace } from '../cloud/sync';

const VIEWS: { v: View; th: string; en: string; key: string; icon: JSX.Element }[] = [
  { v: 'axon', th: 'ภาพรวม', en: 'Axon', key: '1', icon: <svg viewBox="0 0 20 20"><path d="M10 3l7 3.5-7 3.5-7-3.5z" /><path d="M3 10l7 3.5 7-3.5" /><path d="M3 13.5l7 3.5 7-3.5" /></svg> },
  { v: 'plan', th: 'แปลน', en: 'Plan', key: '2', icon: <svg viewBox="0 0 20 20"><rect x="3" y="3" width="14" height="14" /><path d="M3 9h7v8M10 3v3" /></svg> },
  { v: 'section', th: 'ภาพตัด', en: 'Section', key: '3', icon: <svg viewBox="0 0 20 20"><path d="M3 4h14M3 9h14M3 14h14M3 17h14" /><path d="M5 4v13M15 4v13" /></svg> },
];

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = isMac ? '⌘' : 'Ctrl';

export function exportWorkspace() {
  const ws = useStore.getState().ws;
  const safe = ws.name.replace(/[\\/:*?"<>|]+/g, '').trim() || 'thought-section';
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  saveFile(`${safe} ${stamp}.json`, JSON.stringify(ws, null, 2)).then(r =>
    toast(r === 'saved' ? 'ส่งออกไฟล์ .json แล้ว · เก็บไว้เปิดต่อที่เครื่องไหนก็ได้' : 'ยกเลิกการบันทึกไฟล์'));
}

export function TopBar({ onTour }: { onTour: () => void }) {
  const s = useStore();
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useDismiss(menu, menuRef, () => setMenu(false));
  const sel = s.sel ? s.ws.thoughts.find(t => t.id === s.sel) : null;

  const importFile = async (f: File) => {
    try {
      const ws = normalizeWorkspace(JSON.parse(await f.text()));
      if (cloudEnabled) { // ออนไลน์: นำเข้าเป็นพื้นที่ใหม่ ไม่ทับงานที่ทีมใช้ร่วมกัน
        const id = await createWorkspace(ws); await openWorkspace(id, 'owner');
        toast(`นำเข้า “${ws.name}” เป็นพื้นที่ใหม่แล้ว`); return;
      }
      s.loadWorkspace(ws);
      toast(`เปิด “${ws.name}” แล้ว · ${ws.thoughts.length} ความคิด`, { label: 'เลิกทำ', run: () => useStore.getState().undo() });
    } catch (e) {
      toast(e instanceof SyntaxError ? 'อ่านไฟล์ไม่ได้ · ต้องเป็นไฟล์ .json ที่ส่งออกจากเครื่องมือนี้' : (e as Error).message);
    }
  };

  return (
    <header className="top">
      <div className="brand">
        <b>ภาพตัดความคิด</b>
        <input className="wsname" aria-label="ชื่อพื้นที่ความคิด" value={s.ws.name} readOnly={s.readOnly} size={Math.max(8, s.ws.name.length)}
          onChange={e => useStore.setState({ ws: { ...s.ws, name: e.target.value } })}
          onFocus={() => s.commit()} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      </div>
      <nav className="views" aria-label="มุมมอง" data-tour="views">
        {VIEWS.map(v => (
          <button key={v.v} aria-pressed={s.view === v.v} onClick={() => s.setView(v.v)} title={`${v.th} (${v.key})`}>
            {v.icon}{v.th} <span className="en">{v.en}</span> <kbd>{v.key}</kbd>
          </button>
        ))}
      </nav>
      {s.view === 'axon' && (
        <button className="tbtn hide-sm" onClick={s.toggleExpanded} title="กางหรือหุบแผ่นชั้น">⇕ {s.expanded ? 'หุบชั้น' : 'กางชั้น'}</button>
      )}
      <div className="spacer" />
      {sel?.layerId && (
        <div className="chip" title="โหมดโฟกัส: เห็นเฉพาะตัวที่เชื่อมอยู่">
          <span>โฟกัส · {sel.title}</span>
          <span className="depth" role="group" aria-label="ความลึกของโฟกัส">
            <button aria-pressed={s.focusDepth === 'direct'} onClick={() => s.setFocusDepth('direct')} title="เห็นเฉพาะตัวที่เชื่อมตรง">เชื่อมตรง</button>
            <button aria-pressed={s.focusDepth === 'chain'} onClick={() => s.setFocusDepth('chain')} title="ไล่ตามลูกศรทั้งสาย ขึ้นไปหาต้นทางและลงไปจนสุด">ทั้งสาย</button>
          </span>
          <button onClick={() => s.select(null)} aria-label="ออกจากโหมดโฟกัส (Esc)">×</button>
        </div>
      )}
      <button className="tbtn search-btn hide-sm" onClick={() => useOverlay.getState().set({ search: true })}>
        <span>⌕ <span className="lbl">ค้นหาความคิด</span></span><kbd>{MOD} K</kbd>
      </button>
      <div className="btngroup">
        <button className="tbtn icon ghost" onClick={s.undo} disabled={!s.past.length} title={`เลิกทำ (${MOD} Z)`} aria-label="เลิกทำ">↶</button>
        <button className="tbtn icon ghost" onClick={s.redo} disabled={!s.future.length} title={`ทำซ้ำ (${MOD} Shift Z)`} aria-label="ทำซ้ำ">↷</button>
      </div>
      <div className="menu" ref={menuRef}>
        <button className="tbtn" aria-expanded={menu} onClick={() => setMenu(!menu)}>ไฟล์ ▾</button>
        {menu && (
          <div className="menu-pop" role="menu">
            <button onClick={() => { setMenu(false); exportWorkspace(); }}>ส่งออก .json <small>เก็บ / ส่งต่อ</small></button>
            <label>นำเข้า .json <small>{cloudEnabled ? 'เป็นพื้นที่ใหม่' : 'เปิดงานที่เคยส่งออก'}</small>
              <input ref={fileRef} type="file" accept=".json,application/json" hidden
                onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; setMenu(false); }} />
            </label>
            <hr />
            {cloudEnabled ? (
              <button onClick={() => { setMenu(false); closeWorkspace(); }}>พื้นที่ทั้งหมด… <small>สลับ / สร้างใหม่</small></button>
            ) : <>
              <button onClick={() => { setMenu(false); useStore.setState({ started: false, sel: null }); }}>เริ่มพื้นที่ใหม่… <small>เลือกแม่แบบ</small></button>
              <button onClick={() => { setMenu(false); s.start('sample'); toast('เปิดตัวอย่างแล้ว · กดเลิกทำเพื่อกลับไปงานเดิม', { label: 'เลิกทำ', run: () => useStore.getState().undo() }); }}>
                เปิดตัวอย่าง <small>ระบบงานก่อสร้าง</small></button>
            </>}
            <hr />
            <button onClick={() => { setMenu(false); onTour(); }}>วิธีใช้ <small>?</small></button>
          </div>
        )}
      </div>
      <button className="tbtn icon hide-sm" onClick={onTour} title="วิธีใช้ (?)" aria-label="วิธีใช้">?</button>
      <CloudBar />
    </header>
  );
}
