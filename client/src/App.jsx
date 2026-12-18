import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, PanelLeftClose, PanelLeftOpen, Loader2 } from 'lucide-react';

import { fetchFile, fetchFiles, fetchWorkspace } from './api.js';
import Sidebar from './components/Sidebar.jsx';
import TabBar from './components/TabBar.jsx';
import MarkdownPane from './components/MarkdownPane.jsx';
import EmptyState from './components/EmptyState.jsx';

const EMPTY_WORKSPACE = { linked: false, path: null, name: null };

export default function App() {
  const [workspace, setWorkspace] = useState(null);
  const [tree, setTree] = useState([]);
  const [treeState, setTreeState] = useState({ loading: true, error: null });
  const [tabs, setTabs] = useState([]);
  const [activePath, setActivePath] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [view, setView] = useState('preview');
  const [expanded, setExpanded] = useState(() => new Set());
  const pending = useRef(new Map());

  const loadTree = useCallback(async () => {
    setTreeState({ loading: true, error: null });
    try {
      const data = await fetchFiles();
      setTree(data.tree ?? []);
      setTreeState({ loading: false, error: null });
    } catch (error) {
      setTree([]);
      setTreeState({ loading: false, error: error.message });
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    setTreeState({ loading: true, error: null });
    try {
      const data = await fetchWorkspace();
      setWorkspace(data);
      if (data.linked) {
        await loadTree();
      } else {
        setTree([]);
        setTabs([]);
        setActivePath(null);
        setTreeState({ loading: false, error: null });
      }
    } catch (error) {
      setWorkspace(EMPTY_WORKSPACE);
      setTreeState({ loading: false, error: error.message });
    }
  }, [loadTree]);

  useEffect(() => {
    refreshWorkspace();
  }, [refreshWorkspace]);

  const openFile = useCallback(async (filePath, { hash } = {}) => {
    setActivePath(filePath);
    setView('preview');

    const existing = tabs.find((tab) => tab.path === filePath);
    if (existing && existing.content !== undefined && !existing.error) {
      if (hash) scrollToHash(hash);
      return;
    }

    setTabs((current) => {
      if (current.some((tab) => tab.path === filePath)) {
        return current.map((tab) =>
          tab.path === filePath ? { ...tab, loading: true, error: null } : tab,
        );
      }
      return [
        ...current,
        { path: filePath, name: filePath.split('/').pop(), loading: true, content: undefined, error: null },
      ];
    });

    if (pending.current.has(filePath)) return;
    pending.current.set(filePath, true);

    try {
      const file = await fetchFile(filePath);
      setTabs((current) =>
        current.map((tab) =>
          tab.path === filePath
            ? {
                ...tab,
                name: file.name,
                content: file.content,
                absolutePath: file.absolutePath,
                size: file.size,
                modifiedAt: file.modifiedAt,
                loading: false,
                error: null,
              }
            : tab,
        ),
      );
      if (hash) scrollToHash(hash);
    } catch (error) {
      setTabs((current) =>
        current.map((tab) =>
          tab.path === filePath ? { ...tab, loading: false, error: error.message } : tab,
        ),
      );
    } finally {
      pending.current.delete(filePath);
    }
  }, [tabs]);

  const closeTab = useCallback(
    (filePath) => {
      setTabs((current) => {
        const next = current.filter((tab) => tab.path !== filePath);
        if (filePath === activePath) {
          const index = current.findIndex((tab) => tab.path === filePath);
          const neighbour = next[index] ?? next[index - 1] ?? null;
          setActivePath(neighbour ? neighbour.path : null);
        }
        return next;
      });
    },
    [activePath],
  );

  // Expand the folders leading to the active file.
  useEffect(() => {
    if (!activePath || !activePath.includes('/')) return;
    setExpanded((current) => {
      const next = new Set(current);
      const segments = activePath.split('/').slice(0, -1);
      segments.forEach((_, index) => next.add(segments.slice(0, index + 1).join('/')));
      return next;
    });
  }, [activePath]);

  // Deep links: /?path=docs/notes.md opens that file on load.
  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (!workspace?.linked || deepLinkHandled.current) return;
    deepLinkHandled.current = true;
    const target = new URLSearchParams(window.location.search).get('path');
    if (target) openFile(target);
  }, [workspace, openFile]);

  // Keep the address bar in sync with what is open so links stay shareable.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (activePath) url.searchParams.set('path', activePath);
    else url.searchParams.delete('path');
    if (url.toString() !== window.location.href) {
      window.history.replaceState({}, '', url);
    }
  }, [activePath]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        setSidebarOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleFolder = useCallback((folderPath) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  }, []);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.path === activePath) ?? null,
    [tabs, activePath],
  );

  const linked = Boolean(workspace?.linked);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-app-bg text-app-text">
      {sidebarOpen && (
        <Sidebar
          workspace={workspace}
          tree={tree}
          treeState={treeState}
          activePath={activePath}
          expanded={expanded}
          onToggleFolder={toggleFolder}
          onOpenFile={openFile}
          onRefresh={refreshWorkspace}
          onCollapse={() => setSidebarOpen(false)}
        />
      )}

      <main className="flex min-w-0 flex-1 flex-col bg-app-bg">
        <div className="flex items-stretch border-b border-app-border bg-app-surface">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              title="Show explorer (Ctrl/Cmd+B)"
              className="flex items-center px-3 text-app-muted transition hover:bg-app-hover hover:text-white"
            >
              <PanelLeftOpen size={16} />
            </button>
          )}
          <TabBar
            tabs={tabs}
            activePath={activePath}
            onSelect={openFile}
            onClose={closeTab}
            workspace={workspace}
          />
        </div>

        {!linked ? (
          <EmptyState workspace={workspace} onRetry={refreshWorkspace} loading={treeState.loading} />
        ) : activeTab ? (
          <MarkdownPane
            key={activeTab.path}
            tab={activeTab}
            workspace={workspace}
            view={view}
            onViewChange={setView}
            onOpenFile={openFile}
            onRefresh={refreshWorkspace}
          />
        ) : (
          <Welcome tree={tree} treeState={treeState} onOpenFile={openFile} />
        )}

        <footer className="flex h-6 shrink-0 items-center justify-between border-t border-app-border bg-app-surface px-3 text-[11px] text-app-muted">
          <span className="flex items-center gap-1.5">
            {treeState.loading ? (
              <Loader2 size={11} className="animate-spin" />
            ) : (
              <AlertTriangle size={11} className={treeState.error ? 'text-amber-400' : 'text-emerald-500'} />
            )}
            {treeState.error ? treeState.error : linked ? 'workspace ready' : 'no workspace'}
          </span>
          <span className="font-mono">{tabs.length ? `${tabs.length} open` : 'md-reader'}</span>
        </footer>
      </main>
    </div>
  );
}

