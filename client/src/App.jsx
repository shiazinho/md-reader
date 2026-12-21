import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, PanelLeftClose, PanelLeftOpen, Loader2 } from 'lucide-react';

import { fetchFile, fetchFiles, fetchWorkspace, safeDecode } from './api.js';
import { findFirstFile } from './tree.js';
import Sidebar from './components/Sidebar.jsx';
import TabBar from './components/TabBar.jsx';
import MarkdownPane from './components/MarkdownPane.jsx';
import EmptyState from './components/EmptyState.jsx';

const EMPTY_WORKSPACE = { linked: false, path: null, name: null };

const toTab = (file) => ({
  name: file.name,
  content: file.content,
  absolutePath: file.absolutePath,
  size: file.size,
  modifiedAt: file.modifiedAt,
  loading: false,
  error: null,
});

export default function App() {
  const [workspace, setWorkspace] = useState(null);
  const [tree, setTree] = useState([]);
  const [treeState, setTreeState] = useState({ loading: true, error: null });
  const [tabs, setTabs] = useState([]);
  const [activePath, setActivePath] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [view, setView] = useState('preview');
  const [expanded, setExpanded] = useState(() => new Set());
  const [scrollTarget, setScrollTarget] = useState(null);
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
    setScrollTarget(hash ? { path: filePath, hash } : null);

    const existing = tabs.find((tab) => tab.path === filePath);
    if (existing && existing.content !== undefined && !existing.error) return;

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
            ? { ...tab, ...toTab(file) }
            : tab,
        ),
      );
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

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  /** Re-reads open files from disk in place, so scroll position and tabs are kept. */
  const reloadTabs = useCallback(async (paths) => {
    await Promise.all(
      paths.map(async (filePath) => {
        let update;
        try {
          update = toTab(await fetchFile(filePath));
        } catch (error) {
          // Keep what is on screen if only the server is away; report real API errors.
          if (!error.status) return;
          update = { loading: false, error: error.message };
        }
        setTabs((current) =>
          current.map((tab) => (tab.path === filePath && !tab.loading ? { ...tab, ...update } : tab)),
        );
      }),
    );
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshWorkspace(), reloadTabs(tabsRef.current.map((tab) => tab.path))]);
  }, [refreshWorkspace, reloadTabs]);

  // Coming back from the editor: show what was just saved.
  useEffect(() => {
    if (!activePath) return undefined;
    const onFocus = () => reloadTabs([activePath]);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [activePath, reloadTabs]);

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

  // Deep links: /?path=docs/notes.md#setup opens that file on load. Read during the
  // first render, because the address-bar effect below clears `path` on mount.
  const [deepLink] = useState(() => ({
    path: new URLSearchParams(window.location.search).get('path'),
    hash: window.location.hash,
  }));
  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (!workspace?.linked || deepLinkHandled.current) return;
    deepLinkHandled.current = true;
    if (deepLink.path) openFile(deepLink.path, { hash: deepLink.hash });
  }, [workspace, openFile, deepLink]);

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

  // Runs once the target file is on screen; scrolling right after the fetch would
  // happen before React rendered the headings.
  useEffect(() => {
    if (!scrollTarget || activeTab?.path !== scrollTarget.path || activeTab.content === undefined) return;
    scrollToHash(scrollTarget.hash);
    setScrollTarget(null);
  }, [scrollTarget, activeTab]);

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
          onRefresh={refreshAll}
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
            onRefresh={refreshAll}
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

function scrollToHash(hash) {
  const id = safeDecode(hash.replace(/^#/, ''));
  if (!id) return;
  const target =
    document.getElementById(id) ?? document.querySelector(`[name="${CSS.escape(id)}"]`);
  // No smooth scrolling: it is dropped when the page loads in a background tab.
  target?.scrollIntoView({ block: 'start' });
}
