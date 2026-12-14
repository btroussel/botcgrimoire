import { expect, test } from '@playwright/test'

import { open } from './app.mjs'
import { editionName, longestIn, stringsIn } from './locales.mjs'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })

test('mobile edge controls do not enlarge the page or allow zooming below its fitted size', async ({ page, context }) => {
  await open(page, '/new')
  await page.getByRole('button', { name: 'Trouble Brewing', exact: true }).click()
  await page.getByRole('button', { name: 'Open grimoire', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Setup', exact: true })).toBeVisible()

  const expectFitted = async () => {
    const { width, height } = page.viewportSize()
    await expect.poll(() => page.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
    }))).toEqual({ width, height, scrollWidth: width, scrollHeight: height })
  }

  // The closed drawer's hidden resize handle still sits past the right edge, and bringing it into
  // view scrolls nothing: the board stays where it was.
  await expectFitted()
  const setup = page.getByRole('button', { name: 'Setup', exact: true })
  const placed = await setup.boundingBox()
  await page.getByRole('separator').evaluate(handle => handle.scrollIntoView({ inline: 'end' }))
  expect(await setup.boundingBox()).toEqual(placed)
  // It takes no taps while the drawer is closed, so the tab's own edge opens its reference.
  const firstNight = page.getByRole('button', { name: 'First night', exact: true })
  const edge = await firstNight.boundingBox()
  await page.touchscreen.tap(edge.x + edge.width - 3, edge.y + edge.height / 2)
  await expect(firstNight).toHaveAttribute('aria-expanded', 'true')
  await firstNight.tap()
  await expect(firstNight).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Characters', exact: true }).click()
  await expectFitted()
  await page.getByRole('button', { name: 'Characters', exact: true }).click()
  await expectFitted()
  await page.setViewportSize({ width: 844, height: 390 })
  await expectFitted()
  await page.setViewportSize({ width: 390, height: 844 })
  await expectFitted()

  const session = await context.newCDPSession(page)
  await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 })
  await expect.poll(() => page.evaluate(() => visualViewport.scale)).toBe(2)
  await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 0.5 })
  await expect.poll(() => page.evaluate(() => visualViewport.scale)).toBe(1)
  await expectFitted()
})

