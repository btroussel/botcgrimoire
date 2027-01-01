# Usage counts

The app counts how it is used, so the developer can see which screens, editions and characters are
played and which errors hit which devices, while no name, note or saved game leaves the device. The
device sends small bundles of counts to the app's own origin. The site's Worker keeps what the shared
reader allows and writes it to Cloudflare's Workers Analytics Engine. `src/store/usage*.ts` counts and
sends, and `worker/usage.ts` takes the bundles in. [Privacy](../PRIVACY.md) lists every field for the
people who use the app.

The site has no page for the totals. The maintainer reads them in a private dashboard kept outside
this repository, which queries the store with the maintainer's own Cloudflare sign-in. A page on the
site was dropped for it: it needed a sign-in, an API token and five secrets to guard, and every change
to a chart was a deploy.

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

Readers take a row by position, and the layout is written above `usageLayout` in `worker/usage.ts`. A
layout change bumps `usageLayout`, which every row carries and every query filters on, so rows of an
older layout are never read as the new one. The dashboard follows in step, since nothing here tests it.

`day` rows count bundles, not devices, since one device's day can arrive in several bundles. Devices,
and every split of them by language, window, country or build, are sums of `app.open` rows, which the
app counts once on each day a device opens it. One device used on three days counts three times, and
nothing could tell otherwise, by design.

### The shelf's totals

The shelf of short script links writes its totals once a day, when it drops what nobody opened: how
many scripts it holds, their weight, and what each day took in. Never which scripts. They come from
the shelf itself and say nothing of any device, so the privacy page does not list them.

## Reading the totals

- A row counts by the device's own day, not by when it was written, since a device sends a day when
  it next opens the app, up to a month late. So the newest days are still filling in.
- The host may sample rows, so every sum weighs each row by `_sample_interval`.
- A build is a hash, so the newest build is the one whose first day in the range is the latest. The
  SQL API refuses `MIN` and `MAX` over a text column, so a reader finds those days itself.
- The store keeps three months, so 90 days has no period before it to compare with.
- An in-app browser on iOS sends no Safari version and counts as Other.
- An error thrown by code the app does not ship still reaches its listener: in-app browsers run their
  own in the page, and so do extensions. The app sends every error, and the dashboard tells them
  apart by the name of the file that threw, so its rule can change without losing any.

## Real games

Someone trying the app starts a game as easily as a Storyteller at a table. The device sends facts,
never a verdict, and the store keeps every count as the app sent it. What counts as a real game is
decided in the dashboard, over those raw rows, so the rule can change without a count being lost and
without waiting for devices to update.

By default a real game has at least 5 players, reaches night 2 and lasts at least 15 minutes. Names,
actions and deaths have no minimum.

What this cannot see: a started game the device never came back to is in Games started and
nowhere else, and the characters in play and the feature counts are of every game. A game
described before the app sent names, actions and deaths has them empty, which passes only the
lowest threshold of each.

## Made-up counts

The way in is public by design, and the `Origin` check only turns away pages on other sites:
anyone can write a well-formed bundle by hand and post it. Such a sender reads nothing and reaches
nothing but the totals, which it can inflate up to the rate limit, using up the free plan's rows
for a day on the way. The totals are a guide to how the app is used, not an audit, and a sudden
jump from one country or build is the sign to look for.

Everything a device sends is text from a stranger: an error's message and a character id are shown as
text, never as markup.
