/** Lower-cases and strips accents, so "acao" finds "Ação". */
const normalise = (value) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

/**
 * Keeps the files whose path contains every word of the query, plus the folders
 * leading to them. An empty query returns the tree untouched.
 */
export function filterTree(nodes, query) {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return nodes;

  const visit = (list) =>
    list.flatMap((node) => {
      if (node.type === 'directory') {
        const children = visit(node.children ?? []);
        return children.length > 0 ? [{ ...node, children }] : [];
      }
      const path = normalise(node.path);
      return words.every((word) => path.includes(word)) ? [node] : [];
    });

  return visit(nodes);
}

export function findFirstFile(nodes) {
  for (const node of nodes) {
    if (node.type === 'file') return node.path;
    const nested = findFirstFile(node.children ?? []);
    if (nested) return nested;
  }
  return null;
}

export function countFiles(nodes) {
  let total = 0;
  for (const node of nodes) {
    if (node.type === 'file') total += 1;
    else total += countFiles(node.children ?? []);
  }
  return total;
}
