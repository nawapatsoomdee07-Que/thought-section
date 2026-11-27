import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Edges, Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { relatedSet, useStore } from '../store';
import { LINK, levelLabel, plateSize, sortedLayers } from '../model';
import type { LinkType, Workspace } from '../types';

const GAP_OPEN = 11, GAP_SHUT = 1.4;
const INK = '#2D2A25';
const UP = new THREE.Vector3(0, 1, 0);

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

function useLayerY(ws: Workspace, gap: number) {
  const n = ws.layers.length;
  return (order: number) => (n - 1 - order) * gap;
}

function Scene({ gap, PW, PH }: { gap: number; PW: number; PH: number }) {
  const s = useStore();
  const ws = s.ws;
  const layers = sortedLayers(ws);
  const rel = relatedSet(ws, s.sel);
  const ly = useLayerY(ws, gap);
  const wx = (x: number) => x - PW / 2, wz = (y: number) => y - PH / 2;
  const topY = (layers.length - 1) * gap;

  const gridGeom = useMemo(() => {
    const pts: number[] = [];
    for (let x = 10; x < PW; x += 10) pts.push(wx(x), .27, wz(0), wx(x), .27, wz(PH));
    for (let y = 10; y < PH; y += 10) pts.push(wx(0), .27, wz(y), wx(PW), .27, wz(y));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return g;
  }, [PW, PH]); // eslint-disable-line react-hooks/exhaustive-deps

  // เส้นข้ามชั้น = "เสาแสง" แนวดิ่งที่ต้นทาง แล้ววิ่งบนแผ่นปลายทางไปหาเป้า (เหมือน riser งานระบบอาคาร)
  const links = useMemo(() => ws.links.map(k => {
    const a = ws.thoughts.find(t => t.id === k.from), b = ws.thoughts.find(t => t.id === k.to);
    if (!a?.layerId || !b?.layerId) return null;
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
    }
    return { k, pieces, glow: vertical ? { x: A.x, z: A.z, y: (ya + yb) / 2, h: Math.abs(ya - yb) } : null };
  }).filter(Boolean) as { k: Workspace['links'][0]; pieces: Piece[]; glow: { x: number; y: number; z: number; h: number } | null }[],
  [ws, gap, PW, PH]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {layers.map(l => (
        <group key={l.id} position-y={ly(l.order)}>
          <mesh position={[0, 0, 0]} onClick={e => { e.stopPropagation(); }} onDoubleClick={e => { e.stopPropagation(); s.setPlanLayer(l.id); s.setView('plan'); }}>
            <boxGeometry args={[PW, .5, PH]} />
            <meshBasicMaterial color="#F4F2ED" transparent opacity={.9} />
            <Edges color={INK} />
          </mesh>
          <mesh position={[0, 0, PH / 2 - .2]}>
            <boxGeometry args={[PW, .54, .5]} />
            <meshBasicMaterial color={l.color} />
          </mesh>
          <lineSegments geometry={gridGeom}><lineBasicMaterial color={INK} transparent opacity={.07} /></lineSegments>
          {ws.groups.map(g => (
            <group key={g.id}>
              <Line points={[[wx(g.x), .3, wz(g.y)], [wx(g.x + g.w), .3, wz(g.y)], [wx(g.x + g.w), .3, wz(g.y + g.h)], [wx(g.x), .3, wz(g.y + g.h)], [wx(g.x), .3, wz(g.y)]]}
                color={INK} lineWidth={1} dashed dashSize={1.4} gapSize={.9} transparent opacity={.6} />
              <mesh rotation-x={-Math.PI / 2} position={[wx(g.x + g.w / 2), .29, wz(g.y + g.h / 2)]}>
                <planeGeometry args={[g.w, g.h]} />
                <meshBasicMaterial color={INK} transparent opacity={.045} depthWrite={false} />
              </mesh>
            </group>
          ))}
          <Html position={[wx(-4), 0, wz(PH)]} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="ll">{levelLabel(l)}<b>{l.name}</b></div>
          </Html>
          {ws.thoughts.filter(t => t.layerId === l.id).map(t => {
            const dim = !!rel && !rel.has(t.id);
            return (
              <group key={t.id} position={[wx(t.x), .7, wz(t.y)]}>
                <mesh onClick={e => { e.stopPropagation(); s.select(t.id); }}
                  onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }}>
                  <cylinderGeometry args={[1.5, 1.5, .9, 28]} />
                  <meshBasicMaterial color={s.sel === t.id ? '#8B6A3E' : INK} transparent opacity={dim ? .15 : 1} />
                </mesh>
                <Html position={[0, .6, 0]} zIndexRange={[20, 6]}>
                  <div className={'tl' + (s.sel === t.id ? ' sel' : '') + (dim ? ' dim' : '')} style={{ borderLeftColor: l.color }}
                    onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); s.select(t.id); }} title={t.title}>
                    {t.title}{t.hotlink && <span className="hl">↗</span>}
                  </div>
                </Html>
              </group>
            );
          })}
        </group>
      ))}

      {/* เสามุมอาคาร: ผังพื้นทะลุทุกชั้น */}
      {ws.groups.map(g => (
        <group key={g.id}>
          {[[g.x, g.y], [g.x + g.w, g.y], [g.x + g.w, g.y + g.h], [g.x, g.y + g.h]].map(([x, y], i) => (
            <Line key={i} points={[[wx(x), -.3, wz(y)], [wx(x), topY + 3, wz(y)]]} color={INK} lineWidth={1} dashed dashSize={.8} gapSize={.8} transparent opacity={.45} />
          ))}
          <Html position={[wx(g.x + g.w / 2), topY + 4.5, wz(g.y)]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="bl">{g.name.toUpperCase()}</div>
          </Html>
        </group>
      ))}

      {links.map(({ k, pieces, glow }) => {
        const on = !rel || k.from === s.sel || k.to === s.sel;
        const color = LINK[k.type].color;
        return (
          <group key={k.id}>
            {glow && (
              <mesh position={[glow.x, glow.y, glow.z]} renderOrder={9}>
                <cylinderGeometry args={[1.15, 1.15, glow.h, 16, 1, true]} />
                <meshBasicMaterial color={color} transparent opacity={on ? .12 : .02} depthWrite={false} depthTest={false} side={THREE.DoubleSide} />
              </mesh>
            )}
            {pieces.map((p, i) => (
              <mesh key={i} position={p.pos} quaternion={p.quat} renderOrder={10}>
                {p.kind === 'tube' && <cylinderGeometry args={[p.r, p.r, p.len, 10]} />}
                {p.kind === 'dot' && <sphereGeometry args={[p.r, 10, 8]} />}
                {p.kind === 'cone' && <coneGeometry args={[p.r, p.len, 14]} />}
                <meshBasicMaterial color={color} transparent opacity={on ? .95 : .05} depthTest={false} />
              </mesh>
            ))}
          </group>
        );
      })}
    </>
  );
}

