import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => ({
  plugins: [
    vue(),
    {
      name: 'application-content-policy',
      transformIndexHtml(html) {
        const connections = [
          ...(mode === 'desktop' ? ['ipc:', 'http://ipc.localhost'] : []),
          ...(command === 'serve' ? ['http://127.0.0.1:1420', 'ws://127.0.0.1:1420'] : []),
        ];
        return html.replace(
          "connect-src 'none'",
          `connect-src ${connections.join(' ') || "'none'"}`,
        );
      },
    },
  ],
  build: { outDir: mode === 'desktop' ? 'dist-desktop' : 'dist' },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: '127.0.0.1',
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ['**/src-tauri/**'],
    },
  },
}));
