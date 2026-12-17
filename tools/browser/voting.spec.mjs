import { expect, test } from '@playwright/test'

import { choosePlayers, open, reload } from './app.mjs'
import { editionName, longestIn, stringsIn } from './locales.mjs'

const english = { script: 'Trouble Brewing', more: 'More players', fewer: 'Fewer players', count: /^\d+ players?$/,
  shuffle: 'Shuffle characters', open: 'Open grimoire', deal: 'Deal at random', setup: 'Setup', firstNight: 'Start the first night',
  night: 'Night 1', day: 'Start the day', dayWindow: 'Day 1' }
// The setup and phase labels of a locale, read from its UI strings so every language runs the
// same steps.
const escape = text => text.replace(/[.*+?^$()|[\]\\]/g, '\\$&')
const labelsIn = locale => {
  const { board, common, day, night, setup } = stringsIn(locale)
  const count = Object.values(common.players).map(form => escape(form).replace('{count}', '\\d+'))
  return { script: editionName(locale, 'tb', 'Trouble Brewing'), more: setup.morePlayers, fewer: setup.fewerPlayers, count: new RegExp(`^(${count.join('|')})$`),
    shuffle: setup.shuffleBag, open: setup.manualOpen, deal: setup.dealRandom, setup: board.setup, firstNight: setup.startFirstNight,
    night: board.night.replace('{n}', '1'), day: night.startDay, dayWindow: board.day.replace('{n}', '1'),
    nominate: board.nominate,
    nomination: (by, of) => day.nominationArrow.replace('{by}', setup.defaultSeat.replace('{n}', by)).replace('{of}', setup.defaultSeat.replace('{n}', of)),
    dock: [day.noHand, day.handUp] }
}

const openDay = async (page, players, text = english) => {
  await open(page, '/new')
  await page.getByRole('button', { name: text.script, exact: true }).click()
  await choosePlayers(page, players, text)
  await page.getByRole('button', { name: text.shuffle, exact: true }).click()
  await page.getByRole('button', { name: text.open, exact: true }).click()
  await page.getByRole('button', { name: text.deal, exact: true }).click()
  await expect(page.locator('[data-seat-context-target]')).toHaveCount(players)
  await page.getByRole('button', { name: text.setup, exact: true }).click()
  await page.getByRole('button', { name: text.firstNight, exact: true }).click()
  await page.getByRole('button', { name: text.night, exact: true }).click()
  await page.getByRole('button', { name: text.day, exact: true }).click()
  await expect(page.getByRole('button', { name: text.dayWindow, exact: true })).toBeVisible()
}

const seat = (page, index) => page.locator('[data-seat-context-target]').nth(index).getByRole('button').first()
const nominate = async (page, by, of, hands = []) => {
  await seat(page, by).tap()
  await page.getByRole('button', { name: 'Nominate a player', exact: true }).tap()
  await seat(page, of).tap()
  const controls = page.getByRole('region', { name: `Seat ${by + 1} nominates Seat ${of + 1}` })
  await expect(controls).toBeVisible()
  for (const hand of hands) await seat(page, hand).tap()
  return controls
}
// A token tapped out of turn moves the count on past it, and the nominee's own closes the vote.
// Where the hands tapped stop short of the nominee, No hand answers for every seat left.
const finish = async page => {
  const noHand = page.getByRole('button', { name: /^No hand\. / })
  // Each answer renames the key for the next seat asked, and the last one closes the vote. The key
  // can show for a moment as the count closes, so a key gone before its tap counts as answered.
  while (await noHand.count()) {
    const asked = await noHand.getAttribute('aria-label', { timeout: 1000 }).catch(() => null)
    if (asked === null) continue
    const key = page.getByRole('button', { name: asked, exact: true })
    await key.tap({ timeout: 2000 }).catch(() => {})
    await expect(key).toHaveCount(0)
  }
}
const asked = page => page.locator('[data-seat-context-target]').evaluateAll(seats => seats
  .map((seat, index) => seat.querySelector('[aria-label]')?.getAttribute('aria-label')?.includes('Voting now') ? index + 1 : undefined)
  .filter(Boolean))
