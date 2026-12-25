import { build } from 'vite'
import { fileURLToPath } from 'node:url'
const here = fileURLToPath(new URL('.', import.meta.url))
await build({ configFile: false, logLevel: 'warn', publicDir: false, build: { outDir: here, emptyOutDir: false, target: 'es2023', lib: { entry: here + 'kit.ts', name: 'Maroon', formats: ['iife'], fileName: () => 'match.js' } } })
