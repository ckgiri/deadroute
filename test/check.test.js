import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from '../index.js';

function site(t, files) {
  const dir = mkdtempSync(join(tmpdir(), 'deadroute-'));
  t.after(() => rmSync(dir, { recursive: true }));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}

test('static site: broken, unreachable and deep pages', (t) => {
  const dir = site(t, {
    'index.html': '<a class="x" href="/a/">A</a><a href="/gone?x=1#y">x</a><a href="https://example.com/z">e</a><a href="/f.pdf">f</a><!-- <a href="/c1"> --><script>"<a href=/c2>"</script>',
    'a/index.html': "<a href='../b.html'>B</a><a href=\"#top\">t</a>",
    'b.html': '<a href="/">home</a>',
    'lost.html': '<a href="/a">A</a>',
    '404.html': '',
    'f.pdf': 'x',
  });
  const r = check({ dir, publicDir: 'none', maxDepth: 1 });
  assert.deepEqual(r, {
    pages: 4,
    broken: [{ from: '/', href: '/gone?x=1#y' }],
    unreachable: ['/lost'],
    deep: [{ route: '/b', depth: 2 }],
  });
  const quiet = check({ dir, publicDir: 'none', ignore: ['/gone', '/lo*'] });
  assert.deepEqual([quiet.broken, quiet.unreachable, quiet.deep], [[], [], []]);
});

test('Next.js build: manifests, basePath and closed dynamic routes', (t) => {
  const dir = site(t, {
    'routes-manifest.json': {
      basePath: '/docs',
      staticRoutes: [{ page: '/live', regex: '^/live(?:/)?$' }],
      dynamicRoutes: [
        { page: '/open/[id]', regex: '^/open/([^/]+?)(?:/)?$' },
        { page: '/[slug]', regex: '^/([^/]+?)(?:/)?$' },
      ],
      redirects: [
        { internal: true, regex: '^(?:/((?:[^/]+?)(?:/(?:[^/]+?))*))/$' },
        { regex: '^/old(?:/)?$' },
      ],
    },
    'prerender-manifest.json': { dynamicRoutes: { '/[slug]': { fallback: false } } },
    'server/app/index.html': '<a href="/docs/live">1</a><a href="/docs/open/7">2</a><a href="/docs/old">3</a><a href="/docs/typo/">4</a><a href="/docs/hello%20world">5</a><a href="/other">6</a>',
    'server/app/hello world.html': '',
    'server/app/_not-found.html': '',
  });
  const r = check({ dir, publicDir: 'none' });
  assert.deepEqual(r, { pages: 2, broken: [{ from: '/', href: '/docs/typo/' }], unreachable: [], deep: [] });
});

test('CLI exit codes', (t) => {
  const cli = fileURLToPath(new URL('../cli.js', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [cli, ...args]).status;
  const good = site(t, { 'index.html': '' });
  const bad = site(t, { 'index.html': '<a href="/x">x</a>' });
  assert.deepEqual([run(good), run(bad), run('missing-dir'), run(good, '--max-depth', 'x')], [0, 1, 2, 2]);
});
