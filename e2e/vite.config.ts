import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

const pkg = (name: string, entry = 'src/index.ts') => resolve(__dirname, `../packages/${name}/${entry}`);

// Builds one bundle per framework (plus the widget stylesheet) into the demo Laravel app
export default defineConfig({
  // Where the demo app serves the bundles: dynamic chunks (scene runtimes) are preloaded from here
  base: '/demo/build/',
  plugins: [svelte()],
  esbuild: { jsx: 'automatic', tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } } },
  resolve: {
    alias: {
      '@andmarruda/lpb-core/styles.css': pkg('core', 'styles.css'),
      '@andmarruda/lpb-core/scene-lottie': pkg('core', 'src/scene-lottie.ts'),
      '@andmarruda/lpb-core/scene-model': pkg('core', 'src/scene-model.ts'),
      '@andmarruda/lpb-core': pkg('core'),
      '@andmarruda/lpb-react': pkg('react'),
      '@andmarruda/lpb-vue': pkg('vue'),
      '@andmarruda/lpb-svelte': pkg('svelte', 'src/lib/index.ts'),
      '@andmarruda/lpb-angular': pkg('angular'),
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
