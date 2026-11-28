import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Edges, Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { focusOf, useStore, type Focus } from '../store';
import { LINK, LINK_TYPES, code, districtOf, levelLabel, plateSize, sortedLayers } from '../model';
import type { LinkType, Workspace } from '../types';
import { LineSample } from '../ui';
import { useOverlay } from '../components/Overlays';

/*
 * ภาพรวม 3D — หลักออกแบบ: "ภาพรวมเงียบ แล้วค่อยเผยสิ่งที่สนใจ"
 *  - หมุนได้รอบตัว (ไม่ลงใต้แนวราบ: มองจากใต้ ชั้นกลับหัวและซ้อนกันจนอ่านไม่ได้) มีมุมกล้องสำเร็จรูป 3 มุม: ภาพรวม / มองบน (= แปลน) / มองหน้า (= ภาพตัด A–A มองไปทางทิศเหนือ)
 *  - ชี้ = เห็นเส้นของก้อนนั้นทันที (ไม่ต้องคลิก) · คลิก = โฟกัส (เชื่อมตรง หรือ ทั้งสาย)
 *  - กรองได้ทีละชั้นและทีละประเภทเส้น · ข้อมูลเยอะ ป้ายจะแสดงเฉพาะตัวที่เกี่ยวข้อง
 */

const GAP_OPEN = 11, GAP_SHUT = 1.4;
const INK = '#2D2A25', GOLD = '#8B6A3E';
const UP = new THREE.Vector3(0, 1, 0);
const LABEL_LIMIT = 36; // เกินนี้ ป้ายแสดงเฉพาะตัวที่ชี้หรือโฟกัส

type Preset = 'axon' | 'top' | 'front';
const PRESET_DIR: Record<Preset, THREE.Vector3> = {
  axon: new THREE.Vector3(95, 88, 120).normalize(),
  top: new THREE.Vector3(0, 1, 0.0001).normalize(),
  front: new THREE.Vector3(0, 0, 1),
};

/** แบ่งเส้นตรงเป็นชิ้นตามลาย: ทึบ = ท่อเดียว, ประ = ท่อเป็นท่อน, จุด = ลูกกลม (ลายเดียวกับ 2D) */
type Piece = { kind: 'tube' | 'dot' | 'cone'; pos: THREE.Vector3; quat: THREE.Quaternion; len: number; r: number };
function pattern(a: THREE.Vector3, b: THREE.Vector3, type: LinkType, r: number, out: Piece[]) {
  const dir = new THREE.Vector3().subVectors(b, a); const len = dir.length(); if (len < .05) return; dir.normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(UP, dir);
  const at = (s: number) => a.clone().addScaledVector(dir, s);
  if (type === 'data') out.push({ kind: 'tube', pos: at(len / 2), quat, len, r });
  else if (type === 'call') for (let s = 0; s < len; s += 2.4) { const e = Math.min(s + 1.5, len); out.push({ kind: 'tube', pos: at((s + e) / 2), quat, len: e - s, r }); }
  else for (let s = .4; s < len; s += 1.3) out.push({ kind: 'dot', pos: at(s), quat, len: 0, r: r * 1.3 });
}

interface SceneProps {
  gap: number; PW: number; PH: number;
  focus: Focus | null; hover: string | null; hoverFocus: Focus | null;
  hidden: Set<string>; hiddenCo: Set<string>; types: Set<LinkType>; linkFrom: string | null;
  onHover: (id: string | null) => void; onPick: (id: string, e: { clientX: number; clientY: number }) => void;
}

