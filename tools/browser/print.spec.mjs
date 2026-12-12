import { deflateRawSync } from 'node:zlib'

import { expect, test } from '@playwright/test'

import { open } from './app.mjs'

test.use({ serviceWorkers: 'block' })

// Browsers leave CSS backgrounds off paper unless the reader turns them on, so the art on the
// printed sheet has to be a drawn image. react-native-web's Image keeps a transparent <img> under
// its background, so loaded alone is not enough.
const drawn = (locator) => locator.evaluate((img) =>
  img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0 && getComputedStyle(img).opacity === '1')

test('the whole count table fits above both night orders on a narrow phone and still prints', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Open Trouble Brewing', exact: true }).click()
  const table = page.getByRole('table', { name: 'Counts', exact: true })
  await expect(table.getByRole('columnheader')).toHaveText(['Counts', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15'])
  await expect(table.getByRole('rowheader')).toHaveText(['Townsfolk', 'Outsiders', 'Minions', 'Demon'])
  await expect(table.getByRole('button')).toHaveCount(0)
  const town = table.getByRole('rowheader', { name: 'Townsfolk', exact: true })
  expect(await town.evaluate(th => {
    const range = document.createRange()
    range.selectNodeContents(th)
    return range.getClientRects().length
  })).toBe(1)
  await table.scrollIntoViewIfNeeded()
  await expect(table).toBeInViewport({ ratio: 1 })
  const widths = await table.getByRole('columnheader').evaluateAll(cells => cells.slice(1).map(cell => cell.getBoundingClientRect().width))
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1)
  const nights = page.locator('#script-sheet-nights')
  const first = await nights.getByRole('heading', { name: 'First night', exact: true }).boundingBox()
  const other = await nights.getByRole('heading', { name: 'Other nights', exact: true }).boundingBox()
  expect(first.y).toBe(other.y)
  expect(first.x + first.width).toBeLessThanOrEqual(other.x)
  await page.emulateMedia({ media: 'print' })
  await expect(table).toBeVisible()
})

test('the printed sheet keeps the script logo and the night markers', async ({ page }) => {
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Open Trouble Brewing', exact: true }).click()
  await page.emulateMedia({ media: 'print' })

  const logo = page.locator('#script-sheet-logo img')
  await expect(logo).toBeVisible()
  await expect.poll(() => drawn(logo)).toBe(true)

  // Each night order opens with Dusk, a marker rather than a character.
  const dusk = page.locator('#script-sheet-nights img').first()
  await expect(dusk).toBeVisible()
  await expect.poll(() => drawn(dusk)).toBe(true)
})

// The app's own link form: the script file deflated into the fragment, base64url.
const scriptLink = (items) =>
  '/scripts#script=' + deflateRawSync(Buffer.from(JSON.stringify(items))).toString('base64url')

test('paper lists the Travellers, Fabled and Loric beside the night orders, not on a page of their own', async ({ page }) => {
  await open(page, scriptLink([
    { id: '_meta', name: 'Paper Test', author: 'Camille', bootlegger: ['The Demon may choose to kill no one.'] },
    'washerwoman', 'chef', 'slayer', 'butler', 'poisoner', 'lleech', 'thief', 'spiritofivory',
  ]))
  await expect(page.getByRole('heading', { name: 'Paper Test', exact: true })).toBeVisible()
  await expect(page.getByText('by Camille', { exact: true }).first()).toBeVisible()
  await expect(page.locator('#script-sheet-reference-traveller')).toBeHidden()
  await expect(page.locator('#script-sheet-page-foot')).toBeHidden()

  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#script-sheet-block-traveller')).toBeHidden()
  await expect(page.locator('#script-sheet-block-fabled')).toBeHidden()
  await expect(page.locator('#script-sheet-reference-traveller').getByText('Thief', { exact: true })).toBeVisible()
  await expect(page.locator('#script-sheet-reference-fabled').getByText('Spirit of Ivory', { exact: true })).toBeVisible()
  // As on the official sheet, the Djinn heads the jinxes, the Fabled and Loric need no heading, and
  // the Bootlegger's rules follow it to this page.
  await expect(page.locator('#script-sheet-refrow-djinn')).toBeVisible()
  await expect(page.locator('#script-sheet-jinxlist').getByText('If the Slayer slays the Lleech host, the host dies.', { exact: true })).toBeVisible()
  await expect(page.locator('#script-sheet-reference-fabled').getByText('Fabled', { exact: true })).toHaveCount(0)
  await expect(page.locator('#script-sheet-reference-loric').getByText('The Demon may choose to kill no one.', { exact: true })).toBeVisible()
  // The head still names the Fabled, whose rule is on the next page.
  await expect(page.locator('#script-sheet-head').getByText('Spirit of Ivory', { exact: true })).toBeVisible()
  const foot = page.locator('#script-sheet-page-foot')
  await expect(foot).toBeVisible()
  await expect(foot).toContainText('The Pandemonium Institute')
  await expect(foot).toContainText('* Not the first night.')
})

