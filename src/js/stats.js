/**
 * @file stats.js
 * @description Manages fetching and rendering GitHub release statistics for the Servy repository.
 * Features include ETag-based conditional fetching, multi-page results handling, 
 * robust error management, LocalStorage caching, and i18n localization.
 */

import * as utils from './utils.js'

const REPO = 'aelassas/servy'
const CACHE_KEY = `github_stats_${REPO}`
const CACHE_TIME_KEY = `${CACHE_KEY}_timestamp`
const ETAG_KEY = `${CACHE_KEY}_etag`

const CACHE_DURATION = 65 * 60 * 1000 // GitHub rate limit window is 60m
const FETCH_TIMEOUT = 10 * 1000
const PAGE_SIZE = 100
const RENDER_BATCH_SIZE = 10

let lastRenderedReleases = null
let lastRenderedTimestamp = null
let lastFetchError = null

function t(key, fallback) {
  // eslint-disable-next-line security/detect-object-injection
  return window.translations?.[key] || fallback
}

const LOCALE_MAP = {
  en: 'en-US',
  zh: 'zh-CN',
  'zh-tw': 'zh-TW',
  fr: 'fr-FR',
  de: 'de-DE',
  es: 'es-ES',
  ja: 'ja-JP',
  'pt-br': 'pt-BR',
  'pt-pt': 'pt-PT',
  it: 'it-IT',
  ko: 'ko-KR',
}

function getLocale() {
  return LOCALE_MAP[window.currentLang] || 'en-US'
}

/**
 * Helper to format a timestamp into a full local datetime string,
 * replacing " at " with ", ".
 * @param {number|string|Date} ts 
 * @returns {string}
 */
export function formatFullDateTime(ts) {
  if (!ts) return ''
  const dateObj = new Date(ts)
  const fullDateOpts = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short'
  }
  return dateObj
    .toLocaleString(getLocale(), fullDateOpts)
    .replace(' at ', ', ')
}

/**
 * Returns a localized error message for a fetch failure.
 * @param {Error} err
 * @returns {string}
 */
function getErrorMessage(err) {
  const messages = {
    RATE_LIMIT: t('downloads.error.rateLimit', 'Rate limit exceeded (GitHub API). Please try again in a few minutes.'),
    TIMEOUT: t('downloads.error.timeout', 'Request timed out. Please check your connection and try again.'),
    NO_DATA: t('downloads.error.noData', 'No releases were found for this repository.'),
    TypeError: t('downloads.error.network', 'Network error. Please check if you are online.')
  }
  return messages[err.message] || messages[err.name] || t('downloads.error.default', 'Failed to load statistics.')
}

let langListenerAttached = false

/**
 * Entry point for the Statistics page.
 * The fetch starts before layout initialization so the two overlap.
 * @returns {Promise<void>}
 */
export function init() {
  const pending = fetchStats()
  utils.initCommonLayout()

  if (!langListenerAttached) {
    langListenerAttached = true
    window.addEventListener('langchange', () => {
      if (lastRenderedReleases) {
        renderStats(lastRenderedReleases)
        updateTimestampUI(lastRenderedTimestamp)
      } else if (lastFetchError) {
        const errorDiv = document.getElementById('error')
        if (errorDiv && errorDiv.style.display !== 'none') {
          errorDiv.textContent = getErrorMessage(lastFetchError)
        }
      }
    })
  }

  return pending
}

/**
 * Reduces a GitHub release to the fields the UI needs (keeps the cache small).
 * @param {Object} release
 * @returns {Object}
 */
export function slimRelease(release) {
  const author = release.author || {}
  const assets = Array.isArray(release.assets) ? release.assets : []
  return {
    tag_name: release.tag_name,
    html_url: release.html_url,
    prerelease: Boolean(release.prerelease),
    published_at: release.published_at,
    author: { login: author.login, html_url: author.html_url, avatar_url: author.avatar_url },
    assets: assets.map(asset => ({
      name: asset.name,
      size: asset.size,
      download_count: asset.download_count,
      browser_download_url: asset.browser_download_url
    }))
  }
}

/**
 * Utility to safely set LocalStorage items without crashing on QuotaExceeded errors.
 */
function safeLocalStorageSet(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch (e) {
    console.warn('LocalStorage write failed:', e)
  }
}

/**
 * Reads cached releases, timestamp and ETag from LocalStorage.
 * @returns {{data: Array<Object>|null, timestamp: number, etag: string|null}}
 */
