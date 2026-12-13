import { describe, expect, it } from 'vitest'

import { throughShades } from './barColour'

describe('throughShades', () => {
  it('keeps the cloth when no shade is open', () => {
    expect(throughShades('#29101a', [])).toBe('#29101a')
  })
  it('darkens the cloth under a black shade by its opacity', () => {
    expect(throughShades('#29101a', ['rgba(0, 0, 0, 0.5)'])).toBe('#15080d')
  })
  it('stacks shades from the bottom one up', () => {
    expect(throughShades('#ffffff', ['rgba(0, 0, 0, 0.5)', 'rgba(0, 0, 0, 0.5)'])).toBe('#404040')
  })
  it('ignores a colour it cannot read', () => {
    expect(throughShades('#29101a', ['transparent'])).toBe('#29101a')
  })
})
