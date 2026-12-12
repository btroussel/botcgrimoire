import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

import { open } from './app.mjs'

test.use({ serviceWorkers: 'block' })

const pins = JSON.parse(await readFile(new URL('../../assets/upstream.json', import.meta.url), 'utf8'))
const savedGame = (script, count) => {
  const roles = ['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk', 'ravenkeeper', 'virgin', 'slayer', 'soldier', 'mayor', 'butler', '_empty', 'poisoner', 'spy', 'baron', 'scarletwoman', 'imp'].slice(-count)
  const start = Date.UTC(2026, 8, 22, 16)
  const events = roles.map((character, at) => ({ kind: 'addSeat', seat: `seat-${at}`, at,
    name: at === 0 ? 'Alexandrine avec un nom très long' : `Player ${at + 1}`, character,
    alignment: ['poisoner', 'spy', 'baron', 'scarletwoman', 'imp'].includes(character) ? 'evil' : 'good',
  }))
  events.push({ kind: 'setBluffs', characters: ['saint', 'drunk', 'recluse'] })
  events.push({ kind: 'placeToken', seat: 'seat-1', token: ['fortuneteller', 'Red Herring'], source: 'seat-5' })
  events.push({ kind: 'phase', to: 'night', night: 1 })
  events.push({ kind: 'kill', seat: 'seat-0', cause: 'storyteller' })
  events.push({ kind: 'placeToken', seat: 'seat-2', token: ['poisoner', 'Poisoned'], source: 'seat-1' })
  events.push({ kind: 'phase', to: 'day' })
  const nomination = events.push({ kind: 'nominate', by: 'seat-2', of: 'seat-0' }) - 1
  for (const seat of ['seat-2', 'seat-3', 'seat-4']) events.push({ kind: 'vote', nomination, seat, weight: 1 })
  return { version: 14, id: `history-test-${script}`, script, mode: 'free',
    createdAt: start, updatedAt: start + 5_400_000,
    content: { release: pins['botc-release'].revision, translations: pins['botc-translations'].revision },
    playTime: [{ start, end: start + 5_400_000 }],
    log: events.map((event, id) => ({ ...event, id, audience: 'storyteller', recordedAt: start + id * 1000 })),
  }
}

