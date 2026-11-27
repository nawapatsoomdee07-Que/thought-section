import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// build ออกมาเป็นไฟล์ HTML เดียว: เปิดจากไฟล์ได้, วางบน Vercel/Netlify ได้, และเผยแพร่เป็นลิงก์ได้
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: { chunkSizeWarningLimit: 4000 },
});
