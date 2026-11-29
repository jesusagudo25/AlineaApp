import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

/** Closed, build-time public asset list. No runtime API responses enter CacheStorage. */
export function pwaBuild(): Plugin {
  return {
    name: 'alinea-public-pwa', apply: 'build', enforce: 'post',
    generateBundle(_options, bundle) {
      const publicFiles = ['fonts/plus-jakarta-sans.ttf', 'brand/alinea-horizontal.png', 'brand/alinea-symbol.png', 'brand/favicon-32.png',
        'pwa/icon-192.png', 'pwa/icon-512.png', 'pwa/maskable-512.png', 'pwa/apple-touch-icon.png'];
      const replacements = new Map<string, string>();
      const digest = createHash('sha256');
      const workerSource = readFileSync(resolve('src/pwa/worker.js'), 'utf8');
      const manifestSource = readFileSync(resolve('public/manifest.webmanifest'), 'utf8');
      digest.update(workerSource).update(manifestSource);
      for (const file of publicFiles) {
        const bytes = readFileSync(resolve('public', file));
        digest.update(bytes);
        const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
        const name = file.replace(/\.(\w+)$/, `.${hash}.$1`);
        replacements.set('/' + file, '/' + name);
        this.emitFile({ type: 'asset', fileName: name, source: bytes });
      }
      for (const item of Object.values(bundle)) digest.update(item.type === 'chunk' ? item.code : item.source);
      const version = digest.digest('hex').slice(0, 16);
      // Version the emitted code after public URL substitution as well as its dependencies.
      const codeFiles = new Map<string, string>();
      for (const key of Object.keys(bundle)) if (/\.(css|js)$/.test(key)) {
        const next = key.replace(/\.(css|js)$/, `.${version}.$1`);
        replacements.set(key.split('/').at(-1)!, next.split('/').at(-1)!);
        codeFiles.set(key, next);
      }
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk') {
          for (const [from, to] of replacements) item.code = item.code.replaceAll(from, to);
        } else if (typeof item.source === 'string') {
          for (const [from, to] of replacements) item.source = item.source.replaceAll(from, to);
        }
      }
      for (const [from, to] of codeFiles) {
        const item = bundle[from]!;
        this.emitFile({ type: 'asset', fileName: to, source: item.type === 'chunk' ? item.code : item.source });
        delete bundle[from];
      }
      const html = bundle['index.html'];
      if (!html || html.type !== 'asset' || typeof html.source !== 'string') throw new Error('Static HTML shell missing');
      let manifest = manifestSource;
      for (const [from, to] of replacements) manifest = manifest.replaceAll(from, to);
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest });
      const shell = `/pwa-shell.${version}.html`;
      this.emitFile({ type: 'asset', fileName: shell.slice(1), source: html.source });
      const assets = [...codeFiles.values()].map(file => '/' + file).concat([...replacements.values()].filter(value => value.startsWith('/')), shell);
      const worker = workerSource
        .replace('__PUBLIC_ASSETS__', JSON.stringify(assets)).replace('__SHELL__', JSON.stringify(shell)).replace('__VERSION__', JSON.stringify(version));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker });
    },
  };
}
