import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Web and desktop share one build in `dist/`. Tauri expects the fixed dev port below.
export default defineConfig({
  plugins: [vue()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: '127.0.0.1',
    watch: { ignored: ['**/src-tauri/**'] },
  },
});
