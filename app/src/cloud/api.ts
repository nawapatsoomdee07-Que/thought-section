import { cloud, type Invite, type Member, type Role, type WorkspaceInfo } from './client';

const must = () => { if (!cloud) throw new Error('ยังไม่ได้ตั้งค่า Supabase'); return cloud; };
const check = <T>(r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data; };

/** ส่งลิงก์เข้าใช้งานไปที่อีเมล (ไม่ต้องมีรหัสผ่าน) */
export async function sendMagicLink(email: string) {
  const { error } = await must().auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) throw new Error(authErrorTh(error.message));
}

/** แปลข้อความ error ที่พบบ่อยตอนขอลิงก์เป็นภาษาไทย ที่ไม่รู้จักส่งต่อตามเดิม */
export function authErrorTh(msg: string): string {
  const wait = msg.match(/after (\d+) seconds?/i);
  if (wait) return `เพิ่งขอลิงก์ไป · รออีก ${wait[1]} วินาทีแล้วกดใหม่ (ลิงก์เดิมในเมลยังใช้ได้)`;
  if (/rate limit/i.test(msg)) return 'ขอลิงก์บ่อยเกินไป · รอสักครู่แล้วลองใหม่';
  if (/invalid.*email|unable to validate email/i.test(msg)) return 'รูปแบบอีเมลไม่ถูกต้อง';
  if (/sending.*email|smtp/i.test(msg)) return 'ส่งเมลไม่สำเร็จ · ลองใหม่อีกครั้ง หรือแจ้งผู้ดูแล';
  if (/fetch|network/i.test(msg)) return 'เชื่อมต่อไม่ได้ · ตรวจอินเทอร์เน็ตแล้วลองใหม่';
  return msg;
}

export async function signOut() { await must().auth.signOut(); }

/** รับคำเชิญที่ส่งมาถึงอีเมลนี้ เรียกทุกครั้งหลังล็อกอิน */
export async function claimInvites(): Promise<number> {
  const { data, error } = await must().rpc('claim_invites');
  if (error) { console.warn(error.message); return 0; }
  return (data as number) ?? 0;
}

export async function listWorkspaces(): Promise<WorkspaceInfo[]> {
  const c = must();
  const { data: u } = await c.auth.getUser();
  const rows = check(await c.from('workspace_members').select('role, workspaces(id, name, created_at)').eq('user_id', u.user!.id)) as unknown as
    { role: Role; workspaces: { id: string; name: string; created_at: string } | null }[];
  return rows.filter(r => r.workspaces).map(r => ({ id: r.workspaces!.id, name: r.workspaces!.name, created_at: r.workspaces!.created_at, role: r.role }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function deleteWorkspace(id: string) { check(await must().from('workspaces').delete().eq('id', id)); }

export async function listMembers(id: string): Promise<Member[]> {
  return check(await must().from('workspace_members').select('user_id, email, role').eq('workspace_id', id)) as Member[];
}
/** เห็นได้เฉพาะเจ้าของ (คนอื่นได้รายการว่าง) */
export async function listInvites(id: string): Promise<Invite[]> {
  const r = await must().from('workspace_invites').select('email, role').eq('workspace_id', id);
  return (r.data as Invite[]) ?? [];
}
export async function invite(id: string, email: string, role: Invite['role']) {
  check(await must().from('workspace_invites').upsert({ workspace_id: id, email: email.trim().toLowerCase(), role }, { onConflict: 'workspace_id,email' }));
}
export async function cancelInvite(id: string, email: string) {
  check(await must().from('workspace_invites').delete().eq('workspace_id', id).eq('email', email));
}
export async function setMemberRole(id: string, userId: string, role: Invite['role']) {
  check(await must().from('workspace_members').update({ role }).eq('workspace_id', id).eq('user_id', userId));
}
export async function removeMember(id: string, userId: string) {
  check(await must().from('workspace_members').delete().eq('workspace_id', id).eq('user_id', userId));
}
