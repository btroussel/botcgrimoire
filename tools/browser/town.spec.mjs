import { expect, test } from '@playwright/test'

import { open, reload } from './app.mjs'

test.use({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce' })

const button = (page, name) => page.getByRole('button', { name, exact: true })
const seats = page => page.locator('[data-seat-context-target]')
const seat = (page, index) => seats(page).nth(index).getByRole('button').first()
const seatLabels = page => seats(page).evaluateAll(each =>
  each.map(seat => seat.querySelector('[aria-label]')?.getAttribute('aria-label')))

// Sharing the town is the one thing in the app that uses the network: the Storyteller's device
// sends the town as the table may see it through the relay, and a player's phone in another
// browser follows it with their own token, and keeps their own grimoire of the town to itself.
// A seat is taken once: only the Storyteller frees it.
test('a shared town reaches a player\'s own device with their token alone, and their own grimoire stays there', async ({ page, browser }) => {
  await open(page, '/new')
  await button(page, 'Trouble Brewing').click()
  await button(page, 'Shuffle characters').click()
  await button(page, 'Open grimoire').click()
  await button(page, 'Deal at random').click()
  await expect(seats(page)).toHaveCount(7)
  const dealt = await seatLabels(page)
  const characters = dealt.map(label => label.split(', ')[1])
  // The deal closes the Setup window, whose own Share the town goes with it.
  await expect(button(page, 'Share the town')).toHaveCount(0)

  await button(page, 'More').click()
  // The code is there as the window opens.
  await button(page, 'Share the town').click()
  const shown = page.getByLabel(/^Town code /)
  await expect(shown).toHaveText(/^[A-Z2-9]{6}$/)
  const code = await shown.innerText()
  await expect(page.getByText('0 screens connected')).toBeVisible()

  // Another browser is another device: nothing of this game is stored there.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
  const player = await phone.newPage()
  // Home asks for the code in a window, which closes back to Home. A code typed in small letters
  // with a dash is the same code.
  await open(player, '/')
  await button(player, 'Join a town').click()
  const joining = player.getByRole('dialog', { name: 'Join a town' })
  await expect(button(joining, 'Join')).toBeDisabled()
  await button(joining, 'Close').click()
  await expect(joining).toHaveCount(0)
  await button(player, 'Join a town').click()
  await player.getByLabel('Town code').fill(`${code.slice(0, 3)}-${code.slice(3)}`.toLowerCase())
  await expect(player.getByLabel('Town code')).toHaveValue(code)
  await button(joining, 'Join').click()
  const chooser = player.getByRole('dialog', { name: 'Choose your seat' })
  await expect(chooser).toBeVisible()
  // The name is asked again before the token shows, and going back takes no seat.
  await button(chooser, 'Seat 5').click()
  const asked = player.getByRole('dialog', { name: 'Seat 5, is that you?' })
  await button(asked, 'Back').click()
  await button(chooser, 'Seat 2').click()
  await button(player.getByRole('dialog', { name: 'Seat 2, is that you?' }), 'See my token').click()
  await expect(player.getByRole('dialog')).toHaveCount(0)
  await expect(seats(player)).toHaveCount(7)
  // The seat is theirs from now on: the corner keeps Home and offers no other seat.
  await expect(button(player, 'Home')).toBeVisible()
  await expect(button(player, 'Choose your seat')).toHaveCount(0)
  // Their own token as they believe it, and every other seat face down.
  await expect.poll(() => seatLabels(player).then(labels => labels[1])).toMatch(/^Seat 2, ./)
  const seen = await seatLabels(player)
  expect(seen.filter((_, i) => i !== 1)).toEqual([1, 3, 4, 5, 6, 7].map(n => `Seat ${n}`))
  const own = seen[1].split(', ')[1]
  const text = await player.locator('body').innerText()
  for (const character of characters.filter((each, i) => i !== 1 && each !== own)) expect(text).not.toContain(character)

  // The Storyteller sees the seat held, and the screen connected.
  await expect(page.getByText('1 screen connected')).toBeVisible()
  await expect(button(page, 'Free Seat 2\'s seat')).toBeVisible()
  await expect(page.getByText('Connected', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')

  // The Storyteller's own seat menu, on the player's own grimoire of the town, drawn on the
  // player's screen alone. The seats and their deaths are the Storyteller's, so it lacks those rows.
  await seat(player, 2).click()
  const menu = player.getByRole('group', { name: 'Seat 3' })
  await expect(menu).toBeVisible()
  await expect(button(menu, 'Remove seat')).toHaveCount(0)
  await expect(button(menu, 'Mark dead')).toHaveCount(0)
  await button(menu, 'Change character').click()
  const guess = player.getByRole('dialog', { name: 'Character for Seat 3' })
  await button(guess, 'Imp').click()
  await expect(guess).toHaveCount(0)
  await expect.poll(() => seatLabels(player).then(labels => labels[2])).toMatch(/^Seat 3, Imp/)
  await seat(player, 2).click()
  await button(menu, 'Make evil').click()
  await expect(button(menu, 'Make good')).toBeVisible()
  await button(menu, 'Add a reminder').click()
  const reminders = player.getByRole('dialog', { name: 'Reminder for Seat 3' })
  await button(reminders, 'Poisoned, Poisoner').click()
  await expect(reminders).toHaveCount(0)
  await expect(button(seats(player).nth(2), 'Remove Poisoned')).toBeVisible()
  // Their own seat has the same menu.
  await seat(player, 1).click()
  const mine = player.getByRole('group', { name: 'Seat 2' })
  await expect(button(mine, 'Change character')).toBeVisible()
  await expect(button(mine, 'Remove seat')).toHaveCount(0)
  await player.keyboard.press('Escape')
  expect(await seatLabels(page)).toEqual(dealt)

  // The game moves on and the town follows, a death read out with the day.
  await button(page, 'Setup').click()
  await button(page, 'Start the first night').click()
  await seat(page, 3).click()
  await button(page, 'Mark dead').click()
  await page.keyboard.press('Escape')
  await expect(player.getByText('Night 1', { exact: true })).toBeVisible()
  await button(page, 'Night 1').click()
  await button(page, 'Start the day').click()
  await expect(player.getByText('Day 1', { exact: true })).toBeVisible()
  await expect.poll(() => seatLabels(player).then(labels => labels[3])).toBe('Seat 4, Dead')
  // What the player set stays as they set it, and a death has no row to undo it.
  expect((await seatLabels(player))[2]).toMatch(/^Seat 3, Imp/)
  await seat(player, 3).click()
  const dead = player.getByRole('group', { name: 'Seat 4' })
  await expect(button(dead, 'Change character')).toBeVisible()
  await expect(button(dead, 'Mark alive')).toHaveCount(0)
  await expect(button(dead, 'Spend ghost vote')).toHaveCount(0)
  await player.keyboard.press('Escape')

  // The Storyteller's reference is on the player's screen too, with the whole script and no filter.
  await button(player, 'Characters').click()
  await expect(player.getByText('Washerwoman').first()).toBeVisible()
  await expect(player.getByRole('radio', { name: 'In play', exact: true })).toHaveCount(0)
  await button(player, 'Characters').click()
  await expect(seats(player)).toHaveCount(7)

  // The Storyteller's eye is on the player's screen too. Its card comes up blank and offers
  // nothing written; typed words and the script's tokens go on it, as on the Storyteller's.
  await button(player, 'Show a card').click()
  const card = player.getByRole('dialog', { name: 'Show a card' })
  await expect(card.getByRole('textbox', { name: 'Message' })).toHaveValue('')
  await expect(button(card, 'Yes')).toHaveCount(0)
  await expect(button(card, 'This is the Demon')).toHaveCount(0)
  await card.getByRole('radio', { name: 'Tokens', exact: true }).check()
  await button(card, 'Washerwoman').click()
  await expect(card.locator('[data-card-tokens] text')).toHaveText(['WASHERWOMAN'])
  await card.getByRole('radio', { name: 'Letters', exact: true }).check()
  await card.getByRole('textbox', { name: 'Message' }).fill('I choose Seat 4')
  await expect(card.locator('[data-card-tokens] text')).toHaveText(['WASHERWOMAN'])
  await button(card, 'Close').click()
  await expect(card).toHaveCount(0)
  // Nothing is kept from one card to the next.
  await button(player, 'Show a card').click()
  await expect(card.getByRole('textbox', { name: 'Message' })).toHaveValue('')
  await expect(card.locator('[data-card-tokens] text')).toHaveCount(0)
  await player.keyboard.press('Escape')
  await expect(card).toHaveCount(0)

  // A reload sits the player back down with their grimoire, and asks nothing.
  await reload(player)
  await expect.poll(() => seatLabels(player).then(labels => labels[1])).toMatch(/^Seat 2, ./)
  await expect.poll(() => seatLabels(player).then(labels => labels[2])).toMatch(/^Seat 3, Imp/)
  await expect(player.getByRole('dialog', { name: 'Choose your seat' })).toHaveCount(0)
  await expect(button(player, 'Choose your seat')).toHaveCount(0)
  // A reminder comes off with a tap, as on the Storyteller's board.
  await button(seats(player).nth(2), 'Remove Poisoned').click()
  await expect(button(seats(player).nth(2), 'Remove Poisoned')).toHaveCount(0)

  // A second screen finds that seat taken, and one that only watches may still sit later.
  const other = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
  const watcher = await other.newPage()
  await open(watcher, `/town?code=${code}`)
  const theirs = watcher.getByRole('dialog', { name: 'Choose your seat' })
  await expect(button(theirs, 'Seat 2')).toBeDisabled()
  await expect(button(theirs, 'Seat 3')).toBeEnabled()
  await button(theirs, 'Just watch').click()
  expect(await seatLabels(watcher)).toEqual(Array.from({ length: 7 }, (_, i) => i === 3 ? 'Seat 4, Dead' : `Seat ${i + 1}`))
  await expect(button(watcher, 'Choose your seat')).toBeVisible()

  // Only the Storyteller frees a seat, and its screen may then sit again.
  await button(page, 'More').click()
  await button(page, 'Share the town').click()
  await expect(page.getByText('2 screens connected')).toBeVisible()
  await button(page, 'Free Seat 2\'s seat').click()
  await expect(button(player, 'Choose your seat')).toBeVisible()
  await button(watcher, 'Choose your seat').click()
  await expect(button(theirs, 'Seat 2')).toBeEnabled()
  // A player may type their name as they sit. It renames the seat on the Storyteller's board,
  // and so on every screen.
  await button(theirs, 'Seat 3').click()
  const naming = watcher.getByRole('dialog', { name: 'Seat 3, is that you?' })
  await expect(naming.getByLabel('Your name')).toHaveValue('Seat 3')
  await naming.getByLabel('Your name').fill('Ana')
  await button(naming, 'See my token').click()
  await expect.poll(() => seatLabels(page).then(labels => labels[2])).toBe(dealt[2].replace('Seat 3', 'Ana'))
  await expect.poll(() => seatLabels(watcher).then(labels => labels[2])).toMatch(/^Ana, ./)
  await expect.poll(() => seatLabels(player).then(labels => labels[2])).toMatch(/^Ana, Imp/)
  await expect(button(page, 'Free Ana\'s seat')).toBeVisible()

  // Stopping first turns the window into the question, saying who loses the town; keeping on
  // brings the code back.
  const sharing = page.getByRole('dialog', { name: 'Share the town' })
  await button(sharing, 'Stop sharing').click()
  await expect(sharing.getByRole('heading', { name: 'Stop sharing?' })).toBeVisible()
  await expect(sharing.getByText('2 connected screens lose the town')).toBeVisible()
  await expect(sharing.getByText('Ana\'s seat is freed')).toBeVisible()
  await expect(sharing.getByText('This code will stop working')).toBeVisible()
  await expect(button(sharing, 'Copy the link')).toHaveCount(0)
  await button(sharing, 'Keep sharing').click()
  await expect(sharing.getByLabel(/^Town code /)).toBeVisible()
  // Stopping ends the town on every screen, and its code with it.
  await button(sharing, 'Stop sharing').click()
  await button(sharing, 'Stop sharing').click()
  await expect(page.getByRole('dialog', { name: 'Share the town' })).toHaveCount(0)
  await expect(player.getByText('Sharing has ended.')).toBeVisible()
  await open(player, `/town?code=${code}`)
  await expect(player.getByText('No town has this code.')).toBeVisible()
  // Another code is asked for on Home, in the same window, and so is one the address lacks.
  await button(player, 'Type another code').click()
  await expect(player.getByRole('dialog', { name: 'Join a town' })).toBeVisible()
  await expect(player.getByLabel('Town code')).toHaveValue('')
  await player.keyboard.press('Escape')
  await expect(player.getByRole('dialog', { name: 'Join a town' })).toHaveCount(0)
  await expect(button(player, 'Join a town')).toBeVisible()
  await player.goto('/town')
  await expect(player.getByRole('dialog', { name: 'Join a town' })).toBeVisible()
  await other.close()
  await phone.close()
})