function Scene({ gap, PW, PH, focus, hover, hoverFocus, hidden, hiddenCo, types, linkFrom, onHover, onPick }: SceneProps) {
  const s = useStore();
  const ws = s.ws;
  const layers = sortedLayers(ws);
  const n = layers.length;
  const ly = (order: number) => (n - 1 - order) * gap;
  const wx = (x: number) => x - PW / 2, wz = (y: number) => y - PH / 2;
  const topY = (n - 1) * gap;
  // ซ่อนบริษัท = ซ่อนอาคารของบริษัทนั้น และความคิดที่อยู่ในอาคารเหล่านั้น
  const groupOff = (gid: string | null | undefined) => {
    if (!gid || !hiddenCo.size) return false;
    const g = ws.groups.find(x => x.id === gid); return !!g?.companyId && hiddenCo.has(g.companyId);
  };
  const shownGroups = ws.groups.filter(g => !groupOff(g.id));
  const placed = ws.thoughts.filter(t => t.layerId && !hidden.has(t.layerId) && !groupOff(t.groupId));
  const manyLabels = placed.length > LABEL_LIMIT;

  const gridGeom = useMemo(() => {
    const pts: number[] = [];
    for (let x = 10; x < PW; x += 10) pts.push(wx(x), .27, wz(0), wx(x), .27, wz(PH));
    for (let y = 10; y < PH; y += 10) pts.push(wx(0), .27, wz(y), wx(PW), .27, wz(y));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return g;
  }, [PW, PH]); // eslint-disable-line react-hooks/exhaustive-deps

  // เส้นข้ามชั้น = "เสาแสง" แนวดิ่งที่ต้นทาง แล้ววิ่งบนแผ่นปลายทางไปหาเป้า (เหมือน riser งานระบบอาคาร)
  const links = useMemo(() => ws.links.map(k => {
    const a = ws.thoughts.find(t => t.id === k.from), b = ws.thoughts.find(t => t.id === k.to);
    if (!a?.layerId || !b?.layerId || hidden.has(a.layerId) || hidden.has(b.layerId) || !types.has(k.type) || groupOff(a.groupId) || groupOff(b.groupId)) return null;
    const la = ws.layers.find(l => l.id === a.layerId)!, lb = ws.layers.find(l => l.id === b.layerId)!;
    const ya = ly(la.order) + 1.2, yb = ly(lb.order) + 1.2;
    const A = new THREE.Vector3(wx(a.x), ya, wz(a.y)), M = new THREE.Vector3(wx(a.x), yb, wz(a.y)), B = new THREE.Vector3(wx(b.x), yb, wz(b.y));
    const pieces: Piece[] = [];
    const vertical = Math.abs(ya - yb) > .01;
    if (vertical) pattern(A, M, k.type, .55, pieces);
    const toB = new THREE.Vector3().subVectors(B, M);
    if (toB.length() > 2.5) {
      const dir = toB.clone().normalize(); const end = B.clone().addScaledVector(dir, -2.2);
      pattern(M, end, k.type, .4, pieces);
      pieces.push({ kind: 'cone', pos: end.clone().addScaledVector(dir, 1), quat: new THREE.Quaternion().setFromUnitVectors(UP, dir), len: 2, r: .95 });
    } else if (vertical) {
      const dir = new THREE.Vector3(0, Math.sign(yb - ya), 0);
      pieces.push({ kind: 'cone', pos: M.clone().addScaledVector(dir, -1.6), quat: new THREE.Quaternion().setFromUnitVectors(UP, dir), len: 2, r: .95 });
    }
    return { k, pieces, glow: vertical ? { x: A.x, z: A.z, y: (ya + yb) / 2, h: Math.abs(ya - yb) } : null };
  }).filter(Boolean) as { k: Workspace['links'][0]; pieces: Piece[]; glow: { x: number; y: number; z: number; h: number } | null }[],
  [ws, gap, PW, PH, hidden, hiddenCo, types]); // eslint-disable-line react-hooks/exhaustive-deps

  /** สถานะของความคิดแต่ละก้อน: ปกติ / เด่น (ชี้หรือโฟกัส) / จาง */
  const nodeState = (id: string) => {
    if (hoverFocus?.nodes.has(id)) return 'lit';
    if (!focus) return 'normal';
    return focus.nodes.has(id) ? 'lit' : 'dim';
  };
  const linkState = (id: string) => {
    if (hoverFocus?.links.has(id)) return 'lit';
    if (!focus) return hoverFocus ? 'quiet' : 'normal';
    return focus.links.has(id) ? 'lit' : 'dim';
  };

  return (
    <>
      {layers.map(l => {
        const off = hidden.has(l.id);
        return (
          <group key={l.id} position-y={ly(l.order)}>
            <mesh onDoubleClick={e => { e.stopPropagation(); s.setPlanLayer(l.id); s.setView('plan'); }}>
              <boxGeometry args={[PW, .5, PH]} />
              <meshBasicMaterial color="#F4F2ED" transparent opacity={off ? .12 : .9} depthWrite={!off} />
              <Edges color={INK} transparent opacity={off ? .25 : 1} />
            </mesh>
            {!off && <>
              <mesh position={[0, 0, PH / 2 - .2]}><boxGeometry args={[PW, .54, .5]} /><meshBasicMaterial color={l.color} /></mesh>
              <lineSegments geometry={gridGeom}><lineBasicMaterial color={INK} transparent opacity={.07} /></lineSegments>
              {/* แผ่นล่างสุด: ทาสีย่านบริษัท ให้เห็นว่าอาคารไหนอยู่บริษัทเดียวกัน */}
              {l.order === n - 1 && ws.companies.filter(c => !hiddenCo.has(c.id)).map(c => {
                const d = districtOf(ws, c.id); if (!d) return null;
                return (
                  <mesh key={c.id} rotation-x={-Math.PI / 2} position={[wx(d.x + d.w / 2), .28, wz(d.y + d.h / 2)]}>
                    <planeGeometry args={[d.w, d.h]} />
                    <meshBasicMaterial color={c.color} transparent opacity={.5} depthWrite={false} />
                  </mesh>
                );
              })}
              {shownGroups.map(g => (
                <group key={g.id}>
                  <Line points={[[wx(g.x), .3, wz(g.y)], [wx(g.x + g.w), .3, wz(g.y)], [wx(g.x + g.w), .3, wz(g.y + g.h)], [wx(g.x), .3, wz(g.y + g.h)], [wx(g.x), .3, wz(g.y)]]}
                    color={INK} lineWidth={1} dashed dashSize={1.4} gapSize={.9} transparent opacity={.6} />
                  <mesh rotation-x={-Math.PI / 2} position={[wx(g.x + g.w / 2), .29, wz(g.y + g.h / 2)]}>
                    <planeGeometry args={[g.w, g.h]} /><meshBasicMaterial color={INK} transparent opacity={.045} depthWrite={false} />
                  </mesh>
                </group>
              ))}
            </>}
            <Html position={[wx(-4), 0, wz(PH)]} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
              <div className={'ll' + (off ? ' off' : '')}>{levelLabel(l)}<b>{l.name}</b></div>
            </Html>
            {!off && ws.thoughts.filter(t => t.layerId === l.id && !groupOff(t.groupId)).map(t => {
              const st = nodeState(t.id);
              const isSel = s.sel === t.id, isSrc = linkFrom === t.id;
              const showLabel = !manyLabels || st === 'lit' || hover === t.id || isSel;
              return (
                <group key={t.id} position={[wx(t.x), .7, wz(t.y)]}>
                  <mesh
                    onClick={e => { e.stopPropagation(); onPick(t.id, e.nativeEvent); }}
                    onPointerOver={e => { e.stopPropagation(); onHover(t.id); }}
                    onPointerOut={() => onHover(null)}>
                    <cylinderGeometry args={[1.5, 1.5, .9, 28]} />
                    <meshBasicMaterial color={isSel || isSrc ? GOLD : INK} transparent opacity={st === 'dim' ? .14 : 1} />
                  </mesh>
                  {(isSel || hover === t.id) && (
                    <mesh rotation-x={-Math.PI / 2} position-y={-.4}>
                      <ringGeometry args={[2.1, 2.5, 40]} /><meshBasicMaterial color={GOLD} transparent opacity={.9} side={THREE.DoubleSide} />
                    </mesh>
                  )}
                  {showLabel && (
                    <Html position={[0, .6, 0]} zIndexRange={[20, 6]}>
                      <div className={'tl' + (isSel ? ' sel' : '') + (st === 'dim' ? ' dim' : '') + (hover === t.id ? ' hov' : '')}
                        style={{ borderLeftColor: l.color }}
                        onPointerDown={e => e.stopPropagation()}
                        onMouseEnter={() => onHover(t.id)} onMouseLeave={() => onHover(null)}
                        onClick={e => { e.stopPropagation(); onPick(t.id, e); }} title={`${code(t)} · ${t.title}`}>
                        {t.title}{t.hotlink && <span className="hl">↗</span>}
                      </div>
                    </Html>
                  )}
                </group>
              );
            })}
          </group>
        );
      })}

      {/* ย่านบริษัท: พื้นสีอ่อนใต้ชั้นล่างสุด + ชื่อบริษัท */}
      {ws.companies.filter(c => !hiddenCo.has(c.id)).map(c => {
        const d = districtOf(ws, c.id); if (!d) return null;
        return (
          <group key={c.id}>
            <mesh rotation-x={-Math.PI / 2} position={[wx(d.x + d.w / 2), -1.2, wz(d.y + d.h / 2)]}>
              <planeGeometry args={[d.w, d.h]} />
              <meshBasicMaterial color={c.color} transparent opacity={.55} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
            <Html position={[wx(d.x + 1), -1.2, wz(d.y + d.h)]} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
              <div className="cl" style={{ borderColor: c.color }}>{c.name.toUpperCase()}</div>
            </Html>
          </group>
        );
      })}

      {/* เสามุมอาคาร: ผังพื้นทะลุทุกชั้น */}
      {shownGroups.map(g => (
        <group key={g.id}>
          {[[g.x, g.y], [g.x + g.w, g.y], [g.x + g.w, g.y + g.h], [g.x, g.y + g.h]].map(([x, y], i) => (
            <Line key={i} points={[[wx(x), -.3, wz(y)], [wx(x), topY + 3, wz(y)]]} color={INK} lineWidth={1} dashed dashSize={.8} gapSize={.8} transparent opacity={.4} />
          ))}
          <Html position={[wx(g.x + g.w / 2), topY + 4.5, wz(g.y)]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="bl">{g.name.toUpperCase()}</div>
          </Html>
        </group>
      ))}

      {links.map(({ k, pieces, glow }) => {
        const st = linkState(k.id);
        const op = st === 'lit' ? 1 : st === 'normal' ? .9 : st === 'quiet' ? .28 : .05;
        const color = LINK[k.type].color;
        return (
          <group key={k.id}>
            {glow && (
              <mesh position={[glow.x, glow.y, glow.z]} renderOrder={9}>
                <cylinderGeometry args={[st === 'lit' ? 1.5 : 1.15, st === 'lit' ? 1.5 : 1.15, glow.h, 16, 1, true]} />
                <meshBasicMaterial color={color} transparent opacity={st === 'lit' ? .2 : st === 'normal' ? .1 : .02} depthWrite={false} depthTest={false} side={THREE.DoubleSide} />
              </mesh>
            )}
            {pieces.map((p, i) => (
              <mesh key={i} position={p.pos} quaternion={p.quat} renderOrder={10}>
                {p.kind === 'tube' && <cylinderGeometry args={[st === 'lit' ? p.r * 1.25 : p.r, st === 'lit' ? p.r * 1.25 : p.r, p.len, 10]} />}
                {p.kind === 'dot' && <sphereGeometry args={[st === 'lit' ? p.r * 1.2 : p.r, 10, 8]} />}
                {p.kind === 'cone' && <coneGeometry args={[p.r, p.len, 14]} />}
                <meshBasicMaterial color={color} transparent opacity={op} depthTest={false} />
              </mesh>
            ))}
          </group>
        );
      })}
    </>
  );
}

/** กล้อง: ปรับซูมให้พอดีเมื่อขนาดเปลี่ยน + เลื่อนนุ่มๆ ไปมุมสำเร็จรูป */
function CameraRig({ PW, PH, n, mid, preset, presetTick }: { PW: number; PH: number; n: number; mid: number; preset: Preset; presetTick: number }) {
  const { camera, size, controls } = useThree() as unknown as { camera: THREE.OrthographicCamera; size: { width: number; height: number }; controls: any };
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; zoom: number } | null>(null);

  const fitZoom = (p: Preset) => {
    const w = p === 'front' ? PW * 1.12 : p === 'top' ? PW * 1.15 : PW * 1.5;
    const h = p === 'front' ? (n - 1) * GAP_OPEN + 30 : p === 'top' ? PH * 1.25 : (n - 1) * GAP_OPEN * .84 + PH * .9 + 14;
    return Math.max(1.5, Math.min(size.width / w, (size.height - 56) / h) * .94);
  };
  useEffect(() => {
    const target = new THREE.Vector3(preset === 'axon' ? -7 : 0, preset === 'top' ? 0 : mid - (preset === 'axon' ? 2 : 0), preset === 'axon' ? 3 : 0);
    const zoom = fitZoom(preset);
    // เลื่อนภาพลงครึ่งความสูงแถบเครื่องมือ (ประมาณ 56px) ให้ชั้นบนสุดไม่ถูกบัง
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), PRESET_DIR[preset]));
    if (preset === 'top') camUp.set(0, 0, -1);
    target.addScaledVector(camUp, 28 / zoom);
    goal.current = { pos: target.clone().addScaledVector(PRESET_DIR[preset], 400), target, zoom };
  }, [preset, presetTick, size.width, size.height, PW, PH, n]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(() => {
    const g = goal.current; if (!g || !controls) return;
    camera.position.lerp(g.pos, .14);
    controls.target.lerp(g.target, .14);
    camera.zoom += (g.zoom - camera.zoom) * .14;
    camera.updateProjectionMatrix();
    controls.update();
    if (camera.position.distanceTo(g.pos) < .5 && Math.abs(camera.zoom - g.zoom) < .01) goal.current = null;
  });
  // ผู้ใช้เริ่มหมุนเอง = หยุดพาไป
  useEffect(() => {
    if (!controls) return;
    const stop = () => { goal.current = null; };
    controls.addEventListener('start', stop);
    return () => controls.removeEventListener('start', stop);
  }, [controls]);
  return null;
}

