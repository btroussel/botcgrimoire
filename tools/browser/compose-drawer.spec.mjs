import { expect, test } from '@playwright/test'

import { open } from './app.mjs'
import { stringsIn } from './locales.mjs'

test.use({ serviceWorkers: 'block', viewport: { width: 412, height: 915 }, hasTouch: true })

const drawer = page => page.locator('#script-character-picker').getByRole('region', { name: 'Add characters', exact: true })
const box = page => drawer(page).evaluate(element => { const { top, height } = element.getBoundingClientRect(); return { top: Math.round(top), height: Math.round(height) } })
// The drawer slides between stops, so a height is read once two looks a frame or more apart agree.
const settled = async page => {
  let last = await box(page)
  for (;;) {
    await page.waitForTimeout(120)
    const next = await box(page)
    if (next.height === last.height) return next
    last = next
  }
}

// The list opens at its top: scrolled to the start, its first character clear of the pinned search
// and filters above it.
const listAtTop = async page => {
  const picker = page.locator('#script-character-picker')
  const first = picker.getByRole('checkbox').first()
  const filters = await picker.getByRole('combobox', { name: 'Character type', exact: true }).evaluate(element => element.getBoundingClientRect().bottom)
  expect(await first.evaluate(element => element.getBoundingClientRect().top)).toBeGreaterThanOrEqual(filters)
  return first
}

const editCopy = async page => {
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Open Trouble Brewing', exact: true }).click()
  await page.getByRole('button', { name: 'Edit a copy', exact: true }).click()
}

test('a blank script opens the catalogue halfway and leaves room to type the script name', async ({ page }) => {
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Compose a script', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Compose a script', exact: true })).toBeVisible()
  const bar = page.getByRole('button', { name: 'Add characters', exact: true })
  await expect(bar).toHaveAttribute('aria-expanded', 'true')
  const half = await settled(page)
  expect(Math.abs(half.top - half.height)).toBeLessThanOrEqual(1)
  await expect(page.getByRole('textbox', { name: 'Search characters', exact: true })).not.toBeFocused()
  const name = page.getByRole('textbox', { name: 'Script name', exact: true })
  await name.fill('Moonlight')
  // With the keyboard up, the drawer must not leap to full height over the field being edited.
  await page.setViewportSize({ width: 412, height: 420 })
  await expect(bar).toHaveAttribute('aria-expanded', 'false')
  await expect(name).toBeFocused()
  await expect(name).toHaveValue('Moonlight')
  await page.setViewportSize({ width: 412, height: 915 })
  await expect(bar).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(bar).toBeFocused()
  await page.getByRole('textbox', { name: 'Author', exact: true }).fill('Storyteller')
  await expect(bar).toHaveAttribute('aria-expanded', 'false')
})

test('a new script on a wide screen starts beside the catalogue without focusing its search', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Compose a script', exact: true }).click()
  const search = page.getByRole('textbox', { name: 'Search characters', exact: true })
  await expect(search).toBeVisible()
  await expect(search).not.toBeFocused()
  const sheet = await page.locator('#script-sheet').boundingBox()
  expect((await search.boundingBox()).x).toBeGreaterThan(sheet.x + sheet.width)
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(search).toHaveCount(0)
  const openCatalogue = page.getByRole('button', { name: 'Add characters', exact: true })
  await expect(openCatalogue).toBeFocused()
  await openCatalogue.press('Enter')
  await expect(search).toBeFocused()
})

test('the phone catalogue rests at the foot and reaches every stop by tap and by key', async ({ page }) => {
  await editCopy(page)
  const bar = page.getByRole('button', { name: 'Add characters', exact: true })
  const search = page.getByRole('textbox', { name: 'Search characters', exact: true })
  await expect(bar).toHaveAttribute('aria-expanded', 'false')
  await expect(bar).toHaveAccessibleDescription('Still needed: Demons 3')
  const closed = await settled(page)

  // Half leaves the sheet above it readable, and a character added there shows on the sheet.
  await bar.click()
  await expect(bar).toHaveAttribute('aria-expanded', 'true')
  const half = await settled(page)
  expect(half.height).toBeGreaterThan(closed.height * 3)
  await expect(bar).toHaveAccessibleDescription('Still needed: Demons 3')
  await expect(await listAtTop(page)).toHaveAccessibleName('Add Steward')
  await page.getByRole('checkbox', { name: 'Add Clockmaker', exact: true }).click()
  await expect.poll(() => page.locator('#script-sheet-row-clockmaker').evaluate(row => row.getBoundingClientRect().bottom)).toBeLessThanOrEqual(half.top)

  // A second tap, or the search, goes full and stops under the toolbar, where Save stays in reach.
  await bar.click()
  const toolbar = await page.locator('#script-sheet-toolbar').evaluate(element => Math.round(element.getBoundingClientRect().bottom))
  expect((await settled(page)).top).toBe(toolbar)
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  expect((await settled(page)).height).toBe(closed.height)
  await expect(bar).toBeFocused()

  await bar.press('ArrowUp')
  expect((await settled(page)).height).toBe(half.height)
  await search.focus()
  expect((await settled(page)).top).toBe(toolbar)
  await page.keyboard.press('Escape')
  expect((await settled(page)).height).toBe(closed.height)
  // While closed, nothing under the bar takes focus.
  await expect(search).not.toBeFocused()
  expect(await search.evaluate(element => element.closest('[inert]') !== null)).toBe(true)

  // A band's add control opens the list on its team, at that team's top.
  await page.getByRole('button', { name: 'Add Minions', exact: true }).click()
  await settled(page)
  await expect(page.getByRole('combobox', { name: 'Character type', exact: true })).toHaveValue('minion')
  await expect(await listAtTop(page)).toHaveAccessibleName('Add Mezepheles')
})

