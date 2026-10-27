import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // Mining, peat, clearcut and species layers live in several GeoServer workspaces
      '/api/geoserver': {
        target: 'https://gsavalik.envir.ee',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/geoserver/, '/geoserver'),
      },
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