const onTheBlock = page => page.locator('[data-seat-context-target]').evaluateAll(seats => seats
  .map((seat, index) => seat.querySelector('[aria-label]')?.getAttribute('aria-label')?.includes('On the block') ? index + 1 : undefined)
  .filter(Boolean))
// A vote that closes without its nominee on the block asks whether to put them there: No leaves it.
const blockQuestion = page => page.getByRole('alertdialog', { name: /^Put .+ on the block\?$/ })
const answerNo = async page => {
  await blockQuestion(page).getByRole('button', { name: 'No', exact: true }).tap()
  await expect(blockQuestion(page)).toHaveCount(0)
}

test.use({ isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' })

test('the day plaque starts, pauses and extends discussion without opening the day', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.clock.install()
  await openDay(page, 7)
  const plaque = page.locator('#tour-plaque')
  const key = name => plaque.getByRole('button', { name, exact: true })
  await expect(plaque.getByRole('timer')).toHaveText('3:30')
  await key('Start').tap()
  await expect(key('Pause')).toBeVisible()
  await page.clock.fastForward(3000)
  await key('Pause').tap()
  await key('Resume').tap()
  await expect(key('Pause')).toBeVisible()
  const vote = await nominate(page, 0, 2)
  await vote.getByRole('button', { name: 'End vote' }).tap()
  await answerNo(page)
  await key('Resume').tap()
  await expect(key('Pause')).toBeVisible()
  await page.clock.fastForward(211000)
  await expect(plaque.getByRole('timer')).toHaveText('0:00')
  await key('Add 15 seconds').tap()
  await expect(key('Pause')).toBeVisible()
  await expect(plaque.getByRole('timer')).toHaveText(/^0:1[45]$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the board keeps its theme, and the birds wait for the vote to close', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page, '/settings')
  const motion = page.getByRole('switch', { name: 'Animate the background' })
  await page.getByRole('radio', { name: 'The bell tower' }).tap()
  await page.getByRole('radio', { name: 'The village' }).tap()
  // Both reload and openDay leave Settings. Its read before the write needs the page to
  // stay open until the preference has landed, just as a game edit does before a reload.
  const savedMotion = async () => {
    const { origins } = await page.context().storageState({ indexedDB: true })
    const settings = origins[0]?.indexedDB[0]?.stores.find(store => store.name === 'settings')
    return settings?.records.find(row => row.key === 'settings')?.value.boardMotion
  }
  await motion.uncheck()
  await expect.poll(savedMotion).toBe(false)
  await reload(page)
  await expect(page.getByRole('radio', { name: 'The village' })).toBeChecked()
  await expect(motion).not.toBeChecked()
  await motion.check()
  await expect.poll(savedMotion).toBe(true)
  await openDay(page, 7)
  const scene = page.locator('.board-scene[data-scene="village"]')
  const birds = scene.locator('.board-flock')
  await expect(scene).toHaveCSS('pointer-events', 'none')
  await expect(birds).toHaveCSS('animation-play-state', 'running')
  const controls = await nominate(page, 0, 2)
  await expect(birds).toHaveCSS('animation-play-state', 'paused')
  await controls.getByRole('button', { name: 'End vote', exact: true }).tap()
  await answerNo(page)
  await expect(birds).toHaveCSS('animation-play-state', 'running')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => scene.evaluate(el => el.getAnimations({ subtree: true }).length)).toBe(0)
})

test('the two keys count round the ring, Undo takes back one answer, and Undo block change takes the skull off', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDay(page, 7)
  // The vote opens on the seat after the nominee, with the two keys and End vote.
  const controls = await nominate(page, 0, 2)
  await expect(controls.getByRole('button')).toHaveCount(3)
  expect(await asked(page)).toEqual([4])
  const up = controls.getByRole('button', { name: /^Hand up\. / })
  const down = controls.getByRole('button', { name: /^No hand\. / })
  await expect(up).toHaveAccessibleName('Hand up. Seat 4')
  await expect(controls.getByText('Seat 4', { exact: true })).toBeVisible()
  await up.tap()
  await down.tap()
  await expect(controls.locator('[aria-live]')).toHaveText(/^1\s*of 4$/)
  await expect.poll(() => asked(page)).toEqual([6])
  // Undo takes back the hand kept down as it does one raised.
  await page.getByRole('button', { name: 'Undo', exact: true }).tap()
  await expect.poll(() => asked(page)).toEqual([5])
  await expect(controls.getByText('Seat 5', { exact: true })).toBeVisible()
  await expect(controls.locator('[aria-live]')).toHaveText(/^1\s*of 4$/)
  // A token further round answers for itself, and the seats jumped kept their hands down.
  await seat(page, 6).tap()
  await expect.poll(() => asked(page)).toEqual([1])
  for (const key of [up, up, up]) await key.tap()
  // The nominee's answer closes the vote: the skull lands and only the result is left.
  await expect(controls.locator('[aria-live]')).toHaveText(/^5\s*of 4$/)
  await expect(up).toHaveCount(0)
  expect(await asked(page)).toEqual([])
  expect(await onTheBlock(page)).toEqual([3])
  await controls.getByRole('button', { name: 'Undo block change', exact: true }).tap()
  await expect(controls).toHaveCount(0)
  expect(await onTheBlock(page)).toEqual([])
  await page.getByRole('button', { name: 'Day 1', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'Seat 1 → Seat 3: 5 votes', exact: true })).toBeVisible()
})

