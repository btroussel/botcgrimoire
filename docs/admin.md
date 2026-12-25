# Usage counts and the admin page

The app counts how it is used, so the developer can see which screens, editions and characters are
played and which errors hit which devices, while no name, note or saved game leaves the device. The
device sends small bundles of counts to the app's own origin. The site's Worker keeps what the shared
reader allows and writes it to Cloudflare's Workers Analytics Engine, and a private page at `/admin`
shows the totals to the maintainer. `src/store/usage*.ts` counts and sends, `worker/usage.ts` takes
the bundles in and `worker/admin/` serves the page. [Privacy](../PRIVACY.md) lists every field for
the people who use the app.

## What may be counted

- A bundle holds counts and ranges, each from a closed list: counter names, the three editions or
  `custom`, seat counts, nights, minutes, device and browser families, window sizes. One reader,
  `readUsage` in `src/store/usageProtocol.ts`, rebuilds a bundle from those lists, and the app and
  the Worker share it, so a field or value that is not listed cannot be stored, whatever a device
  sends. Counting something new means adding it to the list and to the privacy page.
- Nothing in a bundle names a device, an install or a person: no id, no cookie, no full user
  agent. Nothing ties two bundles to one device, so the totals say how the app is used and never
  what one Storyteller did. A count that only means something joined to another bundle is not one
  to add.
- A count names what was done, never what was typed or chosen: opening the bluffs window counts, the
  bluffs do not.
- A day is the device's own calendar day and carries no time. A Storyteller's evening is one day
  wherever the server's clock stands, and nothing says when in it a game was played. The host
  marks a stored row with the time its bundle arrived, which is when the app was next opened or
  put away.
- A game's id never leaves the device, and neither does a screen's address, which holds one: an
  error names only the kind of screen. A custom script is only `custom`, a homebrew character is
  never counted, and an official character counts the games it was in, never its seat.
- A game is described by facts in ranges, when it ends or once it has been left a day: its table,
  last night and play time, how many seats have a typed name, how much was done after setup and
  how many players died. How many seats are named is a count, and no name is in it.
- An error's message can quote what it failed on, and that can be something typed. The shared
  reader removes quoted text, addresses and long numbers and cuts the message to 120 characters,
  so the Worker holds it to that whatever the app sent.
- Counting is on by default, with a switch in Settings. Off counts nothing, sends nothing and
  deletes what waited. A browser that sends Global Privacy Control or Do Not Track starts with the
  switch off.
- The counts go to the app's own origin, through code in this repository, and are stored with the
  host that already serves the site: no third-party analytics tool or script sees them.

### Why there is no consent banner

Being on by default with no consent banner rests on the whole list: measurement of this site
alone, people told what is counted, a way to object, no identifier, no tracking across sites and
three months' retention. It is designed to fit the CNIL's exemption from consent for audience
measurement. An identifier, a cookie, a time of day, a name, a free-text field or a third-party
analytics tool would each break that, and with it the reason the counts need no banner.

The switch has one sentence under it, in the body ink since it is what the person is agreeing to, and
leaves the full list to `PRIVACY.md`. Counting changes nothing the Storyteller sees or does: no
control waits on it, no prompt asks for it, and a game plays the same with the switch either way,
offline included.

## Counting on the device

The device keeps the days waiting to be sent, and beside them what it takes to count a thing once,
such as the ids of the games already counted. Those ids never go into a bundle. They are kept 60
days, which outlasts any game left open.

A count is pushed onto an array in memory and costs a tap nothing; it reaches the device's storage a
few seconds later, and at once when the page is hidden or closed. Nothing counts in the export,
without IndexedDB, or with the switch off; turning it off drops what waited and deletes the record.

A game counts as started the first time an append takes its board out of setup, and as ended when an
append records its ending, each once: undoing and redoing, reopening or importing the game counts
neither again. It is described once, by `gameFacts`, as it stands at that moment. A started game with
no ending is described as left once it has not been played for a day, or when it is deleted, on the
last day it was played, and is not described again if it is ended later.

