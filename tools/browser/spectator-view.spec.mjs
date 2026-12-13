import { expect, test } from '@playwright/test'

import { front, open } from './app.mjs'

test.use({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce' })

const button = (page, name) => page.getByRole('button', { name, exact: true })
const seat = (page, index) => page.locator('[data-seat-context-target]').nth(index).getByRole('button').first()
const seatLabels = page => page.locator('[data-seat-context-target]').evaluateAll(seats =>
  seats.map(seat => seat.querySelector('[aria-label]')?.getAttribute('aria-label')))

// The town in a second window, which the Storyteller opens for the table from the window that
// shares it. It follows the game as it is played with no network, and shows nothing the table
// does not know until the Storyteller turns the grimoire up.
test('the town in a second window follows the game, hides every character, and shows each token as it is revealed', async ({ page, context }) => {
  await open(page, '/new')
  await button(page, 'Trouble Brewing').click()
  await button(page, 'Shuffle characters').click()
  await button(page, 'Open grimoire').click()
  await button(page, 'Deal at random').click()
  await expect(page.locator('[data-seat-context-target]')).toHaveCount(7)
  const dealt = await seatLabels(page)
  // The Demon's bluffs, saved on the Storyteller's tray.
  const tray = page.getByRole('region', { name: "Demon's Bluffs" })
  await tray.getByRole('button').first().click()
  await button(page, 'Shuffle bluffs').click()
  await button(page, 'Save').click()
  const bluffs = await tray.getByRole('button').evaluateAll(wells => wells.map(well => well.getAttribute('aria-label').replace(/^Bluff: /, '')))
  expect(bluffs).toHaveLength(3)

  // Opened once a game, so it is in More and not at the edge, in the window that shares the town.
  await expect(button(page, 'Share the town')).toHaveCount(0)
  await button(page, 'More').click()
  await button(page, 'Share the town').click()
  const opened = context.waitForEvent('page')
  await button(page, 'Open a window').click()
  const spectators = await opened
  await front(page)
  await expect(page.getByRole('dialog', { name: 'Share the town' })).toHaveCount(0)
  // This window needs no relay, so the town is left unshared and the second window alone watches.
  await button(page, 'More').click()
  await button(page, 'Share the town').click()
  await button(page, 'Stop sharing').click()
  await page.getByRole('dialog', { name: 'Share the town' }).getByRole('button', { name: 'Stop sharing', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Share the town' })).toHaveCount(0)
  // A window opened by the app, so it waits for the app the way `open` does.
  await expect(spectators.locator('#root')).toHaveAttribute('data-hydrated')
  expect(new URL(spectators.url()).searchParams.get('view')).toBe('spectator')
  await expect(spectators.locator('[data-seat-context-target]')).toHaveCount(7)
  // Only names: no character, in a label or anywhere on the page, and no seat to tap. The bluffs
  // are three empty wells.
  expect(await seatLabels(spectators)).toEqual(Array.from({ length: 7 }, (_, i) => `Seat ${i + 1}`))
  const characters = dealt.map(label => label.split(', ')[1])
  const text = await spectators.locator('body').innerText()
  for (const character of [...characters, ...bluffs]) expect(text).not.toContain(character)
  await expect(spectators.locator('[data-seat-context-target]').getByRole('button')).toHaveCount(0)
  const theirTray = spectators.getByRole('region', { name: "Demon's Bluffs" })
  await expect(theirTray).toBeVisible()
  await expect(theirTray.getByRole('button')).toHaveCount(0)
  await expect(theirTray.locator('[aria-label^="Bluff"]')).toHaveCount(0)
  // The table's own controls: the way home, and the Storyteller's reference with the whole
  // script, nothing marked in play and no filter to say what is.
  await expect(button(spectators, 'Home')).toBeVisible()
  await button(spectators, 'Characters').click()
  for (const name of ['Washerwoman', 'Virgin', 'Imp', 'Baron']) await expect(spectators.getByText(name, { exact: true }).first()).toBeVisible()
  await expect(spectators.getByText('In play', { exact: true })).toHaveCount(0)
  await spectators.keyboard.press('Escape')
  await front(page)

  // One player's view is the spectators' with their own token turned up, and no seat to tap.
  const player = await context.newPage()
  await open(player, `${new URL(page.url()).pathname}?view=player2`)
  await expect(player.locator('[data-seat-context-target]')).toHaveCount(7)
  const seen = await seatLabels(player)
  expect(seen[1]).toMatch(/^Seat 2, ./)
  expect(seen.filter((_, i) => i !== 1)).toEqual([1, 3, 4, 5, 6, 7].map(n => `Seat ${n}`))
  await expect(player.locator('[data-seat-context-target]').getByRole('button')).toHaveCount(0)
  await player.close()
  await front(page)

  // The day, a death and a vote reach the spectators' window without a reload. A death at night
  // waits for the day, when the Storyteller reads it out.
  const theirSeat = index => spectators.locator('[data-seat-context-target]').nth(index).locator('[aria-label]').first()
  await button(page, 'Setup').click()
  await button(page, 'Start the first night').click()
  await seat(page, 3).click()
  await button(page, 'Mark dead').click()
  await page.keyboard.press('Escape')
  await expect(spectators.getByText('Night 1', { exact: true })).toBeVisible()
  // The plaque reads how long the game has run, as the Storyteller's does.
  await expect(spectators.getByText(/^\d+:\d\d$/)).toBeVisible()
  await expect(theirSeat(3)).toHaveAttribute('aria-label', 'Seat 4')
  await button(page, 'Night 1').click()
  await button(page, 'Start the day').click()
  await expect(spectators.getByText('Day 1', { exact: true })).toBeVisible()
  await expect(theirSeat(3)).toHaveAttribute('aria-label', 'Seat 4, Dead')
  // The discussion timer the Storyteller starts counts down on the spectators' screen too.
  await expect(spectators.getByRole('timer')).toHaveCount(0)
  await button(page, 'Day 1').click()
  await button(page.getByRole('dialog'), 'Start').click()
  await expect(spectators.getByRole('timer')).toBeVisible()
  await expect(button(spectators, 'Pause')).toHaveCount(0)
  await page.keyboard.press('Escape')

  await seat(page, 0).click()
  await button(page, 'Nominate a player').click()
  await seat(page, 2).click()
  await expect(page.getByRole('region', { name: 'Seat 1 nominates Seat 3' })).toBeVisible()
  for (const hand of [4, 5, 6]) await seat(page, hand).click()
  const count = spectators.getByRole('status').filter({ hasText: 'Seat 1 nominates Seat 3' })
  await expect(count).toContainText('3votes')
  await expect(count).toContainText('3 votes to execute')
  // Each hand carries its place in the count, as on the Storyteller's screen.
  await expect(theirSeat(4)).toHaveAttribute('aria-label', /Vote 1$/)
  await seat(page, 6).click()
  await expect(count).toContainText('2votes')
  await seat(page, 6).click()
  // The nominee's answer closes the count and puts them on the block. The result stays on the
  // spectators' screen as long as it does on the Storyteller's.
  await seat(page, 2).click()
  await expect(count).toContainText('4votes')
  await expect(theirSeat(2)).toHaveAttribute('aria-label', /On the block/)
  // Putting the result away on the Storyteller's screen takes it off the spectators' one.
  await button(page, 'Seat 3 is on the block').click()
  await expect(count).toHaveCount(0)

  // A reminder on a seat with none dealt, which the spectators see only with the grimoire.
  const seats = page.locator('[data-seat-context-target]')
  const bare = (await seats.evaluateAll(all => all.map(seat => seat.querySelectorAll('[data-chip]').length))).indexOf(0)
  await seat(page, bare).click()
  await button(page, 'Add a reminder').click()
  await page.getByRole('dialog').getByRole('button', { name: /, / }).first().click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const chip = seats.nth(bare).locator('[data-chip] [role="button"]')
  const reminder = (await chip.getAttribute('aria-label')).replace(/^Remove /, '')
  const theirs = spectators.locator('[data-seat-context-target]').nth(bare)
  await expect(theirs).not.toContainText(new RegExp(reminder, 'i'))

  // The ending: the result shows, the tokens stay face down, and the dead stay dead.
  await button(page, 'More').click()
  await button(page, 'End game').click()
  await page.getByRole('dialog', { name: 'End game' }).getByRole('button', { name: 'Evil wins', exact: true }).click()
  await expect(spectators.getByRole('status').filter({ hasText: 'Evil wins' })).toBeVisible()
  expect(await seatLabels(spectators)).toEqual(Array.from({ length: 7 }, (_, i) => i === 3 ? 'Seat 4, Dead' : `Seat ${i + 1}`))
  // While the spectators' window is open, the Storyteller's board says a tap reveals a token.
  // Its tokens keep their colours and their reminders stay as they are.
  const hint = page.getByText('Tap a token to reveal it', { exact: true })
  await expect(hint).toBeVisible()
  await expect(seat(page, 1)).toHaveAttribute('aria-label', `${dealt[1]}. Reveal Seat 2`)
  await expect(chip).toHaveAttribute('aria-label', `Remove ${reminder}`)
  // The bluffs stay face down until the Storyteller taps the tray, which turns them all up.
  await expect(theirTray.locator('[aria-label^="Bluff"]')).toHaveCount(0)
  await expect(tray.getByRole('button').first()).toHaveAttribute('aria-label', `Bluff: ${bluffs[0]}. Reveal the bluffs`)
  await tray.getByRole('button').first().click()
  await expect(theirTray.locator('[aria-label^="Bluff"]')).toHaveCount(3)
  for (const name of bluffs) await expect(theirTray.getByLabel(`Bluff: ${name}`, { exact: true })).toBeVisible()
  await expect(tray.getByRole('button').first()).toHaveAttribute('aria-label', `Bluff: ${bluffs[0]}`)

  // A tap shows that one token, and from then on a tap opens the seat's menu.
  await seat(page, 1).click()
  await expect(seat(page, 1)).toHaveAttribute('aria-label', dealt[1])
  await expect(theirSeat(1)).toHaveAttribute('aria-label', new RegExp(`^${dealt[1]}`))
  await expect(theirSeat(0)).toHaveAttribute('aria-label', 'Seat 1')
  await seat(page, 1).click()
  await expect(page.locator('[role="group"][data-layer]')).toBeVisible()
  await page.keyboard.press('Escape')

  // More shows all that are left, reminders with their tokens, and then has nothing to reveal.
  await button(page, 'More').click()
  await button(page, 'Reveal all').click()
  await expect.poll(async () => (await seatLabels(spectators)).map(label => label.split(', ').slice(0, 2).join(', ')))
    .toEqual(dealt.map(label => label.split(', ').slice(0, 2).join(', ')))
  await expect(theirs).toContainText(new RegExp(reminder, 'i'))
  await expect(hint).toHaveCount(0)
  await button(page, 'More').click()
  await expect(button(page, 'Reveal all')).toBeDisabled()
  await page.keyboard.press('Escape')

  // Once the spectators' window closes the board is as any finished game.
  await spectators.close()
  await button(page, 'Undo').click()
  await button(page, 'More').click()
  await button(page, 'End game').click()
  await page.getByRole('dialog', { name: 'End game' }).getByRole('button', { name: 'Evil wins', exact: true }).click()
  await expect(button(page, 'Play again')).toBeVisible()
  await expect(seat(page, 1)).toHaveAttribute('aria-label', dealt[1])
  await expect(hint).toHaveCount(0)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  // A phone shows one page at a time, and mirroring it would show the grimoire.
  test('sharing the town offers no second window', async ({ page }) => {
    await open(page, '/new')
    await button(page, 'Trouble Brewing').click()
    await button(page, 'Open grimoire').click()
    await button(page, 'More').click()
    await button(page, 'Share the town').click()
    await expect(page.getByLabel(/^Town code /)).toBeVisible()
    await expect(button(page, 'Copy the link')).toBeVisible()
    await expect(button(page, 'Open a window')).toHaveCount(0)
  })
})
