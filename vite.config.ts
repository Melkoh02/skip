import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Writes sw.js with the list of built files, so the app opens without a connection. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = [...Object.keys(bundle).filter((file) => file !== 'index.html'), ...readdirSync('public')].sort()
      const worker = readFileSync('src/service-worker.js', 'utf8')
      const hash = createHash('sha256').update(worker).update(files.join())
      for (const file of readdirSync('public')) hash.update(readFileSync(`public/${file}`))
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: worker
          .replace('__FILES__', () => JSON.stringify(files))
          .replace('__VERSION__', () => JSON.stringify(hash.digest('hex').slice(0, 12))),
      })
    },
  }
}

/** cubing.js finds its worker in ways that don't survive bundling. Here Vite bundles it, like any other worker. */
function scrambleWorker(): Plugin {
  const was = 'return import.meta.resolve("./search-worker-entry.js");'
  return {
    name: 'scramble-worker',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('/cubing/chunks/') || !code.includes('function searchWorkerURLImportMetaResolve()')) return
      if (!code.includes(was)) throw new Error('cubing.js starts its worker in another way now: see vite.config.ts')
      return { code: `import searchWorkerURL from "./search-worker-entry.js?worker&url";\n${code.replace(was, 'return new URL(searchWorkerURL, import.meta.url).href;')}`, map: null }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), scrambleWorker(), offline()],
  worker: { format: 'es' },
  // Firebase and the scramble solver are this big, and only load when they are needed.
  build: { chunkSizeWarningLimit: 700 },
  base: './',
  // Left as it is, so the plugin above sees its files.
  optimizeDeps: { exclude: ['cubing'] },
})
