import { deflateRawSync } from 'node:zlib'

import { expect, test } from '@playwright/test'

import { open, reload } from './app.mjs'

const script = (name) => [
  { id: '_meta', name, author: 'Camille', bootlegger: ['Dead players may whisper.'] },
  'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk', 'ravenkeeper',
  'virgin', 'slayer', 'soldier', 'mayor', 'butler', 'drunk', 'recluse', 'saint', 'poisoner', 'spy', 'scarletwoman', 'baron', 'imp',
  { id: 'brewerx7k2', name: 'Brewer', team: 'townsfolk', ability: 'Each night, choose a player: you learn whether they are drunk or poisoned.' },
]

// The link the app made before the site kept scripts, which carries the file in its address,
// deflated: it never held an embedded image, and those already sent must keep opening.
const carriedLink = (items) =>
  '/scripts#script=' + deflateRawSync(Buffer.from(JSON.stringify(items))).toString('base64url')

const device = async (browser, baseURL, permissions = []) => {
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block', viewport: { width: 390, height: 844 }, permissions })
  return { context, page: await context.newPage() }
}

// A device with no connection, as far as creating a link goes. The specs block the service worker,
// which is what serves the app's own files offline, so only the request to the site is cut.
const unreachable = (context) => context.route('**/api/scripts', (route) => route.abort('internetdisconnected'))