test('End vote closes a vote where it stands, and Undo opens the count again', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDay(page, 7)
  const controls = await nominate(page, 0, 2, [3, 4, 5, 6])
  const end = controls.getByRole('button', { name: 'End vote', exact: true })
  // The seats not reached keep their hands down, and the result comes up as after the last answer.
  await end.tap()
  await expect(end).toHaveCount(0)
  await expect(controls.getByRole('button', { name: /^Hand up\. / })).toHaveCount(0)
  await expect(controls.locator('[aria-live]')).toHaveText(/^4\s*of 4$/)
  expect(await asked(page)).toEqual([])
  expect(await onTheBlock(page)).toEqual([3])
  await page.getByRole('button', { name: 'Undo', exact: true }).tap()
  await expect(end).toBeVisible()
  expect(await asked(page)).toEqual([1])
  expect(await onTheBlock(page)).toEqual([])
})

test('a failed vote leaves the leader on the block, and History tells that day', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDay(page, 7)
  const passed = await nominate(page, 0, 2, [3, 4, 5, 6, 2])
  await passed.getByRole('button', { name: 'Seat 3 is on the block', exact: true }).tap()
  await expect(passed).toHaveCount(0)
  expect(await onTheBlock(page)).toEqual([3])

  const failed = await nominate(page, 1, 5, [6])
  await finish(page)
  await expect(failed.getByRole('button', { name: 'Undo block change', exact: true })).toHaveCount(0)
  await expect(blockQuestion(page)).toHaveAccessibleName('Put Seat 6 on the block?')
  await answerNo(page)
  await expect(failed).toHaveCount(0)
  expect(await onTheBlock(page)).toEqual([3])
  // Each seat says whether it nominated or was nominated today, without the list open.
  const seatLabel = index => page.locator('[data-seat-context-target]').nth(index).locator('[aria-label]').first().getAttribute('aria-label')
  expect(await seatLabel(1)).toContain('Has nominated today')
  expect(await seatLabel(5)).toContain('Has been nominated today')
  expect(await seatLabel(3)).not.toContain('nominated today')

  await page.getByRole('button', { name: 'Day 1', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'Seat 1 → Seat 3: 5 votes. On the block', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Seat 2 → Seat 6: 1 vote', exact: true })).toBeVisible()

  // History reads the day back from the edits the taps above saved.
  await open(page, '/history')
  await page.getByRole('link', { name: /^Trouble Brewing, / }).tap()
  const day = page.getByRole('region', { name: 'Days and nights', exact: true })
  // A vote is one line there, and its voters open under it.
  const vote = day.getByLabel('Seat 1 → Seat 3: 5 votes', { exact: true })
  await vote.tap()
  await expect(vote.locator('xpath=..').locator('.history-hand')).toHaveText(['Seat 4', 'Seat 5', 'Seat 6', 'Seat 7', 'Seat 3'])
  await expect(day).toContainText('Seat 3 is on the block')
  await expect(day.getByLabel('Seat 2 → Seat 6: 1 vote', { exact: true })).toBeVisible()
})

test('a vote that ends short asks whether to put the nominee on the block, with the hands raised', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDay(page, 7)
  await nominate(page, 0, 2, [3, 4, 5, 6, 2])
  await page.getByRole('button', { name: 'Seat 3 is on the block', exact: true }).tap()
  // A vote that reaches the block asks nothing; one that ends short asks, naming who stands there now.
  const controls = await nominate(page, 1, 5, [6])
  await controls.getByRole('button', { name: 'End vote', exact: true }).tap()
  const question = blockQuestion(page)
  await expect(question).toHaveAccessibleName('Put Seat 6 on the block?')
  await expect(question).toContainText('1 vote: Seat 7. Seat 3 comes off the block.')
  // The question stands alone: the dock and its Done are not left open under it.
  await expect(controls).toHaveCount(0)
  await question.getByRole('button', { name: 'On the block', exact: true }).tap()
  await expect(controls).toHaveCount(0)
  expect(await onTheBlock(page)).toEqual([6])
  await page.getByRole('button', { name: 'Undo', exact: true }).tap()
  await expect.poll(() => onTheBlock(page)).toEqual([3])
  await expect(controls).toHaveCount(0)
})

