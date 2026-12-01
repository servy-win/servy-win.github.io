/**
 * @file ga.js
 * @description Provides a performance-optimized loader for Google Analytics (GA4) 
 * and Google Ads. It uses an interaction-based lazy loading strategy to avoid 
 * blocking the main thread during initial page render.
 */

/**
 * Removes legacy Google Conversion Linker storage keys if present from prior visits.
 * @returns {void}
 */
function clearConversionLinkerStorage() {
  try {
    localStorage.removeItem('_gcl_ls')
  } catch {
    // Ignore storage access errors
  }

  document.cookie = '_gcl_au=; Max-Age=0; path=/; SameSite=Lax'
  const parts = location.hostname.split('.')
  if (parts.length >= 2) {
    const rootDomain = parts.slice(-2).join('.')
    document.cookie = `_gcl_au=; Max-Age=0; path=/; domain=.${rootDomain}; SameSite=Lax`
  }
}

/**
 * Initializes Google Analytics and other Google tracking IDs using a lazy-loading strategy.
 * The scripts are only injected once the user performs an interaction (mouse move or touch).
 * @param {...string} ids - One or more Google tracking IDs (e.g., 'G-XXXXX', 'AW-XXXXX').
 * @returns {void}
 */
export function initGA(...ids) {
  if (ids.length === 0) {
    console.warn('Google Analytics ID is required')
    return
  }

  let loaded = false

  /**
   * Injects the Global Site Tag (gtag.js) into the document head and 
   * configures all provided tracking IDs.
   */
  const loadAnalytics = () => {
    // Safety check for empty ID or multiple triggers
    if (loaded || !ids[0]) return
    loaded = true

    clearConversionLinkerStorage()

    // Initialize the dataLayer and the gtag function
    window.dataLayer = window.dataLayer || []
    window.gtag = function gtag() {
      window.dataLayer.push(arguments)
    }

    // Deny ad storage/linker while keeping standard GA4 analytics enabled
    window.gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'granted'
    })
    window.gtag('set', 'linker', { accept_incoming: false })

    const script = document.createElement('script')
    script.src = `https://www.googletagmanager.com/gtag/js?id=${ids[0]}`
    script.async = true

    script.onload = () => {
      window.gtag('js', new Date())
      // Configure every ID passed to the function
      ids.forEach((id) => {
        window.gtag('config', id, {
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          ads_data_redaction: true
        })
      })
    }

    document.head.appendChild(script)
  }

  /**
   * Event listener callback that triggers the analytics load.
   * Removes all interaction listeners immediately to prevent redundant calls.
   */
  const startAnalytics = () => {
    window.removeEventListener('mousemove', startAnalytics)
    window.removeEventListener('touchstart', startAnalytics)

    loadAnalytics()
  }

  // Use { once: true } as a secondary safety measure, though listeners are manually removed.
  // Passive listeners are used to improve scroll performance.
  window.addEventListener('mousemove', startAnalytics, { once: true, passive: true })
  window.addEventListener('touchstart', startAnalytics, { once: true, passive: true })
}
