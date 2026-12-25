import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import {
  scrubErrorMessage, usageCounters,
} from './usageProtocol'

describe('scrubErrorMessage', () => {

  it('drops text that may have been typed', () => {
    expect(scrubErrorMessage('Unexpected token \'A\', "Alice is the Imp" is not valid JSON')).toBe('Unexpected token \'...\', "..." is not valid JSON')
    expect(scrubErrorMessage('No script named "Bob\'s homebrew"')).toBe('No script named "..."')
    expect(scrubErrorMessage("Failed to execute 'querySelector' on 'Document': '#Alice & Bob' is not a valid selector."))
      .toBe("Failed to execute 'querySelector' on 'Document': '...' is not a valid selector.")
    expect(scrubErrorMessage("Cannot read properties of undefined (reading 'Alice is evil')")).toBe("Cannot read properties of undefined (reading '...')")
  })
})

describe('readUsage', () => {

  // CONTRIBUTING.md: anything newly counted is added to the privacy page in the same change.
  it('has every counter on the privacy page, and no other there', () => {
    const page = readFileSync(new URL('../../PRIVACY.md', import.meta.url), 'utf8')
    const listed = [...page.matchAll(/^\| `([a-zA-Z.]+)` \|/gm)].map((row) => row[1])
    expect([...listed].sort()).toEqual([...usageCounters].sort())
  })
})
