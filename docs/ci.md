# CI

What the checks cover, what they miss, and how a push to `main` reaches the site.

## Current checks

The [workflow](../.github/workflows/ci.yml) runs `npm run verify` on every pull request, and before
every deploy. `package.json` lists what that runs; the comments in the workflow say why it is set up
as it is.

- Unit tests cover what would hurt most if it broke: saved games and undo, votes and deaths, the
  bag's team counts, what the usage counts keep, and the same keys in every language.
- The offline tests run the service worker in a simulated browser: offline routes, a failed
  installation or update, and the site's API always left to the network.
- After changing `app.json` or `metro.config.js`, export once with
  `npx expo export --platform web --clear`, since Metro's cache doesn't notice those.

No test opens the app in a browser. Try a change to a screen by hand, at phone size too. `npm start`
has no relay, so to try sharing, run `npm run build` then `npx wrangler dev`.

While working, `npm run check` is the quick loop. A pull request can only merge on green CI, so
running `npm run verify` before pushing is a choice, useful after touching the offline tests. A
change to Markdown alone only needs `node tools/check-links.mjs`.

[Dependabot](../.github/dependabot.yml) proposes new major versions of the workflow's actions once a
month. Its version updates leave npm alone: Expo's packages move together and get upgraded by hand.
Its security updates are a repository setting, not that file, so an advisory on an npm package still
opens a pull request, and its lockfile change is reviewed as one that could [deploy](#deploy).
When a fix sits outside the range a package asks for, `overrides` in `package.json` forces it for
that one parent. `@expo/fingerprint` gets minimatch 11, past an advisory its own `^10` range can't
reach: it only fingerprints native builds, never runs in a web export, and builds its matchers with
an API minimatch 11 kept. Drop the entry once Expo's own range allows a fixed minimatch.

## Deploy

A push to `main` runs the same checks, then `wrangler deploy` uploads the export and the Worker to
Cloudflare. All of it fits the free plan. The deploy also turns off the `workers.dev` and preview
addresses, so the Worker answers on botcgrimoire.com alone, and its log lists no targets since the
custom domain is kept in the dashboard. The usage counts' dataset needs Analytics
Engine turned on for the account once, or the deploy is refused with the error 10089.

The deploy runs on the same machine as `npm ci`, so an install script could tamper with wrangler while
the Cloudflare token is around: treat a change to the dependencies or the lockfile as one that could
deploy. The deploy step names this repository, so a fork runs the checks but never deploys, and a
renamed repository must update that name or deploys stop while the checks stay green.

Two exports of the same sources are identical, so a push that changes nothing the app bundles
uploads nothing and installed apps don't update. The build step logs the precache version, and
Settings shows its first seven characters, so a bug report's version names the deploy it came
from. A commit hash would not do: it would change the bundle on every push. `wrangler.jsonc`,
`public/_redirects` and `public/_headers` hold the hosting rules, each with its reasons.

## What the checks miss

- Nothing checks the screens: layout, touch, the keyboard, printing, the QR scanner, sharing and two
  windows on one game need a manual try, in Safari too.
- After an Expo upgrade, export twice with `--clear` and compare with `diff -r`: nothing checks that
  two builds still match.
- After an Expo upgrade, also search its packages for the names in
  [unused-components.js](../tools/unused-components.js): one that a new version starts drawing would
  break its screen.
- The export splits code with Expo's experimental granular chunking (`experiments.chunking` in
  `app.json`), because the default put all code two screens share in one file that every page
  loaded first, so Home downloaded the board's code before its own. After an Expo upgrade, check
  that the option still exists and that Home loads no board chunk.
- Green means the app records what the Storyteller enters. It says nothing about rulings.
- Upstream changes are checked by hand with `node tools/sync-upstream.mjs --check`.