test('on a phone on its side the catalogue has no half: a tap opens it full', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 })
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Compose a script', exact: true }).click()
  const bar = page.getByRole('button', { name: 'Add characters', exact: true })
  await expect(bar).toHaveAttribute('aria-expanded', 'false')
  const closed = await settled(page)
  await bar.click()
  const toolbar = await page.locator('#script-sheet-toolbar').evaluate(element => Math.round(element.getBoundingClientRect().bottom))
  expect((await settled(page)).top).toBe(toolbar)
  await bar.press('ArrowDown')
  expect((await settled(page)).height).toBe(closed.height)
})

test('the French filters leave a character to tap in the half drawer on a small phone', async ({ page }) => {
  const { common, scripts } = stringsIn('fr')
  await page.setViewportSize({ width: 320, height: 568 })
  await open(page, '/fr')
  await page.getByRole('button', { name: common.scripts, exact: true }).click()
  await page.getByRole('button', { name: scripts.compose, exact: true }).click()
  await expect(page.getByRole('button', { name: scripts.saveScript, exact: true })).toHaveText(common.save)
  await expect(page.getByRole('button', { name: scripts.addCharacters, exact: true })).toHaveAttribute('aria-expanded', 'true')
  const first = page.locator('#script-character-picker').getByRole('checkbox').first()
  await expect(first).toBeInViewport({ ratio: 0.5 })
})

test('on a 320 by 568 phone, ticking characters never moves the drawer off half', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await editCopy(page)
  await page.getByRole('button', { name: 'Add characters', exact: true }).click()
  const half = await settled(page)
  // Unticking changes what the bar's line says, and so how it wraps; the stop stays.
  const picker = page.locator('#script-character-picker')
  for (const name of ['Remove Butler', 'Remove Poisoner', 'Add Butler']) {
    await picker.getByRole('checkbox', { name, exact: true }).click()
    expect(await settled(page)).toEqual(half)
  }
})

test('a character added back from the catalogue leaves the Undo line', async ({ page }) => {
  await editCopy(page)
  await page.getByRole('button', { name: 'Remove Empath', exact: true }).click()
  await expect(page.locator('#script-sheet-undo')).toContainText('Empath removed')
  await page.getByRole('button', { name: 'Add characters', exact: true }).click()
  await page.locator('#script-character-picker').getByRole('checkbox', { name: 'Add Empath', exact: true }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page.locator('#script-sheet-undo')).toHaveCount(0)
})

test('two quick taps on the crosses lose nothing: one Undo puts both back in their places', async ({ page }) => {
  await editCopy(page)
  const order = () => page.locator('#script-sheet-team-townsfolk [id^="script-sheet-name-"]').allInnerTexts()
  const before = await order()
  // The second tap lands where the first did, on the cross that slid up under it.
  const cross = await page.getByRole('button', { name: 'Remove Empath', exact: true }).boundingBox()
  await page.mouse.click(cross.x + cross.width / 2, cross.y + cross.height / 2)
  await expect(page.getByRole('button', { name: 'Remove Empath', exact: true })).toHaveCount(0)
  await page.mouse.click(cross.x + cross.width / 2, cross.y + cross.height / 2)
  await expect(page.locator('#script-sheet-undo')).toContainText('Empath and Fortune Teller removed')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.locator('#script-sheet-undo')).toHaveCount(0)
  expect(await order()).toEqual(before)
})

test('a keyboard removal keeps focus in the list, and Undo waits while it has focus', async ({ page }) => {
  await editCopy(page)
  await page.getByRole('button', { name: 'Remove Chef', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Remove Investigator', exact: true })).toBeFocused()
  const undo = page.getByRole('button', { name: 'Undo', exact: true })
  await undo.focus()
  // Longer than the line stays on its own.
  await page.waitForTimeout(6000)
  await expect(undo).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('#script-sheet-undo')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Remove Chef', exact: true })).toBeFocused()
})

test('Save is ink while there is something to save, and an outline once the script is saved as it stands', async ({ page }) => {
  await editCopy(page)
  const save = page.getByRole('button', { name: 'Save script', exact: true })
  const ink = () => save.evaluate(element => getComputedStyle(element).backgroundColor)
  // A copy has no saved script behind it yet, so it starts with something to save.
  const filled = await ink()
  await save.click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect.poll(ink).not.toBe(filled)

  await page.getByRole('button', { name: 'Remove Empath', exact: true }).click()
  await expect.poll(ink).toBe(filled)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect.poll(ink).not.toBe(filled)
})
