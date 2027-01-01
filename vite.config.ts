/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// نشر مسطح: كل المسارات نسبية عشان يشتغل على GitHub Pages في مجلد فرعي
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2020'
  },
  test: {
    setupFiles: ['tests/setup.ts'],
    environment: 'node'
  }
});
