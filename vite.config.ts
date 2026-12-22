import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'chrome120',
    modulePreload: false,
    rollupOptions: {
      input: { palette: 'palette.html', popup: 'popup.html', background: 'src/background.ts' },
      // The manifest points at background.js, so its name must not be hashed.
      output: { entryFileNames: (c) => (c.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js') },
    },
  },
});
