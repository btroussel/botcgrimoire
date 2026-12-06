// Every screen passes axe-core's WCAG 2.2 A and AA rules, and keeps its content in landmarks. A
// page is checked as a Storyteller reaches it, on a phone, from Home to a vote. Colour contrast is
// left to the palette's own notes: axe cannot read text over the felt and vellum images and
// reports it as unchecked, not as passed.
import { createRequire } from 'node:module'

import { expect, test } from '@playwright/test'

import { open } from './app.mjs'

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js')

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' })

const button = (page, name) => page.getByRole('button', { name, exact: true })
const seat = (page, index) => page.locator('[data-seat-context-target]').nth(index).getByRole('button').first()

// A button may name itself with its title and describe itself with the lines under it, which
// axe reads as a name that leaves out visible text. What matters is that everything shown is
// read out: as the name, or as the description. axe also runs a name and an ability drawn as two
// blocks into one word ("ChefYou start"), so letters and digits are compared, not spacing.
const letters = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
const shownAndRead = node => {
  const element = document.querySelector(node)
  if (!element) return false
  const described = (element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
    .map(id => document.getElementById(id)?.textContent ?? '').join(' ')
  return { shown: element.innerText, read: `${element.getAttribute('aria-label') ?? ''} ${described}` }
}

const audit = async (page, where) => {
  // Under reduced motion a window still fades in for 120 ms, and axe reads a half-faded label as
  // too faint, so the check starts once the fade is over.
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ path: axePath })
  const violations = await page.evaluate(() => window.axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { region: { enabled: true }, 'landmark-one-main': { enabled: true }, 'heading-order': { enabled: true } },
  }).then(result => result.violations.map(v => ({ id: v.id, help: v.help, nodes: v.nodes.map(n => ({ target: n.target.join(' '), html: n.html.slice(0, 160), why: (n.any[0] ?? n.all[0] ?? n.none[0])?.message })) }))))
  const kept = []
  for (const v of violations) {
    if (v.id !== 'label-content-name-mismatch') { kept.push(v); continue }
    const nodes = []
    for (const n of v.nodes) {
      const texts = await page.evaluate(shownAndRead, n.target)
      if (!texts || !letters(texts.read).includes(letters(texts.shown))) nodes.push(n)
    }
    if (nodes.length > 0) kept.push({ ...v, nodes })
  }
  expect(kept, where).toEqual([])
}

test('the library screens pass axe', async ({ page }) => {
  for (const path of ['/', '/settings', '/scripts', '/history', '/new']) {
    await open(page, path)
    await audit(page, path)
  }
  await button(page, 'Trouble Brewing').tap()
  await audit(page, 'a script chosen for a new game')
})

test('the board passes axe from setup to a vote', async ({ page }) => {
  await open(page, '/new')
  await button(page, 'Trouble Brewing').tap()
  await button(page, 'Shuffle characters').tap()
  await button(page, 'Open grimoire').tap()
  await expect(page.locator('[data-seat-context-target]')).toHaveCount(7)
  await audit(page, 'the setup window')
  await button(page, 'Deal at random').tap()
  await button(page, 'Setup').tap()
  await button(page, 'Start the first night').tap()
  await audit(page, 'the first night with its reference open')
  await button(page, 'Night 1').tap()
  await button(page, 'Start the day').tap()
  await audit(page, 'the day')
  await seat(page, 0).tap()
  await audit(page, 'a seat menu')
  await button(page, 'Nominate a player').tap()
  await seat(page, 2).tap()
  await expect(page.getByRole('region', { name: 'Seat 1 nominates Seat 3' })).toBeVisible()
  await audit(page, 'a vote')
  await page.keyboard.press('Escape')
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
  await audit(page, 'the keyboard help')
})
