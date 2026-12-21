import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';

// Isolate the config file before importing modules that read it.
const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'md-reader-test-'));
process.env.MD_READER_HOME = path.join(TMP, 'home');

const WORKSPACE = path.join(TMP, 'workspace');
const OUTSIDE = path.join(TMP, 'outside');

const { createApp } = await import('../src/index.js');
const { linkWorkspace, unlinkWorkspace } = await import('../src/config.js');

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function flatten(nodes, acc = []) {
  for (const node of nodes) {
    acc.push(node.path);
    if (node.children) flatten(node.children, acc);
  }
  return acc;
}

let server;
let base;

before(async () => {
  write(path.join(WORKSPACE, 'README.md'), '# Root\n');
  write(path.join(WORKSPACE, 'docs', 'notes.md'), '# Notes\n');
  write(path.join(WORKSPACE, 'docs', 'deep', 'nested.md'), '# Nested\n');
  write(path.join(WORKSPACE, 'docs', 'ignore.txt'), 'not markdown');
  write(path.join(WORKSPACE, 'node_modules', 'pkg', 'readme.md'), '# Skip me\n');
  write(path.join(WORKSPACE, 'empty', '.keep'), '');
  write(path.join(OUTSIDE, 'secret.md'), 'SECRET\n');
  write(path.join(WORKSPACE, 'img', 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  fs.mkdirSync(path.join(WORKSPACE, 'img', 'folder.png'));
  // Junctions need no admin rights on Windows; other systems ignore the type.
  fs.symlinkSync(OUTSIDE, path.join(WORKSPACE, 'escape'), 'junction');

  linkWorkspace(WORKSPACE);
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server?.close();
  fs.rmSync(TMP, { recursive: true, force: true });
});

const get = async (url) => {
  const response = await fetch(base + url);
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
};

describe('GET /api/workspace', () => {
  it('returns the linked folder', async () => {
    const { status, body } = await get('/api/workspace');
    assert.equal(status, 200);
    assert.equal(body.linked, true);
    assert.equal(body.name, 'workspace');
    assert.equal(body.path, fs.realpathSync(WORKSPACE));
  });
});

describe('GET /api/files', () => {
  it('lists markdown files and prunes noise', async () => {
    const { status, body } = await get('/api/files');
    assert.equal(status, 200);
    const paths = flatten(body.tree);

    assert.deepEqual(paths.sort(), ['README.md', 'docs', 'docs/deep', 'docs/deep/nested.md', 'docs/notes.md']);
    assert.ok(!paths.includes('docs/ignore.txt'), 'non-markdown files are excluded');
    assert.ok(!paths.includes('node_modules'), 'node_modules is skipped');
    assert.ok(!paths.includes('empty'), 'folders without markdown are pruned');
    assert.ok(!paths.includes('escape'), 'symlinks leaving the workspace are skipped');
  });

  it('sorts directories before files', async () => {
    const { body } = await get('/api/files');
    assert.deepEqual(
      body.tree.map((node) => node.type),
      ['directory', 'file'],
    );
  });
});

describe('GET /api/file', () => {
  it('returns markdown content', async () => {
    const { status, body } = await get('/api/file?path=docs/notes.md');
    assert.equal(status, 200);
    assert.equal(body.content, '# Notes\n');
    assert.equal(body.path, 'docs/notes.md');
    assert.ok(body.absolutePath.endsWith(path.join('workspace', 'docs', 'notes.md')));
  });

  it('accepts urlsafe and windows-style separators', async () => {
    assert.equal((await get('/api/file?path=docs%2Fdeep%2Fnested.md')).status, 200);
    assert.equal((await get('/api/file?path=docs\\notes.md')).status, 200);
  });

  it('rejects parent-directory traversal', async () => {
    const { status } = await get('/api/file?path=../outside/secret.md');
    assert.equal(status, 403);
  });

  it('rejects encoded traversal', async () => {
    const { status } = await get('/api/file?path=docs/%2e%2e/%2e%2e/outside/secret.md');
    assert.equal(status, 403);
  });

  it('rejects absolute paths', async () => {
    assert.equal((await get(`/api/file?path=${encodeURIComponent(path.join(OUTSIDE, 'secret.md'))}`)).status, 400);
  });

  it('rejects symlinks that point outside the workspace', async () => {
    assert.equal((await get('/api/file?path=escape/secret.md')).status, 403);
  });

  it('rejects a missing path parameter', async () => {
    assert.equal((await get('/api/file')).status, 400);
  });

  it('returns 404 for missing files', async () => {
    assert.equal((await get('/api/file?path=docs/ghost.md')).status, 404);
  });
});

describe('GET /api/asset', () => {
  it('serves images that cannot run scripts', async () => {
    const response = await fetch(`${base}/api/asset?path=img/logo.svg`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^image\/svg\+xml/);
    assert.match(response.headers.get('content-security-policy'), /sandbox/);
    assert.match(await response.text(), /<svg/);
  });

  it('answers 404 for a missing image and keeps running', async () => {
    assert.equal((await get('/api/asset?path=img/ghost.png')).status, 404);
    assert.equal((await get('/api/health')).status, 200);
  });

  it('rejects folders and unsupported types', async () => {
    assert.equal((await get('/api/asset?path=img/folder.png')).status, 400);
    assert.equal((await get('/api/asset?path=docs/ignore.txt')).status, 415);
  });
});

describe('Host header', () => {
  // fetch() does not allow overriding Host.
  const statusFor = (port, host) =>
    new Promise((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port, path: '/api/workspace', headers: { host } }, (response) => {
          response.resume();
          resolve(response.statusCode);
        })
        .on('error', reject);
    });

  it('only accepts loopback names by default', async () => {
    const { port } = server.address();
    assert.equal(await statusFor(port, `localhost:${port}`), 200);
    assert.equal(await statusFor(port, `[::1]:${port}`), 200);
    assert.equal(await statusFor(port, `evil.example:${port}`), 403);
    assert.equal(await statusFor(port, 'localhost.evil.example'), 403);
  });

  it('accepts any name when exposed on purpose', async () => {
    const open = createApp({ localOnly: false }).listen(0, '127.0.0.1');
    await new Promise((resolve) => open.once('listening', resolve));
    try {
      assert.equal(await statusFor(open.address().port, 'my-pc.lan'), 200);
    } finally {
      open.close();
    }
  });
});

describe('no workspace linked', () => {
  it('returns the empty state payload and 409 for data endpoints', async () => {
    unlinkWorkspace();

    const workspace = await get('/api/workspace');
    assert.equal(workspace.status, 200);
    assert.equal(workspace.body.linked, false);
    assert.equal(workspace.body.path, null);

    const files = await get('/api/files');
    assert.equal(files.status, 409);
    assert.equal(files.body.code, 'NO_WORKSPACE');

    const file = await get('/api/file?path=README.md');
    assert.equal(file.status, 409);

    linkWorkspace(WORKSPACE);
  });
});

describe('static frontend', () => {
  it('serves the built SPA shell when client/dist exists', async (t) => {
    const dist = path.resolve(TEST_DIR, '../../client/dist');
    if (!fs.existsSync(path.join(dist, 'index.html'))) {
      t.skip('client not built (run `npm run build`)');
      return;
    }

    const response = await fetch(`${base}/`);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(html, /<div id="root"><\/div>/);

    // Unknown non-API routes fall through to the SPA, API routes do not.
    assert.equal((await fetch(`${base}/some/deep/route`)).status, 200);
    assert.equal((await fetch(`${base}/api/nope`)).status, 404);
  });
});
