# Store: saving games and moving through them

The store keeps everything on the device: games, the undo and replay cursor, play time, scripts,
homebrew characters, drafts and settings, and the usage counts waiting to be sent.
[Engine](engine.md) says what an event does to the board and [Model](model.md) explains why the log
comes first.

## What is saved

One record per game, `SavedGame` in `saved.ts`. The log is the game; the rest is what you need to
open it again. The script is embedded, so the game opens on a device that never saw the script file,
and editing the script later never changes the game. Nothing derived is saved, not the board, not
the redo stack.

Three optional pieces sit beside the log, because none is a board edit:

- The discussion timer, saved once the Storyteller starts or adjusts it, with a deadline while it
  runs, so it keeps counting while the app is closed.
- The bag between Open grimoire and the deal. Taking a token appends nothing, and
  [the deal](#the-cursor) removes the bag.
- The seats and bluffs the Storyteller turned face up after the ending, for
  [the spectator view](model.md#the-spectator-view). Saving them lets that window, which only reads,
  follow the reveal, and a reload keep it. They belong to one ending: undoing it or ending again
  clears them, while undoing a later edit leaves them alone.

Which nomination's count is open is not saved with the game at all. It is screen state, kept in
the browser's local storage under the game's id, where every window on the device reads it: a
reload reopens the controls on the same nomination, and the spectator view shows the count that is
really open. Whether a spectator window is open on a game is kept nowhere: the windows say it to
each other as it changes, so one that closes or crashes leaves nothing behind.

## Where it lives

One IndexedDB database, `botcgrimoire`, since local storage is too small and synchronous for a season
of games. Never rename the database, a store or a key, in local storage either: devices already hold
data under them.

Each game is written whole after every append: a log is a few kilobytes. On the first write the
store asks the browser for persistent storage; the app works if it says no. Deleting a game is
permanent, with no trash.

A write of a game, the settings or a list commits its own transaction, right after its last
request. Left alone, the browser commits only once the page has heard that the request succeeded,
and a page being reloaded or closed is gone before then, which would drop a change made in its
last moments. A write that reads first, including a settings change, still needs the page
there for the read's answer, so for those the commit saves only the last step.
[Recorded time](#recorded-time) says how play time gets past that.

History imports a game file through the same migrations and checks as a load. It keeps its id
unless this device holds a different game under it, in which case both are kept. Checking that id
and saving the import share one transaction, so an edit in another window cannot land between
them. A migration or cleanup found at startup rechecks the stored game before changing it.

Windows of the app on one device share the database, and each writes a game whole. A window
holding an older copy would put it back over newer edits at its next write, a play-time checkpoint
included. So a write lands only while the stored copy is still the one the window's screen was
built on, compared inside the write's own transaction. When another window wrote first, the write
and every later change from the same screen are dropped, since each was built on the older copy,
and the window shows the stored copy: the Storyteller sees the other window's edits and taps
again. A write that fails also puts the stored copy back on screen. Nothing already saved is lost,
and nothing is merged.

Every write, delete and import is announced to the other windows over a `BroadcastChannel`. A
window reads the stored copy when it hears of its game, when it opens a game, and when the board
comes back into view while its clock runs. A write never lands on a game another window deleted
or one this version cannot read; the window leaves the game instead, as it does when a read finds
the game gone. A window on a build from before this rule writes without the check.

## Versions and migrations

Every saved game stays readable, whatever version saved it. `version` goes up whenever `SavedGame`
or an event changes in a way an older app would misread, and `saved.ts` has one step per version,
`migrate1to2`, `migrate2to3` and so on. Loading runs the chain, checks the result and writes it
back. A game from a newer app is refused, and one that fails to migrate is left untouched, so a
bug cannot lose a log.

A step reads only the raw record, never the board. It keeps what old events meant and never
invents what the old format did not record: events saved before timing stay without a time. A
step that rewrites data has a test with a fixture in the old shape.

The `content` pin is separate from the format version. A character the current content no longer
has stays readable by its id, and an old reminder keeps its saved name. A mismatch is reported,
never fixed by rewriting the log.

## Offline build recovery

A service worker precaches the whole build, and the cache must never mix files from two builds.
Immutable hashed assets (bundles, fonts and art) live in a shared cache so updates verify them in
place without duplicating them on disk; pages and other stable URLs live in a versioned shell
cache. Every file is checked against the SHA-256 hash `tools/build-pwa.mjs` recorded for it after
the export, and a worker serves only URLs in its own precache list, pruning obsolete assets on
activation. A build that is incomplete or does not match never activates, rolls back any newly
written entries, and leaves the previous build running.

The host redirects `.html` addresses and browsers refuse a cached page with redirect history, so
the worker strips it. Game addresses use exported route templates, since game ids exist only on
the device. An unknown address gets the cached not-found page, never the homepage. The worker
never touches IndexedDB, so a new build keeps every saved game.
[App](app.md#offline-and-installation) owns when an update downloads and activates.

## The cursor

`Session` in `session.ts` holds the live game, the redo stack and an optional replay cursor,
`lookingAt`. Only the game is saved. The board is `reduce(script, log)`, cut at `lookingAt` while
you look back, and every screen reads that one board from the React context in `index.tsx`.

- `appendAll` adds one gesture as one batch: one undo step and one write.
- `deal` is `appendAll` for the deal: the same write also empties the bag, and the session keeps
  that bag so undoing the deal puts it back. Like the redo stack it is not saved, so after a
  reload undoing a deal only clears the seats.
- `undo` takes off the last batch and `redo` puts it back. Undo never removes the batch that set
  up the table, a table of one seat included. No control calls `redo`
  ([App](app.md#saved-games-and-replay) says why); the operation and its tests stay.
- Looking back appends nothing and pauses the discussion timer, and meanwhile nothing can be
  appended, undone or redone.

The discussion timer is not an action. Every day has one with nothing to add, and it is not saved
until it is started or adjusted. A phase change removes a saved timer, and undoing that change does
not bring it back.

## Recorded time

The store stamps event times; the engine never reads a clock. A batch gets one time, never earlier
than the event before it, and undo and redo keep the original times.

Play time is a list of finished intervals. The live board saves a checkpoint regularly and when
the page is hidden or closed. A closing page is gone before a game's write has read the stored
copy, so the time since the last checkpoint is also kept in local storage, where a write is
immediate. The next start of the app adds it to the stored game, reading and writing that copy in
one transaction, so it joins whatever any window saved since, and tells the other windows. Adding
a span the game already has changes nothing. Every saved interval has an end, so a crash never
counts the hours the app was closed. Play time counts from creation, setup included, to the ending; older
`storyteller` mode games keep their first-night start. Replay adds no time, and edits after
`endGame` do not stretch the game.

## Custom scripts and settings

Settings live apart from any game. Each window writes just the preferences it changed, merged with
the stored ones in a single transaction, so changing the theme in a window left open cannot turn
usage counts back on. The usage switch is saved only once the person flips it; until then it follows
the browser ([App](app.md#usage-counts)).

The first render uses English, or the language of a language's own Home
([App](app.md#search-and-sharing)), so it matches the static export. After that the store applies
the language [App](app.md#language) picks and saves it; a route change never rewrites it.

Custom scripts are their own list, separate from the copy each game embeds, and
[Content](content.md#script-data) owns their format. Homebrew characters are a second list. An id
is the name's letters and digits plus four random ones, so it never matches an official id and is
unlikely to match someone else's character of the same name. Saving a character also updates its
copy in every saved script, in the same transaction; games keep the copy they started with. Each
list is read and rewritten in one transaction, so two overlapping saves both land. A record saved
before wakes named their step is given its step when the list is read, and the list is written back
at once, before a later sync can move the numbers it was read from.

## Drafts

The script composer and the character editor save unsaved work on every change, along with what
the editor opened with, so a reopened draft still counts as changed. Saving or discarding clears it;
a failed save keeps it. A draft of an unexpected shape is ignored, not migrated: it is work in
progress, not a record.

## Usage counts

What the counts are and why they need no consent is [Model](model.md#usage-counts)'s, and the
wire format is `src/store/usageProtocol.ts`, which the Worker reads with.

The device keeps the days waiting to be sent, and beside them what it takes to count a thing once,
such as the ids of the games already counted. Those ids never go into a bundle. They are kept 60
days, which outlasts any game left open.

A count is pushed onto an array in memory and costs a tap nothing; it reaches the device a few
seconds later, and at once when the page is hidden or closed. Nothing counts in the export, without
IndexedDB, or with the switch off; turning it off drops what waited and deletes the record.

A game counts as started the first time an append takes its board out of setup, and as ended when an
append records its ending, each once: undoing and redoing, reopening or importing the game counts
neither again. It is described once, by `gameFacts`, as it stands at that moment. These are facts,
not a verdict: which games were real ones is for the admin page to say
([Admin](admin.md#real-games)), so nothing here decides it and nothing is dropped. A started game
with no ending is described as left once it has not been played for a day, or when it is deleted, on
the last day it was played, and is not described again if it is ended later.

Sending is at most once: a bundle leaves the record before it is posted, so a page that dies on the
way loses it rather than sending it twice. A network failure, a 5xx or a 429 puts it back for the
next turn, an hour on; any other answer drops it.

## The shared town

What a device keeps about the towns it shares or follows lives in `localStorage`, like the open
count: a few short strings that are screen state, never part of a saved game or its file. That is the
code and the secret that owns it on the Storyteller's side, and on a screen that follows, one key for
every town, the seat it holds in each, and the player's own grimoire of that town. A view of another
game, after Play again, starts that grimoire empty. Storage that refuses a write leaves the town
working for as long as the page is open. [Model](model.md#the-shared-town) owns what the relay
holds.

## Script links

There are two kinds, and Import reads both.

A short link is `/scripts#s=` followed by an eight-character code. The code is never shown or typed
alone: the link is the whole of it. The script file it names is kept by the site
([Model](model.md#short-script-links)). The page itself is the scripts page, so it opens offline
like any other and only the script waits on the network. `src/store/scriptShareProtocol.ts` holds the
size limits of a deposit for the app and the Worker alike.

A device keeps the links it made, each with the key that deletes it and a fingerprint of the file.
The Share window finds a script's link by that fingerprint and deposits the file when there is none,
so an edited script gets a link of its own the next time it is shared. Deleting a link also deletes
the links of the same name made before an edit. Clearing the site's data loses the keys, and the
links then last until nobody opens them for 90 days.

A carried link is `/scripts#script=` followed by the whole script file, compressed. Browsers never
send the fragment to the host, so the host learns nothing and the link opens offline. The app made
these before the site kept scripts and makes none now, but those already sent are still read. Reading
also accepts the official Script Tool's links, and runs the same checks as an imported file. A link
that inflates past a size cap is refused.

Carried links never held embedded `data:` images, a homebrew character's icon or the script's
logo, which are too long for a chat message or a QR code. A short link keeps them.