// A custom script's logo given as a web address is the only art the app fetches. At a table with
// no signal it never arrives, and the sheet has to show the bundled logo rather than an empty box.
const logoScript = (address) => scriptLink([{ id: '_meta', name: 'Logo Test', logo: address }, 'washerwoman', 'imp'])
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

test('a script logo the network cannot reach gives way to the bundled one, on screen and on paper', async ({ page }) => {
  const address = 'https://logo.test/lost.png'
  await page.route(address, (route) => route.abort())
  await open(page, logoScript(address))
  await expect(page.getByRole('heading', { name: 'Logo Test', exact: true })).toBeVisible()

  const logo = page.locator('#script-sheet-logo img')
  await expect.poll(() => drawn(logo)).toBe(true)
  await expect(logo).not.toHaveAttribute('src', address)
  await page.emulateMedia({ media: 'print' })
  await expect.poll(() => drawn(logo)).toBe(true)
})

test('a script logo the network reaches is the one drawn', async ({ page }) => {
  const address = 'https://logo.test/reached.png'
  await page.route(address, (route) => route.fulfill({ contentType: 'image/png', body: pixel }))
  await open(page, logoScript(address))

  const logo = page.locator('#script-sheet-logo img')
  await expect.poll(() => drawn(logo)).toBe(true)
  await expect(logo).toHaveAttribute('src', address)
})

