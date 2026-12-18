import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const HOME = process.env.MD_READER_HOME || path.join(os.homedir(), '.md-reader');

export const CONFIG_DIR = HOME;
export const CONFIG_FILE = path.join(HOME, 'config.json');
export const DEFAULT_PORT = 4400;

/**
 * @typedef {{ workspace: string | null, linkedAt: string | null }} Config
 */

/** @returns {Config} */
export function readConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      workspace: typeof parsed?.workspace === 'string' ? parsed.workspace : null,
      linkedAt: typeof parsed?.linkedAt === 'string' ? parsed.linkedAt : null,
    };
  } catch {
    return { workspace: null, linkedAt: null };
  }
}

/** @param {Config} config */
export function writeConfig(config) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  const tmp = `${CONFIG_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, CONFIG_FILE);
}

/**
 * Validates a user-supplied path and persists it as the active workspace.
 * @param {string} inputPath
 * @returns {{ path: string, name: string }}
 */
export function linkWorkspace(inputPath) {
  if (!inputPath || typeof inputPath !== 'string') {
    throw new Error('A folder path is required.');
  }

  const absolute = path.resolve(process.cwd(), inputPath);

  let stat;
  try {
    stat = fs.statSync(absolute);
  } catch {
    throw new Error(`Path does not exist: ${absolute}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`Path is not a directory: ${absolute}`);
  }

  // Store the real path so symlinked workspaces behave consistently.
  const resolved = fs.realpathSync(absolute);

  writeConfig({ workspace: resolved, linkedAt: new Date().toISOString() });
  return { path: resolved, name: path.basename(resolved) };
}

export function unlinkWorkspace() {
  writeConfig({ workspace: null, linkedAt: null });
}

/**
 * The active workspace, or null when nothing is linked (or the link went stale).
 * @returns {{ path: string, name: string } | null}
 */
export function getWorkspace() {
  const { workspace } = readConfig();
  if (!workspace) return null;
  try {
    if (!fs.statSync(workspace).isDirectory()) return null;
  } catch {
    return null;
  }
  return { path: workspace, name: path.basename(workspace) || workspace };
}

export const MARKDOWN_EXTENSIONS = new Set(['.md', '.markdown', '.mdx']);