test('hands are numbered in counting order, Execute ends the day, and dawn lists the night\'s deaths', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDay(page, 7)
  // Hands tapped out of order still number from the seat after the nominee round to them.
  const controls = await nominate(page, 0, 2, [6, 3, 4])
  await expect(controls.locator('[aria-live]')).toHaveText(/^3\s*of 4$/)
  const place = index => seat(page, index).getAttribute('aria-label').then(label => label.match(/Vote (\d+)$/)?.[1])
  expect(await Promise.all([3, 4, 6, 5].map(place))).toEqual(['1', '2', '3', undefined])
  // A seat the count has passed only corrects its hand: the count stays where it was.
  await seat(page, 4).tap()
  await expect.poll(() => place(6)).toBe('2')
  expect(await asked(page)).toEqual([1])
  await seat(page, 4).tap()
  await seat(page, 2).tap()
  await expect(controls.locator('[aria-live]')).toHaveText(/^4\s*of 4$/)
  await controls.getByRole('button', { name: 'Seat 3 is on the block', exact: true }).tap()
  await expect.poll(() => place(3)).toBeUndefined()

  await page.getByRole('button', { name: 'Day 1', exact: true }).tap()
  await page.getByRole('button', { name: 'Execute Seat 3', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'Night 2', exact: true })).toBeVisible()
  await expect(page.getByText('6 / 7 alive')).toBeVisible()

  // The plaque's menu is where the Storyteller reads out the night's deaths before starting the day.
  const dawn = page.locator('[popover]:popover-open')
  await page.getByRole('button', { name: 'Night 2', exact: true }).tap()
  await expect(dawn).toContainText('Nobody died tonight')
  await page.keyboard.press('Escape')
  await seat(page, 5).tap()
  await page.getByRole('group', { name: 'Seat 6', exact: true }).getByRole('button', { name: 'Mark dead', exact: true }).tap()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Night 2', exact: true }).tap()
  await expect(dawn).toContainText('Died tonight')
  await expect(dawn).toContainText('Seat 6')
  await expect(dawn).not.toContainText('Seat 3')
  await page.getByRole('button', { name: 'Start the day', exact: true }).tap()
  await page.getByRole('button', { name: 'Day 2', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'Start the next night', exact: true })).toBeVisible()
})

test('No execution starts the night with the player on the block alive', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDay(page, 7)
  await nominate(page, 0, 2, [3, 4, 5, 6])
  await finish(page)
  await page.getByRole('button', { name: 'Seat 3 is on the block', exact: true }).tap()
  await page.getByRole('button', { name: 'Day 1', exact: true }).tap()
  await page.getByRole('button', { name: 'No execution', exact: true }).tap()
  await expect(page.getByText('7 / 7 alive')).toBeVisible()
})

