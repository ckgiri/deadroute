import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ORIGIN = 'http://deadroute.invalid';
const SKIP = /^\/(_not-found|_global-error|404|500)$/;

const trim = (p) => p.replace(/\/+$/, '') || '/';
const decode = (p) => { try { return decodeURIComponent(p); } catch { return p; } };
const json = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});
const isFile = (file) => existsSync(file) && statSync(file).isFile();

function htmlFiles(dir) {
  return readdirSync(dir, { recursive: true })
    .map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.html'));
}

function hrefs(html) {
  const clean = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  return [...clean.matchAll(/<a\s(?:[^>]*?\s)?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)]
    .map((m) => (m[1] ?? m[2] ?? m[3]).replaceAll('&amp;', '&').trim());
}

/** Makes a RegExp from an ignore pattern like "/admin/*". */
function glob(pattern) {
  const source = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*');
  return new RegExp(`^${source}$`);
}

/** Gets Next.js routes that have no HTML file. */
function nextRoutes(root) {
  const routes = json(join(root, 'routes-manifest.json'));
  const prerender = json(join(root, 'prerender-manifest.json')).dynamicRoutes ?? {};
  const patterns = [
    ...(routes.staticRoutes ?? []),
    // fallback: false means unknown pages return 404.
    ...(routes.dynamicRoutes ?? []).filter((r) => prerender[r.page]?.fallback !== false),
    ...(routes.redirects ?? []).filter((r) => !r.internal),
  ].map((r) => new RegExp(r.regex));
  return { basePath: routes.basePath ?? '', patterns };
}

/**
 * Finds broken links, unreachable pages and deep pages.
 * `dir` is the .next folder or a folder of HTML files.
 */
export function check({ dir = '.next', publicDir = 'public', ignore = [], maxDepth = Infinity } = {}) {
  const isNext = existsSync(join(dir, 'routes-manifest.json'));
  const roots = isNext ? [join(dir, 'server/app'), join(dir, 'server/pages')].filter(existsSync) : [dir];
  const { basePath, patterns } = isNext ? nextRoutes(dir) : { basePath: '', patterns: [] };
  const ignored = ignore.map(glob);
  const skip = (route) => ignored.some((re) => re.test(route));

  const pages = new Map();
  for (const root of roots) {
    for (const file of htmlFiles(root)) {
      const base = '/' + file.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
      const route = trim(base);
      if (!SKIP.test(route)) pages.set(route, { base, html: readFileSync(join(root, file), 'utf8') });
    }
  }
  if (!pages.has('/')) throw new Error(`No home page HTML found in "${dir}". Build the site first.`);

  const exists = (path) =>
    patterns.some((re) => re.test(path)) ||
    isFile(join(publicDir, path)) ||
    (!isNext && isFile(join(dir, path))) ||
    path.startsWith('/_next/');

  const broken = [];
  const links = new Map();
  for (const [route, { base, html }] of pages) {
    const targets = new Set();
    for (const href of new Set(hrefs(html))) {
      if (!href || href.startsWith('#')) continue;
      let url;
      try { url = new URL(href, ORIGIN + basePath + base); } catch { continue; }
      if (url.origin !== ORIGIN) continue;
      let path = decode(url.pathname);
      if (basePath) {
        if (path !== basePath && !path.startsWith(basePath + '/')) continue;
        path = path.slice(basePath.length) || '/';
      }
      path = trim(path).replace(/\/index\.html$/, '') || '/';
      const target = pages.has(path) ? path : path.replace(/\.html$/, '');
      if (pages.has(target)) targets.add(target);
      else if (!skip(path) && !exists(path)) broken.push({ from: route, href });
    }
    links.set(route, targets);
  }

  const depth = new Map([['/', 0]]);
  for (const route of depth.keys()) {
    for (const target of links.get(route)) {
      if (!depth.has(target)) depth.set(target, depth.get(route) + 1);
    }
  }

  const routes = [...pages.keys()].filter((r) => !skip(r)).sort();
  return {
    pages: pages.size,
    broken,
    unreachable: routes.filter((r) => !depth.has(r)),
    deep: routes.filter((r) => depth.get(r) > maxDepth).map((route) => ({ route, depth: depth.get(route) })),
  };
}
