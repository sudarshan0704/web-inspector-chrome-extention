// Builds the non-UI scripts as self-contained IIFE files:
//   --mode content -> dist/content/scanner.js   (images + links)
//   --mode design  -> dist/content/design.js    (Design Inspector, injected only when that tab opens)
//   --mode worker  -> dist/background/service-worker.js
// A content script injected via chrome.scripting cannot use ES `import`,
// so everything it needs is bundled into one file.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const targets = {
  content: { input: 'src/content/scanner.js', file: 'content/scanner.js' },
  design: { input: 'src/content/design.js', file: 'content/design.js' },
  worker: { input: 'src/background/service-worker.js', file: 'background/service-worker.js' },
};

export default defineConfig(({ mode }) => {
  const target = targets[mode];
  if (!target) throw new Error(`Use --mode content, design or worker (got "${mode}")`);
  return {
    publicDir: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      rollupOptions: {
        input: fileURLToPath(new URL(target.input, import.meta.url)),
        output: { format: 'iife', entryFileNames: target.file, inlineDynamicImports: true },
      },
    },
  };
});
