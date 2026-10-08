import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { explainApiPlugin } from './vite-plugin-explain.ts';

export default defineConfig({
  plugins: [react(), tailwindcss(), explainApiPlugin()],
  server: {
    proxy: {
      // Bypass CORS for Estonian government GeoServer WFS endpoints
      '/api/eelis': {
        target: 'https://gsavalik.envir.ee',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/eelis/, '/geoserver/eelis'),
      },
      '/api/metsaregister': {
        target: 'https://gsavalik.envir.ee',
        changeOrigin: true,
        rewrite: (path) =>
          path.replace(/^\/api\/metsaregister/, '/geoserver/metsaregister'),
      },
    },
  },
});
