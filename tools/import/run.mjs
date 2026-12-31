import { build } from 'esbuild'
import { rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

// Distribution builds of Node 22 can omit type stripping. Bundle just our own
// TS and JS so the CLI and browser always share the same sources.
const outfile = '.local/model-library/import-' + process.pid + '.mjs'
try {
  await build({
    entryPoints: ['tools/import/cli.mjs'],
    outfile,
    bundle: true,
    platform: 'node',
    packages: 'external',
    external: ['/tools/thumbnail.ts'],
    format: 'esm',
    target: 'node20',
    sourcemap: 'inline',
  })
  await import(pathToFileURL(outfile).href)
} finally {
  await rm(outfile, { force: true })
}
