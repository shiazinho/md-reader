# md-reader

A local-first Markdown reader. Link a directory from your terminal, then browse and
render its `.md` files in a VS Code–style dark web UI on `localhost`.

```
md-reader link ~/audits/sherlock/olend   →  ~/.md-reader/config.json
md-reader start                         →  http://127.0.0.1:4400
```

## Layout

```
md-reader/
├── cli/                 # the `md-reader` executable
│   └── bin/md-reader.js
├── server/              # Express API + static host for the built UI
│   ├── src/config.js    # ~/.md-reader/config.json read/write
│   ├── src/files.js     # recursive tree scan + path-traversal guards
│   ├── src/index.js     # routes
│   └── test/api.test.js # node:test API suite
└── client/              # React + Vite + Tailwind
    └── src/
        ├── App.jsx                    # shell: sidebar ↔ tabs ↔ pane
        ├── api.js                     # API client + local link resolution
        ├── headings.js                # GitHub-style heading anchors
        ├── tree.js                    # sidebar filter
        └── components/
            ├── Sidebar.jsx / FileTree.jsx
            ├── TabBar.jsx
            ├── MarkdownPane.jsx       # breadcrumb, raw/preview, large-file guard
            ├── MarkdownBody.jsx       # GFM renderer + link interception
            ├── CodeBlock.jsx          # syntax highlighting + copy button
            └── EmptyState.jsx
```

npm workspaces; `server` and `cli` share the same config module, so the CLI the
server reads is always the CLI that wrote it.

## Install

```bash
npm install              # installs all three workspaces
npm run build            # builds client/dist, served by `md-reader start`
npm link ./cli           # makes `md-reader` available on your PATH
```

`npm link` symlinks the workspace `cli` package globally. Without it, every
command below also works as `node cli/bin/md-reader.js <command>`.

## CLI

```bash
md-reader link <absolute_or_relative_path>   # validate + persist the workspace
md-reader start [--port 4400] [--host 127.0.0.1] [--no-open]
md-reader status                             # what is linked right now
md-reader unlink                             # forget the workspace
```

`link` resolves relative paths against the current directory, rejects non-existent
paths and files, and stores the **real** path (symlinks resolved) plus a timestamp
in `~/.md-reader/config.json`:

```json
{ "workspace": "/home/you/audits/sherlock/olend", "linkedAt": "2026-01-01T10:00:00.000Z" }
```

`start` spawns the server, prints the URL, opens your browser (unless `--no-open`),
and forwards Ctrl-C to the child.

### Test the link flow

```bash
mkdir -p /tmp/demo/docs && echo '# Demo' > /tmp/demo/README.md && echo '# Notes' > /tmp/demo/docs/notes.md
node cli/bin/md-reader.js link /tmp/demo       # → ✓ Linked workspace demo
node cli/bin/md-reader.js status               # → ✓ Workspace demo (path: /tmp/demo)
cat ~/.md-reader/config.json
node cli/bin/md-reader.js start
```

Point `MD_READER_HOME` at a directory to use a throwaway config instead of
`~/.md-reader` (handy for tests and demos).

## API

| Method | Endpoint | Response |
|--------|----------|----------|
| GET | `/api/workspace` | `{ linked, path, name }` — `linked: false` when nothing is linked |
| GET | `/api/files` | `{ root, name, tree }` nested `{ name, path, type, size, mtime, children }` |
| GET | `/api/file?path=<rel>` | `{ path, absolutePath, name, content, size, modifiedAt }` |
| GET | `/api/asset?path=<rel>` | image bytes (png/jpg/gif/svg/webp/avif/ico) |
| GET | `/api/health` | `{ ok: true }` |

Behaviour worth knowing:

- The tree only contains `.md`/`.markdown`/`.mdx` files. `node_modules`, `.git`,
  `dist`, `build`, `target`, dotfiles and **folders with no Markdown inside** are
  pruned. Symlinks resolving outside the workspace are skipped.
- Path traversal is blocked three ways: absolute paths and `..` are rejected
  lexically, the resolved path must stay under the root, and the real (symlink-
  resolved) path is checked again → `403`.
- Missing workspace → `409` with `{ code: "NO_WORKSPACE", hint }`; the UI turns
  that into the "No workspace linked" empty state.
- Files over 4 MB return `413` instead of loading a huge string into memory.

## Frontend

- **Dark VS Code–like shell:** 288px explorer, tab strip, breadcrumb bar with the
  absolute path, 24px status bar. Palette lives in `client/tailwind.config.js`
  (`app.bg #0d0d10`, `app.surface #151518`, `app.elevated #1b1b1f`,
  `app.border #2a2a31`, `app.muted #8b8b96`, `app.accent #3b82f6`).
- **Explorer:** collapsible folders, per-depth indentation, hover/active states,
  file count and workspace name pinned at the bottom with a refresh button.
- **Filter:** type in the explorer to narrow the files by name or folder (case and
  accents are ignored). `Enter` opens the first match, `Esc` clears.
- **Always current:** the open file is re-read when the window regains focus;
  the refresh button re-reads every open tab and rescans the folder.
- **Heading anchors:** same ids as GitHub, with accents kept and repeats numbered.
- **Tabs:** click to switch, `×` or middle-click to close, active tab takes the
  accent top border; the folder path of the open file is expanded automatically.
- **Renderer:** `react-markdown` + `remark-gfm` (tables, task lists,
  strikethrough, autolinks) with `react-syntax-highlighter` (`PrismLight`,
  ~18 registered languages) and a copy button per block.
- **Link interception:** a link to another local `.md` file is resolved against
  the current file (`../`, `./`, `#anchors`) and opened as a new tab; external
  URLs get `target="_blank"`, local non-Markdown assets open through `/api/asset`.
- **Large files:** over 150k characters the preview renders the first 150k with a
  banner and an explicit "Render full file" button, so the tab never freezes.
- **Deep links:** `?path=docs/notes.md#setup` opens that file (and section) directly and the address
  bar follows along, which makes setup pages and docs shareable.
- **Shortcuts:** `Ctrl/Cmd+B` toggles the explorer, `Preview/Raw` toggles the
  source view.

## Development

```bash
npm run dev:server     # API on :4400 (node --watch)
npm run dev:client     # Vite on :5173, proxies /api to :4400
npm run build          # production bundle into client/dist
npm test               # API and client suites (node:test)
```

`PORT`/`HOST` control the server; `MD_READER_API_PORT` points the Vite proxy
somewhere else.

## Security notes

The server binds to `127.0.0.1` by default and never executes workspace content:
Markdown is rendered client-side, raw HTML from files is not enabled, and every
file access is confined to the linked folder. `--host 0.0.0.0` exposes it on your
network — only do that on a trusted one. While bound to a loopback address, requests
with any other `Host` header get `403`, which stops DNS-rebinding websites. Images
are served with a sandboxing `Content-Security-Policy`, so an SVG cannot run scripts.