const importGame = async (page, game, label = 'Import game') => {
  const count = await page.locator('.history-row').count()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: label, exact: true }).click()
  await (await chooser).setFiles({ name: 'history-test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(game)) })
  await expect(page.locator('.history-row')).toHaveCount(count + 1)
  await expect(page.locator(`#history-row-${game.id} .history-row-names`)).toContainText('Alexandrine avec un nom très long')
}

test('History searches across games, keeps the query on Back and reveals a new import', async ({ page }) => {
  await open(page, '/history')
  await importGame(page, savedGame('tb', 7))
  const search = page.getByRole('searchbox', { name: 'Script, player or date' })
  await search.fill('brewing')
  const finished = savedGame('bmr', 8)
  finished.log.push({ id: finished.log.length, kind: 'endGame', winner: 'evil', manual: true, audience: 'storyteller' })
  await importGame(page, finished)
  await expect(search).toHaveValue('')
  await search.fill('MOON tres 2026')
  await expect(page.locator('.history-row')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'In progress' })).toHaveCount(0)
  await page.getByRole('link', { name: /^Bad Moon Rising,/ }).click()
  await expect(page.getByRole('heading', { name: 'Bad Moon Rising', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(search).toBeVisible()
  await expect(search).toHaveValue('MOON tres 2026')
  await search.fill('missing')
  await expect(page.getByText('No games found', { exact: true })).toBeVisible()
  await expect(page.locator('.history-group')).toHaveCount(0)
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(search).toBeFocused()
  await expect(page.locator('.history-row')).toHaveCount(2)
})

test('French history fits a phone, keeps every player and respects reduced motion', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, locale: 'fr-FR', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const page = await context.newPage()
  try {
    await open(page, '/history')
    await importGame(page, savedGame('tb', 20), 'Importer une partie')
    await expect(page.getByText('1 partie enregistrée', { exact: true })).toBeVisible()
    // A game still running is listed first, and its row names who played. The row opens its page.
    await expect(page.getByRole('heading', { name: 'En cours', exact: true })).toBeVisible()
    await expect(page.locator('.history-row-names')).toContainText('20 joueurs · Alexandrine avec un nom très long, Player 2')
    await page.getByRole('link', { name: /^Trouble Brewing, / }).click()
    await expect(page).toHaveURL(/\/history\/history-test-tb$/)
    await expect(page.getByRole('heading', { name: 'Trouble Brewing', exact: true, level: 1 })).toBeVisible()
    await expect(page.locator('.history-player')).toHaveCount(20)
    await expect(page.locator('.history-player').first()).toContainText('Alexandrine avec un nom très long')
    await expect(page.locator('.history-player').first()).toContainText('Mort, Nuit 1')
    // A reminder dealt in setup stays on its player; one placed at night is told by its night.
    await expect(page.locator('.history-player .history-reminder')).toHaveText(['Leurre'])
    await expect(page.locator('.history-chapter .history-reminder')).toHaveCount(1)
    await expect(page.locator('.history-bluff')).toHaveCount(3)
    const chronicle = page.getByRole('region', { name: 'Jours et nuits', exact: true })
    await expect(chronicle).toContainText('Alexandrine avec un nom très long meurt')
    // A vote is one line that opens on its voters.
    const vote = chronicle.getByLabel('Player 3 → Alexandrine avec un nom très long : 3 votes', { exact: true })
    await expect(chronicle.locator('.history-hand').first()).toBeHidden()
    await vote.click()
    await expect(chronicle.locator('.history-hand').first()).toBeVisible()
    await expect(chronicle.locator('.history-hand')).toHaveText(['Player 3', 'Player 4', 'Player 5'])

    for (const width of [390, 320, 844]) {
      await page.setViewportSize({ width, height: 844 })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      const overflow = await page.locator('.history-player, .history-fate, .history-reminder, .history-fact, .history-vote-line > *, .history-hand, .history-bluff, .history-actions, .history-filter, .history-phase').evaluateAll(elements =>
        elements.filter(element => { const rect = element.getBoundingClientRect(); return rect.left < 0 || rect.right > innerWidth }).length)
      expect(overflow).toBe(0)
    }
    expect(await page.locator('.history-vote-chevron').first().evaluate(element => getComputedStyle(element).transitionDuration)).toBe('0s')
    await chronicle.getByRole('combobox', { name: 'Joueurs' }).selectOption({ label: 'Player 3' })
    await chronicle.getByRole('combobox', { name: 'Type d’événement' }).selectOption({ label: 'Rappels et notes' })
    await expect(chronicle.getByRole('heading', { level: 3 })).toHaveText(['Nuit 1'])
    await expect(chronicle.locator('.history-reminder')).toContainText('Player 3')
    await expect(chronicle.locator('.history-fact')).toHaveCount(0)
    await expect(page.locator('.history-player')).toHaveCount(20)
    // Back returns to the list, and the page's address opens the game with no list behind it.
    await page.getByRole('button', { name: 'Retour', exact: true }).click()
    await expect(page).toHaveURL(/\/history$/)
    await expect(page.locator('.history-row')).toHaveCount(1)
    await open(page, '/history/history-test-tb')
    await expect(page.locator('.history-player')).toHaveCount(20)
    await page.getByRole('button', { name: 'Retour', exact: true }).click()
    await expect(page).toHaveURL(/\/history$/)
    await expect(page.locator('.history-row')).toHaveCount(1)
  } finally { await context.close() }
})

test('History in More lists the running game over its board, latest phase first', async ({ page }) => {
  await open(page, '/history')
  await importGame(page, savedGame('tb', 7))
  await page.getByRole('button', { name: 'Resume Trouble Brewing', exact: true }).click()
  await expect(page.locator('[data-seat-context-target]')).toHaveCount(7)
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('button', { name: 'History', exact: true }).click()
  const log = page.getByRole('dialog', { name: 'History', exact: true })
  await expect(log.getByRole('heading', { level: 3 })).toHaveText(['Day 1', 'Night 1'])
  const vote = log.getByLabel('Player 3 → Alexandrine avec un nom très long: 3 votes', { exact: true })
  await expect(log.locator('.history-hand').first()).toBeHidden()
  await vote.click()
  await expect(log.locator('.history-hand').first()).toBeVisible()
  await expect(log.locator('.history-hand')).toHaveText(['Player 3', 'Player 4', 'Player 5'])
  await expect(log).toContainText('Alexandrine avec un nom très long dies')
  await expect(log.getByRole('list', { name: 'Reminder tokens', exact: true })).toHaveText('Poisoned on Player 3')
  await expect(log.locator('time')).toHaveCount(2)
  await vote.click()
  await expect(log.locator('.history-hand').first()).toBeHidden()
  await log.getByRole('combobox', { name: 'Players' }).selectOption({ label: 'Player 4' })
  await expect(log.getByRole('heading', { level: 3 })).toHaveText(['Day 1'])
  await expect(log.locator('.history-hand[data-selected="true"]')).toHaveText('Player 4')
  await expect(log.locator('.history-hand').first()).toBeVisible()
  await expect(vote).toBeVisible()
  await log.getByRole('combobox', { name: 'Event type' }).selectOption({ label: 'Life and death' })
  await expect(log.getByRole('status')).toHaveText('No events match these filters.')
  await log.getByRole('button', { name: 'Clear filters' }).click()
  await expect(log.getByRole('heading', { level: 3 })).toHaveText(['Day 1', 'Night 1'])
  await expect(log.locator('.history-hand').first()).toBeHidden()
  await log.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(log).toBeHidden()
  await expect(page).toHaveURL(/\/game\/history-test-tb$/)
})

test('a broken rename never reaches History, and the next backup still opens', async ({ page }) => {
  await open(page, '/history')
  const broken = savedGame('tb', 7)
  broken.log.push({ id: broken.log.length, kind: 'renameSeat', seat: 'seat-0', audience: 'storyteller', manual: true })
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Import game', exact: true }).click()
  await (await chooser).setFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(broken)) })
  await expect(page.getByText('The game could not be imported.', { exact: false })).toBeVisible()
  await expect(page.locator('.history-row')).toHaveCount(0)
  await importGame(page, savedGame('tb', 7))
  await open(page, '/history')
  await expect(page.locator('.history-row')).toHaveCount(1)
})

