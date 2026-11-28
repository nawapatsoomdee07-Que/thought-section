import { useEffect, useRef, useState } from 'react';
import { focusOf, linksOf, useStore } from '../store';
import { LINK, code, districtOf, levelLabel, plateSize, sortedLayers } from '../model';
import type { Thought } from '../types';
import { SheetDefs, toast } from '../ui';
import { useOverlay } from '../components/Overlays';

const U = 10;            // 1 หน่วยแปลน = 10 px ใน svg
const CW = 184, CH = 50; // ขนาดการ์ด
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

type Drag =
  | { mode: 'card'; id: string; ox: number; oy: number; sx: number; sy: number; moved: boolean }
  | { mode: 'link'; from: string; x: number; y: number }
  | { mode: 'group'; id: string; lx: number; ly: number; moved: boolean }
  | { mode: 'resize'; id: string; x0: number; y0: number }
  | { mode: 'pan'; sx: number; sy: number; cam: Cam; moved: boolean };
type Cam = { x: number; y: number; w: number; h: number };

export function focusTitleSoon() {
  setTimeout(() => { const el = document.querySelector<HTMLTextAreaElement>('.bp textarea.title'); el?.focus(); el?.select(); }, 60);
}

export function PlanView() {
  const s = useStore();
  const ws = s.ws;
  const layers = sortedLayers(ws);
  const lay = layers.find(l => l.id === s.planLayer) ?? layers[0];
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [tmp, setTmp] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [drop, setDrop] = useState(false);
  const [cam, setCam] = useState<Cam | null>(null); // null = พอดีกับงาน
  const [box, setBox] = useState({ w: 800, h: 500 });
  const camRef = useRef<Cam>({ x: 0, y: 0, w: 1, h: 1 });

  useEffect(() => {
    const el = svgRef.current; if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (r.width && r.height) setBox({ w: r.width, h: r.height }); });
    ro.observe(el); return () => ro.disconnect();
  }, [lay?.id]);
  // ล้อเมาส์ = ซูมรอบตำแหน่งเมาส์
  useEffect(() => {
    const el = svgRef.current; if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const c = camRef.current; const r = el.getBoundingClientRect();
      const f = Math.min(1.6, Math.max(.6, Math.exp(e.deltaY * (e.ctrlKey ? .01 : .0015))));
      const w = Math.min(Math.max(c.w * f, 240), 6000), h = w * c.h / c.w;
      const px = c.x + (e.clientX - r.left) / r.width * c.w, py = c.y + (e.clientY - r.top) / r.height * c.h;
      setCam({ x: px - (px - c.x) * w / c.w, y: py - (py - c.y) * h / c.h, w, h });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [lay?.id]);

  const pt = (cx: number, cy: number) => {
    const svg = svgRef.current!; const p = svg.createSVGPoint(); p.x = cx; p.y = cy;
    const r = p.matrixTransform(svg.getScreenCTM()!.inverse()); return { x: r.x / U, y: r.y / U };
  };
  const { w: PW, h: PH } = plateSize(ws);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current; if (!d || !svgRef.current) return;
      const p = pt(e.clientX, e.clientY);
      const st = useStore.getState();
      if (d.mode === 'card') {
        if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return;
        if (!d.moved) { st.commit(); d.moved = true; }
        st.moveThought(d.id, Math.max(9.5, p.x - d.ox), Math.max(3, p.y - d.oy));
      } else if (d.mode === 'link') {
        setTmp({ x1: d.x * U, y1: d.y * U, x2: p.x * U, y2: p.y * U });
      } else if (d.mode === 'group') {
        const dx = p.x - d.lx, dy = p.y - d.ly;
        if (!d.moved) { st.commit(); d.moved = true; }
        st.dragGroup(d.id, dx, dy); d.lx = p.x; d.ly = p.y;
      } else if (d.mode === 'resize') {
        st.updateGroup(d.id, { w: p.x - d.x0, h: p.y - d.y0 }, false);
      } else if (d.mode === 'pan') {
        const el = svgRef.current.getBoundingClientRect();
        const dx = (e.clientX - d.sx) * d.cam.w / el.width, dy = (e.clientY - d.sy) * d.cam.h / el.height;
        if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return;
        d.moved = true; setCam({ ...d.cam, x: d.cam.x - dx, y: d.cam.y - dy });
      }
    };
    const up = (e: PointerEvent) => {
      const d = drag.current; drag.current = null; if (!d) return;
      const st = useStore.getState();
      if (d.mode === 'card') {
        if (!d.moved) { st.select(st.sel === d.id ? null : d.id); return; }
        const before = st.ws.thoughts.find(t => t.id === d.id)?.groupId;
        st.settleThought(d.id);
        const after = useStore.getState().ws.thoughts.find(t => t.id === d.id)?.groupId;
        if (before !== after) toast(after ? `ย้ายเข้าอาคาร ${st.ws.groups.find(g => g.id === after)?.name}` : 'ย้ายออกนอกอาคาร');
      } else if (d.mode === 'link') {
        setTmp(null);
        const el = (document.elementFromPoint(e.clientX, e.clientY) as Element | null)?.closest('[data-card]');
        const to = el?.getAttribute('data-card');
        if (to && to !== d.from) useOverlay.getState().set({ typePick: { from: d.from, to, x: e.clientX, y: e.clientY } });
      } else if (d.mode === 'pan') {
        if (!d.moved && st.sel) st.select(null);
      } else if (d.mode === 'group' || d.mode === 'resize') {
        // ความคิดที่ผังอาคารใหม่ครอบ/หลุด: คำนวณอาคารใหม่
        const ws2 = useStore.getState().ws;
        ws2.thoughts.filter(t => t.layerId).forEach(t => useStore.getState().settleThought(t.id));
        if (d.mode === 'resize') { /* บันทึกประวัติก่อนเริ่มแล้ว */ }
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!lay) {
    return (
      <div className="empty"><div className="empty-card">
        <h2>ยังไม่มีชั้นความคิด</h2>
        <p>ชั้นคือระดับความคิดจากภาพใหญ่ลงไปถึงข้อมูล ตั้งเองได้ทั้งหมด หรือเริ่มจากแม่แบบ B แล้วค่อยแก้</p>
        <div className="row">
          <button className="tbtn" style={{ background: 'var(--ink)', color: 'var(--paper)' }} onClick={() => s.start('B')}>ใช้แม่แบบ B</button>
          <button className="tbtn" onClick={() => { const id = s.addLayer('ชั้น 1'); s.setPlanLayer(id); }}>สร้างชั้นเอง</button>
        </div>
      </div></div>
    );
  }

  const focus = focusOf(ws, s.sel, s.focusDepth);
  const rel = focus?.nodes ?? null;
  const ts = ws.thoughts.filter(t => t.layerId === lay.id);

  // กรอบ "พอดีกับงาน": ครอบทุกอาคารและความคิดของทุกชั้น (ทุกชั้นใช้กรอบเดียวกัน สลับชั้นแล้วตำแหน่งตรงกันเหมือนแปลนซ้อน)
  const fit = (() => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (a: number, b: number, c: number, d: number) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
    ws.groups.forEach(g => add(g.x * U, g.y * U, (g.x + g.w) * U, (g.y + g.h) * U));
    ws.thoughts.forEach(t => { if (t.layerId) add(t.x * U - CW / 2, t.y * U - CH / 2, t.x * U + CW / 2, t.y * U + CH / 2 + 54); });
    // ครอบทั้งแผ่นชั้นเสมอ (แผ่นขยายเองเมื่องานล้น) แล้วค่อยซูมเข้าเองได้
    add(0, 0, PW * U, PH * U);
    x0 = Math.min(x0 - 40, -30); x1 += 60; y0 = Math.min(y0 - 30, -62); y1 += 40;
    let w = x1 - x0, h = y1 - y0;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const a = box.w / box.h; if (w / h < a) w = h * a; else h = w / a;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  })();
  const view = cam ? { ...cam, h: cam.w * box.h / box.w } : fit;
  camRef.current = view;
  const P = (t: Thought) => ({ x: t.x * U, y: t.y * U });
  const edge = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = b.x - a.x, dy = b.y - a.y; const k = Math.max(Math.abs(dx) / (CW / 2 + 6), Math.abs(dy) / (CH / 2 + 6)) || 1;
    return { x: a.x + dx / k, y: a.y + dy / k };
  };

  return (
    <div style={{ position: 'absolute', inset: 0 }}
      onDragOver={e => { if (e.dataTransfer.types.includes('text/x-thought')) { e.preventDefault(); setDrop(true); } }}
      onDragLeave={() => setDrop(false)}
      onDrop={e => {
        e.preventDefault(); setDrop(false);
        const id = e.dataTransfer.getData('text/x-thought'); if (!id) return;
        const p = pt(e.clientX, e.clientY);
        s.placeThought(id, lay.id, { x: Math.max(9.5, p.x), y: Math.max(3, p.y) });
        s.select(id);
        const t = useStore.getState().ws.thoughts.find(x => x.id === id);
        const g = useStore.getState().ws.groups.find(x => x.id === t?.groupId);
        toast(`วางลงชั้น ${lay.name}${g ? ' · อาคาร ' + g.name : ''}`, { label: 'เลิกทำ', run: () => useStore.getState().undo() });
      }}>
      <svg ref={svgRef} className="sheet" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="img" aria-label={`แปลนชั้น ${lay.name}`}
        onPointerDown={e => {
          const target = e.target as Element;
          const p = pt(e.clientX, e.clientY);
          const hd = target.closest('[data-handle]');
          if (hd) { const t = ws.thoughts.find(x => x.id === hd.getAttribute('data-handle'))!; drag.current = { mode: 'link', from: t.id, x: t.x + CW / 2 / U, y: t.y }; e.preventDefault(); return; }
          const rs = target.closest('[data-jump]');
          if (rs) { s.select(rs.getAttribute('data-jump')); return; }
          const lk = target.closest('[data-link]');
          if (lk) { s.select(lk.getAttribute('data-link')); return; }
          const gr = target.closest('[data-gresize]');
          if (gr) { const g = ws.groups.find(x => x.id === gr.getAttribute('data-gresize'))!; s.commit(); drag.current = { mode: 'resize', id: g.id, x0: g.x, y0: g.y }; e.preventDefault(); return; }
          const gh = target.closest('[data-ghdr]');
          if (gh) { drag.current = { mode: 'group', id: gh.getAttribute('data-ghdr')!, lx: p.x, ly: p.y, moved: false }; e.preventDefault(); return; }
          const c = target.closest('[data-card]');
          if (c) { const t = ws.thoughts.find(x => x.id === c.getAttribute('data-card'))!; drag.current = { mode: 'card', id: t.id, ox: p.x - t.x, oy: p.y - t.y, sx: e.clientX, sy: e.clientY, moved: false }; return; }
          drag.current = { mode: 'pan', sx: e.clientX, sy: e.clientY, cam: camRef.current, moved: false };
        }}
        onDoubleClick={e => {
          if ((e.target as Element).closest('[data-card],[data-ghdr],[data-jump]')) return;
          const p = pt(e.clientX, e.clientY);
          if (p.x < 0 || p.y < 0 || p.x > PW || p.y > PH) return;
          s.addThoughtAt(lay.id, Math.max(9.5, p.x), Math.max(3, p.y), 'ความคิดใหม่');
          focusTitleSoon();
        }}>
        <SheetDefs />
        {/* แผ่นชั้น */}
        <rect x="0" y="0" width={PW * U} height={PH * U} fill="#F8F7F3" stroke="#2D2A25" strokeWidth="1.2" />
        <rect x="0" y="0" width={PW * U} height={PH * U} fill="url(#grid)" />
        <rect x="0" y="0" width={PW * U} height={PH * U} fill="url(#grid5)" />
        <text x="0" y="-18" className="mono" fontSize="11" fill="#8C8579" letterSpacing="1.5">{levelLabel(lay)} · แปลนชั้น</text>
        <text x="100" y="-16" className="serif" fontSize="24" fontWeight="600">{lay.name}</text>
        <text x={PW * U} y="-18" className="mono" fontSize="10.5" fill="#8C8579" textAnchor="end">
          {ts.length} ความคิด · ดับเบิลคลิกที่ว่างเพื่อสร้าง · ลาก ○ เพื่อเชื่อม
        </text>
        {/* มาตราส่วน: 1 ช่องใหญ่ = 10 หน่วย */}
        <g transform={`translate(0 ${PH * U + 14})`} className="mono">
          <rect x="0" y="0" width="50" height="5" fill="#2D2A25" /><rect x="50" y="0" width="50" height="5" fill="none" stroke="#2D2A25" />
          <text x="108" y="6" fontSize="9.5" fill="#8C8579">10 หน่วย</text>
        </g>

        {/* ย่านบริษัท: พื้นสีอ่อนครอบทุกอาคารของบริษัทเดียวกัน */}
        {ws.companies.map(c => {
          const d = districtOf(ws, c.id); if (!d) return null;
          return (
            <g key={c.id} pointerEvents="none">
              <rect x={d.x * U} y={d.y * U} width={d.w * U} height={d.h * U} rx="6" fill={c.color} fillOpacity=".38" stroke={c.color} strokeWidth="1.5" />
              <text x={d.x * U + 12} y={(d.y + d.h) * U - 14} className="mono" fontSize="11" letterSpacing="2.5" fill="#5C564C">{c.name.toUpperCase()}</text>
            </g>
          );
        })}

        {/* อาคาร */}
        {ws.groups.map(g => (
          <g key={g.id}>
            <rect x={g.x * U} y={g.y * U} width={g.w * U} height={g.h * U} fill={`url(#h-${g.hatch})`} stroke="#2D2A25" strokeDasharray="6 4" />
            <g className="ghdr" data-ghdr={g.id}>
              <rect x={g.x * U} y={g.y * U} width={g.w * U} height="22" fill="#2D2A25" />
              <text x={g.x * U + 10} y={g.y * U + 15} className="mono" fontSize="10.5" letterSpacing="2" fill="#F2F0EB">{clip(g.name.toUpperCase(), Math.floor(g.w * U / 9.5))}</text>
              <title>ลากเพื่อย้ายอาคาร (ความคิดข้างในทุกชั้นย้ายตาม)</title>
            </g>
            <rect className="gresize" data-gresize={g.id} x={(g.x + g.w) * U - 7} y={(g.y + g.h) * U - 7} width="12" height="12"><title>ลากเพื่อขยายอาคาร</title></rect>
          </g>
        ))}

        {/* เส้นในชั้นเดียวกัน */}
        {ws.links.map(k => {
          const a = ws.thoughts.find(t => t.id === k.from)!, b = ws.thoughts.find(t => t.id === k.to)!;
          if (a.layerId !== lay.id || b.layerId !== lay.id) return null;
          const pa = edge(P(a), P(b)), pb = edge(P(b), P(a));
          const dim = focus && !focus.links.has(k.id);
          const d = `M${pa.x} ${pa.y}L${pb.x} ${pb.y}`;
          return (
            <g key={k.id} className={dim ? 'dim' : ''}>
              <path className={'lk ' + k.type} d={d} markerEnd={`url(#m-${k.type})`} />
              <path className="lk-hit" d={d} data-link={k.from}><title>{LINK[k.type].th}{k.note ? ' · ' + k.note : ''}</title></path>
            </g>
          );
        })}

        {/* การ์ดความคิด + ป้าย ▲▼ ของเส้นที่ไปชั้นอื่น (สัญลักษณ์เดียวกับบันไดขึ้นลงในแปลน) */}
        {ts.map(t => {
          const p = P(t); const dim = rel && !rel.has(t.id);
          const ks = linksOf(ws, t.id);
          const cross = ks.filter(k => ws.thoughts.find(x => x.id === (k.from === t.id ? k.to : k.from))?.layerId !== lay.id);
          return (
            <g key={t.id}>
              <g className={'card' + (t.groupId ? '' : ' free') + (s.sel === t.id ? ' sel' : '') + (dim ? ' dim' : '')} data-card={t.id}
                transform={`translate(${p.x - CW / 2},${p.y - CH / 2})`}>
                <title>{t.title}</title>
                <rect className="b" width={CW} height={CH} rx="2" />
                <rect width="4" height={CH} fill={lay.color} />
                <text x="14" y="21" fontSize="13.5" fontWeight="500">{clip(t.title, 22)}</text>
                <text className="meta mono" x="14" y="38" fontSize="10" fill="#8C8579">{code(t)} · {ks.length} เส้น{t.hotlink ? '  ↗ ลิงก์' : ''}{t.groupId ? '' : '  · นอกอาคาร'}</text>
                <circle className="handle" data-handle={t.id} cx={CW} cy={CH / 2} r="7"><title>ลากไปวางบนอีกการ์ดเพื่อเชื่อม</title></circle>
              </g>
              {cross.slice(0, 4).map((k, i) => {
                const o = ws.thoughts.find(x => x.id === (k.from === t.id ? k.to : k.from))!;
                const ol = o.layerId ? ws.layers.find(l => l.id === o.layerId) : null;
                const up = ol ? ol.order < lay.order : false;
                const x = p.x - CW / 2 + (i % 2) * 92, y = p.y + CH / 2 + 6 + Math.floor(i / 2) * 24; const c = LINK[k.type].color;
                const dash = k.type === 'call' ? '5 3' : k.type === 'handoff' ? '1 3' : undefined;
                return (
                  <g key={k.id} className={'riser' + (focus && !focus.links.has(k.id) ? ' dim' : '')} data-jump={o.id}>
                    <title>{k.from === t.id ? 'ส่งออกไป' : 'รับจาก'} “{o.title}” · {LINK[k.type].th}</title>
                    <rect x={x} y={y} width="88" height="20" rx="10" fill="#F8F7F3" stroke={c} strokeWidth="1.2" strokeDasharray={dash} strokeLinecap="round" />
                    <text x={x + 10} y={y + 14} fontSize="10" fill={c} className="mono">{ol ? (up ? '▲ ' : '▼ ') + clip(ol.name, 9) : '◇ โต๊ะร่าง'}</text>
                  </g>
                );
              })}
            </g>
          );
        })}

        {tmp && <g pointerEvents="none"><line x1={tmp.x1} y1={tmp.y1} x2={tmp.x2} y2={tmp.y2} stroke="#2D2A25" strokeWidth="1.5" strokeDasharray="4 4" /><circle cx={tmp.x2} cy={tmp.y2} r="4" fill="#2D2A25" /></g>}

        {!ts.length && (
          <text x={PW * U / 2} y={PH * U / 2} textAnchor="middle" fontSize="14" fill="#8C8579">
            ชั้นนี้ยังว่าง · ลากความคิดจากโต๊ะร่างขึ้นมา หรือดับเบิลคลิกที่ว่างเพื่อสร้าง
          </text>
        )}
        {/* ทิศเหนือ: โยงกับภาพตัด (มองไปทางทิศเหนือ) */}
        <g transform={`translate(${PW * U + 32},${PH * U - 30})`}><circle r="16" fill="none" stroke="#2D2A25" /><path d="M0-14L6 8L0 3L-6 8z" fill="#2D2A25" /><text y="-22" textAnchor="middle" className="mono" fontSize="10">N</text></g>
      </svg>
      <div className="fkey" aria-label="กองชั้น">
        <button className="fit" onClick={() => setCam(null)} title="ซูมให้พอดีกับงาน" aria-pressed={false} disabled={!cam}>⤢ พอดีจอ</button>
        <div className="t">กองชั้น</div>
        {layers.map(l => (
          <button key={l.id} aria-pressed={l.id === lay.id} onClick={() => s.setPlanLayer(l.id)} title={l.name}>
            <span>{levelLabel(l)}</span>{l.name}
          </button>
        ))}
      </div>
      {drop && <div className="dropzone">ปล่อยเพื่อวางลงชั้น {lay.name}</div>}
    </div>
  );
}
