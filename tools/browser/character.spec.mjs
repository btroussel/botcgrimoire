import { fileURLToPath } from 'node:url'

import { expect, test } from '@playwright/test'

import { open } from './app.mjs'

const art = (file) => fileURLToPath(new URL(`../../assets/art/characters/tb/${file}`, import.meta.url))

const choose = async (page, label, file) => {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: label, exact: true }).click()
  await (await chooser).setFiles(art(file))
}

const sideImages = (page) => page.getByRole('radiogroup', { name: 'Side shown', exact: true }).locator('img').evaluateAll((images) => images.map((image) => image.src))

test('a homebrew character keeps its own image for the other side, or is drawn red from its main one', async ({ page }) => {
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Create a character', exact: true }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Lamplighter')
  await page.getByRole('textbox', { name: 'Ability', exact: true }).fill('Each night, learn which player is lit.')
  // The other side has nothing to differ from until the main image exists.
  await expect(page.getByRole('radiogroup', { name: 'Side shown', exact: true })).toHaveCount(0)
  await choose(page, 'Choose an image', 'chef_g.webp')

  await page.getByRole('radio', { name: 'Evil', exact: true }).check()
  await expect(page.getByText('The other side\'s image, made red. Tap the token to choose one for this side.', { exact: true })).toBeVisible()
  // A good character with no evil image shows a red copy of its main one, made a moment later.
  const [good] = await sideImages(page)
  await expect.poll(async () => (await sideImages(page))[1]).not.toBe(good)
  const [, red] = await sideImages(page)
  expect(red).toMatch(/^data:image\//)
  await choose(page, 'Choose the image for the evil side', 'chef_e.webp')
  // The editor decodes and re-encodes a picked file, so its image shows a moment after the pick.
  // Until then the evil side still shows the red copy.
  await expect.poll(async () => (await sideImages(page))[1]).not.toBe(red)
  const [kept, evil] = await sideImages(page)
  expect(kept).toBe(good)

  await page.getByRole('radio', { name: 'Good', exact: true }).check()
  await expect(page.getByRole('button', { name: 'Remove both images', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Save character', exact: true }).click()

  await page.getByRole('button', { name: 'Edit Lamplighter', exact: true }).click()
  await expect.poll(() => sideImages(page)).toEqual([good, evil])
  await page.getByRole('radio', { name: 'Evil', exact: true }).check()
  await page.getByRole('button', { name: 'Use one image for both sides', exact: true }).click()
  await expect.poll(() => sideImages(page)).toEqual([good, red])
})

test('the character editor shows a field\'s limit and stops at twenty reminder tokens', async ({ page }) => {
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Create a character', exact: true }).click()
  const ability = page.getByRole('textbox', { name: 'Ability', exact: true })
  // A short ability carries no count; near the limit it shows, and a longer paste stops at it.
  await ability.fill('a'.repeat(100))
  await expect(page.getByText('100/250', { exact: true })).toHaveCount(0)
  await ability.fill('a'.repeat(231))
  await expect(page.getByText('231/250', { exact: true })).toBeVisible()
  await ability.fill('a'.repeat(300))
  await expect(ability).toHaveValue('a'.repeat(250))
  await expect(page.getByText('250/250', { exact: true })).toBeVisible()

  const add = page.getByRole('button', { name: 'Add a reminder token', exact: true })
  for (let n = 1; n <= 20; n++) await add.click()
  await expect(page.getByRole('textbox', { name: 'Reminder token 20', exact: true })).toBeVisible()
  await expect(add).toHaveCount(0)
})

test('preview shows the draft, then returns to the same fields on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await open(page, '/scripts')
  const button = name => page.getByRole('button', { name, exact: true })
  const field = name => page.getByRole('textbox', { name, exact: true })
  await button('Create a character').click()
  await expect(button('First night')).toHaveAttribute('aria-expanded', 'false')
  await expect(button('Preview')).toBeInViewport({ ratio: 1 })
  await field('Name').fill('Lamplighter')
  await field('Ability').fill('Each night, learn which player is lit.')
  await button('Add a reminder token').click()
  await field('Reminder token 1').fill('Lit')
  await button('First night').click()
  await page.getByRole('radio', { name: 'Before the evil team', exact: true }).check()
  await field('Storyteller instruction').fill('Point to one player.')
  await button('Preview').click()
  await expect(page.getByRole('heading', { name: 'Preview', exact: true })).toBeVisible()
  const preview = page.getByRole('region', { name: 'Preview', exact: true })
  await expect(preview.getByText('Point to one player.', { exact: true })).toBeVisible()
  await expect(preview.getByLabel('Lit', { exact: true })).toBeVisible()
  await button('Edit').click()
  await expect(field('Storyteller instruction')).toHaveValue('Point to one player.')
  await expect(field('Reminder token 1')).toHaveValue('Lit')
  await expect(button('Save character')).toBeInViewport({ ratio: 1 })
  await button('First night').click()
  await expect(button('First night')).toHaveAccessibleDescription('After Dusk')
})