test('by day a tap on another seat moves the menu, a tap off the seats lets a nomination go, and the nominator may pick themselves', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDay(page, 7)
  const nominations = page.getByRole('region', { name: /nominates/ })
  await seat(page, 0).tap()
  await seat(page, 2).tap()
  const menu = page.getByRole('group', { name: 'Seat 3', exact: true })
  await expect(menu).toBeVisible()
  await expect(page.getByRole('group', { name: 'Seat 1', exact: true })).toHaveCount(0)
  await expect(nominations).toHaveCount(0)
  await expect(menu.getByRole('button', { name: 'Nominate self', exact: true })).toHaveCount(0)

  // The middle of the ring is bare velvet while no vote is open.
  await menu.getByRole('button', { name: 'Nominate a player', exact: true }).tap()
  await expect(menu).toHaveCount(0)
  const ring = await page.locator('[data-seat-context-target]').evaluateAll(seats => seats.map(seat => {
    const { x, y, width, height } = seat.getBoundingClientRect()
    return { x: x + width / 2, y: y + height / 2 }
  }))
  await page.touchscreen.tap(ring.reduce((sum, at) => sum + at.x, 0) / ring.length, ring.reduce((sum, at) => sum + at.y, 0) / ring.length)
  await seat(page, 4).tap()
  await expect(page.getByRole('group', { name: 'Seat 5', exact: true })).toBeVisible()
  await expect(nominations).toHaveCount(0)

  await page.getByRole('group', { name: 'Seat 5', exact: true }).getByRole('button', { name: 'Nominate a player', exact: true }).tap()
  await expect(seat(page, 4)).toHaveAccessibleName(/Nominate self/)
  await seat(page, 4).tap()
  await expect(page.getByRole('region', { name: 'Seat 5 nominates Seat 5', exact: true })).toBeVisible()
})

test('only the day\'s seat menu offers a nomination, and the night\'s leaves it out rather than greyed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDay(page, 7)
  const nominate = page.getByRole('group', { name: 'Seat 1', exact: true }).getByRole('button', { name: 'Nominate a player' })
  await seat(page, 0).tap()
  await expect(nominate).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Day 1', exact: true }).tap()
  await page.getByRole('button', { name: 'Start the next night', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'Night 2', exact: true })).toBeVisible()
  await seat(page, 0).tap()
  await expect(page.getByRole('group', { name: 'Seat 1', exact: true })).toBeVisible()
  await expect(nominate).toHaveCount(0)
})

test('a seat nominates again and a dead player with no ghost vote still raises a hand', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDay(page, 7)
  await seat(page, 4).tap()
  const menu = page.getByRole('group', { name: 'Seat 5', exact: true })
  await menu.getByRole('button', { name: 'Mark dead', exact: true }).tap()
  await menu.getByRole('button', { name: 'Spend ghost vote', exact: true }).tap()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)

  for (const nominee of [2, 3]) {
    const controls = await nominate(page, 0, nominee, [4])
    await finish(page)
    await answerNo(page)
    await expect(controls).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'Day 1', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'Seat 1 → Seat 3: 1 vote', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Seat 1 → Seat 4: 1 vote', exact: true })).toBeVisible()
})

