import { FileText, X } from 'lucide-react';

export default function TabBar({ tabs, activePath, onSelect, onClose, workspace }) {
  if (tabs.length === 0) {
    return (
      <div className="flex h-9 flex-1 items-center px-3 text-[12px] text-app-muted">
        {workspace?.linked ? workspace.name : 'md-reader'}
      </div>
    );
  }

  return (
    <div className="flex h-9 min-w-0 flex-1 items-stretch overflow-x-auto">
      {tabs.map((tab) => {
        const isActive = tab.path === activePath;
        return (
          <div
            key={tab.path}
            className={[
              'group flex h-full max-w-[240px] shrink-0 items-center gap-2 border-r border-app-border pl-3 pr-1.5 text-[13px] transition-colors',
              isActive
                ? 'border-t-2 border-t-app-accent bg-app-bg pt-0 text-white'
                : 'bg-app-surface text-app-muted hover:bg-app-elevated hover:text-app-text',
            ].join(' ')}
          >
            <button
              type="button"
              onClick={() => onSelect(tab.path)}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                  onClose(tab.path);
                }
              }}
              title={tab.path}
              className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left"
            >
              <FileText size={13} className={isActive ? 'shrink-0 text-app-accent' : 'shrink-0'} />
              <span className="truncate">{tab.name}</span>
              {tab.loading && <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-app-accent" />}
            </button>
            <button
              type="button"
              aria-label={`Close ${tab.name}`}
              onClick={() => onClose(tab.path)}
              className="rounded p-0.5 text-app-muted opacity-0 transition hover:bg-app-hover hover:text-white focus:opacity-100 group-hover:opacity-100"
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
