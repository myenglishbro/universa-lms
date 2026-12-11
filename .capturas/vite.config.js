import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Entorno SOLO para capturas de la guía: la plataforma real con datos ficticios. No se conecta a Supabase.
const aqui = path.resolve(import.meta.dirname)
export default defineConfig({
  root: aqui,
  publicDir: path.resolve(aqui, '../public'),
  plugins: [react(), tailwindcss()],
  resolve: { alias: [{ find: /^(\.\.?\/)+lib\/supabase(\.js)?$/, replacement: path.join(aqui, 'supabase-mock.js') }] },
  server: { port: 5199, strictPort: true, fs: { allow: [path.resolve(aqui, '..')] } },
})
