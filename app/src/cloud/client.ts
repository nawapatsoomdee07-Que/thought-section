import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * ตั้งค่าผ่านตัวแปรตอน build (Vercel / Netlify → Environment Variables):
 *   VITE_SUPABASE_URL       = https://<project>.supabase.co
 *   VITE_SUPABASE_ANON_KEY  = anon public key (คีย์สาธารณะ ใช้ฝั่งเว็บได้ สิทธิ์จริงคุมด้วย RLS ในฐานข้อมูล)
 * ไม่ตั้ง = แอปทำงานแบบเซฟในเครื่องเหมือนเดิม
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** ตั้งค่า Supabase ไว้ไหม (มีโหมดทีมให้เลือก) */
export const cloudAvailable = !!(url && key);

/**
 * โหมดใช้งาน: ค่าเริ่มต้นคือ "ทดลอง" เปิดลิงก์แล้วใช้ได้เลยไม่ต้องล็อกอิน (เซฟในเครื่องนี้)
 * โหมด "ทีม" (ล็อกอิน + ทำงานร่วมกัน) เมื่อ: กดล็อกอิน · ลิงก์มี ?team · กลับมาจากลิงก์ในเมล · เคยล็อกอินไว้แล้ว
 */
const MODE_KEY = 'thought-section:mode';
function wantTeam(): boolean {
  if (!cloudAvailable || typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('team')) { localStorage.setItem(MODE_KEY, 'team'); return true; }
    if (q.has('demo')) { localStorage.setItem(MODE_KEY, 'demo'); return false; }
    if (q.has('code') || q.has('error_description')) return true;
    const m = localStorage.getItem(MODE_KEY);
    if (m) return m === 'team';
    return Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
  } catch { return false; }
}
export function switchMode(m: 'team' | 'demo') {
  try { localStorage.setItem(MODE_KEY, m); } catch { /* ignore */ }
  location.href = location.origin + location.pathname;
}

export const cloud: SupabaseClient | null = wantTeam()
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } })
  : null;

export const cloudEnabled = !!cloud;

/** ไอดีของแท็บนี้ — ใช้แยกว่าการเปลี่ยนแปลงที่ได้ยินมาจากเครื่องอื่น หรือเป็นของเราเองที่สะท้อนกลับมา */
export const CLIENT_ID = Math.random().toString(36).slice(2, 10);

export type Role = 'owner' | 'editor' | 'viewer';
export interface WorkspaceInfo { id: string; name: string; role: Role; created_at: string }
export interface Member { user_id: string; email: string | null; role: Role }
export interface Invite { email: string; role: Exclude<Role, 'owner'> }