test('the phase control on the status plaque stays reachable over the night reference', async ({ page }) => {
  await open(page, '/new')
  await page.getByRole('button', { name: 'Trouble Brewing', exact: true }).click()
  await page.getByRole('button', { name: 'Shuffle characters', exact: true }).click()
  await page.getByRole('button', { name: 'Open grimoire', exact: true }).click()
  await page.getByRole('button', { name: 'Deal at random', exact: true }).click()
  await page.getByRole('button', { name: 'Setup', exact: true }).tap()
  await page.getByRole('button', { name: 'Start the first night', exact: true }).tap()
  // Entering the night opens its reference, which reaches the board's foot beneath the plaque.
  await expect(page.getByRole('button', { name: 'First night', exact: true })).toHaveAttribute('aria-expanded', 'true')

  for (const [night, viewport] of [[1, { width: 390, height: 844 }], [2, { width: 844, height: 390 }]]) {
    await page.setViewportSize(viewport)
    const phase = page.getByRole('button', { name: `Night ${night}`, exact: true })
    await expect(phase).toBeInViewport({ ratio: 1 })
    await phase.tap()
    await expect(phase).toHaveAttribute('aria-expanded', 'true')
    const startDay = page.getByRole('button', { name: 'Start the day', exact: true })
    await expect(startDay).toBeInViewport({ ratio: 1 })
    await startDay.tap()
    const day = page.getByRole('button', { name: `Day ${night}`, exact: true })
    await day.tap()
    await page.getByRole('button', { name: 'Start the next night', exact: true }).tap()
    await expect(page.getByRole('button', { name: 'Other nights', exact: true })).toHaveAttribute('aria-expanded', 'true')
  }
})

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a tap on a compact night row unfolds its text in place, its filter keeps its own taps, and a seat answers at once', async ({ page }) => {
    await open(page, '/new')
    await page.getByRole('button', { name: 'Trouble Brewing', exact: true }).click()
    // The bag is chosen, not shuffled: a shuffle can hold the Drunk, who sits under a reminder of
    // its own, and a seat with two reminders folds them into a stack that a tap opens first.
    for (const name of ['Chef', 'Empath', 'Monk', 'Slayer', 'Mayor', 'Poisoner', 'Imp']) await page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('button', { name: 'Open grimoire', exact: true }).click()
    await page.getByRole('button', { name: 'Deal at random', exact: true }).click()
    await page.getByRole('button', { name: 'Setup', exact: true }).tap()
    await page.getByRole('button', { name: 'Start the first night', exact: true }).tap()
    const tab = page.getByRole('button', { name: 'First night', exact: true })
    const paper = page.getByRole('region', { name: 'First night', exact: true })
    const width = async () => Math.round((await paper.boundingBox())?.width ?? 0)
    await expect.poll(width).toBe(168)

    // The filter's word is what a finger lands on, not its hidden radio.
    await paper.getByText('All', { exact: true }).tap()
    await expect(page.getByRole('radio', { name: 'All', exact: true })).toBeChecked()
    expect(await width()).toBe(168)

    // No row is marked until a tap. The text then opens under the name, the row lies under the
    // wash and the paper stays where it is.
    const dusk = paper.getByRole('button', { name: 'Dusk', exact: true })
    const instruction = paper.getByText('Start the Night Phase.', { exact: true })
    await expect(instruction).toHaveCount(1)
    await expect(paper.locator('[aria-current]')).toHaveCount(0)
    await paper.getByText('Dusk', { exact: true }).tap()
    await expect(dusk).toHaveAttribute('aria-expanded', 'true')
    await expect(dusk).toHaveAttribute('aria-current', 'true')
    await expect(instruction).toHaveCount(2)
    expect(await width()).toBe(168)

    // The characters keep a row of their own, one at a time, and the night keeps its place.
    await page.getByRole('button', { name: 'Characters', exact: true }).tap()
    const characters = page.getByRole('region', { name: 'Trouble Brewing', exact: true })
    const washerwoman = characters.getByRole('button', { name: 'Washerwoman', exact: true })
    const librarian = characters.getByRole('button', { name: 'Librarian', exact: true })
    await expect(characters.locator('[aria-current]')).toHaveCount(0)
    await washerwoman.tap()
    await expect(washerwoman).toHaveAttribute('aria-current', 'true')
    await librarian.tap()
    await expect(librarian).toHaveAttribute('aria-expanded', 'true')
    await expect(characters.locator('[aria-current]')).toHaveCount(1)
    await tab.tap()
    await expect(dusk).toHaveAttribute('aria-current', 'true')

    // A second tap folds the text and takes the wash away.
    await dusk.tap()
    await expect(dusk).toHaveAttribute('aria-expanded', 'false')
    await expect(paper.locator('[aria-current]')).toHaveCount(0)
    await expect(instruction).toHaveCount(1)
    expect(await width()).toBe(168)

    // A player's name puts the paper away and focuses their token without opening its menu.
    await paper.getByText('In play', { exact: true }).tap()
    const role = paper.getByText('Poisoner', { exact: true })
    const find = paper.getByRole('button', { name: /^Find Seat \d+ on the board$/ }).first()
    const player = await find.innerText()
    const title = await role.boundingBox()
    const name = await find.getByText(player, { exact: true }).boundingBox()
    const art = await paper.locator('img').evaluateAll((images, top) =>
      images.map(image => image.getBoundingClientRect()).find(rect => rect.top === top)?.height, title.y)
    expect(title.height).toBe(art / 2)
    expect(name.height).toBe(art / 2)
    expect(name.x).toBe(title.x)
    expect(name.y).toBe(title.y + title.height)
    // The title reads the instruction. A finger one line lower finds the seat.
    await page.touchscreen.tap(title.x + 12, title.y + title.height / 2)
    await expect(paper.getByRole('button', { name: 'Poisoner', exact: true })).toHaveAttribute('aria-expanded', 'true')
    await page.touchscreen.tap(name.x + 12, name.y + name.height / 2)
    await expect(tab).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('[data-seat-context-target]').nth(Number(player.split(' ')[1]) - 1).getByRole('button').first()).toBeFocused()
    await expect(page.locator('[data-seat-menu]')).toHaveCount(0)
    await tab.tap()

    // A seat beside the paper answers the first tap, and the drawer steps aside for its menu.
    const seat = page.locator('[data-seat-context-target]').nth(6)
    await seat.getByRole('button').first().tap()
    await expect(page.getByRole('group', { name: 'Seat 7', exact: true })).toBeVisible()
    await expect(tab).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('group', { name: 'Seat 7', exact: true })).toBeVisible()

    // A tap on a reminder takes it off, so with the paper out it only puts the paper away.
    await page.getByRole('button', { name: 'Add a reminder', exact: true }).tap()
    await page.getByRole('dialog').getByRole('button', { name: /, / }).first().tap()
    const chip = seat.locator('[data-chip] [role="button"]')
    await expect(chip).toHaveCount(1)
    await tab.tap()
    await expect(tab).toHaveAttribute('aria-expanded', 'true')
    await chip.tap()
    await expect(tab).toHaveAttribute('aria-expanded', 'false')
    await expect(chip).toHaveCount(1)
  })
})

