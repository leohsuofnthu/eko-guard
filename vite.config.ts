import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Libraries change rarely, so they get their own file that browsers keep across deploys.
        manualChunks: (id) => (/node_modules\/(react|react-dom|scheduler|leaflet|react-leaflet|@react-leaflet)\//.test(id) ? 'vendor' : /node_modules\/@turf|node_modules\/(polyclip-ts|robust-predicates|rbush|concaveman|splaytree|point-in-polygon-hao)/.test(id) ? 'geo' : undefined),
      },
    },
  },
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
      // Local tree-cover job server: `python pipeline/server.py` (see docs/satellite.md)
      '/api/tree': { target: 'http://127.0.0.1:8000' },
      '/tree-cover': { target: 'http://127.0.0.1:8000' },
      '/api/metsaregister': {
        target: 'https://gsavalik.envir.ee',
        changeOrigin: true,
        rewrite: (path) =>
          path.replace(/^\/api\/metsaregister/, '/geoserver/metsaregister'),
      },
    },
  },
});
