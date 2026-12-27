# BotC Grimoire: tools

Node scripts, run from the repository root by hand or through `package.json`. Each does one job.

- [sync-upstream.mjs](sync-upstream.mjs): brings the game data, schema, art and translations under
  `assets/` to the current commit of each repository's `ref` in `assets/upstream.json`, and records
  it there as the new pin. Run it to take an upstream update; `--check` only reports what would move.
- [build-content.mjs](build-content.mjs): `npm run content`. Writes `src/content/generated/`. Run it
  after a sync or a new locale; `--check` fails when those files are stale.
- [normalize-character-art.mjs](normalize-character-art.mjs): crops the transparent edges of the
  character icons with the sync's filter; `--check` fails when one still has them.
- [fit-evil-tint.mjs](fit-evil-tint.mjs): learns the colour table that draws a good homebrew icon
  evil from the official good and evil pairs, and writes `src/ui/evilTintTable.ts`. Run it after a
  sync brings new art; `--check` fails when the table is stale.
- [build-icons.mjs](build-icons.mjs): redraws `public/icons/` from the logo SVGs in
  `assets/art/logo/` as described in [Icons](../assets/README.md#icons).
- [build-pwa.mjs](build-pwa.mjs): the last step of `npm run build`. Hashes the export and writes its
  offline service worker from [service-worker.js](service-worker.js).
- [asset-paths.js](asset-paths.js): the Metro asset plugin in `metro.config.js`. It drops the `@` of
  scoped packages from exported asset folders, which the host would redirect.
- [unused-components.js](unused-components.js): the React Native components `metro.config.js` leaves
  out of the bundle, and that `eslint.config.js` refuses to see imported.
- [check-links.mjs](check-links.mjs): part of `npm run check`. Fails when a relative Markdown link
  names a missing file or heading.
- [pwa.test.mjs](pwa.test.mjs): `npm run test:pwa`, after a build. Checks
  the offline service worker, as [CI](../docs/ci.md#current-checks) lists.
