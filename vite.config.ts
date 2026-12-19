import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

const rootDir = import.meta.dirname;

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'f1-apex-release-kit',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(rootDir, 'dist');
          const assetsDir = path.resolve(distDir, 'assets');
          const indexPath = path.resolve(distDir, 'index.html');
          const swPath = path.resolve(distDir, 'sw.js');

          const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];

          // Point og:image at the single emitted title backdrop image
          const titleImg = assetFiles.find((f) => f.startsWith('f1_apex_title_backdrop') && f.endsWith('.jpg'));
          if (titleImg && fs.existsSync(indexPath)) {
            const html = fs.readFileSync(indexPath, 'utf-8');
            const updatedHtml = html.replace(
              /(<meta\s+property=["']og:image["']\s+content=["'])[^"']+(["']\s*\/?>)/i,
              `$1./assets/${titleImg}$2`
            );
            fs.writeFileSync(indexPath, updatedHtml);
          }

          // Inject exact precache URLs & build hash into dist/sw.js (subpath-safe relative paths)
          if (fs.existsSync(swPath)) {
            const shellAssets = assetFiles.filter((f) => {
              if (/^f1_apex_title_backdrop.*\.jpg$/i.test(f)) return true;
              if (/^index-.*\.css$/i.test(f)) return true;
              if (/^index-.*\.js$/i.test(f)) return true;
              if (/^vendor-react-.*\.js$/i.test(f)) return true;
              if (/^vendor-icons-.*\.js$/i.test(f)) return true;
              if (/^TitleAndCreate-.*\.js$/i.test(f)) return true;
              return false;
            });
            const precacheList = [
              './',
              './index.html',
              './manifest.webmanifest',
              './favicon.svg',
              './pwa-192x192.png',
              './pwa-512x512.png',
              './apple-touch-icon.png',
              ...shellAssets.map((f) => `./assets/${f}`),
            ];
            const buildId = Date.now().toString(36);
            const swSrc = fs.readFileSync(swPath, 'utf-8');
            const outSw = swSrc
              .replace('__F1_APEX_BUILD_ID__', buildId)
              .replace('__F1_APEX_PRECACHE__', JSON.stringify(precacheList));
            fs.writeFileSync(swPath, outSw);
          }
        },
      },
    ],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': rootDir,
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
