# App: a manual grimoire

The founding idea, what character support may include, and why each feature works as it does.
[Store](store.md) says what a recorded edit means and how games are saved, [UI](ui.md) how a screen
looks and responds, and [Content](content.md) what the bundled material holds.

## The Storyteller decides, the app records

The app is the grimoire the Storyteller keeps: seats, tokens, reminders, notes, bluffs, night
references, nominations and votes. The app records, the Storyteller rules, and each consequence is
its own edit: changing a character doesn't clear its poison, reviving doesn't refresh an ability,
and marking an execution doesn't kill anyone.

The app never calculates information, applies a reaction, picks legal targets, kills a player,
passes on a role, expires a reminder or declares a winner. The player counts and night order are
references, never limits. The optional [setup shuffle](#setup) is the one place that knows what
characters do, and only to pick a bag before the game.

### Character support

Every bundled character is supported as reference material: name, ability, team, reminders, art,
night order and jinxes. A homebrew character gets the same from its own record
([Content](content.md#homebrew-characters)). Editions and custom scripts get the same board, and the
same manual controls work for every character, so none is more automated than another.

Adding a character changes data, never code: no rule handler, target filter, scenario or special
flow. A missing or wrong reference is a content fix, made upstream and taken at the next sync.

### Seats and characters

A seat is a player, whatever its position, name or role. Moving or renaming it keeps its history; a
removed player and a later addition are different seats.

Actual character, shown character, alignment, life, ghost vote, reminders and ability annotations
are independent. As on a paper grimoire, a Drunk or Marionette sits as the character the player
believes, under their own reminder and on their real side, and that reminder counts the real
character as in play. A Lunatic keeps its own token with the Demon it was shown. Nothing works out a
shown character during play. Characters can also sit outside the ring.

The deal sets each side from the character. Later, a new character leaves the player's side as it
was, because in the game it need not change: a good player whom the Pit-Hag turns into the Poisoner
stays good. When the side does change, the Storyteller sets it by hand.

## One offline device

A game needs no account, server or network. An account may come later, but it stays optional for play
and nothing may assume it. Everything a game needs is bundled, so after the first full download a
game runs with no signal. Installing is left to the browser's own controls.

Three things use the network, and a game waits on none of them. Two happen only when the Storyteller
asks: [sharing the town](#the-shared-town), and [a script's short link](#short-script-links). The
third goes out on its own: a small bundle of anonymous usage counts, which a switch in Settings
turns off. [Usage counts](usage.md#what-may-be-counted) says what may be counted and why.

A new build waits, with no prompt, until a window of the app is hidden or not on a game or a shared
town, then refreshes every open window. Every edit is already saved, but a reload in the middle of a
game would close a card being shown to a player or an open sheet.
[Store](store.md#offline-build-recovery) owns caches and recovery.

## Setup

Nothing blocks a manual setup: no distribution, adjacency or disguise rule. Any character can repeat,
the bag can hold fewer tokens than seats, or none, and the first night can start whatever the bag,
deal, bluffs or reminders.

New game stays its own page, beside the script library, because it is walked at the table: two taps
from Home to the bag, with nothing on it to compose or delete.

Shuffle starts from the standard team counts and applies the setup changes of the characters it
picks, in `randomBag.ts`. It never picks Fabled or Loric, keeps the old selection when no bag fits,
and never rewrites a manual choice. Other jinxes, alignments, seating and granted abilities stay with
the Storyteller.

The Drunk and Lunatic never see their own token: the bag gives them another character to show, and
the deal seats them [as a paper grimoire would](#seats-and-characters).

The Marionette must neighbor the Demon, and no draw can promise that. As in the paper rules, its
token stays out of the bag: selecting it adds a Townsfolk to the target, and the Marionette starts
off the ring like Lil' Monsta. After the deal the Storyteller, who alone can pick the Demon's
neighbor, puts Is The Marionette on a good one and makes that player evil, two ordinary board edits.

Changing the bag changes the whole table, so the counts stay those of the game: the sheet holds what
sits on the board and what players drew beside what is still in the bag. A player whose character
stays picked keeps it, and taking one out empties its seat and leaves its place to a token of the
bag, or to the one token left. A token put on a seat by hand counts as taken from the bag. After a
deal at random or by hand the Storyteller shows each player their token, from the seat's menu or by
sharing the town.

The Setup window lists what the first night wants out before anyone wakes, read from the upstream
night sheet and never written per character. Nothing is chosen for the Storyteller.

## Board edits

A seat's character comes from the script and its Travellers, an edition's own included. Any seat, an
empty one too, takes any reminder, with no ability source to pick.

Arrange the seats is the only way to move them, so a layout cannot shift during play, and the only
place to remove one, which changes the table rather than the game. Letting a token go on the board
lays it out like the room and never changes the order: who sits next to whom, and so who votes after
whom, changes only by a swap or a gap.

A gesture made of several edits, such as a moved reminder, a swap or an execution, is one action, so
one undo puts it all back.

The bluffs' drawer opens on the saved set, never a random draw, and a saved bluff that has since come
into play stays in it: showing the bluffs again never quietly drops what the Demon was shown.

### Cards

There is one card, and it is always its own editor: what the Storyteller sees on it is what the
player will read, so nothing separates filling a card from showing it. Showing a card records
nothing, and nothing is kept from one card to the next. The Storyteller can change any card's words
and characters, since a poisoned player may be shown something false.

What a card gives away is the risk:

- You are and This player is start from a seat's menu and from nowhere else: each is about one
  player, and the seat is that player.
- Only You are tells a side, the one its player believes, as the official app sends one with a
  thumb. Every other card keeps each token in its team's colours, so no card tells one player
  another's side.
- This player is starts from nothing on a disguised seat. The Demon must learn a real Marionette or
  Lunatic, but a Drunk's real token must never go out on a hasty tap.

## Night

The night references follow the bundled order and record nothing: there is no checklist, and the row
being read is a display choice, like whether a sheet is open.

Start the day takes a second tap, under the night's deaths, so the Storyteller reads them out before
confirming and a stray tap never ends a night. The list reads recorded edits only.

## Day

Nothing limits who nominates or is nominated, or how often: the day's list shows who already has,
and the Storyteller rules on a second nomination, as a Banshee or Riot allows. A dead player with no
ghost vote left can still vote, as a Voudon allows. While a seat's menu is open, a tap on another seat
only moves the menu, so a day edit never records a nomination by accident.

The vote is counted round the ring as the Storyteller says it out loud: from the seat after the
nominee, clockwise, with the nominee last. An answer is all that moves the count, and nothing times
it. The threshold counts living Travellers and adjusts for no character.

The skull follows the tally, and it is a mark, never an execution. So a result that puts a nominee on
the block can be undone while keeping the vote, for the day an ability overrules the count, and one
that does not can still put them there by the Storyteller's word, for tables that call the block out
loud instead of counting every hand.

Execute records the execution and that player's death. The app draws no line between the two: a
player an execution spares, as a Zombuul or Tea Lady can, is revived like any other correction. A
Traveller's exile is its own vote, where every hand counts and none spends a ghost vote, and it
never touches the execution's threshold or the block. The Storyteller records the death.

## Ending

End game asks who won.

Play again is how a group plays its next game without typing its names again, and
[a shared town](#codes-and-seats) goes on to it. Nothing carries over from a game the Storyteller did
not ask to repeat: New game alone still starts every seat at its number.

## Undo, history and replay

Undo takes back the last action, whatever it was, and stops at the table the game opened with. It is
there for what no other edit reaches, a phase begun too early or the wrong winner. There is no Redo:
stepping back and forth through a game is an easy way to lose track of it, so an undone action is
made again by hand. That makes a stray Undo costly, which is why the control stands apart from the
others.

History tells only what the Storyteller recorded, and keeps their tally even if it differs from the
number of hands. Filtering never changes a tally or hides the other voters. During a game it opens in
a window over the board, so who voted yesterday is found without showing a past board to mistake for
the live one.

Playback of a replay starts only on request, and a replay never changes the saved log
([Store](store.md#undo-and-replay)).

## The spectator view

The one shared view is what the table may see. It opens in a second window on the Storyteller's own
device, put on a screen the table watches, or on other devices through
[the shared town](#the-shared-town). What protects the game is what the view draws, decided in one
place from an allowlist of what everyone at the table already knows. A new fact for the table is
added to the allowlist on purpose, never by drawing the Storyteller's board in a second place.

### What the table may see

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

Characters, sides, reminders, notes and bluffs stay off it until the ending.

### After the ending

The Storyteller turns seats face up one by one, or the rest at once, and only then does a seat show
its token, its side and its reminders; a note never shows. The bluffs the Storyteller saved turn up
the same way, all three at once, or with the rest. The deaths and ghost votes stay as the game left
them, so the table reads who was alive at the end. Showing a token is display, so it records no event
and undo leaves it alone.

The Storyteller's finished board offers the reveal only while someone is watching, and marks what is
still hidden without greying it: the grimoire reads the same whether or not anyone is.

### The second window

It reaches no other device, so it needs no network, and the device stays the Storyteller's: the
window is a screen, not access control. It is offered only on a device with a mouse or a trackpad: a
touch screen alone shows one page at a time, and mirroring it would put the grimoire on the table's
screen.

The window records no play time and never writes, so it can never put an older copy of the game back.

### One player's view

One player's view is the same allowlist with one addition, their own token as they believe it:
a Drunk sees the character they were shown, and a Lunatic or a Marionette the side they think
they are on, as on the draw and the cards. It adds nothing else. What a player is told at night
is not recorded, every event's audience is the Storyteller, and who else is evil is for the
Storyteller to tell, so none of that can show. On the Storyteller's device it is a window like
the spectators', reached by its address alone; a player's own device gets it through the shared
town.

## The shared town

Sharing the town puts the spectator view on other devices: a television, a laptop, each player's
phone over a video call. It is one way: the Storyteller's device builds the view and sends it to a
relay, and a screen with the town's code draws what the relay hands on. So no device but the
Storyteller's ever holds a fact the table may not see, and a screen that only receives has nothing
hidden to read. The town always shows the game as it stands, whatever the Storyteller looks at,
replay included.

Asking for the sharing window is asking to share, so it opens on the town's code with no step before
it. Joining is a window over Home, not a page: one field alone on a page looked like no other screen
of the app. `/town` without a town's code leads there too.

### The relay

The relay is a Cloudflare Durable Object for each code, served from the app's own origin.

- It keeps the last script, view and tokens it was sent, so a late screen is caught up at once, and
  passes them on as it got them without reading them.
- Each player's own token travels apart from the town, keyed by seat, and the relay hands it only
  to the screen that claimed that seat. The relay holds what the table may see plus those tokens:
  never a character, side, reminder or note the Storyteller's board alone shows.
- A town the Storyteller stops sharing is forgotten at once, and one nobody pushes to for 12 hours
  is too, unless the Storyteller's device is still connected.
- A clock in a view is a reading when it was made, and the relay adds how long ago that was, so
  another device's clock never has to agree with the Storyteller's.

### Codes and seats

- The code is the table's, read off a screen and typed on a phone: six characters with no 0, O, 1,
  I or L. The first device to push to it with its secret owns it.
- Anyone with the code can watch and claim a seat nobody holds yet, with a key their device keeps,
  so a reload sits them back down. A device holds one seat and keeps it: the relay answers a claim
  for another seat with the one the device holds, and nothing a screen says gives a seat up, so no
  screen can go round the table's tokens. Only the Storyteller frees a seat.
- The Storyteller sees which seats are held and whether each screen is connected, and every screen
  is told which seats are held, which is no secret, so it offers only the free ones. A device that
  forgets its key is a new device: it can claim a seat still free, and the player whose seat that is
  finds it taken and says so.
- The relay never reads the town, so it cannot tell a real seat from an invented one: it holds
  at most 64 seats a town, so a screen that invents them cannot fill the room.
- One thing comes back: the name a player may type as they take a seat. The relay keeps it for
  that seat until the Storyteller's device, with the board at the present, records it as an
  ordinary rename and says so, which the Storyteller can change or undo like their own. Nothing
  else a screen says reaches the game: it only watches or claims a seat.
- Play again keeps the town: the Storyteller's device carries the code and secret to the new
  game, whose seats keep the ids of the places they repeat, so the relay's claims still hold.
  On every connection it sends each seat's own token or none before the view, so a token from
  the game before never reaches the new one.

### A player's own grimoire

A player who holds a seat keeps their own grimoire of the town, worked as the Storyteller works the
board. All of it stays on that device. Each town that comes in is written into it as the
Storyteller's edits, but only what the Storyteller changed since the last one, so whatever the player
set down stays until the Storyteller changes that same thing. A view names its game, so after Play
again the player's grimoire starts empty.

Their reference has no In play filter, since nobody but the Storyteller knows what is in play.

A player's screen has the blank card too, to turn to the Storyteller at night or to another player in
private. Any token can go on it, so it proves nothing about the player holding it, and what is shown
is never sent or kept.

### What a device keeps

What a device keeps about the towns it shares or follows is a few short strings in `localStorage`:
screen state, never part of a saved game or its file. The Storyteller's device keeps the code and the
secret that owns it with each shared game, so a reload or the next evening shares under the same code
and the players' screens follow on. A screen that follows keeps one key for every town, the seat it
holds in each, and the player's own grimoire of that town. Storage that refuses a write leaves the
town working for as long as the page is open.

## Scripts

Custom scripts live on the device ([Store](store.md#scripts-settings-and-drafts)), and
[Content](content.md#script-data) owns their format and the
[homebrew characters](content.md#homebrew-characters) they carry.

Most custom scripts are variants of another, so an edition or a saved script opens as a copy to edit.
A copy of an edition starts with the custom logo, so a variant never passes for the official script.

A script file carries no id that other tools keep, so the name is what matches. A different script
under the name of a saved one is most often that script edited on another device, so importing it
offers Replace beside Keep both. Games played on the replaced script keep their own copy.

The paste field and the scanner exist because on an iPhone a tapped link opens in Safari, whose
storage is not the installed app's.

### Short script links

Sharing a custom script creates a short link: opening Share on the script deposits its file on the
site, and whoever has the link reads it back, images included. It is the one thing a person stores on
the site. Share is the act that does it, with no step between. The editor has Share too, since a
script still being written is handed between a phone and a tablet as often as a finished one.
Editions have no Share, since every device already has them.

- What is deposited is the script file as Export writes it: its name, author, characters and
  rules, and the images embedded in it. An official character is its id alone in a file, so no
  official text or art is ever deposited. Nothing about the device or the person goes with it, and
  there is no account.
- The site keeps it in one Cloudflare Durable Object, served from the app's own origin. Embedded
  images are set aside as bytes under their SHA-256, each kept once however many scripts use it,
  and put back when the script is read. The Worker refuses anything that is not a script file, or
  that embeds an image other than PNG, JPEG or WebP, told by its first bytes. It holds a deposit,
  its text, each image and a day's total to the fixed sizes in `src/store/scriptShareProtocol.ts`
  and `worker/library.ts`.
- A link is unlisted: nothing on the site lists or searches scripts, and the code in a link is
  one of about a million million, so a script is found only by someone who was given its link.
  Anyone who has it can read the script. The code is never shown or typed alone: the link is the
  whole of it.
- A deposit is a copy as the script stood. Editing the script afterwards does not change what
  the link gives. A device knows the links it made by a fingerprint of the file, so sharing the
  edited script creates another link, and sharing an unchanged one finds the first.
- The deposit answers with a key that the device keeps. That key deletes the script, from the
  Share window, at once and for everyone, along with the links the device made under the same name
  before the script was edited. A script nobody opens for 90 days is forgotten, and each opening
  starts the wait again. Clearing the site's data loses the keys, and the links then last until those
  90 days run out.
- The host counts how often one address deposits or reads in a minute and turns away more.
  Nothing about the caller is stored.

The code sits in the address after `#`, on the scripts page, so the page opens offline like any other
and only the script waits on the network. Without a connection the Share window says so and offers to
try again. The file is always offered and needs none: it is the way to hand a script over with no
site in between.

### Links that carry the script

Before the site kept scripts, a link carried the whole file, compressed, after `#script=`. The app no
longer makes those, and the ones already sent keep opening. Browsers never send that part of an
address to the host, so the host learns nothing and the link opens offline. They never held embedded
images, a homebrew character's icon or the script's logo, which are too long for a chat message or a
QR code; a short link keeps them.

Import also reads the official Script Tool's links. Both kinds go through the same checks as an
imported file, and a link that inflates past a size cap is refused.

## Language

The language chosen in Settings wins on every screen, whatever the URL. On first use a translated
Home sets it; anywhere else, the root included, the browser's language does, or else English. That
first choice is saved, and only Settings changes it. [Content](content.md#ui-strings) owns the
translations.

## Search engines and link previews

Search engines ignore the browser's language, so each language has its own Home at its own address,
wholly in its language, with English at the root. Home never redirects to match the visitor's
language. Every other route is `noindex, follow`: they are working screens for games on one device.
That is an indexing rule, not access control.

A visitor with no saved game gets a prompt that opens a short About card. The card is a native
dialog, so its text stays in the exported page: text nobody could open would count as hidden. It
never opens by itself, since a dialog covering the page on load counts against it on phones.

Each Home names the square `search.jpg` as its primary image. Without it, search picked a blank token
disc. Only crawlers need it, so the offline download leaves it out. Link previews and the About card
share the wide `share.jpg`, which goes in the cache since the card must open offline.
[Assets](../assets/README.md#cover-and-board-previews) describes how to refresh both captures.

Search shows one site name for every Home, the English one, so a language that names the app its own
way gives that name as an alternate.

## Attribution

The app is unofficial and non-commercial. The official Community Created Content badge ends Home
where it fits and always shows in About, in Settings. About states that the project is independent
of The Pandemonium Institute, and its Credits name Steven Medway and The Pandemonium Institute as the
owners of the game, its characters, art and ability text, and say that the MIT license covers the
app's code and excludes official game content.

The search text calls the app an unofficial grimoire for games at a table, never a free app, so it
never reads as an alternative to the official one, and nothing mentions a price. About invites
players to buy a physical Grimoire from the official shop. A smaller link beside it lets players buy
the developer a coffee on Ko-fi. The coffee link appears only here and never during a game. The
contact address belongs to Feedback, apart from the notice that names The Pandemonium Institute, so
nobody takes it for theirs.

## Feedback

Most Storytellers have no GitHub account, so feedback goes by email first, and the bug form is there
for those who have one. A device with no mail app can copy the address. Both carry the app version,
language, browser and system by name, window size, and whether it is the installed app. The app sends
nothing itself and has no server for it: the person sees every word before it leaves, and nothing
about a game goes with it.