function readCache() {
  const empty = { data: null, timestamp: 0, etag: null }
  let raw, timestamp, etag

  try {
    raw = localStorage.getItem(CACHE_KEY)
    timestamp = Number(localStorage.getItem(CACHE_TIME_KEY)) || 0
    etag = localStorage.getItem(ETAG_KEY)
  } catch {
    console.warn('LocalStorage access denied or unavailable.')
    return empty
  }

  if (!raw) return empty

  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) throw new Error('Cache is not an array')
    if (parsed.length === 0) return empty
    return { data: parsed.map(slimRelease), timestamp, etag }
  } catch {
    console.warn('Invalid cache detected, proceeding to fetch...')
    return empty
  }
}

/**
 * Fetches all release pages from the GitHub API.
 * @param {string|null} etag - ETag of the cached first page, if usable.
 * @returns {Promise<{notModified: true}|{releases: Array<Object>, etag: string|null}>}
 */
async function fetchReleases(etag) {
  const releases = []
  let newEtag = null

  for (let page = 1; ; page++) {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT)
    const headers = { 'Accept': 'application/vnd.github.v3+json' }
    // A conditional request answered with 304 doesn't count against the rate limit
    if (page === 1 && etag) headers['If-None-Match'] = etag

    let data
    try {
      const response = await fetch(
        `https://api.github.com/repos/${REPO}/releases?per_page=${PAGE_SIZE}&page=${page}`,
        { signal: controller.signal, headers }
      )

      if (page === 1 && response.status === 304) return { notModified: true }

      if (!response.ok) {
        if (response.status === 403 || response.status === 429) throw new Error('RATE_LIMIT')
        throw new Error(`API_ERROR_${response.status}`)
      }

      data = await response.json()
      if (page === 1) newEtag = response.headers?.get?.('ETag') ?? null
    } catch (err) {
      if (err.name === 'AbortError') throw new Error('TIMEOUT', { cause: err })
      throw err
    } finally {
      clearTimeout(timeoutId)
    }

    if (!Array.isArray(data)) throw new Error('API_ERROR_INVALID')
    releases.push(...data.map(slimRelease))
    if (data.length < PAGE_SIZE) break
  }

  if (releases.length === 0) throw new Error('NO_DATA')

  // The ETag only covers page 1, so it is only a valid freshness check for single-page results
  return { releases, etag: releases.length < PAGE_SIZE ? newEtag : null }
}

/**
 * Shows fresh cached data right away; otherwise keeps the loading indicator
 * until the GitHub API answers. Stale data is only shown if the refresh fails.
 * @async
 * @returns {Promise<void>}
 */
export async function fetchStats() {
  const cache = readCache()
  const hasCache = cache.data !== null
  const now = Date.now()

  if (hasCache && cache.timestamp && (now - cache.timestamp < CACHE_DURATION)) {
    showReleases(cache.data, cache.timestamp)
    console.log('Loaded GitHub stats from local cache.')
    return
  }

  const etag = hasCache && cache.data.length < PAGE_SIZE ? cache.etag : null

  try {
    const result = await fetchReleases(etag)

    if (result.notModified) {
      safeLocalStorageSet(CACHE_TIME_KEY, now.toString())
      showReleases(cache.data, now)
      console.log('GitHub data unchanged (304). Cache refreshed.')
      return
    }

    safeLocalStorageSet(CACHE_KEY, JSON.stringify(result.releases))
    safeLocalStorageSet(CACHE_TIME_KEY, now.toString())
    if (result.etag) safeLocalStorageSet(ETAG_KEY, result.etag)

    showReleases(result.releases, now)
  } catch (err) {
    if (hasCache) {
      console.warn('Could not refresh GitHub stats, showing cached data:', err.message)
      showReleases(cache.data, cache.timestamp)
      return
    }
    handleError(err)
  }
}

function showReleases(releases, timestamp) {
  lastFetchError = null
  renderStats(releases)
  updateTimestampUI(timestamp)
  finalizeUI()
}

/**
 * Updates the "Last Updated" text and tooltip in the UI.
 * @param {number} ts - Unix timestamp.
 */
function updateTimestampUI(ts) {
  lastRenderedTimestamp = ts
  const el = document.getElementById('last-updated')
  if (!el || !ts) return
  const dateStr = formatFullDateTime(ts)
  const label = t('downloads.lastUpdated', 'Last updated:')
  el.textContent = `${label} ${dateStr}`

  const card = document.querySelector('.total-downloads-card')
  if (card) {
    card.title = `${label} ${dateStr}`
  }
}

