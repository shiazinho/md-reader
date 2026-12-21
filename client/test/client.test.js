import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveLocalLink } from '../src/api.js';
import { rehypeHeadingIds, slugify } from '../src/headings.js';
import { countFiles, filterTree, findFirstFile } from '../src/tree.js';

describe('resolveLocalLink', () => {
  it('resolves relative links and keeps the anchor', () => {
    assert.deepEqual(resolveLocalLink('docs/a.md', '../b.md#top'), { path: 'b.md', hash: 'top' });
    assert.equal(resolveLocalLink('a.md', '../b.md'), null);
  });

  it('does not throw on a stray percent sign', () => {
    assert.equal(resolveLocalLink('a.md', '100%.md').path, '100%.md');
  });

  it('ignores query strings but not an encoded question mark', () => {
    assert.equal(resolveLocalLink('a.md', 'logo.png?raw=true').path, 'logo.png');
    assert.equal(resolveLocalLink('a.md', 'why%3F.md').path, 'why?.md');
  });
});

describe('heading anchors', () => {
  it('matches GitHub slugs, including accents', () => {
    assert.equal(slugify('Instalação e Uso'), 'instalação-e-uso');
    assert.equal(slugify('What’s new? (v1.2)'), 'whats-new-v12');
    assert.equal(slugify('Q & A'), 'q--a');
  });

  it('gives repeated headings distinct ids', () => {
    const heading = (value) => ({ type: 'element', tagName: 'h2', children: [{ type: 'text', value }] });
    const tree = { type: 'root', children: [heading('Setup'), heading('Setup 1'), heading('Setup'), heading('?')] };
    rehypeHeadingIds()(tree);
    assert.deepEqual(
      tree.children.map((node) => node.properties.id),
      ['setup', 'setup-1', 'setup-2', undefined],
    );
  });
});

describe('filterTree', () => {
  const file = (path) => ({ type: 'file', name: path.split('/').pop(), path });
  const tree = [
    { type: 'directory', name: 'docs', path: 'docs', children: [file('docs/Ação.md'), file('docs/setup.md')] },
    file('README.md'),
  ];

  it('returns the same tree for an empty query', () => {
    assert.equal(filterTree(tree, '  '), tree);
  });

  it('ignores case and accents and matches folder names', () => {
    assert.equal(findFirstFile(filterTree(tree, 'ACAO')), 'docs/Ação.md');
    assert.equal(countFiles(filterTree(tree, 'docs')), 2);
    assert.equal(countFiles(filterTree(tree, 'setup docs')), 1);
  });

  it('drops folders without matches', () => {
    assert.deepEqual(filterTree(tree, 'readme').map((node) => node.path), ['README.md']);
    assert.deepEqual(filterTree(tree, 'nothing'), []);
  });
});
