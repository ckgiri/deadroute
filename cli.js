#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { check } from './index.js';

const HELP = `Usage: deadroute [dir] [options]

  dir                 Next.js build folder or static HTML folder (default: .next)
  --public <dir>      Folder of public files (default: public)
  --max-depth <n>     Fail when a page is more than n clicks from home
  --ignore <pattern>  Skip a route, for example "/admin/*" (repeatable)
  --json              Print the result as JSON
  --help              Show this text

Exit codes: 0 no problems, 1 problems found, 2 could not run.`;

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      public: { type: 'string' },
      'max-depth': { type: 'string' },
      ignore: { type: 'string', multiple: true },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(HELP);
  } else {
    const max = values['max-depth'];
    if (max !== undefined && !/^\d+$/.test(max)) throw new Error('--max-depth needs a whole number.');
    const result = check({
      dir: positionals[0],
      publicDir: values.public,
      ignore: values.ignore,
      maxDepth: max === undefined ? undefined : Number(max),
    });
    const { pages, broken, unreachable, deep } = result;
    if (values.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      for (const b of broken) console.log(`broken       ${b.href}  (on ${b.from})`);
      for (const r of unreachable) console.log(`unreachable  ${r}`);
      for (const d of deep) console.log(`deep         ${d.route}  (${d.depth} clicks)`);
      console.log(`${pages} pages: ${broken.length} broken links, ${unreachable.length} unreachable, ${deep.length} too deep`);
    }
    if (broken.length + unreachable.length + deep.length) process.exitCode = 1;
  }
} catch (error) {
  console.error(`deadroute: ${error.message}`);
  process.exitCode = 2;
}
