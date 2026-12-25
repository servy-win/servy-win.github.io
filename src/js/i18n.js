/**
 * @file i18n.js
 * @description Internationalization (i18n) module supporting English ('en'), Simplified Chinese ('zh'),
 * Traditional Chinese ('zh-tw'),
 * French ('fr'), German ('de'), Spanish ('es'), Japanese ('ja'), Brazilian Portuguese ('pt-br'),
 * European Portuguese ('pt-pt'), Italian ('it'), and Korean ('ko').
 * Handles loading and applying localized strings, URL query synchronization,
 * canonical SEO tags, and the header language switcher menu.
 */

/**
 * Base URL.
 * @type {string}
 */
const base = import.meta.env?.BASE_URL || '/'

/**
 * Current language code used on the website.
 * @type {string}
 */
window.currentLang = 'en'

/**
 * List of supported language codes.
 * @type {string[]}
 */
export const supportedLangs = ['en', 'zh', 'zh-tw', 'fr', 'de', 'es', 'ja', 'pt-br', 'pt-pt', 'it', 'ko']

/**
 * Language aliases redirected to a supported language code (e.g. `?lang=pt` -> `?lang=pt-pt`).
 * @type {Object.<string, string>}
 */
const langAliases = {
  pt: 'pt-pt',
}

/**
 * Native display labels for supported languages.
 * @type {Object.<string, string>}
 */
const langLabels = {
  en: 'English',
  zh: '简体中文',
  'zh-tw': '繁體中文',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
  ja: '日本語',
  'pt-br': 'Português (BR)',
  'pt-pt': 'Português (PT)',
  it: 'Italiano',
  ko: '한국어',
}

/**
 * Open Graph locale codes for supported languages.
 * @type {Object.<string, string>}
 */
const ogLocales = {
  en: 'en_US',
  zh: 'zh_CN',
  'zh-tw': 'zh_TW',
  fr: 'fr_FR',
  de: 'de_DE',
  es: 'es_ES',
  ja: 'ja_JP',
  'pt-br': 'pt_BR',
  'pt-pt': 'pt_PT',
  it: 'it_IT',
  ko: 'ko_KR',
}

/**
 * Safely reads the stored language preference from localStorage.
 * @returns {string|null}
 */
function getStoredLang() {
  try {
    return localStorage.getItem('lang')
  } catch {
    return null
  }
}

/**
 * Safely stores the selected language preference in localStorage.
 * @param {string} lang
 */
function storeLang(lang) {
  try {
    localStorage.setItem('lang', lang)
  } catch {
    // Storage may be unavailable in privacy-restricted browsing contexts.
  }
}

/**
 * Applies the given translations to all elements with
 * `data-i18n`, `data-i18n-placeholder`, `data-i18n-aria-label`,
 * `data-i18n-title`, and `data-i18n-content` attributes.
 *
 * @param {Object.<string, string>} translations
 */
export function applyTranslations(translations) {
  window.translations = translations

  // Apply translations for text content (supports HTML)
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n')
    // eslint-disable-next-line security/detect-object-injection
    const translation = translations[key]
    if (!translation) return

    const hasHTML = /<\/?[a-z][\s\S]*>/i.test(translation) || /&[a-z]+;/.test(translation)
    if (hasHTML) {
      el.innerHTML = translation
    } else {
      el.textContent = translation
    }
  })

  // Apply translations for placeholders
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder')
    // eslint-disable-next-line security/detect-object-injection
    const translation = translations[key]
    if (translation) {
      el.setAttribute('placeholder', translation)
    }
  })

  // Apply translations for aria-label attributes
  document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria-label')
    // eslint-disable-next-line security/detect-object-injection
    const translation = translations[key]
    if (translation) {
      el.setAttribute('aria-label', translation)
    }
  })

  // Apply translations for title attributes
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title')
    // eslint-disable-next-line security/detect-object-injection
    const translation = translations[key]
    if (translation) {
      el.setAttribute('title', translation)
    }
  })

  // Apply translations for meta content attributes
  document.querySelectorAll('[data-i18n-content]').forEach((el) => {
    const key = el.getAttribute('data-i18n-content')
    // eslint-disable-next-line security/detect-object-injection
    const translation = translations[key]
    if (translation) {
      el.setAttribute('content', translation)
    }
  })
}

/**
 * Highlights the currently selected language button and updates the toggle label.
 *
 * @param {string} lang - The language code to highlight.
 */
function highlightSelectedLang(lang) {
  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.removeAttribute('data-selected')
    btn.setAttribute('aria-current', 'false')
    if (btn.getAttribute('data-lang') === lang) {
      btn.setAttribute('data-selected', 'true')
      btn.setAttribute('aria-current', 'true')
    }
  })

  const currentLabel = document.getElementById('lang-current')
  if (currentLabel) {
    // eslint-disable-next-line security/detect-object-injection
    currentLabel.textContent = langLabels[lang] || lang.toUpperCase()
  }
}

