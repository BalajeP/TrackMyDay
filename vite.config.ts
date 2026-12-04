import { defineConfig, loadEnv, type Plugin } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import forgotPasswordHandler from './api/forgot-password'
import bankSmsHandler from './api/bank-sms'

function localApiMiddlewarePlugin(env: Record<string, string>): Plugin {
  const injectEnv = () => {
    Object.entries(env).forEach(([k, v]) => {
      if (process.env[k] === undefined) {
        process.env[k] = v;
      }
    });
  };
  return {
    name: 'local-api-middlewares',
    configureServer(server) {
      server.middlewares.use('/api/forgot-password', async (req, res) => {
        injectEnv();
        await forgotPasswordHandler(req, res);
      });
      server.middlewares.use('/api/bank-sms', async (req, res) => {
        injectEnv();
        await bankSmsHandler(req, res);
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
    localApiMiddlewarePlugin(env),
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
        share_target: {
          action: '/',
          method: 'GET',
          params: {
            title: 'sender',
            text: 'sms',
          },
        },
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
