/**
 * ความสามารถพิเศษเมื่อเปิดผ่านลิงก์ claude.ai (ส่งออกไฟล์ / พูดแทนพิมพ์)
 * ถ้าเปิดที่อื่น (ไฟล์ในเครื่อง, Vercel) จะถอยไปใช้วิธีปกติของเบราว์เซอร์เอง
 */
type Use = (name: string) => Promise<any>;
const use = (name: string): Promise<any> => {
  const c = (window as any).claude as { use?: Use } | undefined;
  return c?.use ? c.use(name).catch(() => null) : Promise.resolve(null);
};

export async function saveFile(filename: string, text: string): Promise<'saved' | 'declined'> {
  const dl = await use('downloads');
  if (dl) {
    try { await dl.save({ filename, data: text }); return 'saved'; }
    catch { return 'declined'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return 'saved';
}

export interface Dictation {
  start(opts?: { language?: string }): Promise<void>;
  stop(): Promise<void>;
  onPartial(fn: (e: { text: string }) => void): () => void;
  onFinal(fn: (e: { text: string }) => void): () => void;
  onState(fn: (e: { state: string; reason?: string }) => void): () => void;
}
let dictationP: Promise<Dictation | null> | null = null;
export const getDictation = (): Promise<Dictation | null> => (dictationP ??= use('dictation'));