// Run in the language whose Home labels run longest; shorter labels fit where these do.
const homeLabels = locale => {
  const { common } = stringsIn(locale)
  return [common.resumeGame, common.newGame, common.scripts, common.history, common.settings]
}
const homeLocale = longestIn(homeLabels)

test.describe(`${homeLocale} Home`, () => {
  test.use({ locale: homeLocale })

  test('keeps every action on the shortest windows without scrolling, with a game to resume', async ({ page }) => {
    const { setup } = stringsIn(homeLocale)
    const [resume, ...others] = homeLabels(homeLocale)
    await open(page, '/new')
    for (const name of [editionName(homeLocale, 'tb', 'Trouble Brewing'), setup.shuffleBag, setup.manualOpen, setup.dealRandom]) {
      await page.getByRole('button', { name, exact: true }).click()
    }
    await expect(page.locator('[data-seat-context-target]')).toHaveCount(7)
    // A phone on its side, and a small phone in portrait under its browser bars.
    for (const viewport of [{ width: 568, height: 320 }, { width: 320, height: 460 }]) {
      await page.setViewportSize(viewport)
      await open(page, '/')
      // Each action sits wholly inside the window, so none needs a scroll. Resume's name carries
      // the game after its label.
      for (const action of [page.getByRole('button', { name: new RegExp(`^${resume}, `) }),
        ...others.map(name => page.getByRole('button', { name, exact: true }))]) {
        await expect(action).toBeInViewport({ ratio: 1 })
        // A box placed at a fractional offset can measure 43.99998, which is still 44 on screen.
        expect(Math.round((await action.boundingBox()).height)).toBeGreaterThanOrEqual(44)
      }
      // What's new sits in a corner, out of the column, and covers none of the actions.
      const news = page.getByRole('button', { name: stringsIn(homeLocale).home.news, exact: true })
      await expect(news).toBeInViewport({ ratio: 1 })
      const corner = await news.boundingBox()
      for (const action of await page.getByRole('button').all()) {
        if (!(await action.isVisible())) continue
        const box = await action.boundingBox()
        if ((await action.getAttribute('aria-label')) === stringsIn(homeLocale).home.news) continue
        const apart = box.x >= corner.x + corner.width || corner.x >= box.x + box.width || box.y >= corner.y + corner.height || corner.y >= box.y + box.height
        expect(apart, await action.getAttribute('aria-label')).toBe(true)
      }
    }
  })
})

// Chrome on Android would draw a covering page under the gesture bar and misreport the view above
// its keyboard, so only the other platforms ask to cover the screen.
const viewportMeta = page => page.locator('meta[name="viewport"]').getAttribute('content')

test('the page asks to cover the whole screen', async ({ page }) => {
  await open(page, '/')
  expect(await viewportMeta(page)).toContain('viewport-fit=cover')
})

