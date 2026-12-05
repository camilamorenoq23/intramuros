import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Configuración de Vite (servidor y compilación) y de Vitest (pruebas).
// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    // Las pruebas viven junto al código, con nombre *.test.ts
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
