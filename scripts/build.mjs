import { build } from 'vite';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  rmSync,
  mkdirSync,
  cpSync,
  existsSync,
  renameSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const dist = resolve(root, 'dist');
const watch = process.argv.includes('--watch');

function alias() {
  return {
    '@': resolve(root, 'src'),
  };
}

async function buildPopup() {
  await build({
    configFile: false,
    root,
    resolve: { alias: alias() },
    build: {
      outDir: dist,
      emptyOutDir: false,
      sourcemap: false,
      minify: !watch,
      rollupOptions: {
        input: resolve(root, 'src/popup/index.html'),
        output: {
          entryFileNames: 'popup.js',
          chunkFileNames: 'chunks/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
        },
      },
    },
  });

  const nested = resolve(dist, 'src/popup/index.html');
  const flat = resolve(dist, 'popup.html');
  if (existsSync(nested)) {
    mkdirSync(dist, { recursive: true });
    renameSync(nested, flat);
    // clean empty dirs best-effort
    try {
      rmSync(resolve(dist, 'src'), { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }

  if (existsSync(flat)) {
    let html = readFileSync(flat, 'utf8');
    html = html.replace(/(src|href)="\/(popup\.js|assets\/[^"]+)"/g, '$1="./$2"');
    html = html.replace(/(src|href)="\.\.\/\.\.\/(popup\.js|assets\/[^"]+)"/g, '$1="./$2"');
    writeFileSync(flat, html);
  }
}

async function buildLib(entry, fileName, name) {
  await build({
    configFile: false,
    root,
    resolve: { alias: alias() },
    build: {
      outDir: dist,
      emptyOutDir: false,
      sourcemap: false,
      minify: !watch,
      lib: {
        entry: resolve(root, entry),
        name,
        formats: ['iife'],
        fileName: () => fileName,
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
          extend: true,
        },
      },
    },
  });
}

function copyPublic() {
  const pub = resolve(root, 'public');
  if (!existsSync(pub)) return;
  cpSync(pub, dist, { recursive: true });
}

async function runOnce() {
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  await buildPopup();
  await buildLib('src/content/index.ts', 'content.js', 'ChatPilotContent');
  await buildLib('src/background/index.ts', 'background.js', 'ChatPilotBackground');
  copyPublic();
  console.log('✓ Built to dist/');
}

if (watch) {
  console.log('Watch mode: rebuilding on change…');
  // Lightweight: rebuild all on any src change via vite server watch is overkill;
  // use sequential rebuilds with Vite's own watch on each target.
  const chokidarHint = 'Use npm run build after edits, or keep this process and save files.';
  console.log(chokidarHint);

  const { watch: fsWatch } = await import('node:fs');
  let timer = null;
  const trigger = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      runOnce().catch((err) => console.error(err));
    }, 200);
  };

  await runOnce();
  fsWatch(resolve(root, 'src'), { recursive: true }, trigger);
  fsWatch(resolve(root, 'public'), { recursive: true }, trigger);
} else {
  await runOnce();
}
