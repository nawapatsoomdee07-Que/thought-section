import { useEffect, useState } from 'react';
import { linksOf, useStore } from '../store';
import { LINK, LINK_TYPES, code, levelLabel, sortedLayers } from '../model';
import type { LinkType, Thought } from '../types';
import { LineSample, safeUrl, toast } from '../ui';
import { useOverlay } from './Overlays';

/** ช่องข้อความที่บันทึกตอนพิมพ์เสร็จ (blur) — Undo ทีละช่อง ไม่ใช่ทีละตัวอักษร */
function Field({ t, k, label, en, ph }: { t: Thought; k: 'origin' | 'tools' | 'howTo'; label: string; en: string; ph: string }) {
  const update = useStore(s => s.updateThought);
  const [v, setV] = useState(t[k] ?? '');
  useEffect(() => setV(t[k] ?? ''), [t.id, t[k]]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="fld">
      <label className="k" htmlFor={`f-${k}`}>{en}<b>{label}</b></label>
      <textarea id={`f-${k}`} rows={1} value={v} placeholder={ph} onChange={e => setV(e.target.value)}
        onBlur={() => { if ((t[k] ?? '') !== v.trim()) update(t.id, { [k]: v.trim() || undefined }); }} />
    </div>
  );
}

export function Blueprint() {
  const s = useStore();
  const ws = s.ws;
  const t = s.sel ? ws.thoughts.find(x => x.id === s.sel) : null;
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [editUrl, setEditUrl] = useState(false);
  useEffect(() => { setTitle(t?.title ?? ''); setUrl(t?.hotlink ?? ''); setEditUrl(false); }, [t?.id, t?.title, t?.hotlink]);

  const open = !!t;
  useEffect(() => { document.querySelector('.main')?.classList.toggle('panel', open); }, [open]);
  if (!t) return <aside className="bp" aria-hidden="true" />;

  const layers = sortedLayers(ws);
  const ks = linksOf(ws, t.id);
  const href = safeUrl(t.hotlink);
  const saveUrl = () => { const v = url.trim(); if (v !== (t.hotlink ?? '')) s.updateThought(t.id, { hotlink: v || undefined }); setEditUrl(false); };
  const del = () => { s.deleteThought(t.id); toast(`ลบ “${t.title}” แล้ว`, { label: 'เลิกทำ', run: () => useStore.getState().undo() }); };

  return (
    <aside className="bp on" aria-label="แบบพิมพ์เขียว">
      <div className="hdr">
        <div className="row1"><span>แบบพิมพ์เขียว · {code(t)}</span><button onClick={() => s.select(null)} aria-label="ปิดแผง (Esc)" title="ปิด (Esc)">×</button></div>
        <textarea className="title" aria-label="ชื่อความคิด" rows={1} value={title} onChange={e => setTitle(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } }}
          onBlur={() => { const v = title.trim(); if (v && v !== t.title) s.updateThought(t.id, { title: v }); else setTitle(t.title); }} />
        <div className="coord">
          <label>
            <em>ชั้น</em>
            <select value={t.layerId ?? ''} onChange={e => s.placeThought(t.id, e.target.value || null)} disabled={!layers.length}>
              <option value="">โต๊ะร่าง (ยังไม่จัด)</option>
              {layers.map(l => <option key={l.id} value={l.id}>{levelLabel(l)} {l.name}</option>)}
            </select>
          </label>
          <label>
            <em>อาคาร</em>
            <select value={t.groupId ?? ''} onChange={e => {
              const g = e.target.value || null;
              if (!t.layerId && g && layers.length) s.placeThought(t.id, s.planLayer ?? layers[0].id, undefined, g);
              else s.setThoughtGroup(t.id, g);
            }} disabled={!ws.groups.length}>
              <option value="">{ws.groups.length ? 'ไม่สังกัดอาคาร' : 'ยังไม่มีอาคาร'}</option>
              {ws.companies.map(c => {
                const gs = ws.groups.filter(g => g.companyId === c.id);
                return gs.length ? <optgroup key={c.id} label={c.name}>{gs.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</optgroup> : null;
              })}
              {ws.groups.filter(g => !g.companyId || !ws.companies.some(c => c.id === g.companyId)).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="body">
        <Field t={t} k="origin" label="ที่มา" en="ORIGIN" ph="คิดจากอะไร · เติมทีหลังก็ได้" />
        <Field t={t} k="tools" label="เครื่องมือ" en="TOOLS" ph="ใช้เครื่องมืออะไร" />
        <Field t={t} k="howTo" label="วิธีใช้" en="HOW" ph="ใช้อย่างไร" />
        <div className="fld">
          <label className="k" htmlFor="f-url">HOTLINK<b>ลิงก์ภายนอก</b></label>
          {href && !editUrl ? (
            <>
              <a className="hot" href={href} target="_blank" rel="noopener noreferrer">
                <span>เปิดลิงก์ในแท็บใหม่<small>{t.hotlink}</small></span><span className="arr" aria-hidden="true">↗</span>
              </a>
              <button className="textbtn" style={{ marginTop: 4 }} onClick={() => setEditUrl(true)}>แก้ลิงก์</button>
            </>
          ) : (
            <input id="f-url" className="url" value={url} placeholder="วาง URL · กดแล้วเปิดได้ทันที" inputMode="url"
              autoFocus={editUrl} onChange={e => setUrl(e.target.value)} onBlur={saveUrl}
              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
          )}
          {t.hotlink && !href && <div className="meta-line" style={{ color: 'var(--danger)' }}>ลิงก์นี้เปิดไม่ได้ · ต้องขึ้นต้นด้วย https://</div>}
        </div>

        <div className="fld" style={{ border: 0 }}>
          <div className="k">LINKS<b>เส้นเชื่อม {ks.length} เส้น</b></div>
          {ks.length ? (
            <ul className="conns">
              {ks.map(k => {
                const out = k.from === t.id;
                const o = ws.thoughts.find(x => x.id === (out ? k.to : k.from))!;
                const ol = o.layerId ? ws.layers.find(l => l.id === o.layerId) : null;
                return (
                  <li className="conn" key={k.id}>
                    <LineSample type={k.type} w={40} />
                    <div style={{ minWidth: 0 }}>
                      <div className="dir">{out ? 'ส่งออก →' : '← รับเข้า'} · {ol ? `${levelLabel(ol)} ${ol.name}` : 'โต๊ะร่าง'}</div>
                      <button className="go" onClick={() => s.select(o.id)}>{o.title}</button>
                      <NoteInput id={k.id} note={k.note} />
                    </div>
                    <div className="tools">
                      <select aria-label="ประเภทเส้น" value={k.type} onChange={e => s.updateLink(k.id, { type: e.target.value as LinkType })}>
                        {LINK_TYPES.map(x => <option key={x} value={x}>{LINK[x].th}</option>)}
                      </select>
                      <button className="x" aria-label="ลบเส้น" title="ลบเส้น" onClick={() => { s.deleteLink(k.id); toast('ลบเส้นแล้ว', { label: 'เลิกทำ', run: () => useStore.getState().undo() }); }}>×</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="hint" style={{ margin: '4px 0 0' }}>ยังไม่มีเส้น · เชื่อมได้กับทุกความคิด ไม่จำกัดว่าต้องชั้นติดกัน</p>}
          <button className="addbtn" onClick={() => useOverlay.getState().set({ connect: { from: t.id } })}>+ เชื่อมไปยังความคิดอื่น</button>
        </div>
      </div>
      <div className="foot">
        <span className="meta-line">เทเมื่อ {new Date(t.createdAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}</span>
        <button className="textbtn danger" onClick={del}>ลบความคิดนี้</button>
      </div>
    </aside>
  );
}

function NoteInput({ id, note }: { id: string; note?: string }) {
  const update = useStore(s => s.updateLink);
  const [v, setV] = useState(note ?? '');
  useEffect(() => setV(note ?? ''), [note]);
  return <input className="note" value={v} placeholder="เส้นนี้ส่งอะไร / ทำไม" aria-label="คำอธิบายเส้น"
    onChange={e => setV(e.target.value)} onBlur={() => { if (v.trim() !== (note ?? '')) update(id, { note: v.trim() || undefined }); }}
    onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />;
}
