import { build } from 'esbuild'
import { copyFile, mkdir } from 'node:fs/promises'

await mkdir('dist/page', { recursive: true })
await copyFile('manifest.json', 'dist/manifest.json')
await copyFile('index.html', 'dist/page/index.html')
await build({ entryPoints: ['main.mjs'], bundle: true, platform: 'node', format: 'esm', outfile: 'dist/main.mjs', target: 'node22' })
await build({ entryPoints: ['page.js'], bundle: true, platform: 'browser', format: 'iife', outfile: 'dist/page/app.js', minify: true, legalComments: 'inline' })
