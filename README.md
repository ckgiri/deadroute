# deadroute

[![npm version](https://img.shields.io/npm/v/deadroute)](https://www.npmjs.com/package/deadroute)
[![license](https://img.shields.io/npm/l/deadroute)](LICENSE)

Check the internal links of a Next.js or static site after you build it. No dependencies, no config file, no running server.

```bash
npx next build
npx deadroute --max-depth 3
```

```
broken       /pricng  (on /about)
unreachable  /old-offer
deep         /blog/archive/notes  (4 clicks)
7 pages: 1 broken links, 1 unreachable, 1 too deep
```

| Result | What it means | Usual fix |
|---|---|---|
| `broken` | A link points to a page that doesn't exist | Correct the link or add a redirect |
| `unreachable` | No chain of links leads from the home page to this page | Link to it, or delete it |
| `deep` | The page is more clicks from home than `--max-depth` allows | Link to it from a page closer to home |

## Install

`npx` works without installing. To pin a version in your project:

```bash
npm install --save-dev deadroute
```

Node.js 20 or newer is required.

## Usage

```bash
deadroute                      # reads .next
deadroute out                  # reads a static export
deadroute dist --json          # any folder of HTML files, JSON output
deadroute --ignore "/admin/*"  # skips matching routes
```

| Option | Default | Meaning |
|---|---|---|
| `--public <dir>` | `public` | Folder of public files, so links to PDFs and images count as valid |
| `--max-depth <n>` | off | Report pages more than `n` clicks from home |
| `--ignore <pattern>` | none | Skip a route. `*` matches anything. Repeatable |
| `--json` | off | Print the result as JSON |

## Run it in CI

The exit code is `0` when the site is clean, `1` when problems are found and `2` when the check could not run. A GitHub Actions job needs only this:

```yaml
- run: npm ci
- run: npx next build
- run: npx deadroute --max-depth 3
```

## Use it from code

```js
import { check } from 'deadroute';

const result = check({ dir: '.next', maxDepth: 3, ignore: ['/admin/*'] });
```

```js
{
  pages: 7,
  broken: [{ from: '/about', href: '/pricng' }],
  unreachable: ['/old-offer'],
  deep: [{ route: '/blog/archive/notes', depth: 4 }]
}
```

## Next.js support

deadroute reads the route list that Next.js saves in `.next`, so these are handled for you:

- `basePath`
- redirects from `next.config`
- route handlers and pages rendered on request
- dynamic routes such as `/blog/[slug]`

A dynamic route that accepts any value will accept a misspelled link too. If the list of pages is fixed, set `dynamicParams = false` on the route and deadroute will catch the mistake.

## What it can't see

- Links on pages rendered on request, because the build has no HTML for them. A page linked only from there shows up as unreachable.
- Links added by JavaScript in the browser, such as a menu that renders after a click.
- External links and `#anchors`. These are not checked.

Use `--ignore` for pages reported because of the first two.

## Contributing

Bug reports are welcome in [issues](https://github.com/ckgiri/deadroute/issues). A small HTML sample that shows the problem helps most. Run the tests with `npm test`.

## License

[MIT](LICENSE)
