// Construit l'application : JS compilé + CSS + index.html + service worker.
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);
fs.rmSync('assets', { recursive: true, force: true });
fs.mkdirSync('assets', { recursive: true });

const res = await build({
    entryPoints: ['src/App.jsx'], bundle: true, minify: true, format: 'esm',
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, write: false, legalComments: 'none',
});
const js = res.outputFiles[0].contents;
const jsName = `app.${hash(js)}.js`;
fs.writeFileSync(`assets/${jsName}`, js);

execSync('npx tailwindcss -i src/styles.css -o assets/tmp.css --minify', { stdio: 'inherit' });
const css = fs.readFileSync('assets/tmp.css'); fs.rmSync('assets/tmp.css');
const cssName = `app.${hash(css)}.css`;
fs.writeFileSync(`assets/${cssName}`, css);

const html = fs.readFileSync('src/index.template.html', 'utf8').replace('__CSS__', cssName).replace('__JS__', jsName);
fs.writeFileSync('index.html', html);

const assets = ['./', './index.html', `./assets/${jsName}`, `./assets/${cssName}`, './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/logo.png'];
const version = hash(Buffer.concat([js, css, Buffer.from(html)]));
fs.writeFileSync('sw.js', fs.readFileSync('tools/sw.template.js', 'utf8').replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(assets)));
console.log(`OK  ${jsName} ${(js.length / 1024).toFixed(0)} Ko | ${cssName} ${(css.length / 1024).toFixed(0)} Ko | version ${version}`);