/** ปรับซูมให้ทั้งกองชั้นพอดีจอ เมื่อขนาดจอหรือขนาดงานเปลี่ยน (ผู้ใช้ซูมเองได้ต่อ) */
function Fit({ PW, PH, n, gap }: { PW: number; PH: number; n: number; gap: number }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    const w = PW * 1.5, h = (n - 1) * GAP_OPEN * .84 + PH * .9 + 14;
    cam.zoom = Math.max(1.5, Math.min(size.width / w, size.height / h) * .96);
    cam.updateProjectionMatrix();
  }, [size.width, size.height, PW, PH, n, camera]);
  void gap;
  return null;
}

function GapAnimator({ target, setGap }: { target: number; setGap: (fn: (g: number) => number) => void }) {
  useFrame(() => setGap(g => (Math.abs(g - target) < .02 ? target : g + (target - g) * .16)));
  return null;
}

export function AxonView() {
  const ws = useStore(s => s.ws);
  const expanded = useStore(s => s.expanded);
  const select = useStore(s => s.select);
  const [gap, setGap] = useState(expanded ? GAP_OPEN : GAP_SHUT);
  const target = expanded ? GAP_OPEN : GAP_SHUT;
  const { w: PW, h: PH } = plateSize(ws);
  const n = ws.layers.length;
  const ctl = useRef<any>(null);
  const mid = (n - 1) * gap / 2;

  if (!n) {
    return <div className="empty"><div className="empty-card"><h2>ภาพรวมยังว่าง</h2><p>ภาพรวมจะซ้อนแผ่นชั้นทั้งหมดให้เห็นทั้งระบบ เริ่มจากสร้างชั้นที่แผงซ้าย หรือใช้แม่แบบ B</p>
      <div className="row"><button className="tbtn" onClick={() => useStore.getState().start('B')}>ใช้แม่แบบ B</button></div></div></div>;
  }
  return (
    <Canvas orthographic dpr={[1, 2]} gl={{ antialias: true, alpha: true }} style={{ position: 'absolute', inset: 0 }}
      camera={{ position: [95, 88 + mid, 120], near: -2000, far: 4000, zoom: 5 }}
      onPointerMissed={e => { if (e.type === 'click') select(null); }}>
      <Fit PW={PW} PH={PH} n={n} gap={gap} />
      {Math.abs(gap - target) > .001 && <GapAnimator target={target} setGap={setGap} />}
      <OrbitControls ref={ctl} makeDefault enableDamping dampingFactor={.08} maxPolarAngle={Math.PI * .49} minZoom={1} maxZoom={60} target={[-7, mid - 2, 3]} />
      <Scene gap={gap} PW={PW} PH={PH} />
    </Canvas>
  );
}
