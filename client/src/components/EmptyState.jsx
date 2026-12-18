import { useState } from 'react';
import { Check, Copy, FolderPlus, RefreshCw } from 'lucide-react';

export default function EmptyState({ workspace, onRetry, loading }) {
  const [copied, setCopied] = useState(false);
  const command = 'md-reader link <path>';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable over plain http on some hosts */
    }
  };

  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <div className="w-full max-w-lg rounded-xl border border-app-border bg-app-surface p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-lg border border-app-border bg-app-elevated">
          <FolderPlus size={22} className="text-app-accent" />
        </div>

        <h2 className="text-base font-semibold text-white">No workspace linked</h2>
        <p className="mt-2 text-sm leading-6 text-app-muted">
          Run this in your terminal, then refresh:
        </p>

        <div className="mt-4 flex items-center gap-2 rounded-lg border border-app-border bg-app-bg px-3 py-2 text-left">
          <code className="flex-1 truncate font-mono text-[13px] text-app-text">
            <span className="text-app-accent">$</span> {command}
          </code>
          <button
            type="button"
            onClick={copy}
            title="Copy command"
            className="rounded p-1 text-app-muted transition hover:bg-app-hover hover:text-white"
          >
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          </button>
        </div>

        <p className="mt-3 text-[12px] text-app-muted">
          Example: <code className="font-mono text-app-text/80">md-reader link ~/audits/sherlock/olend</code>
        </p>

        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex items-center gap-2 rounded-md border border-app-border bg-app-elevated px-3.5 py-2 text-sm text-app-text transition hover:border-app-accent/60 hover:bg-app-hover"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Re-check workspace
        </button>
      </div>
    </div>
  );
}
