import { useCallback, useEffect, useState } from 'react';
import { useStore } from './store';
import { TopBar, exportWorkspace } from './components/TopBar';
import { Side } from './components/Side';
import { Stage } from './components/Stage';
import { Tray } from './components/Tray';
import { Blueprint } from './components/Blueprint';
import { Tour } from './components/Tour';
import { ConnectModal, SearchModal, TypePicker, useOverlay } from './components/Overlays';
import { Toasts, isTyping, toast } from './ui';
import { LINK_TYPES } from './model';

export default function App() {
  const started = useStore(s => s.started);
  const tourDone = useStore(s => s.tourDone);
  const readOnly = useStore(s => s.readOnly);
  const [tour, setTour] = useState(false);
  const closeTour = useCallback(() => { setTour(false); useStore.getState().setTourDone(true); }, []);

  // ทัวร์เปิดเองครั้งแรกหลังเลือกวิธีเริ่ม
  useEffect(() => { if (started && !tourDone) { const t = setTimeout(() => setTour(true), 450); return () => clearTimeout(t); } }, [started, tourDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState();
      const ov = useOverlay.getState();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); ov.set({ search: !ov.search }); return; }
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); exportWorkspace(); return; }
      if (ov.typePick && ['1', '2', '3'].includes(e.key)) {
        e.preventDefault();
        const type = LINK_TYPES[+e.key - 1];
        (document.querySelectorAll('.picker button')[+e.key - 1] as HTMLButtonElement | undefined)?.click();
        void type; return;
      }
      if (isTyping(e) || ov.search || ov.connect || ov.typePick) return;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? s.redo() : s.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); s.redo(); return; }
      if (mod || e.altKey) return;
      if (e.key === 'Escape') { s.select(null); return; }
      if (!s.started) return;
      if (e.key === '1') s.setView('axon');
      else if (e.key === '2') s.setView('plan');
      else if (e.key === '3') s.setView('section');
      else if (e.key === 'n' || e.key === 'N' || e.key === '/') { e.preventDefault(); document.getElementById('quick')?.focus(); }
      else if (e.key === '?') setTour(true);
      else if ((e.key === 'Delete' || e.key === 'Backspace') && s.sel) {
        const t = s.ws.thoughts.find(x => x.id === s.sel);
        s.deleteThought(s.sel);
        toast(`ลบ “${t?.title}” แล้ว`, { label: 'เลิกทำ', run: () => useStore.getState().undo() });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={'app' + (readOnly ? ' ro' : '')}>
      <TopBar onTour={() => setTour(true)} />
      <div className="main">
        <Side />
        <div className="center">
          <Stage />
          <Tray />
        </div>
        <Blueprint />
      </div>
      <TypePicker />
      <SearchModal />
      <ConnectModal />
      <Toasts />
      <Tour open={tour} onClose={closeTour} />
    </div>
  );
}
