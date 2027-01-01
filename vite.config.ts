
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  // Relative base works both on Cloud Run root (/) and GitHub Pages (/GraphMaker02/)
  base: command === 'build' ? (process.env.GITHUB_ACTIONS ? '/GraphMaker02/' : './') : '/',
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: true,
    preTransformRequests: false,
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: {
      ignored: [
        '**/bin/**',
        '**/packages/**',
        '**/cli/**',
        '**/mcp/**',
        '**/scripts/**',
        '**/examples/**',
        '**/public/**',
        '**/.github/**',
        '**/dist/**',
        '**/*.cjs',
        '**/*.patch'
      ]
    }
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true
  },
  optimizeDeps: {
    noDiscovery: true,
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'lucide-react',
      'fflate',
      'uuid',
      'mathjs'
    ],
    esbuildOptions: {
      sourcemap: false
    }
  }
}));
