import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'portal-dev-rewrite',
        configureServer(server) {
          const portalPaths = new Set([
            '/admin',
            '/eb',
            '/staff',
            '/pass',
            '/scanner',
            '/invite',
            '/eb-signup',
            '/setup',
            '/login',
            '/signup',
            '/account',
            '/apply',
            '/impersonate',
          ]);

          server.middlewares.use(async (req, res, next) => {
            const rawUrl = req.url || '/';
            const url = rawUrl.split('?')[0].replace(/\/$/, '') || '/';

            if (portalPaths.has(url) || url.startsWith('/invite/') || url.startsWith('/portal')) {
              res.setHeader('X-Robots-Tag', 'noindex, nofollow');
              if (!url.startsWith('/portal/')) {
                req.url = '/portal/index.html';
              }
              return next();
            }

            if (url === '/mun-conferences-riyadh') {
              req.url = '/mun-conferences-riyadh/index.html';
              return next();
            }

            if (url === '/about-veritas-mun') {
              req.url = '/about-veritas-mun/index.html';
              return next();
            }

            if (url === '/secretary-general-laila-mohammad') {
              req.url = '/secretary-general-laila-mohammad/index.html';
              return next();
            }

            if (url === '/executive-board') {
              req.url = '/executive-board/index.html';
              return next();
            }

            const isPublicRootOrAsset =
              url === '/' ||
              url === '/index.html' ||
              url === '/404.html' ||
              url === '/robots.txt' ||
              url === '/sitemap.xml' ||
              url === '/llms.txt' ||
              url === '/llms-full.txt' ||
              url.startsWith('/@') ||
              url.startsWith('/src/') ||
              url.startsWith('/node_modules/') ||
              url.startsWith('/assets/') ||
              path.extname(url) !== '';

            if (!isPublicRootOrAsset && (req.method === 'GET' || req.method === 'HEAD')) {
              try {
                const raw404 = fs.readFileSync(path.resolve(__dirname, '404.html'), 'utf-8');
                const html = await server.transformIndexHtml('/404.html', raw404);
                res.statusCode = 404;
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.setHeader('X-Robots-Tag', 'noindex, nofollow');
                res.end(req.method === 'HEAD' ? undefined : html);
                return;
              } catch (err) {
                return next(err as Error);
              }
            }

            next();
          });
        },
      },
      // Adds the admin-panel content loader to the public homepage only (not portal, subpages, or 404).
      {
        name: 'inject-cms',
        transformIndexHtml: {
          order: 'pre' as const,
          handler(_html: string, ctx: {path: string}) {
            const normalized = (ctx.path || '').replace(/^\/+/, '');
            if (normalized !== '' && normalized !== 'index.html') return [];
            return [{tag: 'script', attrs: {type: 'module', src: '/src/cms.js'}, injectTo: 'body' as const}];
          },
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        // Multi-page entry points: public homepage, SEO subpages, custom 404, and private team portal
        input: {
          main: path.resolve(__dirname, 'index.html'),
          adminEntry: path.resolve(__dirname, 'admin-entry.html'),
          portal: path.resolve(__dirname, 'portal/index.html'),
          munRiyadh: path.resolve(__dirname, 'mun-conferences-riyadh/index.html'),
          aboutVeritas: path.resolve(__dirname, 'about-veritas-mun/index.html'),
          lailaSecretaryGeneral: path.resolve(__dirname, 'secretary-general-laila-mohammad/index.html'),
          executiveBoard: path.resolve(__dirname, 'executive-board/index.html'),
          notFound: path.resolve(__dirname, '404.html'),
        },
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
