import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

const pkg = (name: string, entry = 'src/index.ts') => resolve(__dirname, `../packages/${name}/${entry}`);

// Builds one bundle per framework (plus the widget stylesheet) into the demo Laravel app
export default defineConfig({
  plugins: [svelte()],
  esbuild: { jsx: 'automatic', tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } } },
  resolve: {
    alias: {
      '@lpb/core/styles.css': pkg('core', 'styles.css'),
      '@lpb/core': pkg('core'),
      '@lpb/react': pkg('react'),
      '@lpb/vue': pkg('vue'),
      '@lpb/svelte': pkg('svelte', 'src/lib/index.ts'),
      '@lpb/angular': pkg('angular'),
    },
  },
  build: {
    outDir: resolve(__dirname, 'laravel/public/demo/build'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        react: resolve(__dirname, 'apps/react.tsx'),
        vue: resolve(__dirname, 'apps/vue.ts'),
        svelte: resolve(__dirname, 'apps/svelte.ts'),
        angular: resolve(__dirname, 'apps/angular.ts'),
        styles: resolve(__dirname, 'apps/styles.css'),
      },
      output: { entryFileNames: '[name].js', chunkFileNames: 'chunks/[name]-[hash].js', assetFileNames: '[name][extname]' },
    },
  },
});
