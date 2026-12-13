import { describe, expect, it } from 'vitest'

import { throughShades } from './barColour'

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