test('the vote table keeps ghost votes, separate voters and the recorded tally', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await open(page, '/history')
  const game = savedGame('tb', 7)
  const add = event => game.log.push({ id: game.log.length, audience: 'storyteller', manual: true, ...event }) - 1
  const nomination = add({ kind: 'nominate', by: 'seat-1', of: 'seat-4' })
  add({ kind: 'vote', seat: 'seat-0', nomination, weight: 1, free: true })
  add({ kind: 'setVoteTotal', nomination, total: 5 })
  add({ kind: 'renameSeat', seat: 'seat-4', name: 'Player 3' })
  await importGame(page, game)
  await page.getByRole('link', { name: /^Trouble Brewing,/ }).click()
  const table = page.getByRole('table', { name: 'Vote table' })
  await expect(table).toBeHidden()
  await page.getByText('Vote table', { exact: true }).click()
  await expect(table.locator('tbody tr')).toHaveCount(4)
  await expect(table.locator('tfoot td')).toHaveText(['3', '5'])
  await expect(table.getByRole('img', { name: /ghost vote/ })).toHaveCount(1)
  await expect(table.getByRole('rowheader', { name: /^Player 3 ·/ })).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('a player’s journal opens replay at the chosen day, with playback, details and a way back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/history')
  await importGame(page, savedGame('tb', 7))
  await page.getByRole('link', { name: /^Trouble Brewing,/ }).click()
  const button = name => page.getByRole('button', { name, exact: true })
  const player = page.getByRole('combobox', { name: 'Players' })
  await button('Show history for Player 3').click()
  await expect(player).toHaveValue('seat-2')
  await button('Replay from Day 1').click()
  const slider = page.getByRole('slider', { name: 'Moment in the game' })
  await expect(slider).toHaveAttribute('aria-valuetext', /^Day 1,/)
  const phases = page.getByRole('combobox', { name: 'Jump to phase' })
  await phases.selectOption({ label: 'Night 1' })
  await expect(slider).toHaveAttribute('aria-valuetext', /^Night 1,/)
  const night = Number(await slider.inputValue())
  await button('Play').click()
  await expect(button('Pause')).toBeVisible()
  await expect(slider).toHaveValue(String(night + 1))
  await button('Step details').click()
  const dialog = page.getByRole('dialog', { name: 'Step details' })
  await expect(dialog).toContainText('Alexandrine avec un nom très long dies')
  await button('Close').click()
  await expect(button('Play')).toBeVisible()
  await button('Previous board change').click()
  await expect(slider).toHaveValue(String(night))
  await button('Next board change').click()
  await expect(slider).toHaveValue(String(night + 1))
  await slider.press('End')
  await expect(button('Next board change')).toBeDisabled()
  await button('Play').click()
  await expect(slider).toHaveValue('0')
  await button('Pause').click()
  await expect(button('Previous board change')).toBeDisabled()
  for (const [width, height] of [[320, 568], [844, 390], [1280, 800]]) {
    await page.setViewportSize({ width, height })
    await expect.poll(() => page.locator('.replay-bar').evaluate(bar => {
      const rect = bar.getBoundingClientRect()
      return rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight && bar.scrollWidth <= bar.clientWidth
    })).toBe(true)
  }
  await phases.selectOption({ label: 'Night 1' })
  await button('Next board change').click()
  await expect(page.locator('.replay-centre')).toContainText('Alexandrine avec un nom très long dies')
  // Choosing the current phase again returns to its first step.
  await phases.selectOption({ label: 'Night 1' })
  await expect(slider).toHaveValue(String(night))
  await button('Exit replay').click()
  await expect(page).toHaveURL(/\/history\/history-test-tb$/)
  await expect(player).toHaveValue('seat-2')
  await expect(page.locator('.history-hand[data-selected="true"]')).toHaveText('Player 3')
})
