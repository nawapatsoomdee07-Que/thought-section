import { useRef, useState } from 'react';
import { useStore } from '../store';
import { LAYER_COLORS, LINK, LINK_TYPES, levelLabel, sortedLayers } from '../model';
import { HatchSwatch, LineSample, toast, useDismiss } from '../ui';

function InlineInput({ initial = '', placeholder, onDone }: { initial?: string; placeholder: string; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(initial);
  const done = useRef(false);
  const finish = (val: string | null) => { if (done.current) return; done.current = true; onDone(val); };
  return (
    <input className="inline-edit" autoFocus value={v} placeholder={placeholder} onChange={e => setV(e.target.value)}
      onFocus={e => e.target.select()}
      onKeyDown={e => { if (e.key === 'Enter') finish(v.trim() || null); if (e.key === 'Escape') { e.stopPropagation(); finish(null); } }}
      onBlur={() => finish(v.trim() || null)} />
  );
}

function Palette({ value, onPick, onClose }: { value: string; onPick: (c: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(true, ref, onClose);
  return (
    <div className="palette" ref={ref} role="listbox" aria-label="สีชั้น">
      {LAYER_COLORS.map(c => (
        <button key={c} className={c === value ? 'on' : ''} style={{ background: c }} aria-label={c} onClick={() => { onPick(c); onClose(); }} />
      ))}
    </div>
  );
}

export function Side() {
  const s = useStore();
  const ws = s.ws;
  const layers = sortedLayers(ws);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [colorFor, setColorFor] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const count = (id: string) => ws.thoughts.filter(t => t.layerId === id).length;
  const gcount = (id: string) => ws.thoughts.filter(t => t.groupId === id).length;

  return (
    <aside className="side" aria-label="ชั้นและอาคาร">
      <section data-tour="layers">
        <h3>ชั้นความคิด <small>{layers.length ? `${layers.length} ชั้น` : 'ยังไม่มีชั้น'}</small></h3>
        <p className="hint">ระดับความคิดจากภาพใหญ่ลงไปถึงข้อมูล ตั้งชื่อและจำนวนเอง · ดับเบิลคลิกเพื่อแก้ชื่อ</p>
        {layers.map((l, i) => (
          <div key={l.id}>
            <div className={'lrow' + (s.view === 'plan' && s.planLayer === l.id ? ' on' : '')}
              onClick={() => { s.setPlanLayer(l.id); s.setView('plan'); }}
              onDoubleClick={() => setEditing(l.id)}>
              <span className="no">{levelLabel(l)}</span>
              <button className="sw" style={{ background: l.color }} aria-label={`เปลี่ยนสีชั้น ${l.name}`}
                onClick={e => { e.stopPropagation(); setColorFor(colorFor === l.id ? null : l.id); }} />
              {editing === l.id
                ? <span onClick={e => e.stopPropagation()}><InlineInput initial={l.name} placeholder="ชื่อชั้น" onDone={v => { if (v && v !== l.name) s.updateLayer(l.id, { name: v }); setEditing(null); }} /></span>
                : <span className="nm" title={l.name}>{l.name}</span>}
              <span className="ct">{count(l.id)}</span>
              {editing !== l.id && (
                <span className="rowtools" onClick={e => e.stopPropagation()}>
                  <button title="เลื่อนขึ้น" aria-label="เลื่อนชั้นขึ้น" disabled={i === 0} onClick={() => s.moveLayer(l.id, -1)}>↑</button>
                  <button title="เลื่อนลง" aria-label="เลื่อนชั้นลง" disabled={i === layers.length - 1} onClick={() => s.moveLayer(l.id, 1)}>↓</button>
                  <button title="แก้ชื่อ" aria-label="แก้ชื่อชั้น" onClick={() => setEditing(l.id)}>✎</button>
                  <button className="del" title="ลบชั้น" aria-label="ลบชั้น" onClick={() => setConfirm(l.id)}>×</button>
                </span>
              )}
              {colorFor === l.id && <span onClick={e => e.stopPropagation()}><Palette value={l.color} onPick={c => s.updateLayer(l.id, { color: c })} onClose={() => setColorFor(null)} /></span>}
            </div>
            {confirm === l.id && (
              <div className="confirm" role="alertdialog">
                ลบชั้น “{l.name}”? {count(l.id) ? `ความคิด ${count(l.id)} ก้อนจะกลับไปอยู่บนโต๊ะร่าง ไม่หาย` : 'ชั้นนี้ว่างอยู่'}
                <div>
                  <button className="danger" autoFocus onClick={() => { s.deleteLayer(l.id); setConfirm(null); toast(`ลบชั้น “${l.name}” แล้ว`, { label: 'เลิกทำ', run: () => useStore.getState().undo() }); }}>ลบชั้น</button>
                  <button onClick={() => setConfirm(null)}>ยกเลิก</button>
                </div>
              </div>
            )}
          </div>
        ))}
        {adding === 'layer'
          ? <div style={{ marginTop: 6 }}><InlineInput placeholder="ชื่อชั้นใหม่ แล้วกด Enter" onDone={v => { if (v) { const id = s.addLayer(v); s.setPlanLayer(id); toast(`เพิ่มชั้น “${v}” ไว้ล่างสุด · ใช้ ↑↓ เพื่อย้าย`); } setAdding(null); }} /></div>
          : <button className="addbtn" onClick={() => setAdding('layer')}>+ เพิ่มชั้น</button>}
        {!layers.length && <button className="addbtn solid" onClick={() => s.start('B')}>ใช้แม่แบบ B · Program → Data</button>}
      </section>

      <section data-tour="groups">
        <h3>บริษัทและอาคาร <small>{ws.companies.length ? `${ws.companies.length} บริษัท · ` : ''}{ws.groups.length} อาคาร</small></h3>
        <p className="hint">อาคาร = โปรแกรม ผังพื้นทะลุทุกชั้น · บริษัทรวมอาคารเป็นย่าน (ไม่บังคับ) · ลากหัวอาคารในแปลนเพื่อย้าย</p>
        {[...ws.companies.map(c => ({ c, gs: ws.groups.filter(g => g.companyId === c.id) })),
          { c: null, gs: ws.groups.filter(g => !g.companyId || !ws.companies.some(c => c.id === g.companyId)) }]
          .filter(({ c, gs }) => c || gs.length)
          .map(({ c, gs }) => (
          <div key={c?.id ?? 'none'} className="cblock">
            {c ? (
              <div className="crow" onDoubleClick={() => setEditing(c.id)}>
                <span className="cdot" style={{ background: c.color }} />
                {editing === c.id
                  ? <InlineInput initial={c.name} placeholder="ชื่อบริษัท" onDone={v => { if (v && v !== c.name) s.updateCompany(c.id, { name: v }); setEditing(null); }} />
                  : <span className="nm" title={c.name}>{c.name}</span>}
                <span className="ct">{gs.length}</span>
                {editing !== c.id && (
                  <span className="rowtools">
                    <button title="เพิ่มอาคารในบริษัทนี้" aria-label={`เพิ่มอาคารใน ${c.name}`} onClick={() => setAdding('group:' + c.id)}>+</button>
                    <button title="แก้ชื่อ" aria-label="แก้ชื่อบริษัท" onClick={() => setEditing(c.id)}>✎</button>
                    <button className="del" title="ลบบริษัท" aria-label="ลบบริษัท" onClick={() => setConfirm(c.id)}>×</button>
                  </span>
                )}
              </div>
            ) : ws.companies.length > 0 && <div className="crow none"><span className="nm">ไม่สังกัดบริษัท</span></div>}
            {c && confirm === c.id && (
              <div className="confirm" role="alertdialog">
                ลบบริษัท “{c.name}”? อาคาร {gs.length} หลังยังอยู่ แค่ไม่สังกัดบริษัท
                <div>
                  <button className="danger" autoFocus onClick={() => { s.deleteCompany(c.id); setConfirm(null); toast(`ลบบริษัท “${c.name}” แล้ว`, { label: 'เลิกทำ', run: () => useStore.getState().undo() }); }}>ลบบริษัท</button>
                  <button onClick={() => setConfirm(null)}>ยกเลิก</button>
                </div>
              </div>
            )}
            {gs.map(g => (
              <div key={g.id}>
                <div className={'grow' + (ws.companies.length ? ' in' : '')} onDoubleClick={() => setEditing(g.id)}>
                  <HatchSwatch hatch={g.hatch} />
                  {editing === g.id
                    ? <InlineInput initial={g.name} placeholder="ชื่ออาคาร" onDone={v => { if (v && v !== g.name) s.updateGroup(g.id, { name: v }); setEditing(null); }} />
                    : <span className="nm" title={g.name}>{g.name}</span>}
                  <span className="ct">{gcount(g.id)}</span>
                  {editing !== g.id && (
                    <span className="rowtools">
                      {ws.companies.length > 0 && (
                        <select className="move" title="ย้ายไปบริษัท" aria-label="ย้ายอาคารไปบริษัท" value={g.companyId ?? ''} onChange={e => s.setGroupCompany(g.id, e.target.value || null)}>
                          <option value="">ไม่สังกัดบริษัท</option>
                          {ws.companies.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </select>
                      )}
                      <button title="แก้ชื่อ" aria-label="แก้ชื่ออาคาร" onClick={() => setEditing(g.id)}>✎</button>
                      <button className="del" title="ลบอาคาร" aria-label="ลบอาคาร" onClick={() => setConfirm(g.id)}>×</button>
                    </span>
                  )}
                </div>
                {confirm === g.id && (
                  <div className="confirm" role="alertdialog">
                    ลบอาคาร “{g.name}”? ความคิดข้างในยังอยู่ที่เดิม แค่ไม่สังกัดอาคาร
                    <div>
                      <button className="danger" autoFocus onClick={() => { s.deleteGroup(g.id); setConfirm(null); toast(`ลบอาคาร “${g.name}” แล้ว`, { label: 'เลิกทำ', run: () => useStore.getState().undo() }); }}>ลบอาคาร</button>
                      <button onClick={() => setConfirm(null)}>ยกเลิก</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {c && adding === 'group:' + c.id && (
              <div className="grow in"><InlineInput placeholder={`ชื่ออาคารใน ${c.name}`} onDone={v => { if (v) { s.addGroup(v, c.id); if (layers.length) s.setView('plan'); toast(`เพิ่มอาคาร “${v}” ใน ${c.name}`); } setAdding(null); }} /></div>
            )}
          </div>
        ))}
        {adding === 'group'
          ? <div style={{ marginTop: 6 }}><InlineInput placeholder="ชื่ออาคาร เช่น Procurement" onDone={v => { if (v) { s.addGroup(v); if (layers.length) s.setView('plan'); toast(`เพิ่มอาคาร “${v}” · ลากหัวเพื่อย้าย ลากมุมเพื่อขยาย`); } setAdding(null); }} /></div>
          : adding === 'company'
            ? <div style={{ marginTop: 6 }}><InlineInput placeholder="ชื่อบริษัท เช่น CON INFINI" onDone={v => { if (v) { s.addCompany(v); toast(`เพิ่มบริษัท “${v}” · กด + ที่ชื่อบริษัทเพื่อเพิ่มอาคาร`); } setAdding(null); }} /></div>
            : <div className="addrow">
                <button className="addbtn" onClick={() => setAdding('group')}>+ เพิ่มอาคาร</button>
                <button className="addbtn" onClick={() => setAdding('company')}>+ เพิ่มบริษัท</button>
              </div>}
      </section>

      <section>
        <h3>เส้นเชื่อม</h3>
        <p className="hint">ลากจุด ○ ที่ขอบการ์ดในแปลนไปวางบนอีกการ์ด หรือกด “+ เชื่อม” ในแผงพิมพ์เขียวเพื่อเชื่อมข้ามชั้น</p>
        {LINK_TYPES.map(k => (
          <div className="leg" key={k}><LineSample type={k} /><div><b>{LINK[k].th}</b><span>{LINK[k].en} · เส้น{LINK[k].pattern} · {ws.links.filter(x => x.type === k).length} เส้น</span></div></div>
        ))}
      </section>
    </aside>
  );
}
