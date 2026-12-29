import { jest, describe, beforeEach, afterEach, test, expect } from '@jest/globals'

jest.unstable_mockModule('../src/js/utils.js', () => ({
  initCommonLayout: jest.fn(),
  initCopyrightYear: jest.fn(),
  initHeaderHamburger: jest.fn(),
  initToggleDarkMode: jest.fn(),
  initBackToTop: jest.fn(),
  initThemeSync: jest.fn(),
}))

const utils = await import('../src/js/utils.js')
const { init, fetchStats, renderStats, formatSize, slimRelease, formatFullDateTime } = await import('../src/js/stats.js')

const CACHE_KEY = 'github_stats_aelassas/servy'
const TIME_KEY = `${CACHE_KEY}_timestamp`
const ETAG_KEY = `${CACHE_KEY}_etag`

const DOM = `
  <div id="loading"></div>
  <div id="error" style="display: none;"></div>
  <div id="stats-container" style="display: none;">
    <section class="total-downloads-card">
      <h2>Total Downloads</h2>
      <div class="big-number" id="total-downloads">0</div>
      <p id="last-updated"></p>
    </section>
    <div id="releases-list"></div>
  </div>
  <footer></footer>
`

const makeRelease = (tag, overrides = {}) => ({
  tag_name: tag,
  html_url: `https://github.com/aelassas/servy/releases/tag/${tag}`,
  prerelease: false,
  published_at: '2024-01-01T00:00:00Z',
  author: {
    login: 'testuser',
    html_url: 'https://github.com/testuser',
    avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4',
  },
  assets: [{
    name: 'app.exe',
    size: 1024,
    download_count: 1,
    browser_download_url: 'https://example.com/app.exe',
  }],
  ...overrides,
})

// jsdom does not provide fetch/Headers, so responses are plain objects
const response = (data, { status = 200, etag = null } = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name) => (name.toLowerCase() === 'etag' ? etag : null) },
  json: async () => data,
})

const seedCache = (releases, timestamp, etag = null) => {
  localStorage.setItem(CACHE_KEY, JSON.stringify(releases))
  localStorage.setItem(TIME_KEY, String(timestamp))
  if (etag) localStorage.setItem(ETAG_KEY, etag)
}

const waitFor = async (assertion, timeout = 1000) => {
  const start = Date.now()
  for (; ;) {
    try {
      return assertion()
    } catch (err) {
      if (Date.now() - start > timeout) throw err
      await new Promise(resolve => setTimeout(resolve, 5))
    }
  }
}

const cards = () => document.querySelectorAll('.release-card')
const byId = (id) => document.getElementById(id)

beforeEach(() => {
  document.body.innerHTML = DOM
  localStorage.clear()
  globalThis.fetch = jest.fn()
  utils.initCommonLayout.mockClear()
  jest.spyOn(console, 'log').mockImplementation(() => { })
})

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('formatFullDateTime', () => {
  test('returns an empty string when timestamp is falsy', () => {
    expect(formatFullDateTime(null)).toBe('')
    expect(formatFullDateTime(undefined)).toBe('')
  })

  test('formats timestamp into full local date and time without "at"', () => {
    const formatted = formatFullDateTime('2024-01-01T15:30:00Z')
    expect(formatted).toContain('2024')
    expect(formatted).not.toContain(' at ')
    expect(formatted).toMatch(/\d{1,2}:\d{2}/)
  })
})

describe('formatSize', () => {
  test.each([
    [500, '500 B'],
    [2048, '2 KB'],
    [33485, '32.7 KB'],
    [2149580, '2.05 MB'],
    [4508876, '4.3 MB'],
    [125000000, '119 MB'],
    [126353408, '121 MB'], // 120.5 * 1024 * 1024 = 126353408
    [3 * 1024 ** 3, '3 GB'],
  ])('formats %d bytes as %s', (bytes, expected) => {
    expect(formatSize(bytes)).toBe(expected)
  })
})