test.describe('on Android', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' })

  test('the page does not ask to cover the screen, and keeps the rest of its viewport', async ({ page }) => {
    await open(page, '/')
    expect(await viewportMeta(page)).toBe('width=device-width, initial-scale=1, minimum-scale=1, interactive-widget=resizes-visual')
  })

  // Chrome paints the bar under the installed app with the manifest's colour, whatever the theme,
  // and the bar under a tab with the page's own background.
  const foot = page => page.locator('.felt-edges').first().evaluate(edges => getComputedStyle(edges).backgroundImage.match(/rgb\([^)]+\)\)$/)?.[0])

  test('a tab sinks into the chosen cloth at its foot', async ({ page }) => {
    await open(page, '/settings')
    await page.getByRole('radio', { name: 'The bell tower' }).check()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect.poll(() => foot(page)).toBe('rgb(16, 21, 46))')
  })

  test('the installed app sinks into the colour of its bar, whatever the theme', async ({ page }) => {
    await page.addInitScript(() => {
      const matchMedia = window.matchMedia.bind(window)
      window.matchMedia = query => query === '(display-mode: browser)' ? { ...matchMedia(query), matches: false } : matchMedia(query)
    })
    const { theme_color: bar } = await (await page.request.get('/manifest.webmanifest')).json()
    expect(bar).toBe('#0c0a10')
    await open(page, '/settings')
    await page.getByRole('radio', { name: 'The bell tower' }).check()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect.poll(() => foot(page)).toBe('rgb(12, 10, 16))')
  })
})

test('the script and print preview fill the phone while their controls clear the notch', async ({ page, context }) => {
  const session = await context.newCDPSession(page)
  const safe = insets => session.send('Emulation.setSafeAreaInsetsOverride', { insets })
  const press = name => page.getByRole('button', { name, exact: true }).click()
  await safe({ top: 59, bottom: 34 })
  await open(page, '/scripts')
  const header = async selector => {
    const bar = page.locator(selector)
    await expect.poll(async () => (await bar.locator('.frieze').boundingBox())?.y).toBe(0)
    await expect.poll(async () => (await bar.getByRole('button').first().boundingBox())?.y).toBeGreaterThanOrEqual(59)
  }
  await press('Open Trouble Brewing')
  await header('#script-sheet-toolbar')
  await press('Print')
  await header('.print-bar')
  const workspace = await page.locator('.print-workspace').boundingBox()
  expect(workspace.y + workspace.height).toBeCloseTo(844)
  await page.keyboard.press('Escape')
  await press('Edit a copy')
  await header('#script-sheet-toolbar')
  await safe({ left: 47, right: 47, top: 0, bottom: 21 })
  await page.setViewportSize({ width: 844, height: 390 })
  const bar = page.locator('#script-sheet-toolbar')
  await expect.poll(async () => (await bar.locator('.frieze').boundingBox())?.width).toBe(844)
  await expect.poll(async () => (await bar.getByRole('button').first().boundingBox())?.x).toBeGreaterThanOrEqual(47)
  await expect.poll(async () => (await page.locator('#script-sheet-scroll').boundingBox())?.width).toBe(750)
})

test('the phone colour follows the shade through a fade and back to the chosen cloth', async ({ page }) => {
  const colour = page.locator('meta[name=theme-color]')
  const press = name => page.getByRole('button', { name, exact: true }).click()
  await open(page, '/settings')
  await page.getByRole('radio', { name: 'The bell tower' }).check()
  await press('Back')
  await expect(colour).toHaveAttribute('content', '#10152e')
  await press('About this app')
  await expect(colour).toHaveAttribute('content', '#080b17')
  await page.keyboard.press('Escape')
  await expect(colour).toHaveAttribute('content', '#10152e')
  await press('New game')
  await press('Trouble Brewing')
  await press('Shuffle characters')
  await press('Open grimoire')
  await expect(colour).toHaveAttribute('content', '#0a0e1e')
  await press('Deal at random')
  await expect(colour).toHaveAttribute('content', '#10152e')
  await press('More')
  await press('End game')
  await expect(colour).toHaveAttribute('content', '#0b070c')
  // A focusable backdrop puts WebKit's blue focus ring around the entire phone.
  await expect(page.getByRole('dialog', { name: 'End game' }).getByRole('button', { name: 'Close' })).toBeFocused()
  await press('Good wins')
  await expect(colour).toHaveAttribute('content', '#10152e')
})
