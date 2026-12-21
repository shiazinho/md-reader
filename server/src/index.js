import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

import { DEFAULT_PORT, getWorkspace, readConfig } from './config.js';
import { MAX_FILE_BYTES, buildTree, resolveInsideWorkspace, toRelative } from './files.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const CLIENT_DIST =
  process.env.MD_READER_CLIENT_DIST || path.resolve(__dirname, '../../client/dist');

const IMAGE_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
};

function noWorkspace(res) {
  return res.status(409).json({
    error: 'No workspace linked.',
    hint: 'Run `md-reader link <path>` in your terminal.',
    code: 'NO_WORKSPACE',
  });
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function isLoopbackAddress(host) {
  return LOOPBACK_HOSTS.has(host) || host === '::1';
}

/**
 * Rejects requests whose Host header is not a loopback name. Without this a
 * website could point its own domain at 127.0.0.1 (DNS rebinding) and read the
 * linked folder through the visitor's browser.
 */
function loopbackHostOnly(req, res, next) {
  const hostname = String(req.headers.host ?? '')
    .toLowerCase()
    .replace(/:\d+$/, '');
  if (LOOPBACK_HOSTS.has(hostname)) return next();
  res.status(403).json({ error: 'Host not allowed.', code: 'HOST_NOT_ALLOWED' });
}

/**
 * @param {{ localOnly?: boolean }} [options] `localOnly` is turned off when the
 *   user explicitly exposes the server with `--host`.
 */
export function createApp({ localOnly = true } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (localOnly) app.use(loopbackHostOnly);

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  /** Current active folder. */
  app.get('/api/workspace', (_req, res) => {
    const workspace = getWorkspace();
    if (!workspace) {
      return res.json({
        linked: false,
        path: null,
        name: null,
        linkedAt: readConfig().linkedAt,
        configFile: process.env.MD_READER_HOME
          ? path.join(process.env.MD_READER_HOME, 'config.json')
          : '~/.md-reader/config.json',
      });
    }
    res.json({ linked: true, path: workspace.path, name: workspace.name });
  });

  /** Recursive Markdown tree for the sidebar. */
  app.get('/api/files', (_req, res) => {
    const workspace = getWorkspace();
    if (!workspace) return noWorkspace(res);

    try {
      const tree = buildTree(workspace.path);
      res.json({ root: workspace.path, name: workspace.name, tree });
    } catch (error) {
      res.status(500).json({ error: `Failed to scan workspace: ${error.message}` });
    }
  });

  /** Raw Markdown content for one file. */
  app.get('/api/file', (req, res, next) => {
    const workspace = getWorkspace();
    if (!workspace) return noWorkspace(res);

    try {
      const abs = resolveInsideWorkspace(workspace.path, req.query.path);
      const stat = fs.statSync(abs);

      if (!stat.isFile()) {
        return res.status(400).json({ error: 'Path is not a file.' });
      }
      if (stat.size > MAX_FILE_BYTES) {
        return res.status(413).json({
          error: `File is too large to open (${(stat.size / 1024 / 1024).toFixed(1)} MB).`,
          code: 'FILE_TOO_LARGE',
        });
      }

      const content = fs.readFileSync(abs, 'utf8');
      res.json({
        path: toRelative(workspace.path, abs),
        absolutePath: abs,
        name: path.basename(abs),
        content,
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      });
    } catch (error) {
      next(error);
    }
  });

  /** Images referenced by Markdown files (kept behind the same path guard). */
  app.get('/api/asset', (req, res, next) => {
    const workspace = getWorkspace();
    if (!workspace) return noWorkspace(res);

    try {
      const abs = resolveInsideWorkspace(workspace.path, req.query.path);
      const type = IMAGE_TYPES[path.extname(abs).toLowerCase()];
      if (!type) return res.status(415).json({ error: 'Unsupported asset type.' });
      if (!fs.statSync(abs).isFile()) {
        return res.status(400).json({ error: 'Path is not a file.' });
      }

      // An unhandled stream error would take the whole server down.
      const stream = fs.createReadStream(abs);
      stream.on('error', (error) => (res.headersSent ? res.destroy() : next(error)));
      stream.on('open', () => {
        res.type(type);
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        // An SVG opened in its own tab must not run scripts with API access.
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
        );
        stream.pipe(res);
      });
    } catch (error) {
      next(error);
    }
  });

  // Built frontend (production). In dev, Vite serves the UI and proxies /api here.
  if (fs.existsSync(CLIENT_DIST)) {
    app.use(express.static(CLIENT_DIST, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res
        .status(200)
        .type('html')
        .send(
          '<pre style="font:14px ui-monospace,monospace;padding:24px;background:#111;color:#eee">' +
            'md-reader client is not built yet.\n\n' +
            '  npm run dev --workspace client   # dev UI on http://localhost:5173\n' +
            '  npm run build                    # then re-run: md-reader start\n</pre>',
        );
    });
  }

  // Uniform JSON error responses.
  app.use((error, req, res, _next) => {
    const status = error.status || (error.code === 'ENOENT' ? 404 : 500);
    const message = error.code === 'ENOENT' ? 'File not found.' : error.message;
    if (!req.path.startsWith('/api/')) {
      return res.status(status).type('text').send(message);
    }
    res.status(status).json({ error: message, code: error.code || 'ERROR' });
  });

  return app;
}

export function startServer({ port = DEFAULT_PORT, host = '127.0.0.1' } = {}) {
  const app = createApp({ localOnly: isLoopbackAddress(host) });
  const server = app.listen(port, host, () => {
    const workspace = getWorkspace();
    const url = `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`;
    console.log(`md-reader listening on ${url}`);
    console.log(
      workspace
        ? `workspace: ${workspace.name} (${workspace.path})`
        : 'workspace: none — run `md-reader link <path>`',
    );
  });
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${port} is already in use. Try: md-reader start --port ${port + 1}`);
      process.exit(1);
    }
    throw error;
  });
  return server;
}

// Allow `node server/src/index.js` as well as importing for tests.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const portArg = process.env.PORT ? Number(process.env.PORT) : DEFAULT_PORT;
  startServer({ port: portArg, host: process.env.HOST || '127.0.0.1' });
}
