import { defineConfig, loadEnv, type Plugin } from 'vite'
import fs from 'fs'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import forgotPasswordHandler from './api/forgot-password'

function appVersionManifestPlugin(): Plugin {
  const manifestSourcePath = path.resolve(__dirname, 'src/app/release-notes.json');
  const readManifest = () => fs.readFileSync(manifestSourcePath, 'utf-8');
  return {
    name: 'app-version-manifest',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.end(readManifest());
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: readManifest(),
      });
    },
  };
}

function localForgotPasswordApiPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'local-forgot-password-api',
    configureServer(server) {
      server.middlewares.use('/api/forgot-password', async (req, res) => {
        Object.entries(env).forEach(([k, v]) => {
          if (process.env[k] === undefined) {
            process.env[k] = v;
          }
        });
        await forgotPasswordHandler(req, res);
      });
    },
  };
}


function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
  plugins: [
    appVersionManifestPlugin(),
    localForgotPasswordApiPlugin(env),
    figmaAssetResolver(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Track My Day',
        short_name: 'TrackMyDay',
        description: 'Daily tracker for activities, meals, workouts, and expenses',
        theme_color: '#6366f1',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,gif,webp,woff,woff2}']
      },
      devOptions: {
        enabled: true,
        type: 'module',
      }
    })
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],
  };
})
