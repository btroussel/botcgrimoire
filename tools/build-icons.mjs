import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const output = new URL('../public/icons/', import.meta.url)
const original = await readFile(new URL('../assets/art/logo/beffroi.svg', import.meta.url))
// Include more sky to keep the spire and windows inside Android's safe circle.
const maskable = Buffer.from(original.toString().replace(/viewBox="[^"]+"/, 'viewBox="0 -40 512 512"'))
// The fine dial blurs at 16 px. Expo builds favicon.ico from this simpler drawing.
const favicon = await readFile(new URL('../assets/art/logo/beffroi-favicon.svg', import.meta.url))

await mkdir(output, { recursive: true })
for (const [file, size, source] of [
  ['icon-192.png', 192, original],
  ['icon-512.png', 512, original],
  ['apple-touch-icon.png', 180, original],
  ['icon-maskable-512.png', 512, maskable],
  ['favicon.png', 48, favicon],
]) {
  await sharp(source).resize(size, size).removeAlpha()
    .png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 })
    .toFile(fileURLToPath(new URL(file, output)))
  console.log(`Icon: public/icons/${file} (${size} x ${size})`)
}
