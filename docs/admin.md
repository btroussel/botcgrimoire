# Usage counts and the admin page

The app sends small bundles of anonymous counts to its own origin ([Model](model.md#usage-counts)
says what they hold and why). The site's Worker keeps what the shared reader allows and writes it
to Cloudflare's Workers Analytics Engine, and a private page at `/admin` shows the totals to the
maintainer. Both live in `worker/`: `usage.ts` takes the bundles in, `admin/` serves the page.

## Taking counts in

`POST /api/usage` answers a bundle with `204` and nothing else, and answers so on a local server
too, where there is no dataset and nothing is written. Before it reads a byte it wants a POST
(`405`), an `Origin` header naming the site (`403`: a browser always sends one on a POST, so a
bundle without one came from no page), an address under its rate limit (`429`), a
`Content-Length` (`411`) no longer than `usageLimits.bytes` (`413`), and a JSON or plain text body
(`415`), plain text being what a beacon sends. It reads no further than that limit, whatever the
header said. A body that is not JSON, or that `readUsage` refuses, is a `400`.

What is stored is what `readUsage` returns and the country the host names for the request, two
letters. Never the address, the user agent, any id or the body as it came, and nothing is logged.
The address is only the rate limit's key, counted by the host.

## The rows

Every row of the `botc_grimoire_usage` dataset has one layout, and the admin's queries read it by
position. A layout change bumps `usageLayout` in `worker/usage.ts`, which every row carries in
`blob20` and every query filters on, so rows of an older layout are never read as the new one.

| Column | Holds |
| --- | --- |
| `index1` | The row's kind: `day`, `count`, `start`, `end`, `left`, `character` or `error` |
| `blob1` | The device's own day, `YYYY-MM-DD` |
| `blob2` | The build the day ran, or `none` |
| `blob3` | Locale |
| `blob4` to `blob9` | Device, mode, browser, system, window width range, window height range |
| `blob10` | Country, two letters, `XX` when unknown |
| `blob11` | Grimoire colour |
| `blob12` | Name: the counter, the character id or the error's class. For an end or a left, the range of dead players. Empty for the other kinds |
| `blob13` to `blob19` | A start: script, seats. An end or a left: script, seats, nights, minutes, winner, named seats, actions. An error: message, place, area, kind, the error's own build |
| `blob20` | `usageLayout`, now `1` |
| `double1` | n: a counter's times, the games of a start, end, left or character, an error's times, 1 for a day |
| `double2` | A counter's games. For an end or a left, how many of its games shared a town another screen followed. 0 otherwise |

Each day of a bundle becomes one `day` row and one row for each thing counted on it, so a bundle
is at most `usageLimits.points` rows, 240, under the 250 the host takes from one request. Every row
carries the device's context in `blob1` to `blob11`. An `end` written before the app described a
game by its named seats, actions and deaths has those three empty; the layout did not change, so
those rows are still read.

A device sends a bundle when the app opens or is put away, up to once an hour, so one device's day
can arrive in several bundles, each with its own `day` row: `day` rows count bundles, not devices.
Devices are counted by the `app.open` count row, which the app counts once on each day a device
opens it. The devices of a day, and every split by language, device, window, country, colour or
build, are sums of `app.open` rows.

## The queries

`GET /api/admin/stats?days=7|28|90&locale=<tag>` runs twelve queries through the SQL API, eleven
for 90 days, all at once, and answers one JSON overview: the daily counts of devices, starts, ends
and errors, the counters over the range and over the range before, every ending of the range
([Real games](#real-games)), and one query for each other card.
Each uses only what the
[SQL reference](https://developers.cloudflare.com/analytics/analytics-engine/sql-reference/)
documents: `SELECT` with aliases, `SUM`, `WHERE` with `=`, `>=`, `<=`, `IN`,
`AND` and `OR`, `GROUP BY`, `ORDER BY` an alias, `LIMIT` and `FORMAT JSON`, with the time filter
written as the SQL API page writes it, `timestamp > NOW() - INTERVAL '7' DAY`. They rest on these
assumptions:

- A row counts by the device's day in `blob1`, not by when it was written, since a device sends a
  day when it next opens the app. A query filters on that day, and on a write time no older than
  the days it reads plus 31, which lets the store skip older rows. The newest days are still filling in, and the
  page says so by its daily chart.
- The host may sample rows, so every sum weighs each row by `_sample_interval`.
- The app counts `app.open` once a day on each device and never sends a count twice. Devices are
  summed per day: one device used on three days counts three times, and nothing could tell
  otherwise, by design.
- A build is a hash, so the newest build is the one whose first day in the range is the latest.
  The SQL API refuses `MIN` and `MAX` over a text column, so the query counts each build by day
  and the Worker finds each build's first and last day from those rows.
  An error in it whose class and message no older build has is counted as new.
- The previous period is the same length just before, for 7 and 28 days. The store keeps three
  months, so 90 days has none.
- An error is counted per device context, its browser, system, device, mode and country, so the
  page can say who hits it: an in-app browser on iOS sends no Safari version and counts as Other.
  The Worker folds those splits back into one row per error and shows 100 at most, the newest build's first.
- An error is the app's when it was thrown from one of the app's bundles, named for their content
  (`entry-<32 hex>.js`, `NewGameScreen-<32 hex>.js`), or from no known place. Anything else was
  thrown by code the app does not ship and reached its listener anyway: an in-app browser runs its
  own at the page's address (Zalo's `zaloJSV2` at `scripts:1:2`), an extension at its own file
  (MetaMask's `inpage.js`). The app still sends every error; the page counts only the app's on the
  Errors tile and in what is new, and folds the others, 50 at most, under the card's table.
- Only the range and a locale that matches `^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$` reach the SQL;
  everything else in it is fixed or computed from the server's clock. The language menu filters
  every card but Languages, which always shows the split.

A query that fails answers with the API's error text in its own section, and the page shows it in
that card. Nobody can run the queries against the real store before a deploy, so this is how a
wrong guess about the SQL shows itself. An answer with no failed query is remembered for a minute.

## Real games

A game counts as started the first time it leaves setup, and someone trying the app does that as
easily as a Storyteller at a table. The store keeps every count as the app sent it. What counts as
a real game is decided on the page, over those raw rows, so the rule can change without a count
being lost and without waiting for devices to update.

The app describes a game once, when it ends or once it has been left a day without an ending
([Store](store.md#usage-counts)), and the overview hands the page every described game of the
range whole: its day, whether it ended or was left, its script, seats, last night, minutes and
winner, how many seats had a typed name, how many actions were recorded after setup and how many
players were dead, each a range from the closed lists, with the number of games described that way
and how many of them shared a town another screen joined.

Real game filters use the lower bound of each range and the order of the named seats from
none through some and most to all. By default a real game has at least 5 players, reaches
night 2 and lasts at least 15 minutes. Names, actions and deaths have no minimum. The Real games
total and the line in Daily activity always use these filters, counting a game on its last day
of play.

With All games selected, the script and player charts count every start. Play time, nights
and signs of play count every described game. Winners still require an ending. The spread
of names, actions and deaths helps the maintainer choose the thresholds. The thresholds
and the choice of games stay in the page's address and never reach the stats API.

What this cannot see: a started game the device never came back to is in Games started and
nowhere else, and the characters in play and the feature counts are of every game. A game
described before the app sent names, actions and deaths has them empty, which passes only the
lowest threshold of each.

The overview also carries the shelf of short links, read from its Durable Object at an address only
the Worker makes: how many scripts, what their files weigh, the whole database, and the deposits
of the last 30 days. Never which scripts.

## Security

`/admin`, `/admin/*`, `/api/admin` and `/api/admin/*` are served by the Worker alone: nothing of
the admin is in the app's bundle or in `dist/`, and the service worker leaves those paths, like
`/api/*` and the host's own `/cdn-cgi/*`, to the network. Access ends a sign-in at
`/cdn-cgi/access/authorized`, where it sets its cookie: a cached page answering there would leave
the maintainer signed out. Cloudflare Access stands in front with a policy for the maintainer's
address, and the Worker checks Access's word again, so a mistake in the dashboard does not open the
page. On each request it:

1. answers `503 Admin is not set up` if `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` or `ADMIN_EMAILS` is
   missing or malformed;
2. reads the `Cf-Access-Jwt-Assertion` header and answers `403 Forbidden`, whichever check failed,
   unless: the header is RS256 exactly with a key id; the key with that id is among those published
   at `<team domain>/cdn-cgi/access/certs`, fetched with WebCrypto and remembered ten minutes, asked
   for again once when an id is unknown; the signature verifies; `iss` is the team domain; `aud` is
   or contains the application's tag; `exp` is ahead and `nbf`, when present, behind, each within a
   minute; and the `email` claim, in lower case, is in `ADMIN_EMAILS`.

The page sends a `Content-Security-Policy` that lets only its own inline style and script run, by a
nonce made for each response, and connect only to its own origin, with `nosniff`, `no-referrer`,
`noindex` and `no-store`. The Worker embeds the app's fonts, village and grain as data URLs so
only the stats need a request and the page works independently of the static export. It writes
every value as text, never as markup. An error's message and a character id come from devices,
and anyone can send one. `public/robots.txt` disallows `/admin`.

`workers_dev` and `preview_urls` are off in `wrangler.jsonc`, so the Worker answers on the custom
domain alone, where Access stands.

The way in is public by design, and the `Origin` check only turns away pages on other sites:
anyone can write a well-formed bundle by hand and post it. Such a sender reads nothing and reaches
nothing but the totals, which it can inflate up to the rate limit, using up the free plan's rows
for a day on the way. The totals are a guide to how the app is used, not an audit, and a sudden
jump from one country or build is the sign to look for.

## Trying it locally

On `localhost` or `127.0.0.1`, with `ADMIN_LOCAL` set to `1`, the Worker skips the Access check,
and with no analytics secrets `/api/admin/stats` answers made-up numbers flagged `sample: true`,
marked Sample data beside the title. This cannot open on the site: a request to the custom domain
always has that domain as its hostname, and `ADMIN_LOCAL` is in no deployed configuration. Set it
on the command line, or in a `.dev.vars` file, which git ignores:

```sh
npm run build   # or mkdir -p dist, for the admin alone
npx wrangler dev --var ADMIN_LOCAL:1
# then open http://localhost:8787/admin
```

A `.dev.vars` that sets it also opens the admin to the browser tests' server, whose admin spec then
fails: keep it to the command line.

## Setting it up on Cloudflare

The deploy brings the dataset, the rate limit and the Worker's routes. The rest is set once, by
hand, in the [Cloudflare dashboard](https://dash.cloudflare.com/). The first step comes before the
deploy, the others in any order after it:

1. **Analytics Engine, before the first deploy.** An account that has never used Analytics Engine
   refuses a Worker that binds a dataset, with the error 10089, "You need to enable Analytics
   Engine", and the deploy fails, leaving the site on its previous version. Open
   [Analytics Engine](https://dash.cloudflare.com/?to=/:account/workers/analytics-engine), under
   Storage & databases in the dashboard, and select Enable if it offers to. It is free and asks
   for nothing else. If a deploy failed on it, run the workflow again once it is on.
2. **Zero Trust.** If the account has none, open Zero Trust from the dashboard's sidebar and follow
   the onboarding: pick a team name, which becomes `https://<team>.cloudflareaccess.com`, and the
   Free plan. It asks for payment details even for the Free plan and charges nothing. The team name
   shows later under Zero Trust > Settings.
3. **The application.** In Zero Trust > Access controls > Applications, select Create new
   application, then Self-hosted and private, then Add public hostname. Pick `botcgrimoire.com` with
   the path `admin`, and add a second public hostname for the same domain with the path `api/admin`.
   Set the session duration, such as 24 hours. Under identity providers, one-time PIN needs no setup
   beyond adding it once in Zero Trust > Integrations > Identity providers > Add new identity
   provider > One-time PIN; Google or GitHub can be added the same way.
4. **The policy.** Under Access policies, create a policy with the action Allow and one Include
   rule: the selector Emails, with the maintainer's address alone. Create the application.
5. **The audience tag.** Open the application again (Edit), and copy the Application Audience (AUD)
   Tag from Additional settings.
6. **The token.** Under Manage account > Account API tokens (or My Profile > API Tokens), select
   Create token, start from scratch with an account policy for this account, and give it the one
   permission Account Analytics: Read. Copy the token, which is shown once. Copy the account id too,
   shown on the account's home page and in the dashboard's address.
7. **The secrets.** Set each of these on the `botc-grimoire` Worker, either with
   `npx wrangler secret put <NAME>` from the repository, which asks for the value, or in the
   dashboard under Workers & Pages > botc-grimoire > Settings > Variables and Secrets, as type
   Secret. A deploy never changes them.
   - `ACCESS_TEAM_DOMAIN`: `https://<team>.cloudflareaccess.com`, with no trailing path
   - `ACCESS_AUD`: the tag from step 5
   - `ADMIN_EMAILS`: the maintainer's address; several are separated by commas
   - `ANALYTICS_ACCOUNT_ID`: the 32-character account id
   - `ANALYTICS_TOKEN`: the token from step 6
8. **Check.** Open https://botcgrimoire.com/admin in a private window: Access asks to sign in, then
   the page shows the counts. A card that says Could not load names the query's error. Without the
   Access secrets the page answers Admin is not set up; without the analytics ones each card says
   analytics is not set up.

To check that the workers.dev address is off, open the Worker in the dashboard: under Settings >
Domains & Routes, workers.dev and Preview URLs show as disabled, and
`https://botc-grimoire.<subdomain>.workers.dev/admin` no longer answers. The deploy turns both off
from `wrangler.jsonc`; its log then lists no targets, since the custom domain is kept in the
dashboard.

## Staying inside the free plan

The free plan writes 100,000 rows and runs 10,000 SQL queries a day. A bundle is at most 240 rows
and one address may send twelve a minute; a typical day of one device is a dozen rows. A page load
is twelve queries, an answer is remembered for a minute, and a request makes at most fifteen
subrequests of the fifty allowed: the twelve queries, the shelf and Access's keys, asked for at
most twice.
