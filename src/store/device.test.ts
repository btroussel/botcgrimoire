import { browserFamily, browserName, deviceKind, shortVersion, systemFamily } from './device'

const agents = {
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.7339.122 Mobile/15E148 Safari/604.1',
  samsung: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0',
  firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:143.0) Gecko/20100101 Firefox/143.0',
  androidTablet: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  ipadDesktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  chromebook: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  unknown: 'SomethingNew/1.0',
}

describe('device', () => {
  test('the browser is named with its major version and system', () => {
    expect(browserName(agents.mac)).toBe('Chrome 157, macOS')
    expect(browserName(agents.iphone)).toBe('Safari 18, iOS')
    expect(browserName(agents.iphoneChrome)).toBe('Chrome 140, iOS')
    expect(browserName(agents.samsung)).toBe('Samsung Internet 28, Android')
    expect(browserName(agents.edge)).toBe('Edge 140, Windows')
    expect(browserName(agents.firefox)).toBe('Firefox 143, Linux')
    expect(browserName(agents.unknown)).toBe('SomethingNew/1.0')
  })

  test('the usage counts name only families, from their closed lists', () => {
    expect(Object.values(agents).map((agent) => browserFamily(agent)))
      .toEqual(['chrome', 'safari', 'chrome', 'samsung', 'edge', 'firefox', 'chrome', 'safari', 'chrome', 'other'])
    expect(Object.values(agents).map((agent) => systemFamily(agent)))
      .toEqual(['macos', 'ios', 'ios', 'android', 'windows', 'linux', 'android', 'macos', 'chromeos', 'other'])
    expect(Object.values(agents).map((agent) => deviceKind(agent)))
      .toEqual(['computer', 'phone', 'phone', 'phone', 'computer', 'computer', 'tablet', 'computer', 'computer', 'computer'])
  })

  test('an iPad asking for the desktop site is told apart by its touch screen', () => {
    expect(systemFamily(agents.ipadDesktop, 5)).toBe('ios')
    expect(deviceKind(agents.ipadDesktop, 5)).toBe('tablet')
    expect(deviceKind(agents.mac, 0)).toBe('computer')
  })

  test('the version is the first seven characters of the build the worker names', () => {
    expect(shortVersion('botc-grimoire-64d1dcc36328166d3161')).toBe('64d1dcc')
    expect(shortVersion('botc-grimoire-v2')).toBe('v2')
    expect(shortVersion('botc-grimoire-')).toBeUndefined()
    expect(shortVersion('another-cache')).toBeUndefined()
  })
})