A bundle leaves when the app is opened or put away, at most once an hour, and a game never waits on
it; counts made offline go out the next time. Sending is at most once: a bundle leaves the record
before it is posted, so a page that dies on the way loses it rather than sending it twice. A network
failure, a 5xx or a 429 puts it back for the next turn, an hour on; any other answer drops it.

## Taking counts in

What is stored is what the shared reader, `readUsage`, returns and the country the host names for the
request, two letters. Never the address, the user agent, any id or the body as it came, and nothing
is logged. The address is only the rate limit's key, counted by the host.

## The rows

The admin's queries read a row by position, and the layout is written above `usageLayout` in
`worker/usage.ts`. A layout change bumps `usageLayout`, which every row carries and every query
filters on, so rows of an older layout are never read as the new one.

`day` rows count bundles, not devices, since one device's day can arrive in several bundles. Devices,
and every split of them by language, window, country or build, are sums of `app.open` rows, which the
app counts once on each day a device opens it. One device used on three days counts three times, and
nothing could tell otherwise, by design.

## The queries

Nobody can run the queries against the real store before a deploy. So each uses only what the
[SQL reference](https://developers.cloudflare.com/analytics/analytics-engine/sql-reference/)
documents, and one that fails answers with the API's error text in its own card, which is how a wrong
guess about the SQL shows itself. They rest on these facts:

- A row counts by the device's own day, not by when it was written, since a device sends a day when
  it next opens the app, up to a month late. So the newest days are still filling in.
- The host may sample rows, so every sum weighs each row by `_sample_interval`.
- A build is a hash, so the newest build is the one whose first day in the range is the latest. The
  SQL API refuses `MIN` and `MAX` over a text column, so the Worker finds those days itself.
- The store keeps three months, so 90 days has no period before it to compare with.
- An in-app browser on iOS sends no Safari version and counts as Other.
- An error thrown by code the app does not ship still reaches its listener: in-app browsers run their
  own in the page, and so do extensions. The app sends every error, and the page tells them apart by
  the name of the file that threw, so its rule can change without losing any.

## Real games

Someone trying the app starts a game as easily as a Storyteller at a table. The device sends facts,
never a verdict, and the store keeps every count as the app sent it. What counts as a real game is
decided on the page, over those raw rows, so the rule can change without a count being lost and
without waiting for devices to update.

By default a real game has at least 5 players, reaches night 2 and lasts at least 15 minutes. Names,
actions and deaths have no minimum: their spread is shown to help the maintainer choose the
thresholds. The Real games total and the line in Daily activity always use these filters.

What this cannot see: a started game the device never came back to is in Games started and
nowhere else, and the characters in play and the feature counts are of every game. A game
described before the app sent names, actions and deaths has them empty, which passes only the
lowest threshold of each.

The overview also carries totals of the shelf of short links. Never which scripts.

## Security

`/admin`, `/admin/*`, `/api/admin` and `/api/admin/*` are served by the Worker alone: nothing of
the admin is in the app's bundle or in `dist/`, and the service worker leaves those paths, like
`/api/*` and the host's own `/cdn-cgi/*`, to the network. Access ends a sign-in at
`/cdn-cgi/access/authorized`, where it sets its cookie: a cached page answering there would leave
the maintainer signed out. Cloudflare Access stands in front with a policy for the maintainer's
address, and the Worker checks Access's word again (`worker/admin/access.ts`), so a mistake in the
dashboard does not open the page. A missing or malformed secret keeps the admin shut, and every
refusal reads the same from outside.

The page runs only its own inline style and script and connects only to its own origin. The Worker
embeds the app's fonts, village and grain as data URLs, so the page works independently of the static
export. It writes every value as text, never as markup: an error's message and a character id come
from devices, and anyone can send one.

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
