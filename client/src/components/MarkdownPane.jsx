import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  FileWarning,
  Loader2,
  RotateCw,
} from 'lucide-react';

import MarkdownBody from './MarkdownBody.jsx';
import { absolutePath } from '../api.js';

const PREVIEW_CHAR_LIMIT = 150_000;

export default function MarkdownPane({ tab, workspace, view, onViewChange, onOpenFile, onRefresh }) {
  const [renderFull, setRenderFull] = useState(false);
  const [copied, setCopied] = useState(false);

  const fullPath = useMemo(
    () => tab.absolutePath ?? absolutePath(workspace?.path, tab.path),
    [tab.absolutePath, tab.path, workspace?.path],
  );

  const segments = useMemo(() => {
    const parts = fullPath.replace(/\\/g, '/').split('/').filter(Boolean);
    return parts.map((label, index) => ({ label: index === 0 && fullPath.startsWith('/') ? `/${label}` : label }));
  }, [fullPath]);

  const content = tab.content ?? '';
  const truncated = !renderFull && content.length > PREVIEW_CHAR_LIMIT;
  const shown = useMemo(() => {
    if (!truncated) return content;
    const cut = content.lastIndexOf('\n', PREVIEW_CHAR_LIMIT);
    return content.slice(0, cut > 0 ? cut : PREVIEW_CHAR_LIMIT);
  }, [content, truncated]);

  const copyPath = async () => {
    try {
      await navigator.clipboard.writeText(fullPath);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Breadcrumb / file bar */}
      <div className="flex h-8 shrink-0 items-center gap-3 border-b border-app-border bg-app-bg px-3">
        <nav
          aria-label="File path"
          className="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden font-mono text-[11.5px] text-app-muted"
          title={fullPath}
        >
          {segments.map((segment, index) => (
            <span key={`${segment.label}-${index}`} className="flex min-w-0 items-center gap-0.5">
              {index > 0 && <ChevronRight size={11} className="shrink-0 text-app-border" />}
              <span
                className={
                  index === segments.length - 1
                    ? 'truncate text-app-text'
                    : 'truncate text-app-muted/80 hover:text-app-text'
                }
              >
                {segment.label}
              </span>
            </span>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          <span className="hidden text-[11px] text-app-muted sm:inline">
            {tab.size != null ? formatSize(tab.size) : ''}
          </span>
          <button
            type="button"
            onClick={copyPath}
            title="Copy absolute path"
            className="rounded p-1 text-app-muted transition hover:bg-app-hover hover:text-white"
          >
            {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            title="Reload file and rescan workspace"
            className="rounded p-1 text-app-muted transition hover:bg-app-hover hover:text-white"
          >
            <RotateCw size={13} />
          </button>

          <div className="ml-1 flex items-center rounded-md border border-app-border bg-app-surface p-0.5">
            <ViewButton active={view === 'preview'} onClick={() => onViewChange('preview')} icon={<Eye size={12} />} label="Preview" />
            <ViewButton active={view === 'raw'} onClick={() => onViewChange('raw')} icon={<Code2 size={12} />} label="Raw" />
          </div>
        </div>
      </div>

      {/* Content */}
      {tab.loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-sm text-app-muted">
          <Loader2 size={16} className="animate-spin" /> Loading {tab.name}…
        </div>
      ) : tab.error ? (
        <div className="flex flex-1 items-center justify-center p-8">
          <div className="flex max-w-md items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Could not open {tab.name}</p>
              <p className="mt-1 text-red-200/80">{tab.error}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          {truncated && (
            <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-6 py-2 text-[12px] text-amber-200 backdrop-blur">
              <FileWarning size={13} />
              <span>
                Large file ({(content.length / 1024).toFixed(0)} KB) — showing the first{' '}
                {(PREVIEW_CHAR_LIMIT / 1000).toFixed(0)}k characters to keep the UI responsive.
              </span>
              <button
                type="button"
                onClick={() => setRenderFull(true)}
                className="rounded border border-amber-400/40 px-2 py-0.5 font-medium transition hover:bg-amber-400/10"
              >
                Render full file
              </button>
            </div>
          )}

          {view === 'raw' ? (
            <pre className="whitespace-pre-wrap break-words px-6 py-6 font-mono text-[12.5px] leading-6 text-app-text/85">
              {shown}
            </pre>
          ) : (
            <article className="mx-auto max-w-[860px] px-8 py-8">
              <MarkdownBody content={shown} filePath={tab.path} onOpenFile={onOpenFile} />
            </article>
          )}
        </div>
      )}
    </div>
  );
}

function ViewButton({ active, onClick, icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'flex items-center gap-1 rounded px-2 py-[3px] text-[11px] transition',
        active ? 'bg-app-hover text-white' : 'text-app-muted hover:text-app-text',
      ].join(' ')}
    >
      {icon}
      {label}
    </button>
  );
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