test('a Traveller\'s exile counts the dead hand, keeps its ghost vote and leaves the block alone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  // Above fifteen seats the shuffle adds one of the script's Travellers.
  await openDay(page, 16)
  const traveller = (await page.locator('[data-seat-context-target]').evaluateAll(seats => seats.map(seat =>
    seat.querySelector('[aria-label]')?.getAttribute('aria-label') ?? '')))
    .findIndex(label => /Scapegoat|Gunslinger|Beggar|Bureaucrat|Thief/.test(label))
  expect(traveller).toBeGreaterThanOrEqual(0)
  const ghost = traveller === 0 ? 1 : 0
  await seat(page, ghost).tap()
  const ghostMenu = page.getByRole('group', { name: `Seat ${ghost + 1}`, exact: true })
  await ghostMenu.getByRole('button', { name: 'Mark dead', exact: true }).tap()
  await page.keyboard.press('Escape')

  await seat(page, traveller).tap()
  await page.getByRole('group', { name: `Seat ${traveller + 1}`, exact: true }).getByRole('button', { name: 'Call for exile', exact: true }).tap()
  const controls = page.getByRole('region', { name: `Exile: Seat ${traveller + 1}`, exact: true })
  await expect(controls.getByRole('img', { name: '8 votes to exile', exact: true })).toBeVisible()
  await expect(controls.locator('[aria-live]')).toHaveText(/^0\s*of 8$/)
  for (const hand of [ghost, traveller]) await seat(page, hand).tap()
  // An exile marks no one, so its result has nothing to cancel.
  await expect(controls.getByRole('button', { name: 'Undo block change', exact: true })).toHaveCount(0)
  await controls.getByRole('button', { name: 'Done', exact: true }).tap()
  await expect(controls).toHaveCount(0)

  await seat(page, ghost).tap()
  await expect(ghostMenu.getByRole('button', { name: 'Spend ghost vote', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Day 1', exact: true }).tap()
  await expect(page.getByRole('button', { name: `Exile: Seat ${traveller + 1}, 2 votes`, exact: true })).toBeVisible()
  expect(await onTheBlock(page)).toEqual([])
})

// A seat's token and its name, which sits below the token outside the seat's own box.
const seatBoxes = page => page.locator('[data-seat-context-target]').evaluateAll(seats => seats.map(seat =>
  [seat, ...seat.querySelectorAll('div')].filter(part => part === seat || (part.childElementCount === 0 && part.textContent.trim()))
    .map(part => { const { x, y, width, height } = part.getBoundingClientRect(); return { x, y, width, height } })))
const overlap = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

// An upright phone always docks. On its side the ring can be wide enough but too short for the vote.
for (const [players, width, height] of [[6, 390, 844], [12, 390, 844], [15, 375, 667], [7, 568, 320]]) {
  test(`the docked voting controls cover no seat or name, ${players} seats on a ${width} by ${height} phone`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openDay(page, players)
    const controls = await nominate(page, 0, Math.floor(players / 2))
    const dock = await controls.boundingBox()
    expect(dock.y + dock.height).toBeGreaterThan(height - 16)
    const covered = (await seatBoxes(page)).flatMap((parts, index) => parts.some(part => overlap(part, dock)) ? [index + 1] : [])
    expect(covered).toEqual([])
  })
}

test('a long nominator leaves the nominee visible on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openDay(page, 7)
  await seat(page, 0).tap()
  await page.getByRole('button', { name: 'Rename player', exact: true }).tap()
  const field = page.getByRole('textbox', { name: 'Player name' })
  const by = 'Alexandrine de La Rochefoucauld'
  await field.fill(by)
  await field.press('Enter')
  await page.getByRole('button', { name: 'Nominate a player', exact: true }).tap()
  await seat(page, 2).tap()
  const controls = page.getByRole('region', { name: `${by} nominates Seat 3` })
  await expect(controls.getByText('nominates', { exact: true })).toBeInViewport({ ratio: 1 })
  const nominee = controls.getByText('Seat 3', { exact: true })
  await expect(nominee).toBeInViewport({ ratio: 1 })
  expect(await nominee.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect((await controls.getByText(by, { exact: true }).boundingBox()).width).toBeGreaterThan(44)
})

// The docked labels are the board's tightest words, checked on the narrowest phone in the
// language where they run longest.
const locale = longestIn(code => labelsIn(code).dock)

test.describe(`in ${locale}`, () => {
  test.use({ locale })
  const text = labelsIn(locale)

  test('the docked voting labels keep whole words at 320 points', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await openDay(page, 7, text)
    await seat(page, 0).tap()
    await page.getByRole('button', { name: text.nominate, exact: true }).tap()
    await seat(page, 3).tap()
    const controls = page.getByRole('region', { name: text.nomination(1, 4) })
    await expect(controls).toBeVisible()
    // Each label is one line: every character of it shares the first character's line.
    const lines = await controls.getByRole('button').filter({ hasText: /\S/ }).evaluateAll(buttons => buttons.map(button => {
      const text = [...button.querySelectorAll('div')].find(part => part.childElementCount === 0 && part.textContent.trim())
      const range = document.createRange()
      range.selectNodeContents(text)
      return [text.textContent, new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size]
    }))
    expect(lines).toEqual(text.dock.map(label => [label, 1]))
  })
})