/**
 * Changes the website language to the specified `lang`,
 * fetches corresponding translation JSON,
 * applies translations, updates page title, canonical link, og:url, and URL,
 * and highlights the selected language button.
 *
 * @param {string} lang - Language code to switch to.
 * @param {boolean} [keepQueryParam=true] - Whether to include `?lang=xx` in the address bar for non-English locales.
 * @returns {Promise<void>}
 */
export async function setLang(lang, keepQueryParam = true) {
  const targetLang = supportedLangs.includes(lang) ? lang : 'en'

  try {
    // Persist selected language in local storage
    storeLang(targetLang)

    // Update the document's <html lang="..."> attribute
    document.documentElement.lang = targetLang

    // Fetch translations from server
    const res = await fetch(`${base}locales/${targetLang}.json`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const translations = await res.json()

    // Apply translations to the current page
    applyTranslations(translations)

    // Store current language globally
    window.currentLang = targetLang

    // Set the document <title> using i18n key if available
    const titleEl = document.querySelector('title')
    const titleKey = titleEl?.getAttribute('data-i18n')
    if (titleEl) {
      // eslint-disable-next-line security/detect-object-injection
      if (titleKey && translations[titleKey]) {
        // eslint-disable-next-line security/detect-object-injection
        titleEl.textContent = translations[titleKey]
      } else if (translations['home.title']) {
        document.title = translations['home.title']
      }
    }

    // Update <meta name="description"> content for localized SEO indexing
    const metaDesc = document.querySelector('meta[name="description"]')
    const descKey = metaDesc?.getAttribute('data-i18n-content') || 'home.description'
    // eslint-disable-next-line security/detect-object-injection
    if (metaDesc && translations[descKey]) {
      // eslint-disable-next-line security/detect-object-injection
      metaDesc.setAttribute('content', translations[descKey])
    }

    // Update Open Graph locale metadata
    const ogLocale = document.querySelector('meta[property="og:locale"]')
    if (ogLocale) {
      // eslint-disable-next-line security/detect-object-injection
      ogLocale.setAttribute('content', ogLocales[targetLang] || 'en_US')
    }

    // Update URL query parameter (never keep ?lang=en) and strip hash fragment
    const shouldKeepParam = keepQueryParam && targetLang !== 'en'
    const url = new URL(window.location.href)
    if (shouldKeepParam) {
      url.searchParams.set('lang', targetLang)
    } else {
      url.searchParams.delete('lang')
    }
    url.hash = ''

    window.history.replaceState({}, '', url)

    // Create or update <link rel="canonical"> dynamically so static HTML does not declare a conflicting canonical
    let canonicalEl = document.querySelector('link[rel="canonical"]')
    if (!canonicalEl) {
      canonicalEl = document.createElement('link')
      canonicalEl.setAttribute('rel', 'canonical')
      document.head.appendChild(canonicalEl)
    }
    const rawPath = window.location.pathname === '/index.html' ? '/' : window.location.pathname
    const pathname = rawPath.endsWith('/') ? rawPath : `${rawPath}/`
    const pageUrl = `https://servy-win.github.io${pathname}`
    const canonicalUrl = shouldKeepParam
      ? `${pageUrl}?lang=${targetLang}`
      : pageUrl
    canonicalEl.setAttribute('href', canonicalUrl)

    // Keep Open Graph URL in sync with canonical URL
    const ogUrl = document.querySelector('meta[property="og:url"]')
    if (ogUrl) {
      ogUrl.setAttribute('content', canonicalUrl)
    }

    // Visually highlight the selected language in the UI
    highlightSelectedLang(targetLang)

    // Notify listeners (e.g. dynamic release stats cards) that language changed
    window.dispatchEvent(new CustomEvent('langchange', {
      detail: { lang: targetLang, translations },
    }))
  } catch (err) {
    console.error(`Failed to load ${targetLang} translations:`, err)
  }
}

/**
 * Wrapper around window.location.assign/replace for testability in jsdom.
 * @type {{ assign: (url: string) => void, replace: (url: string) => void }}
 */
export const navigation = {
  assign: (url) => window.location.assign(url),
  replace: (url) => window.location.replace(url),
}

/**
 * Redirects an aliased `?lang` value (e.g. `pt`) to its supported language (e.g. `pt-pt`),
 * preserving the other query parameters and the hash. Uses `replace` so no history entry is added.
 *
 * @returns {boolean} `true` if a redirect was triggered.
 */
function redirectLangAlias() {
  const url = new URL(window.location.href)
  const urlLang = url.searchParams.get('lang')
  if (!urlLang || !Object.hasOwn(langAliases, urlLang)) return false

  // eslint-disable-next-line security/detect-object-injection
  const targetLang = langAliases[urlLang]
  storeLang(targetLang)
  url.searchParams.set('lang', targetLang)
  navigation.replace(url.toString())
  return true
}

/**
 * Persists the selected language and reloads the page with `?lang=<targetLang>`
 * so analytics registers a distinct pageview for the new language.
 *
 * @param {string} lang - Language code to switch to.
 * @returns {void}
 */
export function switchLang(lang) {
  const targetLang = supportedLangs.includes(lang) ? lang : 'en'
  storeLang(targetLang)

  const url = new URL(window.location.href)
  if (targetLang === 'en') {
    url.searchParams.delete('lang')
  } else {
    url.searchParams.set('lang', targetLang)
  }
  url.hash = ''

  navigation.assign(url.toString())
}

/**
 * Intercepts in-page anchor links so smooth scrolling preserves the active `?lang` query parameter.
 * @returns {void}
 */
function bindAnchorLinks() {
  document.querySelectorAll('a[href^="#"], a[href^="/#"]').forEach((anchor) => {
    if (anchor.dataset.anchorBound === 'true') return
    anchor.dataset.anchorBound = 'true'

    anchor.addEventListener('click', (e) => {
      const href = anchor.getAttribute('href')
      const isRootHash = href.startsWith('/#')
      const isHomePage = window.location.pathname === '/' || window.location.pathname === '/index.html'

      // On subpages (e.g., /privacy/), allow normal navigation to /#support
      if (isRootHash && !isHomePage) return

      const targetId = isRootHash ? href.slice(1) : href
      if (targetId === '#') return

      const targetElem = document.querySelector(targetId)
      if (targetElem) {
        e.preventDefault()
        targetElem.scrollIntoView({ behavior: 'smooth' })
      }
    })
  })
}

/**
 * Closes the header language dropdown menu if it is open.
 * @returns {void}
 */
export function closeLanguageMenu() {
  const dropdown = document.getElementById('lang-dropdown')
  const toggle = document.getElementById('lang-toggle')
  if (!dropdown || !toggle) return

  dropdown.classList.remove('open')
  toggle.setAttribute('aria-expanded', 'false')
}

/**
 * Initializes the header language dropdown menu interactions.
 * Handles toggling, selection, outside clicks, and Escape key dismissal.
 * @returns {void}
 */
export function initLanguageMenu() {
  bindAnchorLinks()

  const dropdown = document.getElementById('lang-dropdown')
  const toggle = document.getElementById('lang-toggle')
  const menu = document.getElementById('lang-menu')

  if (!dropdown || !toggle || !menu) return
  if (toggle.dataset.i18nBound === 'true') return
  toggle.dataset.i18nBound = 'true'

  toggle.addEventListener('click', (e) => {
    e.stopPropagation()
    const isOpening = !dropdown.classList.contains('open')
    dropdown.classList.toggle('open', isOpening)
    toggle.setAttribute('aria-expanded', String(isOpening))
  })

  menu.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const selectedLang = btn.getAttribute('data-lang')
      closeLanguageMenu()
      if (selectedLang && selectedLang !== window.currentLang) {
        switchLang(selectedLang) // reloads the page with the new language
        // setLang(selectedLang, true) // no reload
      }
    })
  })

  document.addEventListener('click', (event) => {
    if (!dropdown.contains(event.target) && dropdown.classList.contains('open')) {
      closeLanguageMenu()
    }
  })

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && dropdown.classList.contains('open')) {
      closeLanguageMenu()
      toggle.focus()
    }
  })
}

