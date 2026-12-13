import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the build works on GitHub Pages under /<repo>/ and when opened locally.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    // top-level await: the course of the active profile is loaded before the app starts
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        // course content changes rarely: separate chunks so app updates don't re-download it
        manualChunks: (id) => {
          if (id.includes('node_modules') || id.includes('vite/preload-helper')) return 'vendor';
          // Hebrew course: its own chunks, downloaded only by Hebrew profiles
          if (/src\/content\/he\/exams\//.test(id)) return undefined;
          if (/src\/content\/he\/(a1|a2|b1)\/words\//.test(id)) return 'words-he';
          if (/src\/content\/he\//.test(id)) return 'course-he';
          if (/src\/content\/(b1|b2|c1)\/words\//.test(id)) return 'words';
          if (/src\/content\/(b1|b2|c1)\//.test(id)) return 'course';
          return undefined;
        },
      },
    },
  },
  test: { environment: 'node' },
});
