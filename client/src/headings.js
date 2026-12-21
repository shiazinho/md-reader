/** Text inside a hast node, ignoring images and markup. */
function textOf(node) {
  if (node.type === 'text') return node.value;
  return (node.children ?? []).map(textOf).join('');
}

/**
 * Anchor for a heading, following GitHub: letters and numbers of any language
 * are kept (`## Instalação` → `instalação`) and each space becomes a hyphen.
 */
export function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\s-]/gu, '')
    .replace(/\s/g, '-');
}

/**
 * Rehype plugin that gives every heading an id. Repeated headings get `-1`,
 * `-2`… like on GitHub, so each one can be linked.
 */
export function rehypeHeadingIds() {
  return (tree) => {
    const used = new Set();
    const visit = (node) => {
      if (/^h[1-6]$/.test(node.tagName ?? '')) {
        node.properties ??= {};
        if (!node.properties.id) {
          const base = slugify(textOf(node));
          let id = base;
          for (let count = 1; used.has(id); count += 1) id = `${base}-${count}`;
          if (id) node.properties.id = id;
        }
        if (node.properties.id) used.add(node.properties.id);
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}