/**
 * Loads initial language.
 * Keeps `?lang` in URL if present on load or changed via dropdown (except `en`).
 * Strips `?lang` when visiting root without query params or when language is `en`.
 *
 * @returns {Promise<void>}
 */
export async function loadInitialLanguage() {
  if (redirectLangAlias()) {
    // Keep the page hidden until the redirected page loads
    document.documentElement.setAttribute('data-loading', '')
    return
  }

  const params = new URLSearchParams(window.location.search)
  const urlLang = params.get('lang')
  const storedLang = getStoredLang()
  const initialHash = window.location.hash

  const hasUrlLang = supportedLangs.includes(urlLang)
  const lang = hasUrlLang
    ? urlLang
    : supportedLangs.includes(storedLang)
      ? storedLang
      : 'en'

  if (lang !== 'en') {
    document.documentElement.setAttribute('data-loading', '')
  }

  try {
    // Keep ?lang in URL if present in request (and not 'en'), otherwise keep clean
    await setLang(lang, hasUrlLang)
  } finally {
    document.documentElement.removeAttribute('data-loading')

    if (initialHash && initialHash !== '#') {
      const targetElem = document.querySelector(initialHash)
      if (targetElem) {
        targetElem.scrollIntoView({ behavior: 'smooth' })
      }
    }
  }
}

// Listen for browser back/forward buttons to reflect language state
window.addEventListener('popstate', () => {
  if (redirectLangAlias()) return

  const params = new URLSearchParams(window.location.search)
  const urlLang = params.get('lang')
  const storedLang = getStoredLang()

  const lang = supportedLangs.includes(urlLang)
    ? urlLang
    : supportedLangs.includes(storedLang)
      ? storedLang
      : 'en'

  setLang(lang, supportedLangs.includes(urlLang))
})

bindAnchorLinks()