/**
 * Hides loading indicators and shows the content container.
 */
function finalizeUI() {
  const loading = document.getElementById('loading')
  const container = document.getElementById('stats-container')
  if (loading) loading.style.display = 'none'
  if (container) container.style.display = 'block'
  document.body.classList.remove('is-loading')
}

/**
 * Centralized error handler for the fetch operation.
 * @param {Error} err
 */
function handleError(err) {
  lastRenderedReleases = null
  lastRenderedTimestamp = null
  lastFetchError = err
  console.error('Stats Fetch Error:', err.message)
  const loading = document.getElementById('loading')
  const errorDiv = document.getElementById('error')
  if (loading) loading.style.display = 'none'
  if (errorDiv) {
    errorDiv.textContent = getErrorMessage(err)
    errorDiv.style.display = 'block'
  }
  document.body.classList.remove('is-loading')
}

/**
 * Formats a byte count to match GitHub's exact file size display logic.
 * @param {number} bytes
 * @returns {string}
 */
export function formatSize(bytes) {
  if (typeof bytes !== 'number' || isNaN(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`

  const units = ['KB', 'MB', 'GB', 'TB']
  let size = bytes / 1024
  let unitIndex = 0

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024
    unitIndex++
  }

  let display
  if (size >= 100) {
    // GitHub rounds sizes >= 100 to the nearest whole integer
    display = Math.round(size).toString()
  } else if (size >= 10) {
    // Sizes between 10 and 99 get up to 1 decimal place without trailing .0
    display = (Math.round(size * 10) / 10).toString()
  } else {
    // Sizes under 10 get up to 2 decimal places
    display = (Math.round(size * 100) / 100).toString()
  }

  // eslint-disable-next-line security/detect-object-injection
  return `${display} ${units[unitIndex]}`
}

let latestRenderId = 0
let assetIconTemplate = null

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function createAssetIcon() {
  if (!assetIconTemplate) {
    assetIconTemplate = document.createElement('template')
    // Static markup with no API data, parsed once and cloned per asset
    assetIconTemplate.innerHTML = '<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>'
  }
  return assetIconTemplate.content.firstElementChild.cloneNode(true)
}

function scheduleIdle(callback) {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(callback, { timeout: 500 })
  } else {
    setTimeout(callback, 0)
  }
}

/** Requests a small avatar; GitHub serves them at the size given by `s`. */
function smallAvatarUrl(url) {
  try {
    const parsed = new URL(url)
    parsed.searchParams.set('s', '40')
    return parsed.toString()
  } catch {
    return url
  }
}

function getReleaseDownloads(release) {
  const assets = Array.isArray(release.assets) ? release.assets : []
  return assets.reduce((sum, asset) => sum + (Number(asset.download_count) || 0), 0)
}

function buildAssetItem(asset, formatter, isTop = false) {
  const li = el('li', 'asset-item')

  const assetLink = el('a', 'asset-link')
  if (asset.browser_download_url) assetLink.href = asset.browser_download_url
  assetLink.rel = 'nofollow noopener noreferrer'
  assetLink.appendChild(createAssetIcon())
  assetLink.appendChild(document.createTextNode(asset.name || t('downloads.unnamedAsset', 'Unnamed asset')))

  const assetMeta = el('span', isTop ? 'asset-meta top-asset' : 'asset-meta')
  assetMeta.appendChild(el('span', 'asset-size', formatSize(Number(asset.size) || 0)))
  const downloadsSuffix = t('downloads.downloadsCountSuffix', 'downloads')
  assetMeta.appendChild(el('span', 'asset-downloads', `${formatter.format(Number(asset.download_count) || 0)} ${downloadsSuffix}`))

  li.appendChild(assetLink)
  li.appendChild(assetMeta)
  return li
}

function buildReleaseCard(release, isLatest, formatter, dateOpts) {
  const assets = Array.isArray(release.assets) ? release.assets : []
  const author = release.author || {}

  const card = el('div', isLatest ? 'release-card latest' : 'release-card')

  // --- Release Header ---
  const releaseHeader = el('div', 'release-header')
  const releaseTitle = el('div', 'release-title')

  const h3 = document.createElement('h3')
  const releaseLink = el('a', 'release-link', release.tag_name)
  if (release.html_url) releaseLink.href = release.html_url
  releaseLink.target = '_blank'
  releaseLink.setAttribute('aria-label', `${t('downloads.releaseAriaLabel', 'Release')} ${release.tag_name}`)
  releaseLink.rel = 'noopener noreferrer'
  h3.appendChild(releaseLink)
  releaseTitle.appendChild(h3)

  if (isLatest) releaseTitle.appendChild(el('span', 'badge latest', t('downloads.badge.latest', 'Latest')))
  if (release.prerelease) releaseTitle.appendChild(el('span', 'badge pre', t('downloads.badge.prerelease', 'Pre-release')))

  const releaseDate = el('div', 'release-date',
    release.published_at ? new Date(release.published_at).toLocaleDateString(getLocale(), dateOpts) : t('downloads.na', 'N/A'))

  if (release.published_at) {
    releaseDate.title = formatFullDateTime(release.published_at)
  }

  releaseHeader.appendChild(releaseTitle)
  releaseHeader.appendChild(releaseDate)

  // --- Release Stats ---
  const releaseStats = el('div', 'release-stats')

  const downloadsStat = el('div', 'stat')
  downloadsStat.appendChild(el('span', 'label', t('downloads.label.downloads', 'Downloads:')))
  downloadsStat.appendChild(el('span', 'value', formatter.format(getReleaseDownloads(release))))

  const authorStat = el('div', 'stat')
  authorStat.appendChild(el('span', 'label', t('downloads.label.author', 'Author:')))
  const authorLink = el('a', 'author-link')
  authorLink.href = author.html_url || '#'
  authorLink.target = '_blank'
  authorLink.rel = 'noopener noreferrer'
  if (author.avatar_url) {
    const avatar = el('img', 'avatar')
    avatar.src = smallAvatarUrl(author.avatar_url)
    avatar.alt = ''
    avatar.width = 20
    avatar.height = 20
    avatar.loading = 'lazy'
    avatar.decoding = 'async'
    authorLink.appendChild(avatar)
  }
  authorLink.appendChild(document.createTextNode(author.login || t('downloads.unknownAuthor', 'Unknown')))
  authorStat.appendChild(authorLink)

  releaseStats.appendChild(downloadsStat)
  releaseStats.appendChild(authorStat)

  // --- Assets Section ---
  const assetsSection = el('div', 'assets-section')
  assetsSection.appendChild(el('h4', undefined, t('downloads.assetsHeading', 'Assets')))
  const assetsList = el('ul', 'assets-list')

  if (assets.length === 0) {
    assetsList.appendChild(el('li', 'no-assets', t('downloads.noAssets', 'No assets available')))
  } else {
    const maxDownloads = Math.max(...assets.map(asset => Number(asset.download_count) || 0))
    assets.forEach(asset => {
      const downloads = Number(asset.download_count) || 0
      const isTop = maxDownloads > 0 && downloads === maxDownloads
      assetsList.appendChild(buildAssetItem(asset, formatter, isTop))
    })
  }
  assetsSection.appendChild(assetsList)

  card.appendChild(releaseHeader)
  card.appendChild(releaseStats)
  card.appendChild(assetsSection)
  return card
}

/**
 * Builds and injects the release cards into the DOM.
 * The first batch renders synchronously; the rest follow in idle batches.
 * @param {Array<Object>} releases - Array of GitHub release objects.
 * @returns {void}
 */
export function renderStats(releases) {
  lastRenderedReleases = releases
  const list = document.getElementById('releases-list')
  if (!list) return

  const renderId = ++latestRenderId
  const formatter = new Intl.NumberFormat(getLocale())
  const dateOpts = { year: 'numeric', month: 'long', day: 'numeric' }

  // The newest stable release is "Latest", even when a pre-release is listed first
  const latestIndex = releases.findIndex(release => !release.prerelease)
  const totalDownloads = releases.reduce((sum, release) => sum + getReleaseDownloads(release), 0)

  list.replaceChildren()

  const renderBatch = (start) => {
    if (renderId !== latestRenderId) return

    const end = Math.min(start + RENDER_BATCH_SIZE, releases.length)
    const fragment = document.createDocumentFragment()
    releases.slice(start, end).forEach((release, offset) => {
      fragment.appendChild(buildReleaseCard(release, start + offset === latestIndex, formatter, dateOpts))
    })
    list.appendChild(fragment)

    if (end < releases.length) scheduleIdle(() => renderBatch(end))
  }
  renderBatch(0)

  const totalEl = document.getElementById('total-downloads')
  if (totalEl) totalEl.textContent = formatter.format(totalDownloads)
}

function bootstrap() {
  // Only run on the downloads page
  if (document.getElementById('releases-list')) init()
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true })
} else {
  bootstrap()
}
