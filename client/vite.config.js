import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import operationForms from '../ppit-sale/server/operationForms.js';
import accountingForms from '../ppit-sale/server/accountingForms.js';
import printLayout from '../ppit-sale/server/printLayout.js';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function resolveClientNodeModules() {
  const clientModules = path.resolve(__dirname, 'node_modules');
  const clientEntry = path.resolve(__dirname, 'src/main.jsx');
  return {
    name: 'resolve-client-node-modules',
    resolveId(source, importer) {
      if (!importer || source.startsWith('.') || source.startsWith('/') || source.startsWith('\0') || path.isAbsolute(source)) {
        return null;
      }
      const pkgName = source.startsWith('@') ? source.split('/').slice(0, 2).join('/') : source.split('/')[0];
      if (fs.existsSync(path.join(clientModules, pkgName))) {
        return this.resolve(source, clientEntry, { skipSelf: true });
      }
      return null;
    }
  };
}

export default defineConfig({
  define: {
    __OPERATION_FORMS__: JSON.stringify(operationForms),
    __ACCOUNTING_FORMS__: JSON.stringify(accountingForms),
    __SALE_PRINT_LAYOUT__: JSON.stringify(printLayout.schema)
  },
  plugins: [resolveClientNodeModules(), react(), tailwindcss()],
  server: {
    port: 5173,
    fs: {
      allow: ['..']
    },
    proxy: {
      '/api': 'http://localhost:3000'
    }
  }
});