function GapAnimator({ target, setGap }: { target: number; setGap: (fn: (g: number) => number) => void }) {
  useFrame(() => setGap(g => (Math.abs(g - target) < .02 ? target : g + (target - g) * .16)));
  return null;
}

export function AxonView() {
  const ws = useStore(s => s.ws);
  const sel = useStore(s => s.sel);
  const depth = useStore(s => s.focusDepth);
  const expanded = useStore(s => s.expanded);
  const select = useStore(s => s.select);
  const [gap, setGap] = useState(expanded ? GAP_OPEN : GAP_SHUT);
  const target = expanded ? GAP_OPEN : GAP_SHUT;
  const { w: PW, h: PH } = plateSize(ws);
  const layers = sortedLayers(ws);
  const n = layers.length;
  const mid = (n - 1) * gap / 2;

  const [preset, setPreset] = useState<Preset>('axon');
  const [tick, setTick] = useState(0);
  const [spin, setSpin] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [hiddenCo, setHiddenCo] = useState<Set<string>>(new Set());
  const [types, setTypes] = useState<Set<LinkType>>(new Set(LINK_TYPES));
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [filters, setFilters] = useState(false);

  const focus = useMemo(() => focusOf(ws, sel, depth), [ws, sel, depth]);
  const hoverFocus = useMemo(() => (hover && hover !== sel ? focusOf(ws, hover, 'direct') : null), [ws, hover, sel]);

  // Esc ยกเลิกโหมดเชื่อม
  useEffect(() => {
    if (!linkFrom) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setLinkFrom(null); } };
    document.addEventListener('keydown', k, true);
    return () => document.removeEventListener('keydown', k, true);
  }, [linkFrom]);
  useEffect(() => { if (!sel) setLinkFrom(null); }, [sel]);

  const go = (p: Preset) => { setPreset(p); setTick(t => t + 1); setSpin(false); };
  const onPick = (id: string, e: { clientX: number; clientY: number }) => {
    if (linkFrom && id !== linkFrom) {
      useOverlay.getState().set({ typePick: { from: linkFrom, to: id, x: e.clientX, y: e.clientY } });
      setLinkFrom(null);
      return;
    }
    select(sel === id ? null : id);
  };
  const toggle = <T,>(set: Set<T>, v: T) => { const x = new Set(set); x.has(v) ? x.delete(v) : x.add(v); return x; };
  const selT = sel ? ws.thoughts.find(t => t.id === sel) : null;

  if (!n) {
    return <div className="empty"><div className="empty-card"><h2>ภาพรวมยังว่าง</h2><p>ภาพรวมจะซ้อนแผ่นชั้นทั้งหมดให้เห็นทั้งระบบ เริ่มจากสร้างชั้นที่แผงซ้าย หรือใช้แม่แบบ B</p>
      <div className="row"><button className="tbtn" onClick={() => useStore.getState().start('B')}>ใช้แม่แบบ B</button></div></div></div>;
  }
  return (
    <>
      <Canvas orthographic dpr={[1, 2]} gl={{ antialias: true, alpha: true }} style={{ position: 'absolute', inset: 0, cursor: linkFrom ? 'crosshair' : undefined }}
        camera={{ position: [95, 88 + mid, 120], near: -2000, far: 4000, zoom: 5 }}
        onPointerMissed={e => { if (e.type === 'click') { if (linkFrom) setLinkFrom(null); else select(null); } }}>
        <CameraRig PW={PW} PH={PH} n={n} mid={mid} preset={preset} presetTick={tick} />
        {Math.abs(gap - target) > .001 && <GapAnimator target={target} setGap={setGap} />}
        <OrbitControls makeDefault enableDamping dampingFactor={.08} minPolarAngle={0} maxPolarAngle={Math.PI * .55} minZoom={1} maxZoom={80}
          autoRotate={spin} autoRotateSpeed={.6} />
        <Scene gap={gap} PW={PW} PH={PH} focus={focus} hover={hover} hoverFocus={hoverFocus}
          hidden={hidden} hiddenCo={hiddenCo} types={types} linkFrom={linkFrom} onHover={setHover} onPick={onPick} />
      </Canvas>

      <div className="axon-tools" aria-label="เครื่องมือภาพรวม">
        <div className="row">
          <span className="k">มุมกล้อง</span>
          <div className="seg">
            <button aria-pressed={preset === 'axon'} onClick={() => go('axon')} title="มุมเฉียงเห็นทุกชั้น">ภาพรวม</button>
            <button aria-pressed={preset === 'top'} onClick={() => go('top')} title="มองลงจากด้านบน เหมือนแปลน">มองบน</button>
            <button aria-pressed={preset === 'front'} onClick={() => go('front')} title="มองจากด้านหน้า เหมือนภาพตัด">มองหน้า</button>
          </div>
          <button className={'pill' + (spin ? ' on' : '')} aria-pressed={spin} onClick={() => setSpin(!spin)} title="หมุนช้าๆ รอบตัว เพื่อมองหาความเชื่อมโยงใหม่">⟳ หมุนช้า</button>
          <button className={'pill' + (filters || hidden.size || types.size < 3 ? ' on' : '')} aria-expanded={filters} onClick={() => setFilters(!filters)}>
            ตัวกรอง{hidden.size + hiddenCo.size + (3 - types.size) ? ` · ${hidden.size + hiddenCo.size + 3 - types.size}` : ''} ▾</button>
        </div>
        {filters && <>
          {ws.companies.length > 0 && (
            <div className="row">
              <span className="k">บริษัท</span>
              {ws.companies.map(c => (
                <button key={c.id} className={'pill' + (hiddenCo.has(c.id) ? '' : ' on')} aria-pressed={!hiddenCo.has(c.id)} onClick={() => setHiddenCo(toggle(hiddenCo, c.id))}
                  title={`แสดง/ซ่อนบริษัท ${c.name}`}><i style={{ background: c.color }} />{c.name}</button>
              ))}
            </div>
          )}
          <div className="row">
            <span className="k">เส้น</span>
            {LINK_TYPES.map(t => (
              <button key={t} className={'pill' + (types.has(t) ? ' on' : '')} aria-pressed={types.has(t)} onClick={() => setTypes(toggle(types, t))} title={`แสดง/ซ่อนเส้น${LINK[t].th}`}>
                <LineSample type={t} w={26} />{LINK[t].th}
              </button>
            ))}
          </div>
          <div className="row">
            <span className="k">ชั้น</span>
            {layers.map(l => (
              <button key={l.id} className={'pill' + (hidden.has(l.id) ? '' : ' on')} aria-pressed={!hidden.has(l.id)} onClick={() => setHidden(toggle(hidden, l.id))}
                title={`แสดง/ซ่อนชั้น ${l.name}`}><i style={{ background: l.color }} />{l.name}</button>
            ))}
            {(hidden.size > 0 || hiddenCo.size > 0 || types.size < 3) && <button className="pill link" onClick={() => { setHidden(new Set()); setHiddenCo(new Set()); setTypes(new Set(LINK_TYPES)); }}>แสดงทั้งหมด</button>}
          </div>
        </>}
      </div>

      {selT && (
        <div className={'axon-action' + (linkFrom ? ' on' : '')}>
          {linkFrom
            ? <><b>เชื่อมจาก “{selT.title}”</b><span>คลิกความคิดปลายทาง ชั้นไหนก็ได้</span><button onClick={() => setLinkFrom(null)}>ยกเลิก (Esc)</button></>
            : <><span>“{selT.title}”</span><button onClick={() => setLinkFrom(selT.id)} disabled={!selT.layerId}>+ เชื่อมในภาพ 3D</button></>}
        </div>
      )}
    </>
  );
}
