import { jest, describe, test, expect, beforeAll, beforeEach, afterEach } from '@jest/globals'

jest.unstable_mockModule('../src/js/utils.js', () => ({
  initCommonLayout: jest.fn(),
  initCopyrightYear: jest.fn(),
  initHeaderHamburger: jest.fn(),
  initToggleDarkMode: jest.fn(),
  initBackToTop: jest.fn(),
  initCookieNotice: jest.fn(),
}))

const utils = await import('../src/js/utils.js')

describe('Privacy Page Logic (privacy.js)', () => {
  test('calls initCommonLayout once when the module loads', async () => {
    utils.initCommonLayout.mockClear()

    await import('../src/js/privacy.js')

    expect(utils.initCommonLayout).toHaveBeenCalledTimes(1)
  })
})

describe('Last updated date', () => {
  let privacy
  let warnSpy

  const mockFetch = (impl) => {
    globalThis.fetch = jest.fn(impl)
  }

  beforeAll(async () => {
    privacy = await import('../src/js/privacy.js')
  })

  beforeEach(() => {
    document.body.innerHTML = '<p id="privacy-last-updated" hidden></p>'
    window.translations = { 'privacy.lastUpdated': 'Last updated: {date}' }
    window.currentLang = 'en'
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    warnSpy.mockRestore()
    delete globalThis.fetch
  })

  test('renders the localized date from privacy.json', async () => {
    mockFetch(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ lastUpdated: '2026-12-05' }) }))

    await privacy.loadLastUpdated()

    const el = document.getElementById('privacy-last-updated')
    expect(globalThis.fetch).toHaveBeenCalledWith('/privacy.json')
    expect(el.hidden).toBe(false)
    expect(el.textContent).toBe('Last updated: December 5, 2026')
  })

  test('re-renders in the new language on langchange', async () => {
    mockFetch(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ lastUpdated: '2026-12-05' }) }))
    await privacy.loadLastUpdated()

    window.currentLang = 'fr'
    window.translations = { 'privacy.lastUpdated': 'Dernière mise à jour : {date}' }
    window.dispatchEvent(new CustomEvent('langchange'))

    expect(document.getElementById('privacy-last-updated').textContent)
      .toBe('Dernière mise à jour : 5 décembre 2026')
  })

  test('keeps the element hidden when privacy.json cannot be loaded', async () => {
    mockFetch(() => Promise.resolve({ ok: false, status: 404 }))

    await privacy.loadLastUpdated()

    expect(document.getElementById('privacy-last-updated').hidden).toBe(true)
  })

  test('keeps the element hidden when the date is invalid', async () => {
    mockFetch(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ lastUpdated: 'not-a-date' }) }))

    await privacy.loadLastUpdated()

    expect(document.getElementById('privacy-last-updated').hidden).toBe(true)
  })
})
