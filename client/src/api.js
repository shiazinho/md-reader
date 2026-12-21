async function request(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(payload?.error || `${response.status} ${response.statusText}`);
    error.code = payload?.code;
    error.status = response.status;
    throw error;
  }
  return payload;
}

export const fetchWorkspace = () => request('/api/workspace');
export const fetchFiles = () => request('/api/files');
export const fetchFile = (filePath) => request(`/api/file?path=${encodeURIComponent(filePath)}`);
export const assetUrl = (filePath) => `/api/asset?path=${encodeURIComponent(filePath)}`;

/** Turns a workspace-relative path into the absolute breadcrumb shown in the top bar. */
export function absolutePath(root, relativePath) {
  if (!root || !relativePath) return relativePath ?? '';
  return `${root.replace(/\/+$/, '')}/${relativePath}`;
}

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/** `decodeURIComponent` throws on a stray "%" (e.g. `100%.md`); keep the text as is. */
export function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Resolves a Markdown link against the file that contains it.
 * Returns a workspace-relative path, or null when it leaves the workspace.
 */
export function resolveLocalLink(currentPath, href) {
  if (!href || href.startsWith('#')) return null;
  if (EXTERNAL.test(href)) return null;

  const [rawPath, rawHash = ''] = href.split('#');
  // Drop queries such as `logo.png?raw=true`; a literal "?" in a name is "%3F".
  const decoded = safeDecode(rawPath.replace(/\?.*$/, ''));
  const baseSegments = currentPath.split('/').slice(0, -1);
  const segments = decoded.startsWith('/') ? [] : [...baseSegments];

  for (const segment of decoded.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (segments.length === 0) return null; // escapes the workspace
      segments.pop();
      continue;
    }
    segments.push(segment);
  }

  if (segments.length === 0) return null;
  return { path: segments.join('/'), hash: rawHash };
}

export function isExternalLink(href) {
  return Boolean(href) && EXTERNAL.test(href);
}
