import { useEffect, useRef, useState } from 'react';
import { focusOf, useStore } from '../store';
import { code, districtOf, levelLabel, plateSize, sortedLayers } from '../model';
import { SheetDefs } from '../ui';

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** ภาพตัด A–A: ตัดตามแกน x ของแปลน มองไปทางทิศเหนือ — แนวนอนตรงกับแปลน แนวตั้งคือชั้น */
export function SectionView() {
  const s = useStore();
  const ws = s.ws;
  const ls = sortedLayers(ws);
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 900, h: 600 });
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); return () => ro.disconnect();
  }, [ls.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ls.length) {
    return <div className="empty"><div className="empty-card"><h2>ยังไม่มีชั้นให้ตัด</h2><p>ภาพตัดจะเรียงชั้นจากบนสุดลงล่างสุด สร้างชั้นที่แผงซ้ายก่อน</p>
      <div className="row"><button className="tbtn" onClick={() => s.start('B')}>ใช้แม่แบบ B</button></div></div></div>;
  }
  const focus = focusOf(ws, s.sel, s.focusDepth);
  const rel = focus?.nodes ?? null;
  const n = ls.length;
  const { w: PW } = plateSize(ws);
  const X0 = 190, top = 84, rowH = Math.max(70, Math.min(108, 560 / n)), bottom = top + rowH * n;
  const sx = (x: number) => X0 + x * 10;
  const nw = 188, nh = 38;

  // ตำแหน่ง: ถ้าชนกันในแถวเดียวกันให้ดันออกจากกัน
  const pos = new Map<string, { x: number; y: number }>();
  ls.forEach((l, i) => {
    const row = ws.thoughts.filter(t => t.layerId === l.id).map(t => ({ id: t.id, x: sx(t.x) })).sort((a, b) => a.x - b.x);
    for (let it = 0; it < 30; it++) for (let j = 1; j < row.length; j++) {
      const d = row[j].x - row[j - 1].x;
      if (d < nw + 10) { const m = (nw + 10 - d) / 2; row[j].x += m; row[j - 1].x -= m; }
    }
    row.forEach(r => pos.set(r.id, { x: r.x, y: top + i * rowH + rowH / 2 }));
  });
  let minX = X0, maxX = sx(PW);
  pos.forEach(p => { minX = Math.min(minX, p.x - nw / 2 - 10); maxX = Math.max(maxX, p.x + nw / 2 + 60); });

  const left = Math.min(-10, minX - 10);
  const outIdx = new Map<string, number>(), inIdx = new Map<string, number>();
  // ขนาดที่อ่านได้: ไม่ย่อเล็กกว่า 80% ถ้าจอแคบให้เลื่อนดูด้านข้างแทน
  const vbW = maxX + 40 - left, vbH = bottom + (ws.companies.length ? 84 : 64);
  const k = Math.max(.8, Math.min(box.w / vbW, box.h / vbH, 1.25));
  return (
    <div ref={wrap} style={{ position: 'absolute', inset: 0, overflow: 'auto' }}>
    <svg className="sheet" viewBox={`${left} -6 ${vbW} ${vbH}`} role="img" aria-label="ภาพตัดความคิด"
      style={{ width: Math.max(vbW * k, box.w - 2), height: Math.max(vbH * k, box.h - 4) }}
      onClick={e => { const c = (e.target as Element).closest('[data-card]'); s.select(c ? c.getAttribute('data-card') : null); }}>
      <SheetDefs />
      <text x="0" y="22" className="mono" fontSize="11" fill="#8C8579" letterSpacing="1.5">ภาพตัด A–A · มองไปทางทิศเหนือ</text>
      <text x="0" y="50" fontSize="22" fontWeight="600" style={{ fontFamily: 'var(--serif-th)' }}>สายความคิด จากบนสุดลงถึง{ls[n - 1].name}</text>

      {/* อาคาร: ภายในแรเงา, ผนังและพื้นที่ถูกตัดเป็นสีทึบ ตามธรรมเนียมภาพตัด */}
      {/* บริษัท: แถบใต้ชื่ออาคาร บอกว่าอาคารไหนอยู่ย่านเดียวกัน */}
      {ws.companies.map(c => {
        const d = districtOf(ws, c.id, 0); if (!d) return null;
        const x1 = sx(d.x), x2 = sx(d.x + d.w);
        return (
          <g key={c.id}>
            <rect x={x1} y={bottom + 42} width={x2 - x1} height="18" rx="3" fill={c.color} fillOpacity=".55" />
            <text x={(x1 + x2) / 2} y={bottom + 55} textAnchor="middle" className="mono" fontSize="10" letterSpacing="2" fill="#5C564C">{c.name.toUpperCase()}</text>
          </g>
        );
      })}
      {ws.groups.map(g => {
        const x1 = sx(g.x), x2 = sx(g.x + g.w);
        return (
          <g key={g.id}>
            <rect x={x1} y={top} width={x2 - x1} height={bottom - top} fill={`url(#h-${g.hatch})`} opacity=".6" />
            <rect x={x1 - 3} y={top - 8} width="6" height={bottom - top + 8} fill="#2D2A25" />
            <rect x={x2 - 3} y={top - 8} width="6" height={bottom - top + 8} fill="#2D2A25" />
            {ls.map((_, i) => <rect key={i} x={x1 - 3} y={top + i * rowH - (i === 0 ? 8 : 2.5)} width={x2 - x1 + 6} height={i === 0 ? 8 : 5} fill="#2D2A25" />)}
            <text x={(x1 + x2) / 2} y={bottom + 32} textAnchor="middle" className="mono" fontSize="11" letterSpacing="2.5">{clip(g.name.toUpperCase(), Math.floor((x2 - x1) / 11))}</text>
          </g>
        );
      })}

      {/* ระดับชั้น ▽ */}
      {ls.map((l, i) => {
        const y = top + i * rowH;
        return (
          <g key={l.id}>
            <line x1={X0 - 40} y1={y} x2={maxX} y2={y} stroke="#2D2A25" strokeOpacity=".18" strokeDasharray="2 5" />
            <path d={`M8 ${y - 12}h16l-8 12z`} fill="none" stroke="#2D2A25" /><path d={`M8 ${y - 12}h8v12z`} fill="#2D2A25" />
            <text x="32" y={y - 2} className="mono" fontSize="10.5" fill="#8C8579">{levelLabel(l)}  +{n - i}</text>
            <rect x="8" y={y + rowH / 2 - 6} width="16" height="12" fill={l.color} />
            <text x="32" y={y + rowH / 2 + 6} className="serif" fontSize="18" fontWeight="600">{clip(l.name, 14)}</text>
          </g>
        );
      })}
      <line x1="0" y1={bottom + 3} x2={maxX} y2={bottom + 3} stroke="#2D2A25" strokeWidth="1.5" />
      {Array.from({ length: Math.ceil(maxX / 12) }, (_, i) => <line key={i} x1={i * 12} y1={bottom + 12} x2={i * 12 + 8} y2={bottom + 4} stroke="#2D2A25" strokeOpacity=".35" />)}

      {/* เส้นเชื่อม */}
      {ws.links.map(k => {
        const a = pos.get(k.from), b = pos.get(k.to); if (!a || !b) return null;
        const dim = focus && !focus.links.has(k.id);
        const oi = (outIdx.get(k.from) ?? -1) + 1, ii = (inIdx.get(k.to) ?? -1) + 1;
        outIdx.set(k.from, oi); inIdx.set(k.to, ii);
        let d: string;
        if (Math.abs(a.y - b.y) < 1) {
          const dir = b.x > a.x ? 1 : -1;
          d = `M${a.x + dir * nw / 2} ${a.y}C${a.x + dir * (nw / 2 + 40)} ${a.y - 40} ${b.x - dir * (nw / 2 + 40)} ${b.y - 40} ${b.x - dir * (nw / 2 + 4)} ${b.y}`;
        } else if (Math.abs(a.y - b.y) > rowH * 1.5) {
          // ข้ามหลายชั้น: อ้อมด้านข้าง ไม่ทับการ์ดชั้นกลาง
          const ox = nw / 2, bulge = Math.max(a.x, b.x) + ox + 30 + oi * 10;
          d = `M${a.x + ox} ${a.y}C${bulge} ${a.y} ${bulge} ${b.y} ${b.x + ox + 6} ${b.y}`;
        } else {
          const down = b.y > a.y; const ax = a.x + (oi - 0.5) * 18, bx = b.x + (ii - 0.5) * 18;
          const y1 = a.y + (down ? nh / 2 : -nh / 2), y2 = b.y + (down ? -nh / 2 - 4 : nh / 2 + 4), m = (y1 + y2) / 2;
          d = `M${ax} ${y1}C${ax} ${m} ${bx} ${m} ${bx} ${y2}`;
        }
        return <path key={k.id} className={'lk ' + k.type + (dim ? ' dim' : '')} d={d} markerEnd={`url(#m-${k.type})`} />;
      })}

      {ws.thoughts.filter(t => pos.has(t.id)).map(t => {
        const p = pos.get(t.id)!; const l = ws.layers.find(x => x.id === t.layerId)!;
        const dim = rel && !rel.has(t.id);
        return (
          <g key={t.id} className={'card' + (t.groupId ? '' : ' free') + (s.sel === t.id ? ' sel' : '') + (dim ? ' dim' : '')} data-card={t.id}
            transform={`translate(${p.x - nw / 2},${p.y - nh / 2})`} style={{ cursor: 'pointer' }}>
            <title>{t.title}</title>
            <rect className="b" width={nw} height={nh} rx="2" /><rect width="4" height={nh} fill={l.color} />
            <text x="12" y="16" fontSize="12.5" fontWeight="500">{clip(t.title, 23)}</text>
            <text className="meta mono" x="12" y="30" fontSize="9.5" fill="#8C8579">{code(t)}{t.groupId ? '' : ' · นอกอาคาร'}{t.hotlink ? ' · ↗' : ''}</text>
          </g>
        );
      })}
    </svg>
    </div>
  );
}
