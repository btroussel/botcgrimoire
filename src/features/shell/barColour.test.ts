import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { keepsOneBar, phoneBar, throughShades } from './barColour'

describe('keepsOneBar', () => {
  const android = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36'
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1'
  it('holds for the installed app on Android only', () => {
    expect(keepsOneBar(android, true)).toBe(true)
    expect(keepsOneBar(android, false)).toBe(false)
    expect(keepsOneBar(iphone, true)).toBe(false)
  })
  it('is the colour the manifest gives the phone for that bar', () => {
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { theme_color: string; background_color: string }
    expect(manifest.theme_color).toBe(phoneBar)
    expect(manifest.background_color).toBe(phoneBar)
  })
})

describe('throughShades', () => {
  const shade = { colour: 'rgba(0, 0, 0, 0.5)', opacity: 1 }
  it('keeps the cloth when no shade is open', () => {
    expect(throughShades('#29101a', [])).toBe('#29101a')
  })
  it('darkens the cloth under a black shade by its opacity', () => {
    expect(throughShades('#29101a', [shade])).toBe('#15080d')
  })
  it('follows a shade halfway through its fade', () => {
    expect(throughShades('#ffffff', [{ ...shade, opacity: 0.5 }])).toBe('#bfbfbf')
  })
  it('stacks shades from the bottom one up', () => {
    expect(throughShades('#ffffff', [shade, shade])).toBe('#404040')
  })
  it('ignores a colour it cannot read', () => {
    expect(throughShades('#29101a', [{ colour: 'transparent', opacity: 1 }])).toBe('#29101a')
  })
})
