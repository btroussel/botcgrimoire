# Privacy

BotC Grimoire keeps your games on your device. The one thing it sends on its own is a small bundle
of anonymous usage counts, so its developer can see which parts of the app are used and what goes
wrong on which devices. This page lists everything a bundle can hold. Settings turns it off.

## What stays on the device

Games, scripts, homebrew characters, notes and settings stay in the browser's storage on your
device, and a game never needs the network. A Storyteller can choose to send two things: sharing
the town, so other screens follow the game, and a custom script's short link.
[SECURITY.md](SECURITY.md) and [docs/model.md](docs/model.md#the-shared-town) say what each one
sends and how long it is kept.

Opening a character's card from the Characters sheet while online reads that character's page
from the official wiki (wiki.bloodontheclocktower.com), so that site sees the request as any
visit. It is asked for the character's name alone and sends nothing about the game.

## What is counted

The app counts on the device and sends the counts in bundles. Each day is a date on the device's
own calendar, never a time. For each day, a bundle can hold:

| What | What is sent |
| --- | --- |
| The day | The build that was running, the app's language and the grimoire style. |
| Counters | How many times something was done that day, and in how many games: opening the app, a nomination, the day timer, sharing the town, making a script link and others. Each counter's name comes from a fixed list, [given whole below](#every-counter). |
| Game starts | The edition, Trouble Brewing, Bad Moon Rising or Sects & Violets, or just `custom` for a custom script, and the number of seats as a range, such as 8 to 10. |
| Game endings | The same, plus the last night reached, the play time as a range of minutes, and which team won as the Storyteller recorded it, or none. Also, each as a range: how many seats had a typed name (none, some, most or all), how many actions were recorded after setup and how many players were dead. And whether another screen joined the game's shared town. |
| Games left unfinished | The same as an ending, without a winner, for a started game that was not played for a day or was deleted. |
| Characters in play | Each official character's id and the number of games it was in. Never who held it. A homebrew character is never counted. |
| Errors | Whether it was an error or a rejected promise, the error's class, such as TypeError, and the first 120 characters of its message with quoted text, web and mail addresses and long numbers removed. Also the file, line and column in the app's code it came from, the kind of screen, such as Settings or the board, and the build. |

With each bundle:

- Phone, tablet or computer.
- Installed app or browser tab.
- The browser's family, such as Chrome or Safari, and the system's, such as iOS or Windows.
- The window's width and height, each as a range, such as 360 to 399 pixels.

The site adds the country the request came from, as Cloudflare sees it.

## What is never sent

- Player, seat or Storyteller names.
- Notes, or anything else you type.
- A custom script's name or contents, and homebrew characters.
- Who had which character.
- A game's id, or any id for your device, your install or you.
- A cookie, your browser's full user agent, or the time anything happened.

Your IP address reaches Cloudflare, as with any request on the web. Cloudflare uses it to deliver
the request, and the site uses it to count requests per minute to turn away too many. It is never
stored with the counts.

## When it is sent

When the app is opened or put away, and only if something is waiting, at most once an hour. A game
never waits on it and works offline as before. Counts made offline wait on the device and go out
the next time.

## Where it goes and who sees it

The bundle goes to the app's own site, botcgrimoire.com, where a Cloudflare Worker keeps only the
fields listed above, drops anything else, and stores them in Cloudflare Workers Analytics Engine.
The developer reads the totals on a private page that Cloudflare Access opens to them alone.

The counts are never sold, shared or used for ads. The app loads no third-party script, sets no
cookie and sends the counts to no other site.

## How long it is kept

Three months. Analytics Engine keeps the counts that long, then Cloudflare deletes them.

Analytics Engine marks each stored row with the time it arrived. That is when a bundle was
received, after the app was opened or put away, not when anything in it was done. The private page
uses it only to pick the rows of the last weeks, and shows no time.

No bundle carries an identifier, so the counts your device sent cannot be picked out from the
others to look up or delete.

## Turning it off

Usage counts are on by default. In Settings, the Usage counts group has the switch Send usage
counts. When it is off, nothing is counted or sent, and what was waiting on the device is deleted.

If your browser sends Global Privacy Control or Do Not Track, the switch starts off.

## Why there is no consent banner

The counts are designed to fit the exemption from consent that the CNIL, France's data protection
authority, gives to audience measurement: they measure this site alone, you are told what they
hold, you can object with one switch, they follow you to no other site, they carry no identifier
and they are kept a short time. That is how they are built, not a legal opinion or a
certification.

## Every counter

Each is a number of times in a day. The ones counted in a game also say in how many different
games of that day, never which.

Any time:

| Name | What it counts |
| --- | --- |
| `app.open` | The first time the app is opened in a day. |
| `app.visit` | Each time the app is loaded. |
| `app.install` | The browser says the app was installed. |
| `app.update` | A build ran for the first time on a device that ran an older one. |

In a game:

| Name | What it counts |
| --- | --- |
| `game.play` | A game's board opened. |
| `game.night` | A night started. |
| `game.day` | A day started. |
| `game.undo` | Undo took an action back. |
| `game.redo` | An undone action put back. |
| `setup.create` | A game created. |
| `setup.bag` | A game created with tokens in the bag. |
| `setup.playAgain` | A game created for the players of a finished one. |
| `setup.fillBag` | The bag filled again from the setup window. |
| `setup.dealRandom` | The bag dealt to the seats at random. |
| `setup.draw` | The players' draw begun or resumed. |
| `setup.discovery` | The players' discovery begun. |
| `board.kill` | A player marked dead, other than by an execution. |
| `board.revive` | A player brought back. |
| `board.reminder` | A reminder token placed. |
| `board.note` | A note written on a reminder or a seat. |
| `board.bluffs` | The Demon's bluffs chosen. |
| `board.character` | A seat's character set by hand. |
| `board.alignment` | A seat's alignment changed. |
| `board.shown` | The character a player believes in set, as for the Drunk. |
| `board.addSeat` | A seat added. |
| `board.removeSeat` | A seat removed. |
| `board.rename` | A seat renamed. |
| `board.arrange` | A seat moved, swapped or laid out. |
| `board.ghostVote` | A ghost vote spent or given back from the seat. |
| `board.loose` | A Fabled, Loric or other character off the seats added or removed. |
| `board.grant` | An ability granted or taken back. |
| `board.longPress` | A long press on a token opened its reminders. |
| `board.showCard` | The eye opened the blank card. |
| `board.card` | An official card brought up, such as You are or These are your minions. |
| `board.bluffsWindow` | The bluffs window opened. |
| `board.nightOrder` | The night order reference opened. |
| `board.scriptSheet` | The script's characters opened beside the board. |
| `board.history` | The game's history window opened. |
| `day.sheet` | The day's window opened from the plaque. |
| `day.nominate` | A nomination recorded. |
| `day.exileCall` | An exile called on a Traveller. |
| `day.vote` | A hand raised or lowered in the vote panel. |
| `day.voteTotal` | A vote's count confirmed. |
| `day.cancelNomination` | A nomination taken back. |
| `day.block` | A player put on or taken off the block from the seat. |
| `day.execute` | An execution recorded. |
| `day.exile` | An exile recorded. |
| `day.timer` | The discussion timer started. |
| `day.timerAdjust` | Time added to or taken from the discussion timer. |
| `end.reveal` | Tokens or bluffs turned up for the spectators after the ending. |
| `town.share` | The town shared with other screens. |
| `town.joined` | Another screen joined the shared town, once for a game. |
| `town.stop` | The shared town stopped. |
| `town.spectator` | The spectator window opened. |
| `history.open` | A saved game's page opened. |
| `history.replay` | A game's replay opened. |

Outside a game:

| Name | What it counts |
| --- | --- |
| `town.join` | A town's code entered on Home. |
| `town.follow` | A shared town opened on a screen that follows it. |
| `town.seat` | A seat taken on a screen that follows a town. |
| `town.watch` | A screen that follows a town chose to watch only. |
| `town.showCard` | The eye opened on a screen that follows a town. |
| `scripts.create` | A custom script saved for the first time. |
| `scripts.edit` | A saved custom script saved again. |
| `scripts.delete` | A custom script deleted. |
| `scripts.characterSave` | A homebrew character saved. |
| `scripts.characterDelete` | A homebrew character deleted. |
| `scripts.importFile` | A script opened from a file. |
| `scripts.importLink` | A script opened from a pasted link. |
| `scripts.importQr` | A script opened from a scanned QR code. |
| `scripts.linkOpened` | A script link opened in the app. |
| `scripts.linkMade` | A script's short link made or shown again. |
| `scripts.export` | A script saved as a file. |
| `scripts.print` | A script sent to the printer. |
| `history.import` | A game file imported. |
| `history.delete` | A saved game deleted. |
| `home.news` | What's new opened. |
| `home.about` | The About card opened on Home. |
| `settings.language` | The language changed. |
| `settings.colour` | The grimoire style changed. |
| `settings.feedbackMail` | Send feedback pressed. |
| `settings.feedbackCopy` | The contact address copied. |
| `settings.feedbackGithub` | The GitHub bug form link followed. |
| `settings.shop` | The link to buy a physical Grimoire followed. |
| `settings.tip` | The link to tip the developer followed. |
## The code

The code is public. [src/store/usageProtocol.ts](src/store/usageProtocol.ts) holds the list of
everything that can be counted, and the reader the site passes every bundle through, so a field
that is not on the list cannot be stored. [docs/admin.md](docs/admin.md) describes the site's side,
and [docs/model.md](docs/model.md#usage-counts) says why it works this way.

## Contact

Write to `contact@botcgrimoire.com` with a question about this page.