describe('slimRelease', () => {
  test('keeps only the fields used by the UI', () => {
    const slim = slimRelease({
      ...makeRelease('v1.0.0'),
      body: 'long markdown',
      reactions: { total_count: 3 },
      author: { login: 'u', html_url: 'h', avatar_url: 'a', node_id: 'x', site_admin: false },
      assets: [{ name: 'n', size: 1, download_count: 2, browser_download_url: 'b', uploader: {} }],
    })

    expect(Object.keys(slim).sort()).toEqual(
      ['assets', 'author', 'html_url', 'prerelease', 'published_at', 'tag_name']
    )
    expect(slim.author).toEqual({ login: 'u', html_url: 'h', avatar_url: 'a' })
    expect(slim.assets).toEqual([{ name: 'n', size: 1, download_count: 2, browser_download_url: 'b' }])
  })

  test('tolerates missing author and assets', () => {
    const slim = slimRelease({ tag_name: 'v1' })
    expect(slim.assets).toEqual([])
    expect(slim.prerelease).toBe(false)
    expect(slim.author.login).toBeUndefined()
  })
})

describe('renderStats', () => {
  test('renders a card per release and the total download count', () => {
    renderStats([
      makeRelease('v2.0.0', { assets: [{ name: 'a', size: 1, download_count: 1500, browser_download_url: '#' }] }),
      makeRelease('v1.0.0', { assets: [{ name: 'b', size: 1, download_count: 500, browser_download_url: '#' }] }),
    ])

    expect(cards()).toHaveLength(2)
    expect(document.querySelector('.release-link').textContent).toBe('v2.0.0')
    expect(byId('total-downloads').textContent).toBe('2,000')
  })

  test('sets full datetime and timezone in the title tooltip on release date without "at"', () => {
    renderStats([makeRelease('v1.0.0', { published_at: '2024-01-01T15:30:00Z' })])

    const dateEl = document.querySelector('.release-date')
    expect(dateEl.title).toBeTruthy()
    expect(dateEl.title).toContain('2024')
    expect(dateEl.title).not.toContain(' at ')
    expect(dateEl.title).toMatch(/\d{1,2}:\d{2}/)
  })

  test('marks the newest stable release as latest, even when a pre-release is listed first', () => {
    renderStats([
      makeRelease('v3.0.0-beta', { prerelease: true }),
      makeRelease('v2.0.0'),
      makeRelease('v1.0.0'),
    ])

    const [first, second, third] = cards()
    expect(first.querySelector('.badge.latest')).toBeNull()
    expect(first.querySelector('.badge.pre').textContent).toBe('Pre-release')
    expect(second.querySelector('.badge.latest').textContent).toBe('Latest')
    expect(third.querySelector('.badge.latest')).toBeNull()
    expect(document.querySelectorAll('.badge.latest')).toHaveLength(1)
  })

  test('shows "No assets available" when a release has no assets', () => {
    renderStats([makeRelease('v1.0.0', { assets: [] })])
    expect(document.querySelector('.no-assets').textContent).toBe('No assets available')
  })

  test('requests small lazy-loaded avatars', () => {
    renderStats([makeRelease('v1.0.0')])

    const avatar = document.querySelector('.avatar')
    expect(avatar.src).toContain('s=40')
    expect(avatar.loading).toBe('lazy')
    expect(avatar.width).toBe(20)
    expect(avatar.height).toBe(20)
  })

  test('omits the avatar image when the author has no avatar_url', () => {
    renderStats([makeRelease('v1.0.0', { author: { login: 'jdoe' } })])

    expect(document.querySelector('.avatar')).toBeNull()
    expect(document.querySelector('.author-link').textContent).toBe('jdoe')
  })

  test('falls back to "Unknown" when the author is missing', () => {
    renderStats([makeRelease('v1.0.0', { author: undefined })])
    expect(document.querySelector('.author-link').textContent).toBe('Unknown')
  })

  test('does not render NaN or undefined for missing asset fields', () => {
    renderStats([makeRelease('v1.0.0', { assets: [{}] })])

    const text = document.body.textContent
    expect(text).not.toContain('NaN')
    expect(text).not.toContain('undefined')
    expect(document.querySelector('.asset-size').textContent).toBe('0 B')
  })

  test('renders large histories in batches and still counts every release', async () => {
    const releases = Array.from({ length: 25 }, (_, i) => makeRelease(`v${i}`))

    renderStats(releases)

    expect(cards()).toHaveLength(10)
    expect(byId('total-downloads').textContent).toBe('25')

    await waitFor(() => expect(cards()).toHaveLength(25))
    expect(cards()[0].querySelector('.release-link').textContent).toBe('v0')
    expect(cards()[24].querySelector('.release-link').textContent).toBe('v24')
  })

  test('a re-render cancels batches still pending from the previous render', async () => {
    renderStats(Array.from({ length: 25 }, (_, i) => makeRelease(`old${i}`)))
    renderStats([makeRelease('new0'), makeRelease('new1')])

    await new Promise(resolve => setTimeout(resolve, 50))

    expect(cards()).toHaveLength(2)
    expect(document.querySelector('.release-link').textContent).toBe('new0')
  })

  test('does not throw when the total or list elements are missing', () => {
    byId('total-downloads').remove()
    expect(() => renderStats([makeRelease('v1.0.0')])).not.toThrow()

    byId('releases-list').remove()
    expect(() => renderStats([makeRelease('v1.0.0')])).not.toThrow()
  })
})

