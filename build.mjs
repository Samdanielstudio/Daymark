import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import path from 'node:path';
// Works with a local `npm install`, or with globally installed tools via NODE_PATH.
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');
const tw = require('tailwindcss');

const files = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]);
const candidates = [...new Set(files('src').filter(f => f.endsWith('.tsx') || f.endsWith('.ts')).flatMap(f => readFileSync(f, 'utf8').split(/[\s"'`{}<>;]+/)))];
const twDir = path.dirname(require.resolve('tailwindcss/package.json'));
const compiler = await tw.compile(readFileSync('src/styles.css', 'utf8'), {
  loadStylesheet: async () => ({ path: path.join(twDir, 'index.css'), base: twDir, content: readFileSync(path.join(twDir, 'index.css'), 'utf8') }),
});
const css = (await esbuild.transform(compiler.build(candidates), { loader: 'css', minify: true })).code;
const out = await esbuild.build({
  entryPoints: ['src/main.tsx'], bundle: true, minify: true, format: 'iife', write: false, jsx: 'automatic', target: 'es2020',
  define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none', charset: 'utf8',
  nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
});
const js = out.outputFiles[0].text;
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/web', { recursive: true });
const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">`;

// 1. installable web app
writeFileSync('dist/web/app.js', js);
writeFileSync('dist/web/app.css', css);
for (const f of readdirSync('public')) if (f !== 'sw.js') copyFileSync(`public/${f}`, `dist/web/${f}`);
const version = createHash('sha256').update(js + css).digest('hex').slice(0, 10);
writeFileSync('dist/web/sw.js', readFileSync('public/sw.js', 'utf8').replace('__VERSION__', version));
writeFileSync('dist/web/index.html', `<!doctype html><html lang="en" data-pwa="1"><head>${head}<title>Daymark</title><meta name="theme-color" content="#121314">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="apple-touch-icon.png"><link rel="stylesheet" href="app.css"></head>
<body><div id="root"></div><script src="app.js"></script></body></html>`);

// 2. single file that opens by double-click, and 3. the same page without a document wrapper
const safeJs = js.replace(/<\/script/gi, '<\\/script');
const body = `<div id="root"></div><script>${safeJs}</script>`;
writeFileSync('dist/daymark.html', `<!doctype html><html lang="en"><head>${head}<title>Daymark</title><style>${css}</style></head><body>${body}</body></html>`);
writeFileSync('dist/hosted.html', `<title>Daymark</title><meta name="claude:search" content="A personal life manager for household tasks, bills, expenses, vehicle maintenance and subscriptions. Dark dashboard with monthly history, calendar and JSON backup. A habit, chore and money tracker.">\n<style>${css}
.safe-top{padding-top:0;top:env(safe-area-inset-top,0px)}body::before{content:"";position:fixed;inset:0 0 auto;height:env(safe-area-inset-top,0px);background:#121314;z-index:30}</style>\n${body}`);
console.log(`built: js ${(js.length / 1024).toFixed(0)} KB, css ${(css.length / 1024).toFixed(0)} KB`);
