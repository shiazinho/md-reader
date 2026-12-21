import { useMemo, useState } from 'react';
import { AlertCircle, FolderGit2, Loader2, PanelLeftClose, RefreshCw, Search, X } from 'lucide-react';

import FileTree from './FileTree.jsx';
import { countFiles, filterTree, findFirstFile } from '../tree.js';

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
  const [query, setQuery] = useState('');
  const fileCount = useMemo(() => countFiles(tree), [tree]);
  const visibleTree = useMemo(() => filterTree(tree, query), [tree, query]);
  const filtering = query.trim() !== '';

  const onSearchKeyDown = (event) => {
    if (event.key === 'Escape') setQuery('');
    if (event.key === 'Enter' && filtering) {
      const first = findFirstFile(visibleTree);
      if (first) onOpenFile(first);
    }
  };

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

      {tree.length > 0 && (
        <div className="relative shrink-0 px-2 pt-2">
          <Search size={12} className="pointer-events-none absolute left-4 top-[17px] text-app-muted" />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder="Filter files"
            aria-label="Filter files"
            spellCheck={false}
            className="w-full rounded border border-app-border bg-app-bg py-1 pl-7 pr-7 text-[12px] text-app-text placeholder:text-app-muted focus:border-app-accent/60 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear filter"
              className="absolute right-3 top-[14px] rounded p-0.5 text-app-muted transition hover:text-white"
            >
              <X size={12} />
            </button>
          )}
        </div>
      )}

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
        ) : visibleTree.length === 0 ? (
          <p className="px-2 py-1 text-[12px] leading-5 text-app-muted">No files match “{query.trim()}”.</p>
        ) : (
          <FileTree
            nodes={visibleTree}
            expanded={expanded}
            expandAll={filtering}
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
