import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * ตั้งค่าผ่านตัวแปรตอน build (Vercel / Netlify → Environment Variables):
 *   VITE_SUPABASE_URL       = https://<project>.supabase.co
 *   VITE_SUPABASE_ANON_KEY  = anon public key (คีย์สาธารณะ ใช้ฝั่งเว็บได้ สิทธิ์จริงคุมด้วย RLS ในฐานข้อมูล)
 * ไม่ตั้ง = แอปทำงานแบบเซฟในเครื่องเหมือนเดิม
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const cloud: SupabaseClient | null = url && key
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } })
  : null;

export const cloudEnabled = !!cloud;

/** ไอดีของแท็บนี้ — ใช้แยกว่าการเปลี่ยนแปลงที่ได้ยินมาจากเครื่องอื่น หรือเป็นของเราเองที่สะท้อนกลับมา */
export const CLIENT_ID = Math.random().toString(36).slice(2, 10);

export type Role = 'owner' | 'editor' | 'viewer';
export interface WorkspaceInfo { id: string; name: string; role: Role; created_at: string }
export interface Member { user_id: string; email: string | null; role: Role }
export interface Invite { email: string; role: Exclude<Role, 'owner'> }
