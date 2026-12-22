import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

/** Writes the offline worker with a list of everything that was built. */
function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'offline',
    apply: 'build',
    configResolved(config) { out = config.build.outDir; },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => join(f.parentPath, f.name).slice(out.length + 1).replaceAll('\\', '/'))
        .sort();
      const worker = readFileSync('sw.js', 'utf8');
      const hash = createHash('sha256').update(worker);
      for (const file of files) hash.update(file).update(readFileSync(join(out, file)));
      const list = files.map((f) => (f === 'index.html' ? './' : f));
      writeFileSync(join(out, 'sw.js'), worker.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
    },
  };
}

/** Lets the finished app load and talk to nothing but its own address. */
const lockedDown = (): Plugin => ({
  name: 'locked-down',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta', injectTo: 'head-prepend',
    attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'" },
  }],
});

export default defineConfig({
  // Relative paths, so the app works from any folder of any address.
  base: './',
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [react(), lockedDown(), offline()],
  build: { target: 'safari16.4', cssTarget: 'safari16.4' },
  test: { include: ['tests/*.test.ts'] },
} as Parameters<typeof defineConfig>[0]);
