#!/usr/bin/env node
/**
 * md-reader CLI
 *
 *   md-reader link <path>   link a local Markdown folder
 *   md-reader start         serve the linked folder in the browser
 *   md-reader status        show the current workspace
 *   md-reader unlink        forget the current workspace
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  CONFIG_FILE,
  DEFAULT_PORT,
  getWorkspace,
  linkWorkspace,
  readConfig,
  unlinkWorkspace,
} from '../../server/src/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const SERVER_ENTRY = path.join(REPO_ROOT, 'server', 'src', 'index.js');
const CLIENT_DIST = process.env.MD_READER_CLIENT_DIST || path.join(REPO_ROOT, 'client', 'dist');
const PKG = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\u001b[${code}m${text}\u001b[0m` : String(text));
const c = {
  bold: paint('1'),
  dim: paint('2'),
  green: paint('32'),
  red: paint('31'),
  yellow: paint('33'),
  cyan: paint('36'),
};

const HELP = `${c.bold('md-reader')} ${c.dim(`v${PKG.version}`)} — local-first Markdown reader

${c.bold('USAGE')}
  md-reader <command> [options]

${c.bold('COMMANDS')}
  link <path>        Link a folder (recursively served, .md files only)
  start              Start the web server for the linked folder
  status             Show the currently linked folder
  unlink             Forget the linked folder
  help               Show this help

${c.bold('START OPTIONS')}
  -p, --port <port>  Port to listen on ${c.dim(`(default: ${DEFAULT_PORT})`)}
      --host <host>  Bind address ${c.dim('(default: 127.0.0.1)')}
      --no-open      Do not open the browser automatically

${c.bold('EXAMPLES')}
  md-reader link ~/audits/sherlock/olend
  md-reader start --port 4401
  md-reader link ./docs && md-reader start

${c.dim(`Config file: ${CONFIG_FILE}`)}`;

function fail(message, code = 1) {
  console.error(`${c.red('error')} ${message}`);
  process.exit(code);
}

function parseFlags(argv) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-p' || arg === '--port') {
      flags.port = Number(argv[++i]);
    } else if (arg === '--host') {
      flags.host = argv[++i];
    } else if (arg === '--no-open') {
      flags.open = false;
    } else if (arg === '-h' || arg === '--help') {
      flags.help = true;
    } else {
      rest.push(arg);
    }
  }
  return { flags, rest };
}

function cmdLink(target) {
  if (!target) {
    fail('Missing path. Usage: md-reader link <absolute_or_relative_path>');
  }

  let linked;
  try {
    linked = linkWorkspace(target);
  } catch (error) {
    fail(error.message);
  }

  console.log(`${c.green('✓')} Linked workspace ${c.bold(linked.name)}`);
  console.log(`  ${c.dim('path:')}   ${linked.path}`);
  console.log(`  ${c.dim('config:')} ${CONFIG_FILE}`);
  console.log(`\nNext: ${c.cyan('md-reader start')}`);
}

function cmdStatus() {
  const workspace = getWorkspace();
  const config = readConfig();

  if (!workspace) {
    if (config.workspace) {
      console.log(`${c.yellow('!')} Linked folder is missing: ${config.workspace}`);
      console.log(`  Re-link with ${c.cyan('md-reader link <path>')}`);
    } else {
      console.log(`${c.yellow('!')} No workspace linked.`);
      console.log(`  Run ${c.cyan('md-reader link <path>')} to get started.`);
    }
    return;
  }

  console.log(`${c.green('✓')} Workspace ${c.bold(workspace.name)}`);
  console.log(`  ${c.dim('path:')}     ${workspace.path}`);
  console.log(`  ${c.dim('linked:')}   ${config.linkedAt ?? 'unknown'}`);
  console.log(`  ${c.dim('config:')}   ${CONFIG_FILE}`);
}

function cmdUnlink() {
  const workspace = getWorkspace();
  unlinkWorkspace();
  console.log(
    workspace
      ? `${c.green('✓')} Unlinked ${workspace.path}`
      : `${c.dim('Nothing was linked.')}`,
  );
}

function openBrowser(url) {
  const command =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  const child = spawn(command, [url], { stdio: 'ignore', detached: true, shell: process.platform === 'win32' });
  child.on('error', () => {});
  child.unref();
}

function cmdStart(flags) {
  const port = Number.isFinite(flags.port) && flags.port > 0 ? flags.port : DEFAULT_PORT;
  const host = flags.host || '127.0.0.1';

  if (!fs.existsSync(SERVER_ENTRY)) {
    fail(`Server entry not found at ${SERVER_ENTRY}. Reinstall the CLI.`);
  }
  if (!fs.existsSync(path.join(CLIENT_DIST, 'index.html'))) {
    console.log(
      `${c.yellow('!')} Frontend build not found (${CLIENT_DIST}).\n` +
        `  Run ${c.cyan('npm run build')} for the production UI, or ${c.cyan('npm run dev:client')} for hot reload.`,
    );
  }
  if (!getWorkspace()) {
    console.log(
      `${c.yellow('!')} No workspace linked yet — the UI will show the empty state.\n` +
        `  Run ${c.cyan('md-reader link <path>')} in another terminal.`,
    );
  }

  const child = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: { ...process.env, PORT: String(port), HOST: host },
  });

  const url = `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`;
  console.log(`${c.dim('starting md-reader…')}`);

  if (flags.open !== false) {
    setTimeout(() => openBrowser(url), 700);
  }

  const shutdown = (signal) => {
    child.kill(signal);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  child.on('exit', (code) => process.exit(code ?? 0));
}

function main(argv) {
  const [command, ...args] = argv;

  if (!command || command === 'help' || command === '-h' || command === '--help') {
    console.log(HELP);
    return;
  }

  const { flags, rest } = parseFlags(args);

  switch (command) {
    case 'link':
      return cmdLink(rest[0]);
    case 'start':
      return cmdStart(flags);
    case 'status':
      return cmdStatus();
    case 'unlink':
      return cmdUnlink();
    case '--version':
    case '-v':
      console.log(PKG.version);
      return;
    default:
      fail(`Unknown command "${command}".\n\n${HELP}`);
  }
}

main(process.argv.slice(2));
