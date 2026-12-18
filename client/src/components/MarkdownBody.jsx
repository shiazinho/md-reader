import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import CodeBlock from './CodeBlock.jsx';
import { assetUrl, isExternalLink, resolveLocalLink } from '../api.js';

const HEADING_BASE = 'scroll-mt-24 font-semibold text-white';

function textOf(node) {
  if (node == null || node === false) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (node?.props?.children) return textOf(node.props.children);
  return '';
}

function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[`*_~[\]()#!]/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

const heading = (Tag, className) =>
  function Heading({ children }) {
    return (
      <Tag id={slugify(textOf(children))} className={className}>
        {children}
      </Tag>
    );
  };

export default function MarkdownBody({ content, filePath, onOpenFile }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        h1: heading('h1', `${HEADING_BASE} mt-0 mb-4 border-b border-app-border pb-3 text-[26px] leading-9`),
        h2: heading('h2', `${HEADING_BASE} mt-9 mb-3 border-b border-app-border pb-2 text-[21px] leading-8`),
        h3: heading('h3', `${HEADING_BASE} mt-7 mb-2 text-[17px] leading-7`),
        h4: heading('h4', `${HEADING_BASE} mt-6 mb-2 text-[15px] leading-6`),
        h5: heading('h5', `${HEADING_BASE} mt-5 mb-1.5 text-[14px] uppercase tracking-wide text-app-muted`),
        h6: heading('h6', `${HEADING_BASE} mt-5 mb-1.5 text-[13px] uppercase tracking-wide text-app-muted`),

        p: ({ children }) => (
          <p className="my-3.5 text-[14.5px] leading-7 text-app-text/90">{children}</p>
        ),

        a: ({ href, children, title }) => (
          <MarkdownLink href={href} title={title} filePath={filePath} onOpenFile={onOpenFile}>
            {children}
          </MarkdownLink>
        ),

        ul: ({ children, className }) => (
          <ul
            className={
              className?.includes('contains-task-list')
                ? 'my-3.5 list-none space-y-1.5 pl-0 text-[14.5px] leading-7 text-app-text/90'
                : 'my-3.5 list-disc space-y-1.5 pl-6 text-[14.5px] leading-7 text-app-text/90 marker:text-app-muted'
            }
          >
            {children}
          </ul>
        ),
        ol: ({ children }) => (
          <ol className="my-3.5 list-decimal space-y-1.5 pl-6 text-[14.5px] leading-7 text-app-text/90 marker:text-app-muted">
            {children}
          </ol>
        ),
        li: ({ children, className }) => (
          <li className={className?.includes('task-list-item') ? 'list-none' : undefined}>{children}</li>
        ),
        input: ({ type, checked }) =>
          type === 'checkbox' ? (
            <input
              type="checkbox"
              checked={Boolean(checked)}
              readOnly
              className="mr-2 h-3.5 w-3.5 translate-y-[2px] rounded border-app-border bg-app-elevated accent-app-accent"
            />
          ) : null,

        blockquote: ({ children }) => (
          <blockquote className="my-4 rounded-r-md border-l-[3px] border-app-accent/60 bg-app-elevated/40 py-1 pl-4 pr-3 text-app-muted [&_a]:text-app-accent [&_p]:my-2 [&_p]:text-app-muted">
            {children}
          </blockquote>
        ),

        table: ({ children }) => (
          <div className="my-5 overflow-x-auto rounded-lg border border-app-border">
            <table className="w-full border-collapse text-[13.5px] leading-6">{children}</table>
          </div>
        ),
        thead: ({ children }) => <thead className="bg-app-elevated">{children}</thead>,
        th: ({ children, style }) => (
          <th
            style={style}
            className="border-b border-app-border px-3.5 py-2 text-left font-semibold text-white"
          >
            {children}
          </th>
        ),
        td: ({ children, style }) => (
          <td
            style={style}
            className="border-b border-app-border/60 px-3.5 py-2 align-top text-app-text/90 last:border-r-0"
          >
            {children}
          </td>
        ),

        hr: () => <hr className="my-8 border-0 border-t border-app-border" />,
        strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
        em: ({ children }) => <em className="italic text-app-text/95">{children}</em>,
        del: ({ children }) => <del className="text-app-muted line-through">{children}</del>,

        img: ({ src, alt, title }) => {
          const resolved = resolveLocalLink(filePath, src ?? '');
          const url = !src ? '' : isExternalLink(src) || !resolved ? src : assetUrl(resolved.path);
          return (
            <img
              src={url}
              alt={alt ?? ''}
              title={title}
              loading="lazy"
              className="my-4 max-w-full rounded-lg border border-app-border bg-app-elevated"
            />
          );
        },

        // react-markdown wraps fenced blocks in <pre><code class="language-x">.
        pre: ({ children }) => {
          const child = Array.isArray(children) ? children[0] : children;
          const props = child?.props ?? {};
          const code = String(props.children ?? '').replace(/\n$/, '');
          const language = /language-([\w+#-]+)/.exec(props.className ?? '')?.[1] ?? 'text';
          return <CodeBlock code={code} language={language} />;
        },

        code: ({ children, className }) => {
          if (className?.includes('language-')) {
            // Unreachable in practice: `pre` consumes fenced blocks.
            return <code className={className}>{children}</code>;
          }
          return (
            <code className="rounded border border-app-border/70 bg-app-elevated px-1.5 py-[1px] font-mono text-[12.5px] text-app-text/90">
              {children}
            </code>
          );
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

function MarkdownLink({ href, title, children, filePath, onOpenFile }) {
  const linkClass =
    'cursor-pointer text-app-accent underline-offset-2 hover:text-blue-400 hover:underline break-words';

  if (!href) return <span className={linkClass}>{children}</span>;

  if (isExternalLink(href)) {
    return (
      <a href={href} title={title} target="_blank" rel="noreferrer noopener" className={linkClass}>
        {children}
      </a>
    );
  }

  if (href.startsWith('#')) {
    return (
      <a href={href} title={title} className={linkClass}>
        {children}
      </a>
    );
  }

  const resolved = resolveLocalLink(filePath, href);
  if (!resolved) {
    return (
      <a href={href} title={title} className={linkClass}>
        {children}
      </a>
    );
  }

  // Local Markdown link → open it in the reader instead of navigating away.
  if (/\.(md|markdown|mdx)$/i.test(resolved.path)) {
    return (
      <a
        href={`#${resolved.path}`}
        title={title ?? resolved.path}
        className={linkClass}
        onClick={(event) => {
          event.preventDefault();
          onOpenFile(resolved.path, { hash: resolved.hash });
        }}
      >
        {children}
      </a>
    );
  }

  // Other local assets (pdf, images…) open in a new tab through the API.
  return (
    <a
      href={assetUrl(resolved.path)}
      title={title ?? resolved.path}
      target="_blank"
      rel="noreferrer"
      className={linkClass}
    >
      {children}
    </a>
  );
}