describe('fetchStats: network', () => {
  test('fetches, renders and caches a slim copy on a fresh load', async () => {
    globalThis.fetch.mockResolvedValueOnce(
      response([{ ...makeRelease('v1.0.0'), body: 'large body' }], { etag: 'etag-123' })
    )

    await fetchStats()

    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    expect(globalThis.fetch.mock.calls[0][0]).toContain('per_page=100&page=1')
    expect(byId('loading').style.display).toBe('none')
    expect(byId('stats-container').style.display).toBe('block')
    expect(byId('total-downloads').textContent).toBe('1')
    expect(byId('last-updated').textContent).toMatch(/^Last updated: /)
    expect(byId('last-updated').textContent).not.toContain(' at ')
    expect(document.querySelector('.total-downloads-card').title).toMatch(/^Last updated: /)
    expect(document.querySelector('.release-link').textContent).toBe('v1.0.0')

    const cached = JSON.parse(localStorage.getItem(CACHE_KEY))
    expect(cached).toHaveLength(1)
    expect(cached[0].body).toBeUndefined()
    expect(localStorage.getItem(ETAG_KEY)).toBe('etag-123')
    expect(localStorage.getItem(TIME_KEY)).not.toBeNull()
  })

  test('follows pagination, merges pages and skips the ETag for multi-page results', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => makeRelease(`v1.${i}`))
    const page2 = Array.from({ length: 3 }, (_, i) => makeRelease(`v0.${i}`))
    globalThis.fetch
      .mockResolvedValueOnce(response(page1, { etag: 'page-1-etag' }))
      .mockResolvedValueOnce(response(page2))

    await fetchStats()

    expect(globalThis.fetch).toHaveBeenCalledTimes(2)
    expect(globalThis.fetch.mock.calls[1][0]).toContain('page=2')
    expect(byId('total-downloads').textContent).toBe('103')
    expect(JSON.parse(localStorage.getItem(CACHE_KEY))).toHaveLength(103)
    expect(localStorage.getItem(ETAG_KEY)).toBeNull()
  })

  test('sends If-None-Match only for the first page', async () => {
    seedCache([makeRelease('v1.0.0')], 1000, 'old-etag')
    globalThis.fetch.mockResolvedValue(response([makeRelease('v1.0.0')]))

    await fetchStats()

    expect(globalThis.fetch.mock.calls[0][1].headers['If-None-Match']).toBe('old-etag')
  })

  test('does not send the cached ETag when the cache spans multiple pages', async () => {
    seedCache(Array.from({ length: 100 }, (_, i) => makeRelease(`v${i}`)), 1000, 'multi-page-etag')
    globalThis.fetch
      .mockResolvedValueOnce(response(Array.from({ length: 100 }, (_, i) => makeRelease(`v${i}`))))
      .mockResolvedValue(response([]))

    await fetchStats()

    expect(globalThis.fetch.mock.calls[0][1].headers['If-None-Match']).toBeUndefined()
  })
})

