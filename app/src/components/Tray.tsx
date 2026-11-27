import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { code } from '../model';
import { getDictation, type Dictation } from '../platform';
import { toast } from '../ui';

/** แตกข้อความยาว (เช่น ถอดเสียงมา) เป็นความคิดหลายก้อน: ขึ้นบรรทัดใหม่ / bullet / จุดจบประโยค */
export function splitThoughts(text: string): string[] {
  return text
    .split(/\r?\n+/)
    .flatMap(line => line.split(/(?<=[.!?])\s+|\s+[•·▪]\s+/))
    .map(x => x.replace(/^\s*(?:[-*•·▪]|\d+[.)])\s+/, '').trim())
    .filter(x => x.length > 1);
}

function Pour() {
  const pour = useStore(s => s.pour);
  const [v, setV] = useState('');
  const [partial, setPartial] = useState('');
  const [split, setSplit] = useState<{ items: string[]; keep: boolean[] } | null>(null);
  const [dict, setDict] = useState<Dictation | null>(null);
  const [listening, setListening] = useState(false);
  const inp = useRef<HTMLInputElement>(null);

  // พูดแทนพิมพ์: มีเมื่อเปิดผ่านลิงก์ claude.ai บนเบราว์เซอร์ที่รองรับ
  useEffect(() => {
    let alive = true; const offs: (() => void)[] = [];
    getDictation().then(d => {
      if (!alive || !d) return;
      setDict(d);
      offs.push(d.onPartial(e => setPartial(e.text)));
      offs.push(d.onFinal(e => { setPartial(''); setV(x => (x ? x + ' ' : '') + e.text.trim()); }));
      offs.push(d.onState(e => {
        setListening(e.state === 'listening' || e.state === 'starting');
        if (e.state === 'idle' && (e.reason === 'not_granted')) toast('ไม่ได้รับอนุญาตใช้ไมโครโฟน · พิมพ์แทนได้ตามปกติ');
      }));
    });
    return () => { alive = false; offs.forEach(f => f?.()); };
  }, []);

  const commit = () => {
    const t = v.trim(); if (!t) return;
    pour([t]); setV('');
  };
  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    const items = splitThoughts(text);
    if (items.length > 1) { e.preventDefault(); setSplit({ items, keep: items.map(() => true) }); }
  };
  const mic = () => {
    if (!dict) return;
    if (listening) { dict.stop().catch(() => {}); return; }
    dict.start({ language: 'th' }).catch((err: { code?: string }) => {
      if (err?.code === 'not_granted') toast('ไม่ได้รับอนุญาตใช้ไมโครโฟน · พิมพ์แทนได้ตามปกติ');
    });
    inp.current?.focus();
  };

  return (
    <div className="pour" data-tour="pour">
      <div className="lbl">
        <label htmlFor="quick">เทความคิด</label>
        <small><kbd>N</kbd> หรือ <kbd>/</kbd> เพื่อพิมพ์</small>
      </div>
      <div className="in">
        <input id="quick" ref={inp} value={v} autoComplete="off"
          placeholder={listening ? 'กำลังฟัง… พูดได้เลย' : 'พิมพ์สิ่งที่คิดอยู่… แล้วกด Enter'}
          onChange={e => setV(e.target.value)} onPaste={onPaste}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); commit(); }
            if (e.key === 'Escape') (e.target as HTMLInputElement).blur();
          }} />
        {dict && (
          <button className={'mic' + (listening ? ' on' : '')} onClick={mic} aria-pressed={listening}
            title={listening ? 'หยุดฟัง' : 'พูดแทนพิมพ์'} aria-label={listening ? 'หยุดฟัง' : 'พูดแทนพิมพ์'}>
            <svg viewBox="0 0 16 16"><path d="M8 10a2.5 2.5 0 0 0 2.5-2.5v-4a2.5 2.5 0 0 0-5 0v4A2.5 2.5 0 0 0 8 10Zm4.5-2.5a.6.6 0 0 0-1.2 0 3.3 3.3 0 0 1-6.6 0 .6.6 0 0 0-1.2 0 4.5 4.5 0 0 0 3.9 4.46V14H5.8a.6.6 0 0 0 0 1.2h4.4a.6.6 0 0 0 0-1.2H8.6v-2.04A4.5 4.5 0 0 0 12.5 7.5Z" /></svg>
          </button>
        )}
      </div>
      <p>{partial ? <span className="partial">“{partial}”</span> : 'ไม่ต้องเลือกชั้น ไม่ต้องกรอกอะไรเพิ่ม · วางข้อความยาวเพื่อแตกเป็นหลายก้อน'}</p>

      {split && (
        <div className="split" role="dialog" aria-label="แตกข้อความเป็นหลายความคิด">
          <h4>แตกเป็น {split.keep.filter(Boolean).length} ความคิด?</h4>
          <p className="hint">ข้อความที่วางมีหลายประโยค ติ๊กออกอันที่ไม่ต้องการ แล้วเทลงโต๊ะร่างทีเดียว</p>
          <ul>
            {split.items.map((it, i) => (
              <li key={i}>
                <input type="checkbox" id={'sp' + i} checked={split.keep[i]} onChange={() => setSplit({ ...split, keep: split.keep.map((k, j) => j === i ? !k : k) })} />
                <label htmlFor={'sp' + i}>{it}</label>
              </li>
            ))}
          </ul>
          <div className="row">
            <button className="tbtn" onClick={() => { setV(split.items.join(' ')); setSplit(null); }}>รวมเป็นก้อนเดียว</button>
            <button className="tbtn" style={{ background: 'var(--ink)', color: 'var(--paper)', borderColor: 'var(--ink)' }}
              onClick={() => { const items = split.items.filter((_, i) => split.keep[i]); pour(items); setSplit(null); toast(`เท ${items.length} ความคิดลงโต๊ะร่างแล้ว`, { label: 'เลิกทำ', run: () => useStore.getState().undo() }); }}>
              เทลงโต๊ะร่าง</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Tray() {
  const ws = useStore(s => s.ws);
  const sel = useStore(s => s.sel);
  const last = useStore(s => s.lastPoured);
  const select = useStore(s => s.select);
  const drafts = ws.thoughts.filter(t => !t.layerId).sort((a, b) => b.createdAt - a.createdAt);
  const hasLayers = ws.layers.length > 0;
  return (
    <div className="tray">
      <Pour />
      <div className="drafts" data-tour="drafts">
        <div className="hd">
          <b>โต๊ะร่าง</b>
          <span>{drafts.length
            ? `${drafts.length} ความคิดที่ยังไม่จัด · ${hasLayers ? 'ลากขึ้นแปลน หรือกดแล้วเลือกชั้นในแผงพิมพ์เขียว' : 'สร้างชั้นก่อน แล้วค่อยจัด'}`
            : 'ความคิดใหม่จะตกลงตรงนี้ก่อนเสมอ'}</span>
        </div>
        <div className="pile">
          {drafts.length ? drafts.map(t => (
            <button key={t.id} className={'scrap' + (t.id === last ? ' new' : '') + (sel === t.id ? ' sel' : '')} draggable
              onClick={() => select(sel === t.id ? null : t.id)}
              onDragStart={e => { e.dataTransfer.setData('text/x-thought', t.id); e.dataTransfer.effectAllowed = 'move'; }}>
              <span className="id">{code(t)}</span>{t.title}
            </button>
          )) : <div className="none">โต๊ะว่าง · ทุกความคิดถูกจัดลงชั้นแล้ว</div>}
        </div>
      </div>
    </div>
  );
}
