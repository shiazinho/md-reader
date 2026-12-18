import fs from 'node:fs';
import path from 'node:path';
import { MARKDOWN_EXTENSIONS } from './config.js';

/** Folders never worth showing in a docs explorer. */
const IGNORED_DIRS = new Set(['node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'target']);

export const MAX_TREE_ENTRIES = 5000;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

/**
 * @typedef {Object} TreeNode
 * @property {string} name
 * @property {string} path       relative POSIX path from the workspace root
 * @property {'file' | 'directory'} type
 * @property {number} [size]
 * @property {number} [mtime]
 * @property {TreeNode[]} [children]
 */

/**
 * Recursively scans a directory for Markdown files. Directories without any
 * Markdown descendant are pruned so the sidebar stays free of empty folders.
 * @param {string} root  absolute workspace path
 * @returns {TreeNode[]}
 */
export function buildTree(root) {
  const state = { count: 0, root: fs.realpathSync(root) };
  return scan(state.root, '', state, 0);
}

function scan(absDir, relDir, state, depth) {
  if (state.count >= MAX_TREE_ENTRIES) return [];

  let entries;
  try {
    entries = fs.readdirSync(absDir, { withFileTypes: true });
  } catch {
    return [];
  }

  /** @type {TreeNode[]} */
  const nodes = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;

    const abs = path.join(absDir, entry.name);
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;

    // Follow symlinks only when they stay inside the workspace.
    let isDirectory = entry.isDirectory();
    let isFile = entry.isFile();
    if (entry.isSymbolicLink()) {
      try {
        const real = fs.realpathSync(abs);
        if (!isInside(state.root, real)) continue;
        const stat = fs.statSync(real);
        isDirectory = stat.isDirectory();
        isFile = stat.isFile();
      } catch {
        continue;
      }
    }

    if (isDirectory) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      const children = scan(abs, rel, state, depth + 1);
      if (children.length > 0) {
        nodes.push({ name: entry.name, path: rel, type: 'directory', children });
      }
      continue;
    }

    if (!isFile) continue;
    if (!MARKDOWN_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;

    state.count += 1;
    if (state.count > MAX_TREE_ENTRIES) break;

    let size = 0;
    let mtime = 0;
    try {
      const stat = fs.statSync(abs);
      size = stat.size;
      mtime = stat.mtimeMs;
    } catch {
      /* ignore unreadable files, still list them */
    }

    nodes.push({ name: entry.name, path: rel, type: 'file', size, mtime });
  }

  nodes.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });

  return nodes;
}

/**
 * Resolves a client-supplied relative path inside the workspace root.
 * Blocks absolute paths, `..` escapes and symlinks that point outside the root.
 * @param {string} root absolute workspace path
 * @param {string} relPath raw relative path from a query parameter
 * @returns {string} absolute path inside the workspace
 */
export function resolveInsideWorkspace(root, relPath) {
  if (typeof relPath !== 'string' || relPath.length === 0) {
    throw Object.assign(new Error('Missing "path" query parameter.'), { status: 400 });
  }
  if (relPath.includes('\0')) {
    throw Object.assign(new Error('Invalid path.'), { status: 400 });
  }
  // Normalise Windows separators so `?path=a\b.md` works the same way.
  const normalised = relPath.replace(/\\/g, '/');
  if (normalised.startsWith('/') || /^[a-zA-Z]:/.test(normalised)) {
    throw Object.assign(new Error('Absolute paths are not allowed.'), { status: 400 });
  }

  const rootReal = fs.realpathSync(root);
  const lexical = path.resolve(rootReal, normalised);

  if (!isInside(rootReal, lexical)) {
    throw Object.assign(new Error('Path escapes the linked workspace.'), { status: 403 });
  }

  // Re-check after resolving symlinks (a link inside the root could point out).
  let real = lexical;
  try {
    real = fs.realpathSync(lexical);
  } catch {
    return lexical; // let the caller deal with "not found"
  }
  if (!isInside(rootReal, real)) {
    throw Object.assign(new Error('Path escapes the linked workspace.'), { status: 403 });
  }
  return real;
}

function isInside(root, candidate) {
  if (candidate === root) return true;
  return candidate.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
}

/** Converts an absolute path inside `root` to a relative POSIX path. */
export function toRelative(root, absolute) {
  return path.relative(fs.realpathSync(root), absolute).split(path.sep).join('/');
}