describe('fetchStats: caching', () => {
  test('uses fresh cache without touching the network', async () => {
    seedCache([makeRelease('v1.1.0')], Date.now())

    await fetchStats()

    expect(globalThis.fetch).not.toHaveBeenCalled()
    expect(byId('stats-container').style.display).toBe('block')
    expect(document.querySelector('.release-link').textContent).toBe('v1.1.0')
  })

  test('shows the loading indicator instead of stale data, then refreshes on 304', async () => {
    seedCache([makeRelease('v3.0.0')], 1000, 'old-etag')
    let resolveFetch
    globalThis.fetch.mockReturnValue(new Promise(resolve => { resolveFetch = resolve }))

    const pending = fetchStats()

    // Stale data stays hidden while the network answers
    expect(cards()).toHaveLength(0)
    expect(byId('loading').style.display).not.toBe('none')
    expect(byId('stats-container').style.display).toBe('none')

    resolveFetch(response(null, { status: 304 }))
    await pending

    expect(cards()).toHaveLength(1)
    expect(document.querySelector('.release-link').textContent).toBe('v3.0.0')
    expect(byId('loading').style.display).toBe('none')
    expect(byId('stats-container').style.display).toBe('block')
    expect(Number(localStorage.getItem(TIME_KEY))).toBeGreaterThan(1000)
    expect(byId('last-updated').textContent).not.toContain('1970')
  })

  test('renders only the new data when the refresh returns changes', async () => {
    seedCache([makeRelease('v1.0.0')], 1000)
    globalThis.fetch.mockResolvedValue(response([makeRelease('v2.0.0'), makeRelease('v1.0.0')]))

    await fetchStats()

    expect(cards()).toHaveLength(2)
    expect(document.querySelector('.release-link').textContent).toBe('v2.0.0')
    expect(JSON.parse(localStorage.getItem(CACHE_KEY))).toHaveLength(2)
  })

  test('falls back to stale data when the refresh fails', async () => {
    seedCache([makeRelease('v1.0.0')], 1000)
    globalThis.fetch.mockResolvedValue(response(null, { status: 429 }))
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => { })

    await fetchStats()

    expect(byId('error').style.display).toBe('none')
    expect(byId('loading').style.display).toBe('none')
    expect(document.querySelector('.release-link').textContent).toBe('v1.0.0')
    expect(warnSpy).toHaveBeenCalledWith(
      'Could not refresh GitHub stats, showing cached data:',
      'RATE_LIMIT'
    )
  })

  test('ignores an invalid cache and fetches', async () => {
    localStorage.setItem(CACHE_KEY, 'not-json')
    localStorage.setItem(TIME_KEY, String(Date.now()))
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => { })
    globalThis.fetch.mockResolvedValue(response([makeRelease('v2.0.0')]))

    await fetchStats()

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Invalid cache detected'))
    expect(document.querySelector('.release-link').textContent).toBe('v2.0.0')
  })

  test('continues when localStorage reads are denied', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => { })
    globalThis.fetch.mockResolvedValue(response([makeRelease('v1.0.0')]))

    await fetchStats()

    expect(warnSpy).toHaveBeenCalledWith('LocalStorage access denied or unavailable.')
    expect(document.querySelector('.release-link').textContent).toBe('v1.0.0')
  })

  test('continues when localStorage writes fail (quota exceeded)', async () => {
    const quotaError = new Error('QuotaExceededError')
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw quotaError })
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => { })
    globalThis.fetch.mockResolvedValue(response([makeRelease('v7.2.1')], { etag: 'e' }))

    await fetchStats()

    expect(warnSpy).toHaveBeenCalledWith('LocalStorage write failed:', quotaError)
    expect(document.querySelector('.release-link').textContent).toBe('v7.2.1')
  })
})

