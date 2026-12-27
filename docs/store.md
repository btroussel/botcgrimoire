# Store: the event log and saved games

What a game is made of, how the board is rebuilt from it, and how the device keeps games, scripts,
drafts and settings. [App](app.md) says why the Storyteller, not the app, resolves every ability.

The log and the reducer are in `src/engine/`, which is pure: no React, no storage, no clock.
`src/store/` saves the log, stamps its times and runs undo and replay. What a device
keeps for [the shared town](app.md#what-a-device-keeps),
[short script links](app.md#short-script-links) and
[the usage counts](usage.md#counting-on-the-device) is told with each of them.

## The event log

A saved game is its script plus a log of events. The log records what was done in the app, not the
game at the table: a night step checked in an older game doesn't prove anyone woke.

The event set is closed: one union in `events.ts`, and the reducer ends with an exhaustiveness
check, so a new kind does not compile until it is handled. A new board operation needs an event, its
reduction, validation and a history entry, with round-trip and undo tests where it touches state.
The audience an event carries is metadata, not access control: the Storyteller is the only user.

Each event does one thing. Changing a character keeps the seat's reminders, a death leaves ghost
votes alone, a vote does not spend a ghost vote, and marking an execution kills nobody: each of
those is its own edit. A vote total is a recorded number, never recounted from the hands, and
`endGame` records the winner the Storyteller names.

An `unvote` for a seat with no hand up changes no board field and still has to stay in the log: the
count records a hand kept down that way, and reads its own place back from the seats a vote's edits
name.

Some kinds have no control today, such as `nightChecklist`, `wake` and `override`. They stay valid so
saved games replay and a control can return without a format change.

## Rebuilding the board

A pure reducer rebuilds the board from the log, and a prefix of the log gives the board at that
point, so replay and undo have no second board to keep in step. Undo and redo only change the log, so
the reducer never knows about them. A seat keeps its id when it moves, is renamed or changes
character, and a reminder or ability annotation remembers the event that placed it, so a removal
names exactly one.

The manual reducer never branches on a character and checks no rule, so none of the automation
[App](app.md#the-storyteller-decides-the-app-records) rules out can live in it. Whether a player may
nominate, vote, die or survive is the Storyteller's call. The helpers beside it, such as the night
order or the nomination threshold, read the board and never append.

### Events from older games

The union still holds the older `choice`, `prepareInfo`, `dayAction` and `resolveDecision`
payloads, so old logs load and display. They change nothing on the board and cannot be appended.

Every new event carries `manual: true`. An event without it goes first to `engine/legacy.ts`,
which holds every old reduction that differs, such as the cleanup an old character change did. If
it has no case, the manual reduction runs. That file is the only engine code that branches on a
character, and it only ever replays history already recorded: no new edit reaches it, so old
games read as they did and no automatic workflow comes back.

## Saved games

One record per game, `SavedGame` in `saved.ts`. The log is the game; the rest is what you need to
open it again. The script is embedded, so the game opens on a device that never saw the script file,
and editing the script later never changes the game. Nothing derived is saved, not the board, not
the redo stack.

Three optional pieces sit beside the log, because none is a board edit:

- The discussion timer, saved once the Storyteller starts or adjusts it, with a deadline while it
  runs, so it keeps counting while the app is closed.
- The bag still to deal. Taking a token appends nothing, [the deal](#undo-and-replay) removes the
  bag, and picking the characters again can leave a new one.
- The seats and bluffs the Storyteller turned face up [after the ending](app.md#after-the-ending).
  Saving them lets the spectator window, which only reads, follow the reveal, and a reload keep it.
  They belong to one ending: undoing it or ending again clears them, while undoing a later edit
  leaves them alone.

Which nomination's count is open is not saved with the game at all. It is screen state, kept in
the browser's local storage under the game's id, where every window on the device reads it: a
reload reopens the controls on the same nomination, and the spectator view shows the count that is
really open. Whether a spectator window is open on a game is kept nowhere: the windows say it to
each other as it changes, so one that closes or crashes leaves nothing behind.

### Where it lives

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

### Several windows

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
invents what the old format did not record: events saved before timing stay without a time. Fixtures
in the first formats test that old games still open; try a step that rewrites data on a real old game.

The `content` pin is separate from the format version. A character the current content no longer
has stays readable by its id, and an old reminder keeps its saved name. A mismatch is reported,
never fixed by rewriting the log.

## Undo and replay

`Session` in `session.ts` holds the live game, the redo stack and an optional replay cursor,
`lookingAt`. Only the game is saved. The board is `reduce(script, log)`, cut at `lookingAt` while
you look back, and every screen reads that one board from the React context in `index.tsx`.

- `appendAll` adds one gesture as one batch: one undo step and one write.
- `deal` is `appendAll` for the deal: the same write also empties the bag, and the session keeps
  that bag so undoing the deal puts it back. Picking the characters again leaves a new bag the same
  way, and each of these steps keeps its own. Like the redo stack they are not saved, so after a
  reload undoing a deal only clears the seats.
- `undo` takes off the last batch and `redo` puts it back. Undo never removes the batch that set
  up the table, a table of one seat included. No control calls `redo`
  ([App](app.md#undo-history-and-replay) says why); the operation and its tests stay.
- Looking back appends nothing and pauses the discussion timer, and meanwhile nothing can be
  appended, undone or redone.

The discussion timer is not an action. Every day has one with nothing to add, and it is not saved
until it is started or adjusted. A phase change removes a saved timer, and undoing that change does
not bring it back.

### Recorded time

The store stamps event times; the engine never reads a clock. A batch gets one time, never earlier
than the event before it, and undo and redo keep the original times.

Play time is a list of finished intervals. The live board saves a checkpoint regularly and when
the page is hidden or closed. A closing page is gone before a game's write has read the stored
copy, so the time since the last checkpoint is also kept in local storage, where a write is
immediate. The next start of the app adds it to the stored game, reading and writing that copy in
one transaction, so it joins whatever any window saved since, and tells the other windows. Adding
a span the game already has changes nothing. Every saved interval has an end, so a crash never
counts the hours the app was closed. Play time counts from creation, setup included, to the ending;
older `storyteller` mode games keep their first-night start. Replay adds no time, and edits after
`endGame` do not stretch the game.

## Scripts, settings and drafts

Settings live apart from any game. Each window writes just the preferences it changed, merged with
the stored ones in a single transaction, so changing the theme in a window left open cannot turn
usage counts back on. The usage switch is saved only once the person flips it; until then it follows
the browser ([Usage counts](usage.md#counting-on-the-device)).

The first render uses English, or the language of a language's own Home
([App](app.md#search-engines-and-link-previews)), so it matches the static export. After that the
store applies the language [App](app.md#language) picks and saves it; a route change never rewrites
it.

Custom scripts are their own list, separate from the copy each game embeds, and
[Content](content.md#script-data) owns their format. Homebrew characters are a second list. An id
is the name's letters and digits plus four random ones, so it never matches an official id and is
unlikely to match someone else's character of the same name. Saving a character also updates its
copy in every saved script, in the same transaction; games keep the copy they started with. Each
list is read and rewritten in one transaction, so two overlapping saves both land. A record saved
before wakes named their step is given its step when the list is read, and the list is written back
at once, before a later sync can move the numbers it was read from.

### Drafts

The script composer and the character editor save unsaved work on every change, along with what
the editor opened with, so a reopened draft still counts as changed. Saving or discarding clears it;
a failed save keeps it. A draft of an unexpected shape is ignored, not migrated: it is work in
progress, not a record.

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
[App](app.md#one-offline-device) owns when an update downloads and activates.
