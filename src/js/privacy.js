/**
 * @file privacy.js
 * @description Entry point for the Privacy Policy page.
 * Manages shared layout components and localization, and renders the
 * localized "last updated" date stored in /privacy.json.
 */

import * as utils from './utils.js'

const base = import.meta.env?.BASE_URL || '/'

/** @type {string|null} ISO date (YYYY-MM-DD) loaded from privacy.json. */
let lastUpdated = null

/**
 * Renders the localized "last updated" line. The date is formatted in UTC
 * so that it never shifts with the visitor's timezone. The element stays
 * hidden when the date or the translation is unavailable.
 * @returns {void}
 */
export function renderLastUpdated() {
  const el = document.getElementById('privacy-last-updated')
  if (!el) return

  const template = window.translations?.['privacy.lastUpdated']
  const date = lastUpdated ? new Date(`${lastUpdated}T00:00:00Z`) : null

  if (!template || !date || Number.isNaN(date.getTime())) {
    el.hidden = true
    return
  }

  const formatted = new Intl.DateTimeFormat(window.currentLang || 'en', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(date)

  el.textContent = template.replace('{date}', formatted)
  el.hidden = false
}

/**
 * Loads the last-updated date from privacy.json and renders it.
 * Failures are ignored so the page keeps working without the date.
 * @returns {Promise<void>}
 */
export async function loadLastUpdated() {
  try {
    const res = await fetch(`${base}privacy.json`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    lastUpdated = typeof data?.lastUpdated === 'string' ? data.lastUpdated : null
  } catch (err) {
    console.warn('Failed to load privacy.json:', err)
    lastUpdated = null
  }
  renderLastUpdated()
}

window.addEventListener('langchange', renderLastUpdated)
loadLastUpdated()

/**
 * Module scripts are deferred, so the DOM is already parsed here.
 */
utils.initCommonLayout()