describe('fetchStats: errors', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => { })
  })

  test.each([
    [403, 'RATE_LIMIT', 'Rate limit exceeded'],
    [429, 'RATE_LIMIT', 'Rate limit exceeded'],
    [500, 'API_ERROR_500', 'Failed to load statistics.'],
  ])('HTTP %d shows the matching message', async (status, code, message) => {
    globalThis.fetch.mockResolvedValue(response(null, { status }))

    await fetchStats()

    expect(console.error).toHaveBeenCalledWith('Stats Fetch Error:', code)
    expect(byId('error').style.display).toBe('block')
    expect(byId('error').textContent).toContain(message)
    expect(byId('loading').style.display).toBe('none')
  })

  test('network failures show an offline message', async () => {
    globalThis.fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    await fetchStats()

    expect(byId('error').textContent).toContain('Network error')
  })

  test('aborts and reports a timeout when the request hangs', async () => {
    jest.useFakeTimers()
    globalThis.fetch.mockImplementation((url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => {
        const err = new Error('The operation was aborted')
        err.name = 'AbortError'
        reject(err)
      })
    }))

    const pending = fetchStats()
    jest.advanceTimersByTime(11000)
    await pending

    expect(console.error).toHaveBeenCalledWith('Stats Fetch Error:', 'TIMEOUT')
    expect(byId('error').textContent).toContain('Request timed out')
  })

  test('reports NO_DATA when the repository has no releases', async () => {
    globalThis.fetch.mockResolvedValue(response([]))

    await fetchStats()

    expect(console.error).toHaveBeenCalledWith('Stats Fetch Error:', 'NO_DATA')
    expect(byId('error').textContent).toContain('No releases were found')
  })

  test('reports an error when the API returns an unexpected payload', async () => {
    globalThis.fetch.mockResolvedValue(response({ message: 'oops' }))

    await fetchStats()

    expect(byId('error').textContent).toBe('Failed to load statistics.')
  })
})

describe('fetchStats: optional elements', () => {
  test('does not throw when UI elements are missing', async () => {
    ;['last-updated', 'loading', 'stats-container', 'total-downloads'].forEach(id => byId(id)?.remove())

    // Re-attach releases-list so renderStats can render cards without stats-container
    const list = document.createElement('div')
    list.id = 'releases-list'
    document.body.appendChild(list)

    globalThis.fetch.mockResolvedValue(response([makeRelease('v7.2.3')]))

    await expect(fetchStats()).resolves.toBeUndefined()

    expect(document.querySelector('.release-link')?.textContent).toBe('v7.2.3')
  })
  test('does not throw on errors when the error element is missing', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => { })
    byId('error').remove()
    byId('loading').remove()
    globalThis.fetch.mockResolvedValue(response(null, { status: 500 }))

    await expect(fetchStats()).resolves.toBeUndefined()
  })
})

describe('init', () => {
  test('starts the fetch before initializing the shared layout', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => { })
    globalThis.fetch.mockResolvedValue(response([]))

    const pending = init()
    await pending

    expect(utils.initCommonLayout).toHaveBeenCalledTimes(1)
    expect(globalThis.fetch.mock.invocationCallOrder[0])
      .toBeLessThan(utils.initCommonLayout.mock.invocationCallOrder[0])
  })
})

