// @ts-check
import { defineConfig } from 'astro/config';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Dev-only middleware to persist local favorites in .local/dithera-favorites.json (.gitignore'd).
 * @returns {import('vite').Plugin}
 */
function ditheraFavoritesPlugin() {
  return {
    name: 'dithera-favorites',
    configureServer(server) {
      const favFile = path.resolve(process.cwd(), '.local', 'dithera-favorites.json');
      server.middlewares.use('/__dithera/favorites', (req, res, next) => {
        if (req.method === 'GET') {
          try {
            const raw = fs.existsSync(favFile)
              ? fs.readFileSync(favFile, 'utf8')
              : JSON.stringify({ updatedAt: null, favorites: [] });
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(raw);
          } catch (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: String(err) }));
          }
          return;
        }
        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => { body += chunk; });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body || '{}');
              fs.mkdirSync(path.dirname(favFile), { recursive: true });
              fs.writeFileSync(favFile, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ ok: true }));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: String(err) }));
            }
          });
          return;
        }
        next();
      });
    },
  };
}

/**
 * Prevents ECONNRESET from crashing the local Astro dev server.
 * @returns {import('vite').Plugin}
 */
function ignoreDevelopmentConnectionResets() {
  return {
    name: 'ignore-development-connection-resets',
    configureServer(server) {
      server.httpServer?.on('connection', (socket) => {
        socket.on('error', (/** @type {NodeJS.ErrnoException} */ error) => {
          if (error && typeof error === 'object' && error.code === 'ECONNRESET') {
            return;
          }
          console.error('[dev-server socket error]', error);
        });
      });
    },
  };
}

// https://astro.build/config
export default defineConfig({
  site: 'https://dithera.knctt.com',
  output: 'static',
  trailingSlash: 'always',
  devToolbar: {
    enabled: false,
  },
  vite: {
    plugins: [ignoreDevelopmentConnectionResets(), ditheraFavoritesPlugin()],
  },
});
