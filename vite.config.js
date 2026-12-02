import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => {
  const isGasSingleFile = mode === 'gas';
  return {
    plugins: [
      react(),
      ...(isGasSingleFile ? [viteSingleFile()] : [])
    ],
    base: './',
    build: {
      outDir: isGasSingleFile ? 'dist-gas' : 'dist',
      emptyOutDir: true
    }
  };
});
