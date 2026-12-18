import { AlertCircle, FolderGit2, Loader2, PanelLeftClose, RefreshCw } from 'lucide-react';

import FileTree from './FileTree.jsx';

export default function Sidebar({
  workspace,
  tree,
  treeState,
  activePath,
  expanded,
  onToggleFolder,
  onOpenFile,
  onRefresh,
  onCollapse,
}) {
  const fileCount = countFiles(tree);

  return (
    <aside className="flex w-[288px] shrink-0 flex-col border-r border-app-border bg-app-surface">
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-app-border px-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-app-muted">
          Explorer
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            title="Rescan workspace"
            className="rounded p-1 text-app-muted transition hover:bg-app-hover hover:text-white"
          >
            <RefreshCw size={13} className={treeState.loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={onCollapse}
            title="Hide explorer (Ctrl/Cmd+B)"
            className="rounded p-1 text-app-muted transition hover:bg-app-hover hover:text-white"
          >
            <PanelLeftClose size={13} />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-auto px-1.5 py-2">
        {treeState.loading && tree.length === 0 ? (
          <div className="flex items-center gap-2 px-2 py-1 text-[13px] text-app-muted">
            <Loader2 size={13} className="animate-spin" /> Scanning…
          </div>
        ) : treeState.error ? (
          <div className="mx-1 flex items-start gap-2 rounded border border-amber-500/30 bg-amber-500/10 p-2 text-[12px] leading-4 text-amber-200">
            <AlertCircle size={13} className="mt-0.5 shrink-0" />
            <span>{treeState.error}</span>
          </div>
        ) : tree.length === 0 ? (
          <p className="px-2 py-1 text-[12px] leading-5 text-app-muted">
            No Markdown files found in this folder.
          </p>
        ) : (
          <FileTree
            nodes={tree}
            expanded={expanded}
            onToggleFolder={onToggleFolder}
            onOpenFile={onOpenFile}
            activePath={activePath}
          />
        )}
      </div>

      <footer className="flex shrink-0 items-center gap-2 border-t border-app-border px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded bg-app-elevated">
            <FolderGit2 size={13} className="text-app-accent" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[12px] font-medium text-app-text" title={workspace?.path ?? ''}>
              {workspace?.name ?? 'No workspace'}
            </p>
            <p className="truncate text-[10px] text-app-muted">
              {workspace?.linked ? `${fileCount} markdown file${fileCount === 1 ? '' : 's'}` : 'md-reader link <path>'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          title="Refresh file tree"
          className="rounded p-1.5 text-app-muted transition hover:bg-app-hover hover:text-white"
        >
          <RefreshCw size={13} />
        </button>
      </footer>
    </aside>
  );
}

function countFiles(nodes) {
  let total = 0;
  for (const node of nodes) {
    if (node.type === 'file') total += 1;
    else total += countFiles(node.children ?? []);
  }
  return total;
}
