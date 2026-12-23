import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { compression } from 'vite-plugin-compression2'
import { minify as minifyHtml } from 'html-minifier-terser'
import { minify as minifyJs } from 'terser'

const __dirname = dirname(fileURLToPath(import.meta.url))

const themeHeadPlugin = () => ({
  name: 'inject-theme-head',
  transformIndexHtml() {
    return [
      {
        tag: 'script',
        children: `(function () {
  let savedTheme;
  try {
    savedTheme = localStorage.getItem('theme');
  } catch {
    savedTheme = null;
  }
  const theme = savedTheme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', theme);
})();`,
        injectTo: 'head',
      },
    ]
  },
})

const i18nHeadPlugin = () => ({
  name: 'inject-i18n-head',
  transformIndexHtml() {
    return [
      {
        tag: 'style',
        children: `html { background-color: var(--bg-color, #f9f9f9); }
html[data-theme="dark"] { background-color: var(--bg-color, #1B1D24); }
html[data-loading] body { visibility: hidden; }`,
        injectTo: 'head',
      },
      {
        tag: 'script',
        children: `(function () {
  const supported = ['en', 'zh', 'zh-tw', 'fr', 'de', 'es', 'ja', 'pt-br', 'pt-pt', 'it', 'ko'];
  const aliases = { pt: 'pt-pt' };
  const url = new URL(window.location.href);
  const urlLang = url.searchParams.get('lang');
  if (Object.prototype.hasOwnProperty.call(aliases, urlLang)) {
    url.searchParams.set('lang', aliases[urlLang]);
    try { localStorage.setItem('lang', aliases[urlLang]); } catch {}
    document.documentElement.setAttribute('data-loading', '');
    window.location.replace(url.toString());
    return;
  }
  let storedLang = null;
  try { storedLang = localStorage.getItem('lang'); } catch {}
  const lang = supported.includes(urlLang)
    ? urlLang
    : supported.includes(storedLang)
      ? storedLang
      : 'en';

  const preload = document.createElement('link');
  preload.rel = 'preload';
  preload.as = 'fetch';
  preload.href = '/locales/' + lang + '.json';
  preload.crossOrigin = 'anonymous';
  document.head.appendChild(preload);

  if (lang !== 'en') {
    document.documentElement.setAttribute('data-loading', '');
  }
})();`,
        injectTo: 'head',
      },
    ]
  },
})

const terserOptions = {
  compress: {
    passes: 3,
    drop_console: true,
    drop_debugger: true,
    pure_funcs: ['console.info', 'console.debug', 'console.warn'],
    unsafe: true,
    unsafe_arrows: true,
    unsafe_comps: true,
    unsafe_Function: true,
    unsafe_math: true,
    unsafe_symbols: true,
    unsafe_proto: true,
    hoist_funs: true,
    hoist_vars: true,
    sequences: true,
    dead_code: true,
  },
  mangle: {
    toplevel: true,
  },
  format: {
    comments: false,
    ascii_only: true,
  },
}

// Plugin to force Terser minification on all output JS chunks in dist/assets/
function terserBundlePlugin() {
  return {
    name: 'terser-bundle-plugin',
    enforce: 'post',
    async generateBundle(_, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk' && chunk.fileName.endsWith('.js')) {
          const minified = await minifyJs(chunk.code, terserOptions)
          if (minified.code) {
            chunk.code = minified.code
          }
        }
      }
    },
  }
}

function cssPreloadPlugin() {
  return {
    name: 'css-preload-plugin',
    enforce: 'post',
    generateBundle(_, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type === 'asset' && item.fileName.endsWith('.html')) {
          const html = item.source.toString()
          const hrefs = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)].map(
            (match) => match[1]
          )

          if (hrefs.length > 0) {
            const preloadTags = [...new Set(hrefs)]
              .map((href) => `<link rel="preload" as="style" href="${href}" crossorigin>`)
              .join('')
            item.source = html.replace('<head>', `<head>${preloadTags}`)
          }
        }
      }
    },
  }
}

function htmlMinifyPlugin() {
  return {
    name: 'html-minify-plugin',
    enforce: 'post',
    async transformIndexHtml(html) {
      return await minifyHtml(html, {
        collapseWhitespace: true,
        removeComments: true,
        removeRedundantAttributes: true,
        removeEmptyAttributes: true,
        removeScriptTypeAttributes: true,
        removeStyleLinkTypeAttributes: true,
        useShortDoctype: true,
        minifyCSS: true,
        minifyJS: true,
        processScripts: ['application/ld+json'],
      })
    },
  }
}

export default defineConfig({
  base: '/',
  root: '.',
  build: {
    outDir: './dist',
    manifest: true,
    emptyOutDir: true,
    target: 'es2022',
    cssMinify: 'lightningcss',
    reportCompressedSize: false,

    // Automatically generates fingerprinted modulepreload tags matching output chunks
    modulePreload: {
      polyfill: false
    },
    minify: false,

    rolldownOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        stats: resolve(__dirname, 'downloads/index.html'),
        contact: resolve(__dirname, 'contact/index.html'),
        privacy: resolve(__dirname, 'privacy/index.html'),
      },
    },
  },
  plugins: [
    themeHeadPlugin(),
    i18nHeadPlugin(),
    terserBundlePlugin(),
    htmlMinifyPlugin(),
    cssPreloadPlugin(),
    compression({ algorithm: 'gzip' }),
    compression({ algorithm: 'brotliCompress' }),
  ],
})
