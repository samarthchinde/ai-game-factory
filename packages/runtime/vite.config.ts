import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  build: {
    lib: {
      entry: path.resolve(__dirname, 'src/runtime-entry.ts'),
      name: 'GameFactoryRuntimeBundle',
      formats: ['iife'],
      fileName: () => 'runtime.js',
    },
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: false,
    sourcemap: false,
    minify: 'esbuild',
  },
});

