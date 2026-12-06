#!/usr/bin/env node
// Learns how the official art turns a good icon evil, as a colour table, and writes it to
// src/ui/evilTintTable.ts. A homebrew character with only its good icon is drawn evil through that
// table (src/ui/evilTint.ts). Each official good and evil pair is drawn on the same pixels, so
// every opaque pixel is one example of a good colour and the evil colour it becomes. The table is a
// 17 x 17 x 17 grid over RGB: each example is spread over the eight grid points around its colour,
// weighted as trilinear interpolation will read it back, and each point keeps the weighted mean.
// A light pull toward "no change" fills the points no example reaches. Run it after a sync brings
// new art; `--check` fails when the written table is stale.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const size = 17;
const prior = 0.5; // the weight of "no change" at every grid point, in pixels
const opaque = 230; // both sides must be this opaque for a pixel to count

const root = fileURLToPath(new URL('../', import.meta.url));
const art = path.join(root, 'assets/art/characters');
const out = path.join(root, 'src/ui/evilTintTable.ts');

const pixels = async (file) => sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

export async function fit() {
  const n = size * size * size;
  const sum = new Float64Array(n * 3);
  const weight = new Float64Array(n);
  const files = (await readdir(art, { recursive: true })).map((f) => f.replaceAll(path.sep, '/')).sort();
  for (const good of files.filter((f) => f.endsWith('_g.webp'))) {
    const evil = good.replace(/_g\.webp$/, '_e.webp');
    if (!files.includes(evil)) continue;
    const [g, e] = await Promise.all([pixels(path.join(art, good)), pixels(path.join(art, evil))]);
    // A few pairs are cropped differently, so their pixels do not line up.
    if (g.info.width !== e.info.width || g.info.height !== e.info.height) continue;
    for (let p = 0; p < g.data.length; p += 4) {
      if (g.data[p + 3] < opaque || e.data[p + 3] < opaque) continue;
      const at = [0, 1, 2].map((c) => (g.data[p + c] / 255) * (size - 1));
      const base = at.map((v) => Math.min(size - 2, Math.floor(v)));
      const f = at.map((v, c) => v - base[c]);
      for (let corner = 0; corner < 8; corner++) {
        const d = [corner >> 2 & 1, corner >> 1 & 1, corner & 1];
        const w = d.reduce((acc, bit, c) => acc * (bit ? f[c] : 1 - f[c]), 1);
        if (w === 0) continue;
        const i = ((base[0] + d[0]) * size + base[1] + d[1]) * size + base[2] + d[2];
        weight[i] += w;
        for (let c = 0; c < 3; c++) sum[i * 3 + c] += w * e.data[p + c];
      }
    }
  }
  const table = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const own = [Math.floor(i / (size * size)), Math.floor(i / size) % size, i % size].map((v) => (v / (size - 1)) * 255);
    for (let c = 0; c < 3; c++) table[i * 3 + c] = Math.round((sum[i * 3 + c] + prior * own[c]) / (weight[i] + prior));
  }
  return table;
}

const source = (table) => `// Written by tools/fit-evil-tint.mjs from the official good and evil icon pairs; do not edit.
// A ${size} x ${size} x ${size} grid over RGB, red outermost, three bytes per point: the evil colour of each good one.
export const evilTintSize = ${size}
export const evilTintTable = '${Buffer.from(table).toString('base64')}'
`;

async function main() {
  const text = source(await fit());
  if (process.argv.includes('--check')) {
    const now = await readFile(out, 'utf8').catch(() => '');
    if (now !== text) {
      console.error('src/ui/evilTintTable.ts is stale: run node tools/fit-evil-tint.mjs');
      process.exit(1);
    }
    return;
  }
  await writeFile(out, text);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
