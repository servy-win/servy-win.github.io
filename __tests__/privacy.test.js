import { jest, describe, test, expect } from '@jest/globals'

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
