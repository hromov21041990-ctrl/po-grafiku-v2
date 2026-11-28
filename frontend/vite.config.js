import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('./', import.meta.url));
const proxy = { '/api': process.env.PG_API_URL || 'http://127.0.0.1:8080' };

export default defineConfig({
  root,
  server: { proxy },
  preview: { proxy },
  build: {
    rolldownOptions: {
      input: ['index.html', 'login.html', 'admin.html', 'install.html'].map(page => resolve(root, page)),
    },
  },
});
