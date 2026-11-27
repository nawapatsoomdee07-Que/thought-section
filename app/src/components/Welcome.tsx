import { useStore } from '../store';
import { LAYER_COLORS } from '../model';

export function Welcome() {
  const start = useStore(s => s.start);
  const hasWork = useStore(s => s.ws.thoughts.length > 0 || s.ws.layers.length > 0);
  const drafts = useStore(s => s.ws.thoughts.filter(t => !t.layerId).length);
  return (
    <div className="welcome">
      <div className="wcard" role="dialog" aria-labelledby="w-title">
        <div className="whd">
          <div className="eyebrow">THOUGHT SECTION · เครื่องมือแงะความคิด</div>
          <h1 id="w-title">เทความคิดออกมาก่อน แล้วค่อยจัดโครงตามแบบของคุณ</h1>
          <p className="lead">ความคิดหนึ่งก้อนมีแค่ชื่อก็พอ ระดับชั้นและกลุ่มตั้งเองทั้งหมด แล้วมองทั้งระบบผ่านแบบสามแผ่นที่สถาปนิกใช้อ่านอาคาร</p>
        </div>
        <div className="beats">
          <div className="beat"><b>เท</b><span>พิมพ์หรือพูด กด Enter ความคิดตกลงโต๊ะร่างทันที</span></div>
          <div className="beat"><b>จัด</b><span>ลากขึ้นแผ่นชั้น จัดเข้าอาคาร ลากเส้นเชื่อม 3 ความหมาย</span></div>
          <div className="beat"><b>มอง</b><span>ภาพรวม Axon · แปลน · ภาพตัด และโฟกัสทีละจุด</span></div>
        </div>
        <div className="starts">
          <button className="start primary" onClick={() => start('B')}>
            <span className="mini" aria-hidden="true">{LAYER_COLORS.slice(0, 5).map(c => <i key={c} style={{ background: c }} />)}</span>
            <b>เริ่มด้วยแม่แบบ B</b>
            <span>Program → Workflow → Feature → Function → Data · แก้ชื่อ เพิ่ม ลบ ได้ทุกชั้น</span>
          </button>
          <button className="start" onClick={() => start('blank')}>
            <span className="mini" aria-hidden="true"><i style={{ background: 'transparent', border: '1px dashed #8C8579', height: 25 }} /></span>
            <b>หน้าเปล่า</b>
            <span>ยังไม่มีชั้น สร้างระดับความคิดเองตั้งแต่ชั้นแรก</span>
          </button>
          <button className="start" onClick={() => start('sample')}>
            <span className="mini" aria-hidden="true">{[0, 2, 4].map(i => <i key={i} style={{ background: LAYER_COLORS[i], width: `${90 - i * 15}%` }} />)}</span>
            <b>เปิดตัวอย่าง</b>
            <span>ระบบงานบริษัทก่อสร้าง 3 อาคาร 15 ความคิด ดูว่าเครื่องมือทำอะไรได้</span>
          </button>
        </div>
        {hasWork && <p className="hint" style={{ padding: '0 30px 20px', margin: 0 }}>
          {drafts ? `ความคิด ${drafts} ก้อนที่เทไว้จะยกไปอยู่บนโต๊ะร่างของพื้นที่ใหม่ · ` : ''}งานเดิมกด “เลิกทำ” ย้อนกลับได้
        </p>}
      </div>
    </div>
  );
}