function Welcome({ tree, treeState, onOpenFile }) {
  const firstFile = useMemo(() => findFirstFile(tree), [tree]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
      <div className="max-w-md space-y-2">
        <h1 className="text-lg font-semibold text-white">Nothing open yet</h1>
        <p className="text-sm text-app-muted">
          {treeState.loading
            ? 'Scanning the linked folder…'
            : 'Pick a Markdown file from the explorer on the left.'}
        </p>
      </div>
      {firstFile && !treeState.loading && (
        <button
          type="button"
          onClick={() => onOpenFile(firstFile)}
          className="rounded-md border border-app-border bg-app-elevated px-3 py-1.5 text-sm text-app-text transition hover:border-app-accent/60 hover:bg-app-hover"
        >
          Open {firstFile.split('/').pop()}
        </button>
      )}
    </div>
  );
}

function findFirstFile(nodes) {
  for (const node of nodes) {
    if (node.type === 'file') return node.path;
    const nested = findFirstFile(node.children ?? []);
    if (nested) return nested;
  }
  return null;
}

function scrollToHash(hash) {
  const id = decodeURIComponent(hash.replace(/^#/, ''));
  if (!id) return;
  requestAnimationFrame(() => {
    const target =
      document.getElementById(id) ?? document.querySelector(`[name="${CSS.escape(id)}"]`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
