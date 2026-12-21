import { defineConfig } from 'vite';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

function writeVersionJson() {
  return {
    name: 'write-version-json',
    apply: 'build',
    closeBundle() {
      const outDir = join(process.cwd(), 'dist');
      mkdirSync(outDir, { recursive: true });
      writeFileSync(
        join(outDir, 'version.json'),
        JSON.stringify({ build: new Date().toISOString() })
      );
    }
  };
}

/** Vite Dev serviert Source-CJS roh. Default-Import aus der UI braucht export default. */
function cjsSharedAsDefault() {
  return {
    name: 'cjs-shared-as-default',
    transform(code, id) {
      const file = id.split('?')[0].replace(/\\/g, '/');
      if (!file.includes('/netlify/functions/_shared/') || !file.endsWith('.js')) return null;
      if (!/\bmodule\.exports\s*=/.test(code)) return null;
      return {
        code: `${code.replace(/\bmodule\.exports\s*=/, 'const __cjs_exports =')}\nexport default __cjs_exports;\n`,
        map: null
      };
    }
  };
}

export default defineConfig({
  plugins: [cjsSharedAsDefault(), writeVersionJson()],
  root: '.',
  build: {
    outDir: 'dist',
    // Shared CJS unter netlify/functions (z. B. skript-creator-facing)
    // sonst: "X is not exported" im Production-Build.
    commonjsOptions: {
      include: [/node_modules/, /netlify\/functions/]
    },
    rollupOptions: {
      input: {
        main: 'index.html',
        kundenRegister: 'src/auth/kunden-register.html',
        magicRegister: 'src/auth/magic-register.html',
        verifyEmail: 'src/auth/verify-email.html',
        confirmEmail: 'src/auth/confirm-email.html',
        resetPassword: 'src/auth/reset-password.html',
        creatorUpload: 'src/upload/creator-upload.html',
        bewerbung: 'src/bewerbung/bewerbung.html',
        creatorAnfrage: 'src/creator-anfrage/anfrage.html'
      },
      output: {
        manualChunks: {
          core: ['src/core/FilterLogic.js', 'src/core/FilterUI.js'],
          auth: ['src/modules/auth/AuthService.js', 'src/modules/auth/AuthUtils.js', 'src/modules/auth/MagicLinkService.js'],
          modules: ['src/modules/creator/CreatorList.js']
        }
      }
    }
  },
  publicDir: 'public',
  server: {
    port: 3000,
    strictPort: true,
    open: true,
    // Functions lokal über `npm run dev:functions` (scripts/functions-serve.mjs).
    // netlify dev scheitert am SPA-Fallback /* → index.html.
    proxy: { '/.netlify/functions': 'http://localhost:9999' }
  },
  resolve: {
    alias: {
      '@': '/src'
    }
  }
}); 