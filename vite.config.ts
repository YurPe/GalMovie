import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5273,
    strictPort: false,
    watch: {
      // 编辑器/AI 工具会写临时目录，避免 watcher 因 EBUSY 崩溃
      ignored: ['**/*.tmpdir/**', '**/*.tmp', '**/.tmp-*/**', '**/~$*'],
    },
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
});
