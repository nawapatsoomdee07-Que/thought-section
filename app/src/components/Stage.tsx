import { lazy, Suspense } from 'react';
import { useStore } from '../store';
import { levelLabel, sortedLayers } from '../model';
import { PlanView } from '../views/PlanView';
import { SectionView } from '../views/SectionView';
import { Welcome } from './Welcome';
import { toast } from '../ui';

const AxonView = lazy(() => import('../views/AxonView').then(m => ({ default: m.AxonView })));

const INFO = {
  axon: { sheet: 'A-01', th: 'ภาพรวม', en: 'Axonometric', hint: 'ลากเพื่อหมุนรอบตัว · คลิกขวาลากเพื่อเลื่อน · ล้อเมาส์ซูม · ชี้ความคิดเพื่อเห็นเส้นของมัน · ดับเบิลคลิกแผ่นเพื่อเปิดแปลน' },
  plan: { sheet: 'A-02', th: 'แปลนพื้น', en: 'Plan', hint: 'ลากการ์ดเพื่อย้าย/เข้า-ออกอาคาร · ลาก ○ เพื่อเชื่อม · ป้าย ▲▼ = เส้นที่ไปชั้นอื่น' },
  section: { sheet: 'A-03', th: 'ภาพตัด', en: 'Section', hint: 'ไล่สายความคิดจากชั้นบนสุดลงถึงล่างสุด · คลิกความคิดเพื่อโฟกัส' },
} as const;

export function Stage() {
  const s = useStore();
  const ws = s.ws;
  const v = INFO[s.view];
  const placed = ws.thoughts.filter(t => t.layerId).length;
  const lay = sortedLayers(ws).find(l => l.id === s.planLayer);
  return (
    <div className="stage" data-tour="stage"
      onDragOver={e => { if (s.view !== 'plan' && e.dataTransfer.types.includes('text/x-thought')) e.preventDefault(); }}
      onDrop={e => { if (s.view !== 'plan') { e.preventDefault(); toast('สลับไปแปลน (กด 2) แล้ววางลงชั้นที่ต้องการ'); } }}>
      {!s.started ? <Welcome /> : (
        <>
          <div className={'view ' + s.view}>
            {s.view === 'plan' && <PlanView />}
            {s.view === 'section' && <SectionView />}
            {s.view === 'axon' && <Suspense fallback={<div className="empty"><p className="hint">กำลังเตรียมภาพรวม 3D…</p></div>}><AxonView /></Suspense>}
          </div>
          <div className="vhint">{v.hint}</div>
          <div className="tblock" aria-hidden="true">
            <div className="ttl">{v.th} · {v.en}</div>
            <div><span className="k">แผ่น</span>{v.sheet}</div>
            <div className="hide-sm">{s.view === 'plan' && lay ? `${levelLabel(lay)} ${lay.name}` : `${ws.layers.length} ชั้น · ${ws.groups.length} อาคาร`}</div>
            <div className="hide-sm">{placed} บนชั้น · {ws.thoughts.length - placed} บนโต๊ะร่าง</div>
            <div className="hide-sm">{ws.links.length} เส้น</div>
          </div>
        </>
      )}
    </div>
  );
}
