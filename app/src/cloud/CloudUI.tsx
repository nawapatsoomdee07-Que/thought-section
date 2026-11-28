import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cloud, cloudAvailable, cloudEnabled, switchMode, type Invite, type Member, type Role, type WorkspaceInfo } from './client';
import { LAST_WS_KEY, closeWorkspace, createWorkspace, openWorkspace, useCloud } from './sync';
import * as api from './api';
import { emptyWorkspace, normalizeWorkspace, templateB, LAYER_COLORS } from '../model';
import { infiniWorkspace } from '../sample';
import { toast, useDismiss } from '../ui';

const ROLE_TH: Record<Role, string> = { owner: 'เจ้าของ', editor: 'แก้ได้', viewer: 'ดูอย่างเดียว' };
const initials = (email: string) => (email || '?').slice(0, 2).toUpperCase();

/* ═════════ ประตูเข้า: ล็อกอิน → เลือกพื้นที่ → แอป ═════════ */
export function CloudGate({ children }: { children: ReactNode }) {
  const { ready, email, workspaceId } = useCloud();
  useEffect(() => {
    if (!cloud) return;
    const onSession = async (s: { user: { id: string; email?: string } } | null) => {
      // รับคำเชิญให้เสร็จก่อน แล้วค่อยแสดงรายการพื้นที่ (ไม่งั้นคนที่เพิ่งถูกเชิญจะไม่เห็นพื้นที่ในรอบแรก)
      if (s) await api.claimInvites();
      useCloud.setState({ ready: true, email: s?.user.email ?? null, userId: s?.user.id ?? null });
    };
    cloud.auth.getSession().then(({ data }) => onSession(data.session));
    const { data } = cloud.auth.onAuthStateChange((ev, s) => {
      if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT' || ev === 'INITIAL_SESSION') onSession(s);
      if (ev === 'SIGNED_OUT') closeWorkspace();
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (!cloudEnabled) return <>{children}</>;
  if (!ready) return <div className="gate"><div className="gate-card"><p className="hint">กำลังเปิด…</p></div></div>;
  if (!email) return <SignIn />;
  if (!workspaceId) return <Picker />;
  return <>{children}</>;
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="gate">
      <form className="gate-card" onSubmit={async e => {
        e.preventDefault(); setBusy(true); setErr('');
        try { await api.sendMagicLink(email.trim()); setSent(true); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
      }}>
        <div className="eyebrow">THOUGHT SECTION</div>
        <h1>ภาพตัดความคิด</h1>
        {sent ? (
          <>
            <p className="lead">ส่งลิงก์เข้าใช้งานไปที่ <b>{email}</b> แล้ว เปิดอีเมลแล้วกดลิงก์ จะกลับมาที่หน้านี้พร้อมเข้าระบบ</p>
            <button type="button" className="textbtn" onClick={() => setSent(false)}>ใช้อีเมลอื่น</button>
          </>
        ) : (
          <>
            <p className="lead">ใส่อีเมล เราจะส่งลิงก์เข้าใช้งานให้ ไม่ต้องตั้งรหัสผ่าน</p>
            <label className="sr" htmlFor="login-email">อีเมล</label>
            <input id="login-email" type="email" required autoFocus value={email} placeholder="name@company.com" onChange={e => setEmail(e.target.value)} />
            <button className="primary" disabled={busy}>{busy ? 'กำลังส่ง…' : 'ส่งลิงก์เข้าใช้งาน'}</button>
            {err && <p className="err">{err}</p>}
          </>
        )}
        <button type="button" className="textbtn" onClick={() => switchMode('demo')}>ลองใช้โดยไม่ล็อกอิน (เซฟในเครื่องนี้)</button>
      </form>
    </div>
  );
}

function Picker() {
  const { email } = useCloud();
  const [list, setList] = useState<WorkspaceInfo[] | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'B' | 'blank' | 'sample'>('B');
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const auto = useRef(true);

  const load = async () => {
    try {
      const l = await api.listWorkspaces(); setList(l);
      // เปิดพื้นที่ล่าสุดให้เลย ครั้งแรกที่เข้ามา
      let last: string | null = null; try { last = localStorage.getItem(LAST_WS_KEY); } catch { /* ignore */ }
      const hit = auto.current && l.find(w => w.id === last);
      auto.current = false;
      if (hit) open(hit);
    } catch (e) { toast((e as Error).message); setList([]); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (w: WorkspaceInfo) => {
    setBusy(true);
    try { await openWorkspace(w.id, w.role); } catch (e) { toast('เปิดไม่สำเร็จ: ' + (e as Error).message); } finally { setBusy(false); }
  };
  const create = async (content = (() => {
    const ws = kind === 'sample' ? infiniWorkspace() : emptyWorkspace();
    if (kind === 'B') ws.layers = templateB();
    if (name.trim()) ws.name = name.trim();
    return ws;
  })()) => {
    setBusy(true);
    try { const id = await createWorkspace(content); await openWorkspace(id, 'owner'); }
    catch (e) { toast('สร้างไม่สำเร็จ: ' + (e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="gate">
      <div className="gate-card wide">
        <div className="gate-top">
          <div><div className="eyebrow">ภาพตัดความคิด</div><h1>พื้นที่ความคิด</h1></div>
          <div className="who">{email} · <button className="textbtn" onClick={() => api.signOut()}>ออกจากระบบ</button></div>
        </div>
        {list === null ? <p className="hint">กำลังโหลด…</p> : (
          <div className="wslist">
            {list.length === 0 && <p className="hint">ยังไม่มีพื้นที่ · สร้างพื้นที่แรกด้านล่าง หรือรอเจ้าของพื้นที่เชิญด้วยอีเมลนี้</p>}
            {list.map(w => (
              <div className="wsrow" key={w.id}>
                <button className="wsopen" onClick={() => open(w)} disabled={busy}>
                  <b>{w.name}</b><span>{ROLE_TH[w.role]} · สร้าง {new Date(w.created_at).toLocaleDateString('th-TH', { dateStyle: 'medium' })}</span>
                </button>
                {w.role === 'owner' && (confirmDel === w.id
                  ? <span className="inline-confirm">ลบทั้งพื้นที่ ทุกคนจะเข้าไม่ได้ <button className="danger" onClick={async () => { await api.deleteWorkspace(w.id); setConfirmDel(null); load(); }}>ลบถาวร</button><button onClick={() => setConfirmDel(null)}>ยกเลิก</button></span>
                  : <button className="textbtn danger" onClick={() => setConfirmDel(w.id)}>ลบ</button>)}
              </div>
            ))}
          </div>
        )}
        <form className="wsnew" onSubmit={e => { e.preventDefault(); create(); }}>
          <h3>สร้างพื้นที่ใหม่</h3>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="ชื่อพื้นที่ เช่น ระบบงานบริษัท A" aria-label="ชื่อพื้นที่" />
          <div className="kinds" role="radiogroup" aria-label="เริ่มจาก">
            {([['B', 'แม่แบบ B', 'Program → Data'], ['blank', 'หน้าเปล่า', 'สร้างชั้นเอง'], ['sample', 'ตัวอย่าง', 'กลุ่ม INFINI']] as const).map(([k, t, d]) => (
              <button type="button" key={k} className="kind" aria-pressed={kind === k} onClick={() => setKind(k)}>
                <span className="mini" aria-hidden="true">{(k === 'blank' ? [] : LAYER_COLORS.slice(0, k === 'B' ? 5 : 3)).map(c => <i key={c} style={{ background: c }} />)}</span>
                <b>{t}</b><span>{d}</span>
              </button>
            ))}
          </div>
          <div className="row">
            <button className="primary" disabled={busy}>{busy ? 'กำลังสร้าง…' : 'สร้างและเปิด'}</button>
            <button type="button" className="tbtn" onClick={() => file.current?.click()} disabled={busy}>นำเข้า .json เป็นพื้นที่ใหม่</button>
            <input ref={file} type="file" accept=".json,application/json" hidden onChange={async e => {
              const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
              try { create(normalizeWorkspace(JSON.parse(await f.text()))); } catch { toast('อ่านไฟล์ไม่ได้ · ต้องเป็นไฟล์ .json ที่ส่งออกจากเครื่องมือนี้'); }
            }} />
          </div>
        </form>
      </div>
    </div>
  );
}

/* ═════════ แถบออนไลน์บนแถบบน: คนที่เปิดอยู่ · สถานะบันทึก · แชร์ · บัญชี ═════════ */
const STATUS_TH = { idle: '', loading: 'กำลังโหลด…', pending: 'มีการแก้ไข…', saving: 'กำลังบันทึก…', saved: 'บันทึกแล้ว', offline: 'ออฟไลน์ · จะบันทึกเมื่อเชื่อมต่อได้' } as const;

export function CloudBar() {
  const { status, peers, role, email } = useCloud();
  const [share, setShare] = useState(false);
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(menu, ref, () => setMenu(false));
  if (!cloudEnabled) return cloudAvailable ? (
    <div className="cloudbar">
      <span className="demo-chip" title="งานเซฟในเบราว์เซอร์เครื่องนี้ · ล็อกอินเพื่อเก็บบนระบบและทำงานร่วมกับทีม">โหมดทดลอง · เซฟในเครื่องนี้</span>
      <button className="tbtn" onClick={() => switchMode('team')}>ล็อกอิน (ทีม)</button>
    </div>
  ) : null;
  const others = peers.filter((p, i, a) => a.findIndex(x => x.email === p.email) === i);
  return (
    <div className="cloudbar">
      <span className={'sync ' + status} role="status" title={STATUS_TH[status]}><i aria-hidden="true" />{STATUS_TH[status]}</span>
      {role === 'viewer' && <span className="ro-chip">ดูอย่างเดียว</span>}
      <span className="peers" aria-label={`เปิดอยู่ ${others.length} คน`}>
        {others.slice(0, 4).map(p => <span key={p.key} className={'peer' + (p.email === email ? ' me' : '')} title={p.email + (p.email === email ? ' (คุณ)' : '')}>{initials(p.email)}</span>)}
      </span>
      <button className="tbtn" onClick={() => setShare(true)}>แชร์</button>
      <div className="menu" ref={ref}>
        <button className="tbtn icon ghost" aria-label="บัญชี" aria-expanded={menu} onClick={() => setMenu(!menu)}>☰</button>
        {menu && (
          <div className="menu-pop" role="menu">
            <div className="menu-who">{email}<small>{role ? ROLE_TH[role] : ''}</small></div>
            <hr />
            <button onClick={() => { setMenu(false); closeWorkspace(); }}>พื้นที่ทั้งหมด <small>สลับ / สร้างใหม่</small></button>
            <button onClick={() => { setMenu(false); api.signOut(); }}>ออกจากระบบ</button>
          </div>
        )}
      </div>
      {share && <ShareDialog onClose={() => setShare(false)} />}
    </div>
  );
}

function ShareDialog({ onClose }: { onClose: () => void }) {
  const { workspaceId, role, userId } = useCloud();
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState<Invite['role']>('viewer');
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(true, ref, onClose);
  const owner = role === 'owner';
  const load = async () => {
    if (!workspaceId) return;
    setMembers(await api.listMembers(workspaceId));
    if (owner) setInvites(await api.listInvites(workspaceId));
  };
  useEffect(() => { load().catch(e => toast((e as Error).message)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (fn: () => Promise<unknown>, msg?: string) => {
    setBusy(true);
    try { await fn(); await load(); if (msg) toast(msg); } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  const link = location.origin + location.pathname;
  return (
    <div className="scrim">
      <div className="modal share" ref={ref} role="dialog" aria-label="แชร์พื้นที่">
        <div className="mhd"><b>แชร์พื้นที่นี้</b><span style={{ flex: 1 }} /><button className="textbtn" onClick={onClose}>ปิด</button></div>
        <div className="share-body">
          {owner && (
            <form className="invite" onSubmit={e => { e.preventDefault(); const em = email.trim(); if (!em) return; act(() => api.invite(workspaceId!, em, newRole), `เชิญ ${em} แล้ว · ${ROLE_TH[newRole]}`).then(() => setEmail('')); }}>
              <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="อีเมลของคนที่จะเชิญ" aria-label="อีเมล" />
              <select value={newRole} onChange={e => setNewRole(e.target.value as Invite['role'])} aria-label="สิทธิ์">
                <option value="viewer">ดูอย่างเดียว</option>
                <option value="editor">แก้ได้</option>
              </select>
              <button className="primary" disabled={busy}>เชิญ</button>
            </form>
          )}
          <div className="share-link">
            <p className="hint">คนที่ถูกเชิญ เปิดลิงก์นี้แล้วล็อกอินด้วยอีเมลที่เชิญ จะเห็นพื้นที่นี้ทันที ระบบยังไม่ส่งอีเมลแจ้งให้เอง ส่งลิงก์ให้เขาทางแชตได้เลย</p>
            <button className="tbtn" type="button" onClick={() => navigator.clipboard.writeText(link).then(() => toast('คัดลอกลิงก์แล้ว'), () => toast(link))}>คัดลอกลิงก์</button>
          </div>
          <ul className="people">
            {members.sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : 0)).map(m => (
              <li key={m.user_id}>
                <span className="peer">{initials(m.email ?? '')}</span>
                <span className="em">{m.email}{m.user_id === userId ? ' (คุณ)' : ''}</span>
                {owner && m.role !== 'owner' ? (
                  <>
                    <select value={m.role} disabled={busy} aria-label="สิทธิ์" onChange={e => act(() => api.setMemberRole(workspaceId!, m.user_id, e.target.value as Invite['role']))}>
                      <option value="viewer">ดูอย่างเดียว</option><option value="editor">แก้ได้</option>
                    </select>
                    <button className="x" aria-label="เอาออก" title="เอาออกจากพื้นที่" disabled={busy} onClick={() => act(() => api.removeMember(workspaceId!, m.user_id), 'เอาออกแล้ว')}>×</button>
                  </>
                ) : <span className="rl">{ROLE_TH[m.role]}</span>}
              </li>
            ))}
            {invites.map(i => (
              <li key={i.email} className="pending">
                <span className="peer">{initials(i.email)}</span>
                <span className="em">{i.email}<small>รอล็อกอินครั้งแรก</small></span>
                <span className="rl">{ROLE_TH[i.role]}</span>
                <button className="x" aria-label="ยกเลิกคำเชิญ" disabled={busy} onClick={() => act(() => api.cancelInvite(workspaceId!, i.email), 'ยกเลิกคำเชิญแล้ว')}>×</button>
              </li>
            ))}
          </ul>
          {!owner && <p className="hint">เฉพาะเจ้าของพื้นที่เชิญคนและเปลี่ยนสิทธิ์ได้</p>}
        </div>
      </div>
    </div>
  );
}
