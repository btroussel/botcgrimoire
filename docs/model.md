# Model: a manual digital grimoire

Why the app is shaped the way it is. The details live in [Content](content.md), [Engine](engine.md),
[Store](store.md), [App](app.md) and [UI](ui.md).

## The Storyteller owns the game

The app is the grimoire the Storyteller keeps: seats, tokens, reminders, notes, bluffs, night
references, nominations and votes. The app records, the Storyteller rules, and each consequence is
its own edit: changing a character doesn't clear its poison, reviving doesn't refresh an ability,
and marking an execution doesn't kill anyone. One action can group edits into one undo step.

The app never calculates information, applies a reaction, picks legal targets, kills a player,
passes on a role, expires a reminder or declares a winner. The player counts and night order are
references, never limits. The setup shuffle is a helper before the game and never rewrites a
manual choice ([App](app.md#setup)).

## Character support

Every bundled character is supported as reference material: name, ability, team, reminders, art,
night order and jinxes. A homebrew character gets the same from its own record
([Content](content.md#homebrew-characters)). The same manual controls work for every character, so
none is more automated than another. Adding a character changes data, never code: no rule handler,
target filter, scenario or special flow. A missing or wrong reference is a content fix, made
upstream and taken at the next sync.

## Identity survives changes to the ring

A seat is a player, whatever its position, name or role. Moving or renaming it keeps its history; a
removed player and a later addition are different seats.

Actual character, shown character, alignment, life, ghost vote, reminders and ability annotations
are independent. As on a paper grimoire, a Drunk or Marionette sits as the character the player
believes, under their own reminder and on their real side, and that reminder counts the real
character as in play. The deal seats the Drunk that way, but a game starts with the Marionette off
the ring, since only the Storyteller can pick the Demon's neighbor. A Lunatic keeps its own token
with the Demon it was shown. Nothing works out a shown character during play. Characters can also
sit outside the ring.

## The log records edits

A saved game is its script plus an event log, and a pure reducer rebuilds the board from it. Undo
drops the last action's events and replay reduces a prefix, so there's no second board to sync. The
log records what was done in the app, not the game at the table: a night step checked in an older
game doesn't prove anyone woke. Old events keep their meaning, and compatibility code never runs
for new edits.

## One offline device

A game needs no account, server or network, and a future account stays optional for play. The
Storyteller is the only user: the event audience field is metadata, not access control. Three
things use the network, and a game waits on none of them. Two happen only when the Storyteller
asks. Sharing the town is one way: the Storyteller's device sends and other screens follow. A
script's short link keeps a custom script on the site for whoever has its link. The third goes
out on its own: a small bundle of anonymous usage counts, which a switch in Settings turns off.

## The spectator view

The one shared view is what the table may see. In a second window on the Storyteller's own
device, put on a screen the table watches, it reaches no other device, so it needs no network, and
the device stays the Storyteller's: the window is a screen, not access control. What protects the game is what the
window draws, which is decided in one place from an allowlist of what everyone at the table
already knows:

- Each seat's name, where it sits, whether it is dead and whether it still holds its ghost vote.
  A death at night is news only once the Storyteller announces it, so by night each seat shows its
  life as it was at dusk, and the night's deaths show when the Storyteller starts the day.
- The day's nominations, the block and the count while the Storyteller has it open.
- The phase, how long the game has run, how many are alive and the day's discussion timer.
- Whether the game is big enough for bluffs, which the seat count already says: their tray shows
  empty, never whether the Storyteller has chosen them.
- The script, whole, in the Storyteller's reference: nothing in it says what is in play.
- A Traveller's character, which is announced when they join, with its art in grey on an
  ordinary token: their side is secret, and a Traveller's art comes only in a good or an evil
  colour. The same drawing is greyed whatever the side, since the grey of the blue one is lighter
  than the grey of the red one.

Characters, sides, reminders, notes and bluffs stay off it. After the ending the Storyteller
turns seats face up one by one, or the rest at once, and only then does a seat show its token,
its side and its reminders; a note never shows. The bluffs the Storyteller saved turn up the same
way, all three at once, or with the rest. The deaths and ghost votes stay as the game left
them, so the table reads who was alive at the end. Showing a token is display,
so it records no event and undo leaves it alone. A new fact for the table is added to the allowlist on purpose, never by
drawing the Storyteller's board in a second place.

One player's view is the same allowlist with one addition, their own token as they believe it:
a Drunk sees the character they were shown, and a Lunatic or a Marionette the side they think
they are on, as on the draw and the cards. It adds nothing else. What a player is told at night
is not recorded, every event's audience is the Storyteller, and who else is evil is for the
Storyteller to tell, so none of that can show. On the Storyteller's device it is a window like
the spectators', reached by its address alone; a player's own device gets it through the shared
town.

## The shared town

Sharing the town puts the spectator view on other devices: a television, a laptop, each
player's phone over a video call. The Storyteller's device builds the same view the spectator
window draws, from the same allowlist, and sends it to a relay; a screen with the town's code
draws what the relay hands on. So no device but the Storyteller's ever holds a fact the table may
not see, and a screen that only receives has nothing hidden to read.

- Each player's own token travels apart from the town, keyed by seat, and the relay hands it only
  to the screen that claimed that seat. The relay holds what the table may see plus those tokens:
  never a character, side, reminder or note the Storyteller's board alone shows.
- The relay is a Cloudflare Durable Object for each code, served from the app's own origin. It
  keeps the last script, view and tokens it was sent, so a late screen is caught up at once, and
  passes them on as it got them without reading them. A town nobody pushes to for 12 hours, or
  one the Storyteller stops sharing, is forgotten.
- The code is the table's, read off a screen and typed on a phone: six characters with no 0, O, 1,
  I or L. The first device to push to it with its secret owns it. Anyone with the code can watch
  and claim a seat nobody holds yet, with a key their device keeps, so a reload sits them back
  down. A device holds one seat and keeps it: the relay answers a claim for another seat with the
  one the device holds, and nothing a screen says gives a seat up, so no screen can go round the
  table's tokens. Only the Storyteller frees a seat. The Storyteller sees which seats are held
  and whether each screen is connected, and every screen is told which seats are held, which is
  no secret, so it offers only the free ones. A device that forgets its key is a new device: it
  can claim a seat still free, and the player whose seat that is finds it taken and says so.
  The relay never reads the town, so it cannot tell a real seat from an invented one: it holds
  at most 64 seats a town, so a screen that invents them cannot fill the room.
- One thing comes back: the name a player may type as they take a seat. The relay keeps it for
  that seat until the Storyteller's device, with the board at the present, records it as an
  ordinary rename and says so, which the Storyteller can change or undo like their own. Nothing
  else a screen says reaches the game: it only watches or claims a seat. A player's own
  grimoire of the town stays on their device: each town that comes in is written into it as the
  Storyteller's edits, but only what the Storyteller changed since the last one, so whatever the
  player set down stays until the Storyteller changes that same thing.
- Play again keeps the town: the Storyteller's device carries the code and secret to the new
  game, whose seats keep the ids of the places they repeat, so the relay's claims still hold.
  On every connection it sends each seat's own token or none before the view, so a token from
  the game before never reaches the new one, and a view names its game, so a player's grimoire
  starts again.
- A clock in a view is a reading when it was made, and the relay adds how long ago that was, so
  another device's clock never has to agree with the Storyteller's.

## Short script links

Sharing a custom script creates a short link: opening Share on the script deposits its file on
the site, and whoever has the link reads it back, images included. It is the one thing a person
stores on the site. Share is the act that does it, with no step between: the window opens on
the link, as the town's does on its code.

- What is deposited is the script file as Export writes it: its name, author, characters and
  rules, and the images embedded in it. An official character is its id alone in a file
  ([Content](content.md#script-data)), so no official text or art is ever deposited. Nothing
  about the device or the person goes with it, and there is no account.
- The site keeps it in one Cloudflare Durable Object, served from the app's own origin. Embedded
  images are set aside as bytes under their SHA-256, each kept once however many scripts use it,
  and put back when the script is read. The Worker checks a deposit is a script file, keeps
  only PNG, JPEG and WebP images, told by their first bytes, and holds a deposit, its text, each
  image and a day's total to fixed sizes ([Store](store.md#script-links)).
- A link is unlisted: nothing on the site lists or searches scripts, and the code in a link is
  one of about a million million, so a script is found only by someone who was given its link.
  Anyone who has it can read the script.
- A deposit is a copy as the script stood. Editing the script afterwards does not change what
  the link gives; sharing the edited script creates another link.
- The deposit answers with a key that the device keeps. That key deletes the script, from the
  Share window, at once and for everyone, along with the links the device made for the script
  before it was edited. A script nobody opens for 90 days is forgotten, and each opening starts
  the wait again.
- The host counts how often one address deposits or reads in a minute and turns away more.
  Nothing about the caller is stored.

A link needs a connection, and without one the window says so and offers to try again. Before the site kept
scripts, a link carried the whole script in its address ([Store](store.md#script-links)). The
app no longer makes those, and the ones already sent keep opening, with no network. The file is
the way to hand a script over with no site in between.

## Usage counts

The app counts how it is used and sends the counts to its own origin, so the developer can see
which screens, editions and characters are played and which errors hit which devices, while no
name, note or saved game leaves the device. [Privacy](../PRIVACY.md) lists every field for the
people who use the app, and [Admin](admin.md) has the Worker and the page that reads the totals.

- A bundle holds counts and ranges, each from a closed list: counter names, the three editions or
  `custom`, seat counts, nights, minutes, device and browser families, window sizes. One reader,
  `readUsage` in `src/store/usageProtocol.ts`, rebuilds a bundle from those lists, and the app and
  the Worker share it, so a field or value that is not listed cannot be stored, whatever a device
  sends. Counting something new means adding it to the list and to the privacy page.
- Nothing in a bundle names a device, an install or a person: no id, no cookie, no full user
  agent. Nothing ties two bundles to one device, so the totals say how the app is used and never
  what one Storyteller did. A count that only means something joined to another bundle is not one
  to add.
- A day is the device's own calendar day and carries no time. A Storyteller's evening is one day
  wherever the server's clock stands, and nothing says when in it a game was played. The host
  marks a stored row with the time its bundle arrived, which is when the app was next opened or
  put away.
- A game's id never leaves the device, and neither does a screen's address, which holds one: an
  error names only the kind of screen. A custom script is only `custom`, a homebrew character is
  never counted, and an official character counts the games it was in, never its seat.
- A game is described by facts in ranges, when it ends or once it has been left a day: its table,
  last night and play time, how many seats have a typed name, how much was done after setup and
  how many players died. How many seats are named is a count, and no name is in it. Whether a
  game was a real one or someone trying the app is decided where the totals are read, never on
  the device, so a count is never dropped for it.
- An error's message can quote what it failed on, and that can be something typed. The shared
  reader removes quoted text, addresses and long numbers and cuts the message to 120 characters,
  so the Worker holds it to that whatever the app sent.
- Counting is on by default, with a switch in Settings. Off counts nothing, sends nothing and
  deletes what waited. A browser that sends Global Privacy Control or Do Not Track starts with the
  switch off.
- The counts go to the app's own origin, through code in this repository, and are stored with the
  host that already serves the site: no third-party analytics tool or script sees them. They
  leave when the app is opened or put away, at most once an hour, and a game never waits on them;
  counts made offline go out the next time.

Being on by default with no consent banner rests on the whole list: measurement of this site
alone, people told what is counted, a way to object, no identifier, no tracking across sites and
three months' retention. It is designed to fit the CNIL's exemption from consent for audience
measurement. An identifier, a cookie, a time of day, a name, a free-text field or a third-party
analytics tool would each break that, and with it the reason the counts need no banner.

## Boundaries

Put a new capability in the smallest layer that explains it, within the imports [App](app.md#layers)
allows. A new board operation needs an event, its reduction, validation and a history entry, with
round-trip and undo tests where it touches state.