describe('localization (langchange)', () => {
  afterEach(() => {
    window.currentLang = 'en'
    delete window.translations
  })

  test('re-renders release cards and timestamps when language changes to zh', async () => {
    seedCache([makeRelease('v1.0.0', { prerelease: true })], Date.now())
    await init()

    window.currentLang = 'zh'
    window.translations = {
      'downloads.lastUpdated': '最后更新：',
      'downloads.badge.prerelease': '预发布',
      'downloads.label.downloads': '下载量：',
      'downloads.label.author': '作者：',
      'downloads.assetsHeading': '发布文件',
      'downloads.downloadsCountSuffix': '次下载',
    }
    window.dispatchEvent(new Event('langchange'))

    expect(document.querySelector('.badge.pre').textContent).toBe('预发布')
    expect(document.querySelector('.stat .label').textContent).toBe('下载量：')
    expect(document.querySelector('.assets-section h4').textContent).toBe('发布文件')
    expect(document.querySelector('.asset-downloads').textContent).toBe('1 次下载')
    expect(byId('last-updated').textContent).toMatch(/^最后更新：/)

    window.currentLang = 'fr'
    window.translations = {
      'downloads.lastUpdated': 'Dernière mise à jour :',
      'downloads.badge.prerelease': 'Préversion',
      'downloads.label.downloads': 'Téléchargements :',
      'downloads.label.author': 'Auteur :',
      'downloads.assetsHeading': 'Fichiers',
      'downloads.downloadsCountSuffix': 'téléchargements',
    }
    window.dispatchEvent(new Event('langchange'))

    expect(document.querySelector('.badge.pre').textContent).toBe('Préversion')
    expect(document.querySelector('.stat .label').textContent).toBe('Téléchargements :')
    expect(document.querySelector('.assets-section h4').textContent).toBe('Fichiers')
    expect(document.querySelector('.asset-downloads').textContent).toBe('1 téléchargements')
    expect(byId('last-updated').textContent).toMatch(/^Dernière mise à jour :/)
  })

  test('updates visible error message when language changes after a fetch error', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => { })
    globalThis.fetch.mockResolvedValue(response(null, { status: 429 }))

    await init()
    expect(byId('error').textContent).toContain('Rate limit exceeded')

    window.currentLang = 'zh'
    window.translations = {
      'downloads.error.rateLimit': '已超出 GitHub API 请求速率限制，请几分钟后再试。',
    }
    window.dispatchEvent(new Event('langchange'))

    expect(byId('error').textContent).toBe('已超出 GitHub API 请求速率限制，请几分钟后再试。')
  })
})

test('marks only the asset metadata with the highest download count as top-asset', () => {
    renderStats([
      makeRelease('v11.2', {
        assets: [
          { name: 'servy-11.2-arm64.zip', size: 50000000, download_count: 420, browser_download_url: '#' },
          { name: 'servy-11.2-x64-installer.exe', size: 130023424, download_count: 2133, browser_download_url: '#' },
          { name: 'servy-11.2-x64.zip', size: 52000000, download_count: 850, browser_download_url: '#' },
        ],
      }),
    ])

    const items = document.querySelectorAll('.asset-item')
    expect(items[0].querySelector('.asset-meta').classList.contains('top-asset')).toBe(false)
    expect(items[1].querySelector('.asset-meta').classList.contains('top-asset')).toBe(true)
    expect(items[1].querySelector('.asset-link').classList.contains('top-asset')).toBe(false)
    expect(items[2].querySelector('.asset-meta').classList.contains('top-asset')).toBe(false)
  })

  test('does not mark any asset as top-asset when all assets have zero downloads', () => {
    renderStats([
      makeRelease('v1.0.0', {
        assets: [
          { name: 'a.exe', size: 1024, download_count: 0, browser_download_url: '#' },
          { name: 'b.zip', size: 2048, download_count: 0, browser_download_url: '#' },
        ],
      }),
    ])

    expect(document.querySelectorAll('.asset-meta.top-asset')).toHaveLength(0)
  })

  test('marks tied top assets when multiple assets share the maximum download count', () => {
    renderStats([
      makeRelease('v1.0.0', {
        assets: [
          { name: 'a.exe', size: 1024, download_count: 100, browser_download_url: '#' },
          { name: 'b.zip', size: 2048, download_count: 100, browser_download_url: '#' },
          { name: 'c.sha256', size: 64, download_count: 10, browser_download_url: '#' },
        ],
      }),
    ])

    const items = document.querySelectorAll('.asset-item')
    expect(items[0].querySelector('.asset-meta').classList.contains('top-asset')).toBe(true)
    expect(items[1].querySelector('.asset-meta').classList.contains('top-asset')).toBe(true)
    expect(items[2].querySelector('.asset-meta').classList.contains('top-asset')).toBe(false)
  })
