import { ChevronDown, ChevronRight, FolderClosed, FolderOpen, FileText } from 'lucide-react';

/** Recursive file explorer rows. Indentation is 12px per depth level. */
export default function FileTree({ nodes, depth = 0, expanded, expandAll = false, onToggleFolder, onOpenFile, activePath }) {
  return (
    <ul className="select-none" role={depth === 0 ? 'tree' : 'group'}>
      {nodes.map((node) => (
        <TreeRow
          key={node.path}
          node={node}
          depth={depth}
          expanded={expanded}
          expandAll={expandAll}
          onToggleFolder={onToggleFolder}
          onOpenFile={onOpenFile}
          activePath={activePath}
        />
      ))}
    </ul>
  );
}

function TreeRow({ node, depth, expanded, expandAll, onToggleFolder, onOpenFile, activePath }) {
  const isFolder = node.type === 'directory';
  const isOpen = expandAll || expanded.has(node.path);
  const isActive = !isFolder && node.path === activePath;
  const paddingLeft = 8 + depth * 12;

  return (
    <li role="treeitem" aria-expanded={isFolder ? isOpen : undefined}>
      <button
        type="button"
        onClick={() => (isFolder ? onToggleFolder(node.path) : onOpenFile(node.path))}
        title={node.path}
        style={{ paddingLeft }}
        className={[
          'group flex w-full items-center gap-1.5 rounded-[4px] py-[3px] pr-2 text-left text-[13px] leading-5 transition-colors',
          isActive
            ? 'bg-app-hover text-white'
            : 'text-app-text/80 hover:bg-app-hover/70 hover:text-white',
        ].join(' ')}
      >
        <span className="flex w-3.5 shrink-0 justify-center text-app-muted">
          {isFolder ? (
            isOpen ? (
              <ChevronDown size={13} />
            ) : (
              <ChevronRight size={13} />
            )
          ) : null}
        </span>

        {isFolder ? (
          isOpen ? (
            <FolderOpen size={14} className="shrink-0 text-app-accent/80" />
          ) : (
            <FolderClosed size={14} className="shrink-0 text-app-muted" />
          )
        ) : (
          <FileText size={14} className={isActive ? 'shrink-0 text-app-accent' : 'shrink-0 text-app-muted'} />
        )}

        <span className="truncate">{node.name}</span>
      </button>

      {isFolder && isOpen && node.children?.length > 0 && (
        <FileTree
          nodes={node.children}
          depth={depth + 1}
          expanded={expanded}
          expandAll={expandAll}
          onToggleFolder={onToggleFolder}
          onOpenFile={onOpenFile}
          activePath={activePath}
        />
      )}
    </li>
  );
}