const preview = async page => {
  await page.getByRole('button', { name: 'Print', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Print preview' })
  await expect(dialog.getByRole('button', { name: 'Print', exact: true })).toBeEnabled()
  return dialog
}

test('preview keeps a single Demon on the left, prints the visible pages and remembers only the paper choices', async ({ page }) => {
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Open Trouble Brewing' }).click()
  const dialog = await preview(page)
  const ready = dialog.locator('.print-bed[data-ready=true]')
  await expect(ready.locator('.leaf')).toHaveCount(2)
  const first = await ready.locator('.cluster.townsfolk .entry').first().boundingBox()
  const demon = await ready.locator('.cluster.demon .entry').boundingBox()
  expect(demon.x).toBeCloseTo(first.x, 1)
  expect(demon.width).toBeCloseTo(first.width, 1)
  await expect(ready.locator('.night-list').first().getByText('Dusk', { exact: true })).toBeVisible()
  await expect(ready.locator('.first .step img').first()).toHaveAttribute('src', await page.locator('#script-sheet-nights img').first().getAttribute('src'))
  await expect(dialog.getByRole('status')).toContainText('2 pages')
  await expect(ready.locator('.night small, .night .flourish, .rule svg')).toHaveCount(0)
  await dialog.getByRole('radio', { name: 'Damask' }).check()
  await dialog.getByRole('radio', { name: 'Fine' }).check()
  await dialog.getByRole('radio', { name: 'Illustrated back' }).check()
  await expect(ready.locator('.cover.damask .frame.fine')).toBeVisible()
  await dialog.locator('#print-logo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: pixel })
  await expect(ready.locator('.script-logo')).toHaveAttribute('src', /^data:image/)
  await expect(ready.locator('.coverlogo')).toHaveAttribute('src', await ready.locator('.script-logo').getAttribute('src'))
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#script-sheet')).toBeHidden()
  await expect(page.locator('.print-options')).toBeHidden()
  await expect(page.locator('.print-pages .leaf').first()).toHaveCSS('transform', 'none')
  await page.emulateMedia({ media: 'screen' })
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Open Trouble Brewing' }).click()
  await preview(page)
  await expect(ready.locator('.cover.damask .frame.fine')).toBeVisible()
  await expect(ready.locator('.script-logo')).not.toHaveAttribute('src', /^data:image/)
})

const fullNight = [
  'clockmaker', 'snakecharmer', 'mathematician', 'dreamer', 'flowergirl', 'towncrier', 'oracle',
  'savant', 'seamstress', 'philosopher', 'artist', 'juggler', 'sage', 'sweetheart', 'klutz',
  'barber', 'mutant', 'witch', 'cerenovus', 'pithag', 'eviltwin', 'nodashii', 'vigormortis',
  'vortox', 'fanggu', 'monk', 'gambler', 'fortuneteller', 'barista', 'harlot', 'butcher', 'bonecollector', 'deviant',
]

test('a custom script with 27 night steps keeps the last step and the counts above the foot on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await open(page, scriptLink([{ id: '_meta', name: 'Late night', author: 'Camille' }, ...fullNight]))
  const dialog = await preview(page)
  const paper = dialog.locator('.print-bed[data-ready=true]')
  await expect(paper.locator('.leaf')).toHaveCount(2)
  await expect(paper.locator('.front .author')).toHaveText('by Camille')
  await expect(paper.locator('.other .step')).toHaveCount(27)
  for (const selector of ['.other .step:last-child', 'table']) {
    const item = await paper.locator(selector).boundingBox()
    const foot = await paper.locator('.aid footer').boundingBox()
    expect(item.y + item.height).toBeLessThan(foot.y)
  }
  await dialog.getByRole('combobox', { name: 'Back' }).selectOption('only')
  await expect(paper.locator('.leaf')).toHaveCount(1)
  await expect(dialog.getByRole('status')).toContainText('1 page')
  await expect(paper.locator('.aid')).toBeVisible()
  await dialog.getByRole('combobox', { name: 'Back' }).selectOption('front')
  await expect(paper.locator('.front')).toBeVisible()
  await expect(paper.locator('.aid')).toHaveCount(0)
})

test('a long script keeps every character when the roles and nights need extra pages', async ({ page }) => {
  const ids = [...fullNight, 'chambermaid', 'innkeeper', 'undertaker', 'empath', 'sailor', 'exorcist',
    'courtier', 'gossip', 'poisoner', 'godfather', 'lunatic', 'pukka', 'po', 'zombuul', 'shabaloth', 'assassin', 'devilsadvocate']
  await open(page, scriptLink([{ id: '_meta', name: 'Long script' }, ...ids]))
  const dialog = await preview(page)
  await expect(dialog.locator('.front')).toHaveCount(2)
  await expect(dialog.locator('.aid')).toHaveCount(2)
  const printed = await dialog.locator('[data-character]').evaluateAll(rows => rows.map(row => row.dataset.character))
  expect(printed.filter(id => id !== 'djinn').sort()).toEqual(ids.sort())
  expect(await dialog.locator('.entry .text').evaluateAll(texts =>
    texts.every(el => parseFloat(getComputedStyle(el).fontSize) >= 8 * 96 / 72))).toBe(true)
})

test('a lone homebrew role stays in the first column and can print with a damaged picture', async ({ page }) => {
  const image = 'data:image/png;base64,AA'
  const role = { id: 'bellringerx7', name: 'Bell Ringer', team: 'townsfolk', ability: 'You hear a bell.', image }
  await open(page, scriptLink([{ id: '_meta', name: 'A bell', author: 'Camille' }, role, 'poisoner', 'baron', 'imp']))
  const dialog = await preview(page)
  const row = dialog.locator('[data-character="bellringerx7"]')
  const icon = row.locator('img')
  await expect(icon).not.toHaveAttribute('src', image)
  expect(await drawn(icon)).toBe(true)
  const first = await dialog.locator('.minion .entry').first().boundingBox()
  const box = await row.boundingBox()
  expect(box.x).toBeCloseTo(first.x, 1)
  expect(box.width).toBeCloseTo(first.width, 1)
})
