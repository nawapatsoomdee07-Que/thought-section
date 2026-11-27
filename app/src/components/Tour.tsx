import { useEffect, useLayoutEffect, useState } from 'react';

const STEPS = [
  { sel: '[data-tour="pour"]', title: '1 · เท', body: 'พิมพ์สิ่งที่คิดแล้วกด Enter ได้ทุกเมื่อ (กด N เพื่อเริ่มพิมพ์) ไม่ต้องเลือกชั้น ไม่ต้องกรอกอะไรเพิ่ม วางข้อความยาวที่ถอดเสียงมาก็แตกเป็นหลายก้อนให้' },
  { sel: '[data-tour="drafts"]', title: '2 · โต๊ะร่าง', body: 'ความคิดที่ยังไม่จัดกองอยู่ตรงนี้ ไม่ต้องรีบ ลากขึ้นแปลนเมื่อพร้อม หรือกดแล้วเลือกชั้นในแผงพิมพ์เขียว' },
  { sel: '[data-tour="layers"]', title: '3 · ชั้นของคุณเอง', body: 'ระดับความคิดตั้งชื่อ เพิ่ม ลบ สลับลำดับ และเปลี่ยนสีได้ทั้งหมด อาคารคือกลุ่มแนวราบ เช่น บริษัทหรือโปรแกรม' },
  { sel: '[data-tour="stage"]', title: '4 · จัดและเชื่อม', body: 'ในแปลน ลากการ์ดเพื่อจัดที่ ลากจุด ○ ไปวางบนอีกการ์ดเพื่อเชื่อม แล้วเลือกความหมาย: ส่งข้อมูล (ทึบ) · เรียกใช้งาน (ประ) · ส่งต่องาน (จุด)' },
  { sel: '[data-tour="views"]', title: '5 · มอง', body: 'สลับแบบ 3 แผ่นด้วยปุ่ม 1 2 3 · ภาพรวม Axon เห็นทั้งระบบ · แปลน แก้ทีละชั้น · ภาพตัด ไล่สายลงถึงข้อมูล คลิกความคิดใดก็ได้เพื่อโฟกัส งานเซฟเองอัตโนมัติ' },
];

export function Tour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => { if (open) setI(0); }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const upd = () => setRect(document.querySelector(STEPS[i].sel)?.getBoundingClientRect() ?? null);
    upd(); window.addEventListener('resize', upd);
    return () => window.removeEventListener('resize', upd);
  }, [open, i]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); i < STEPS.length - 1 ? setI(i + 1) : onClose(); }
      if (e.key === 'ArrowLeft') { e.stopPropagation(); setI(Math.max(0, i - 1)); }
    };
    document.addEventListener('keydown', k, true);
    return () => document.removeEventListener('keydown', k, true);
  }, [open, i, onClose]);
  if (!open || !rect) return null;

  const pad = 6;
  const W = 320;
  const below = rect.bottom + 180 < innerHeight;
  const cardTop = below ? Math.min(rect.bottom + 14, innerHeight - 200) : Math.max(12, rect.top - 200);
  const cardLeft = Math.max(12, Math.min(rect.left + rect.width / 2 - W / 2, innerWidth - W - 12));
  const fitsInside = rect.height > innerHeight * .5;
  const step = STEPS[i];
  return (
    <>
      <div className="tour-hole" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
      <div className="tour-card" role="dialog" aria-label="วิธีใช้" style={fitsInside ? { left: rect.left + rect.width / 2 - W / 2, top: rect.top + rect.height / 2 - 90 } : { left: cardLeft, top: cardTop }}>
        <div className="step">วิธีใช้ · {i + 1} / {STEPS.length}</div>
        <h4>{step.title}</h4>
        <p>{step.body}</p>
        <div className="row">
          <button className="textbtn" onClick={onClose}>ข้าม</button>
          <div style={{ display: 'flex', gap: 6 }}>
            {i > 0 && <button className="tbtn" onClick={() => setI(i - 1)}>ก่อนหน้า</button>}
            <button className="tbtn" autoFocus style={{ background: 'var(--ink)', color: 'var(--paper)', borderColor: 'var(--ink)' }}
              onClick={() => (i < STEPS.length - 1 ? setI(i + 1) : onClose())}>{i < STEPS.length - 1 ? 'ถัดไป' : 'เริ่มใช้งาน'}</button>
          </div>
        </div>
      </div>
    </>
  );
}
