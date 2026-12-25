# CI

What the checks cover, what they miss, and how a push to `main` reaches the site.

## Current checks

The [workflow](../.github/workflows/ci.yml) runs on every pull request, on every push to `main`
that changes more than Markdown or the license, and when started by hand. It uses the Node version
in [.nvmrc](../.nvmrc) and a clean install. `npm run verify` runs the lot:

- Types and lint: `npm run typecheck` and `npm run lint`, which also enforces the import layers.
  The typecheck covers the relay in `worker/` against its own runtime's types.
- Unit tests: `npm test` covers what would hurt most if it broke: saved games and undo, votes and
  deaths, the bag's team counts, who may see the admin page or a secret, what the usage counts
  keep, and the same keys in every language.
- Generated files: `npm run content -- --check` makes sure they're up to date.
- Links: `node tools/check-links.mjs` checks every relative link and `#anchor` in the Markdown.
- Art: `node tools/normalize-character-art.mjs --check` makes sure no character
  icon keeps empty edges, and `node tools/fit-evil-tint.mjs --check` that the homebrew evil tint
  was learned from the art in the tree.
- Build: `npm run build` exports the site and its service worker. After changing `app.json` or
  `metro.config.js`, export once with `npx expo export --platform web --clear`, since Metro's cache
  doesn't notice those.
- Offline: `npm run test:pwa` runs the service worker in a simulated browser: offline routes, a
  failed installation or update, and the admin page and API always left to the network.

No test opens the app in a browser. Try a change to a screen by hand, at phone size too. `npm start`
has no relay, so to try sharing, build and run `npx wrangler dev`.

While working, `npm run check` is the quick loop: links, generated files, types, lint and unit
tests. CI runs `npm run verify` on every pull request, and a pull request can only merge on green CI, so
running it before pushing is a choice, useful after touching the offline tests. A change
to Markdown alone only needs `node tools/check-links.mjs`.

[Dependabot](../.github/dependabot.yml) proposes new major versions of the workflow's actions once a
month. Its version updates leave npm alone: Expo's packages move together and get upgraded by hand.
Its security updates are a repository setting, not that file, so an advisory on an npm package still
opens a pull request, and its lockfile change is reviewed as one that could [deploy](#deploy).
When a fix sits outside the range a package asks for, `overrides` in `package.json` forces it for
that one parent. `@expo/fingerprint` gets minimatch 11, past an advisory its own `^10` range can't
reach: it only fingerprints native builds, never runs in a web export, and builds its matchers with
an API minimatch 11 kept. Drop the entry once Expo's own range allows a fixed minimatch.

## Deploy

A push to `main` runs the same checks, then `wrangler deploy` uploads the export to Cloudflare,
with the Worker that answers `/api/*` and `/admin` alone: the shared town's relay and the short
script links, each a Durable Object class, the usage counts' Analytics Engine dataset, three rate
limits, and the admin page, all of which the free plan allows. The deploy also turns off the
`workers.dev` and preview addresses, so the Worker answers on botcgrimoire.com alone, and its log
lists no targets since the custom domain is kept in the dashboard. The admin's Access settings
and read-only analytics token are Worker secrets, set once by hand
([Admin](admin.md#setting-it-up-on-cloudflare)): no deploy sets or overwrites them, and without
them the admin stays shut. The dataset needs Analytics Engine turned on for the account once, or
the deploy is refused. The deploy runs on the same machine as `npm ci`, so an install script could
tamper with wrangler while the Cloudflare token is around: treat a change to the dependencies or
the lockfile as one that could deploy. The deploy step names this repository, so a fork runs the checks but never deploys,
and a renamed repository must update that name or deploys stop while the checks stay green.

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
- Green means the app records what the Storyteller enters. It says nothing about rulings.
- Upstream changes are checked by hand with `node tools/sync-upstream.mjs --check`.