const importFile = async (page, items) => {
  await page.getByRole('button', { name: 'Import a script', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose a file', exact: true }).click()
  await (await chooser).setFiles({ name: 'script.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(items)) })
}

// A picked file opens unsaved, so saving it is its own step.
const importAndSave = async (page, items) => {
  await importFile(page, items)
  await page.getByRole('button', { name: 'Save to your scripts', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
}

test('a file imported twice is kept once', async ({ browser, baseURL }) => {
  const { context, page } = await device(browser, baseURL)
  try {
    await open(page, '/scripts')
    await importFile(page, script('Filed Script'))
    await expect(page.getByRole('heading', { name: 'Filed Script', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'Save to your scripts', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Back', exact: true }).first().click()
    await expect(page.getByRole('button', { name: 'Open Filed Script', exact: true })).toHaveCount(1)

    // The same file again reads as the saved script rather than offering a second copy.
    await importFile(page, script('Filed Script'))
    await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save to your scripts', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'Back', exact: true }).first().click()
    await expect(page.getByRole('button', { name: 'Open Filed Script', exact: true })).toHaveCount(1)
  } finally {
    await context.close()
  }
})

test('a file shows its own art before it is saved, even over a copy saved from a link without it', async ({ browser, baseURL }) => {
  const icon = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='
  const items = script('Drawn Script').map((item) => (typeof item === 'object' && item.id === 'brewerx7k2' ? { ...item, image: icon } : item))
  const brewer = (page) => page.locator('#script-sheet-row-brewerx7k2 img').first()
  const { context, page } = await device(browser, baseURL)
  try {
    // A link from before carries no art, so the copy saved from it draws the team's icon.
    await open(page, carriedLink(script('Drawn Script')))
    await page.getByRole('button', { name: 'Save to your scripts', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
    await expect(brewer(page)).not.toHaveAttribute('src', icon)
    await page.getByRole('button', { name: 'Back', exact: true }).first().click()

    // The file read on top of it draws the art it carries, before and after it is saved.
    await importFile(page, items)
    await expect(page.getByRole('button', { name: 'Save to your scripts', exact: true })).toBeVisible()
    await expect(brewer(page)).toHaveAttribute('src', icon)
    await page.getByRole('button', { name: 'Save to your scripts', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
    await expect(brewer(page)).toHaveAttribute('src', icon)
  } finally {
    await context.close()
  }
})

// The link is made on the site: the script file goes there with its images, and whoever has the
// link or its code reads it back.
test('a created link opens the script on another device with its art, by the link or by its code', async ({ browser, baseURL }) => {
  const icon = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='
  const items = script('Shared Script').map((item) => (typeof item === 'object' && item.id === 'brewerx7k2' ? { ...item, image: icon } : item))
  const brewer = (page) => page.locator('#script-sheet-row-brewerx7k2 img').first()
  const sender = await device(browser, baseURL, ['clipboard-read', 'clipboard-write'])
  const receiver = await device(browser, baseURL)
  const typist = await device(browser, baseURL)
  try {
    await open(sender.page, '/scripts')
    await importAndSave(sender.page, items)
    await sender.page.getByRole('button', { name: 'Share', exact: true }).click()
    // Nothing leaves the device until the link is asked for.
    await expect(sender.page.getByRole('img', { name: 'QR code for Shared Script' })).toHaveCount(0)
    await sender.page.getByRole('button', { name: 'Create the link', exact: true }).click()
    const shown = sender.page.getByLabel(/^Script code /)
    await expect(shown).toHaveText(/^[A-Z2-9]{4} [A-Z2-9]{4}$/)
    const code = (await shown.innerText()).replace(' ', '')
    await expect(sender.page.getByRole('img', { name: 'QR code for Shared Script' })).toBeVisible()
    await sender.page.getByRole('button', { name: 'Copy the link', exact: true }).click()
    await expect(sender.page.getByRole('button', { name: 'Link copied', exact: true })).toBeVisible()
    const link = await sender.page.evaluate(() => navigator.clipboard.readText())
    expect(link).toBe(`http://127.0.0.1:4173/scripts#s=${code}`)
    // The window opens on the same link from then on.
    await sender.page.keyboard.press('Escape')
    await sender.page.getByRole('button', { name: 'Share', exact: true }).click()
    await expect(sender.page.getByLabel(/^Script code /)).toHaveText(`${code.slice(0, 4)} ${code.slice(4)}`)

    const { page } = receiver
    await open(page, link)
    await expect(page.getByRole('heading', { name: 'Shared Script', exact: true })).toBeVisible()
    await expect(page.getByText('Brewer', { exact: true })).toBeVisible()
    await expect(brewer(page)).toHaveAttribute('src', icon)
    // The homebrew rules travel with the link and read under the Bootlegger, whose ability promises them.
    await expect(page.locator('#script-sheet-row-bootlegger').getByRole('list', { name: 'Homebrew rules' }).getByRole('listitem'))
      .toContainText(['Dead players may whisper.'])
    await page.getByRole('button', { name: 'Save to your scripts', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
    expect(new URL(page.url()).hash).toBe('')
    await page.getByRole('button', { name: 'Back', exact: true }).first().click()
    await expect(page.getByRole('button', { name: 'Open Shared Script', exact: true })).toHaveCount(1)

    // Opened again, the link reads as the saved script rather than offering a second copy.
    await open(page, link)
    await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save to your scripts', exact: true })).toHaveCount(0)

    // The code typed where a link goes, in any case, opens the same script.
    await open(typist.page, '/scripts')
    await typist.page.getByRole('button', { name: 'Import a script', exact: true }).click()
    await typist.page.getByLabel('Link, code or script text').fill(`${code.slice(0, 4).toLowerCase()} ${code.slice(4).toLowerCase()}`)
    await typist.page.getByRole('button', { name: 'Open the link', exact: true }).click()
    await expect(typist.page.getByRole('heading', { name: 'Shared Script', exact: true })).toBeVisible()
    await expect(brewer(typist.page)).toHaveAttribute('src', icon)

    // Deleting the link ends it for everyone, and a copy already saved stays.
    await sender.page.getByRole('button', { name: 'Delete this link', exact: true }).click()
    await sender.page.getByRole('dialog').getByRole('button', { name: 'Delete this link', exact: true }).click()
    await expect(sender.page.getByRole('button', { name: 'Create the link', exact: true })).toBeVisible()
    await open(typist.page, link)
    await expect(typist.page.getByText('No script has this code. Its link may have been deleted or have expired.', { exact: true })).toBeVisible()
    await open(page, '/scripts')
    await expect(page.getByRole('button', { name: 'Open Shared Script', exact: true })).toHaveCount(1)
  } finally {
    await sender.context.close()
    await receiver.context.close()
    await typist.context.close()
  }
})

// A link gives the script as it stood. A changed script gets a link of its own, and the window
// names the older one, since nowhere else can delete it.
test('a changed script gets a link of its own, and the older link can be deleted beside it', async ({ browser, baseURL }) => {
  const { context, page } = await device(browser, baseURL)
  const code = async () => (await page.getByLabel(/^Script code /).innerText()).replace(' ', '')
  const kept = async (each) => (await page.request.get(`/api/scripts/${each}`)).status()
  try {
    await open(page, '/scripts')
    await importAndSave(page, script('Twice Shared'))
    await page.getByRole('button', { name: 'Share', exact: true }).click()
    await page.getByRole('button', { name: 'Create the link', exact: true }).click()
    const first = await code()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Back', exact: true }).first().click()

    await importAndSave(page, script('Twice Shared').filter((item) => item !== 'mayor'))
    await page.getByRole('button', { name: 'Share', exact: true }).click()
    await expect(page.getByText(`An older link, ${first.slice(0, 4)} ${first.slice(4)}, still gives this script as it was before its last changes.`, { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Create the link', exact: true }).click()
    const second = await code()
    expect(second).not.toBe(first)
    expect(await kept(first)).toBe(200)

    await page.getByRole('button', { name: 'Delete the older link', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete the older link', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Delete the older link', exact: true })).toHaveCount(0)
    expect(await kept(first)).toBe(404)
    expect(await kept(second)).toBe(200)
    await expect(page.getByLabel(/^Script code /)).toHaveText(`${second.slice(0, 4)} ${second.slice(4)}`)
  } finally {
    await context.close()
  }
})

// Creating a link is the one step that needs a connection. Without one the window says so, and
// the file is still there.
test('without a connection no link is made, and the window says why', async ({ browser, baseURL }) => {
  const { context, page } = await device(browser, baseURL)
  try {
    await open(page, '/scripts')
    await importAndSave(page, script('Unsent Script'))
    await unreachable(context)
    await page.getByRole('button', { name: 'Share', exact: true }).click()
    await page.getByRole('button', { name: 'Create the link', exact: true }).click()
    await expect(page.getByText('No connection. Creating the link needs the network. Try again once connected, or export the file.', { exact: true })).toBeVisible()
    await expect(page.getByLabel(/^Script code /)).toHaveCount(0)
    await expect(page.getByRole('img', { name: 'QR code for Unsent Script' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Export as a file', exact: true })).toBeVisible()
    // Once the connection is back, the same button makes the link.
    await context.unroute('**/api/scripts')
    await page.getByRole('button', { name: 'Create the link', exact: true }).click()
    await expect(page.getByLabel(/^Script code /)).toHaveText(/^[A-Z2-9]{4} [A-Z2-9]{4}$/)
  } finally {
    await context.close()
  }
})

// The app no longer makes a link that carries its script, but those already sent still open, on
// a device that has never been online with the site's Worker.
test('a link from before, which carries its script, still opens and is saved once', async ({ browser, baseURL }) => {
  const { context, page } = await device(browser, baseURL)
  try {
    await unreachable(context)
    const link = carriedLink(script('Carried Script'))
    await open(page, link)
    await expect(page.getByRole('heading', { name: 'Carried Script', exact: true })).toBeVisible()
    await expect(page.getByText('Brewer', { exact: true })).toBeVisible()
    // The homebrew rules travel with the link and read under the Bootlegger, whose ability promises them.
    await expect(page.locator('#script-sheet-row-bootlegger').getByRole('list', { name: 'Homebrew rules' }).getByRole('listitem'))
      .toContainText(['Dead players may whisper.'])
    await page.getByRole('button', { name: 'Save to your scripts', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
    expect(new URL(page.url()).hash).toBe('')
    await page.getByRole('button', { name: 'Back', exact: true }).first().click()
    await expect(page.getByRole('button', { name: 'Open Carried Script', exact: true })).toHaveCount(1)

    // Opened again, the link reads as the saved script rather than offering a second copy.
    await open(page, link)
    await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save to your scripts', exact: true })).toHaveCount(0)
  } finally {
    await context.close()
  }
})

// A script with an image of its own also offers the share sheet its file, which carries it whole.
test('a script with a logo of its own offers its file to the share sheet', async ({ browser, baseURL }) => {
  const { context, page } = await device(browser, baseURL)
  try {
    // Desktop Chromium has no share sheet, so the test stands in for one that takes a JSON file.
    await page.addInitScript(() => {
      navigator.canShare = (data) => (data.files ?? []).every((file) => file.name.endsWith('.json'))
      navigator.share = async (data) => { window.shared = { name: data.files[0].name, text: await data.files[0].text() } }
    })
    await open(page, '/scripts')
    const logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const [meta, ...characters] = script('Lit Script')
    await importAndSave(page, [{ ...meta, logo }, ...characters])
    await page.getByRole('button', { name: 'Share', exact: true }).click()
    await page.getByRole('button', { name: 'Share the file', exact: true }).click()
    await expect.poll(() => page.evaluate(() => window.shared?.name)).toBe('lit-script.json')
    expect(JSON.parse(await page.evaluate(() => window.shared.text))[0].logo).toBe(logo)
  } finally {
    await context.close()
  }
})

test('New game and the library lead to each other', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const button = (name) => page.getByRole('button', { name, exact: true })
  // The pages under this one stay in the document, hidden, and text is found there too.
  const shown = (text) => page.getByText(text, { exact: true }).filter({ visible: true })
  await open(page, '/new')
  // A script New game does not list is one tap from the library's import window.
  await button('Import a script').click()
  await expect(button('Choose a file')).toBeVisible()
  await expect(page).toHaveURL(/\/scripts$/)
  const chooser = page.waitForEvent('filechooser')
  await button('Choose a file').click()
  await (await chooser).setFiles({ name: 'script.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(script('Table Script'))) })
  await expect(page.getByRole('heading', { name: 'Table Script', exact: true })).toBeVisible()
  // A file opens unsaved, and only a script on the device starts a game.
  await expect(button('New game')).toHaveCount(0)
  await button('Save to your scripts').click()
  await expect(button('New game')).toBeVisible()
  // Every toolbar control stays on the paper at phone width.
  const toolbar = page.locator('#script-sheet-toolbar')
  expect(await toolbar.evaluate(bar => bar.scrollWidth <= bar.clientWidth)).toBe(true)
  // A phone has no hover to name a glyph, so the copy and Print are written out in More.
  await expect(toolbar.getByRole('button', { name: 'Print', exact: true })).toHaveCount(0)
  // A mouse reads a glyph's name in its tooltip, which sits on a wrapper around the button.
  await expect(toolbar.locator('[title="Share"]').getByRole('button', { name: 'Share', exact: true })).toBeVisible()
  await toolbar.getByRole('button', { name: 'More', exact: true }).click()
  const more = page.locator(':popover-open')
  await expect(more.getByRole('button', { name: 'Edit a copy', exact: true })).toBeVisible()
  await expect(more.getByRole('button', { name: 'Print', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(more).toHaveCount(0)

  // The sheet starts a game on its script, on the bag, and Back returns to the sheet.
  await button('New game').click()
  await expect(page).toHaveURL(/\/new\?script=\w+$/)
  await expect(button('Open grimoire')).toBeVisible()
  await expect(shown('Table Script')).toBeVisible()
  await button('Back').click()
  await expect(button('Share')).toBeVisible()
  await button('New game').click()
  await button('Open grimoire').click()
  await expect(page).toHaveURL(/\/game\/\w+$/)

  // An edition's sheet does the same, and a reload keeps the script.
  await open(page, '/scripts')
  await button('Open Bad Moon Rising').click()
  await button('New game').click()
  await expect(page).toHaveURL(/\/new\?script=bmr$/)
  await expect(shown('Bad Moon Rising')).toBeVisible()
  await expect(button('Open grimoire')).toBeVisible()
  await reload(page)
  await expect(button('Open grimoire')).toBeVisible()
  await expect(shown('Bad Moon Rising')).toBeVisible()
})
