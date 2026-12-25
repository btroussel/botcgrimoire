# App: the manual Storyteller grimoire

What the Storyteller can do, what the app leaves to them, how features fit together, offline use and
language. [UI](ui.md) owns how it looks, [Engine](engine.md) what a recorded edit means and
[Store](store.md) how games are saved and replayed.

The app records, the Storyteller rules. During play nothing reads a character's ability: no
target is legal or illegal, no information is calculated, no death, win or other consequence is
inferred ([Model](model.md) says why). The optional setup shuffle is the one place that knows what
characters do, and only to pick a bag. Editions and custom scripts get the same manual board.

## Layers

Six folders under `src/` import downward only: `app`, `features`, then `ui` and `store`, which never
import each other, then `engine`, then `content`. `eslint.config.js` has the exact rules and checks
them.

A feature never imports another feature. A saved operation two features share belongs in Store, a
shared visual interaction in UI, and the game route hands the board the setup and day windows, the
day timer and the history window. No feature rebuilds a character-rules interpreter above the
reducer.

## The Storyteller's path

### Setup

Nothing blocks a manual setup: no distribution, adjacency or disguise rule. Any character can repeat,
the bag can hold fewer tokens than seats, or none, and the first night can start whatever the bag,
deal, bluffs or reminders.

New game stays its own page, beside the script library, because it is walked at the table: two taps
from Home to the bag, with nothing on it to compose or delete.

Shuffle is optional. It starts from the standard team counts and applies the setup changes of the
characters it picks, in `randomBag.ts`. It never picks Fabled or Loric and keeps the old selection
when no bag fits. Other jinxes, alignments, seating and granted abilities stay with the Storyteller.

The Drunk and Lunatic never see their own token: the bag gives them another character to show, and
the deal records the disguise as a paper grimoire would
([Model](model.md#identity-survives-changes-to-the-ring)).

The Marionette must neighbor the Demon, and no draw can promise that. As in the paper rules, its
token stays out of the bag: selecting it adds a Townsfolk to the target, and the Marionette starts
off the ring like Lil' Monsta. After the deal the Storyteller puts Is The Marionette on a good
neighbor of the Demon and makes them evil, two ordinary board edits.

Refilling the bag during a draw replaces only the face-down tokens, since a player who drew has seen
theirs.

Discovery is for boards set by hand: each player in turn sees their token and the side they believe
they are on.

The Setup window lists what the first night wants out before anyone wakes, read from the upstream
night sheet and never written per character. Nothing is chosen for the Storyteller.

### Board edits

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

### Night

The night references follow the bundled order and record nothing: there is no checklist, and the row
being read is a display choice, like whether a sheet is open.

Start the day takes a second tap, under the night's deaths, so the Storyteller reads them out before
confirming and a stray tap never ends a night. The list reads recorded edits only.

### Day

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

### Ending

End game asks who won. The app never detects a win.

Play again is how a group plays its next game without typing its names again, and a shared town goes
on to it. Nothing carries over from a game the Storyteller did not ask to repeat: New game alone
still starts every seat at its number.

### The spectator view

The spectator view is the town as the table may see it, as [Model](model.md#the-spectator-view)
allows. Share the town puts it on other devices, or in a second window on this one, which needs no
network. That window is offered only on a device with a mouse or a trackpad: a touch screen alone
shows one page at a time, and mirroring it would put the grimoire on the table's screen.

The window records no play time and never writes, so it can never put an older copy of the game back.

The Storyteller's finished board offers the reveal only while someone is watching, and marks what is
still hidden without greying it: the grimoire reads the same whether or not anyone is.

### The shared town

[Model](model.md#the-shared-town) owns what other screens may receive and how a seat is held.

Asking for the sharing window is asking to share, so it opens on the town's code with no step before
it. The code is kept with the game, so a reload or the next evening shares under the same one and
the players' screens follow on. The town always shows the game as it stands, whatever the
Storyteller looks at, replay included.

Joining is a window over Home, not a page: one field alone on a page looked like no other screen of
the app. `/town` without a town's code leads there too.

A player who holds a seat keeps their own grimoire of the town, worked as the Storyteller works the
board. All of it stays on that device. Their reference has no In play filter, since nobody but the
Storyteller knows what is in play.

A player's screen has the blank card too, to turn to the Storyteller at night or to another player in
private. Any token can go on it, so it proves nothing about the player holding it, and what is shown
is never sent or kept.

## Saved games and replay

Every edit saves at once. Undo takes back the last action, whatever it was, and stops at the table
the game opened with. It is there for what no other edit reaches, a phase begun too early or the
wrong winner. There is no Redo: stepping back and forth through a game is an easy way to lose track
of it, so an undone action is made again by hand. That makes a stray Undo costly, which is why the
control stands apart from the others.

History tells only what the Storyteller recorded, and keeps their tally even if it differs from the
number of hands. Filtering never changes a tally or hides the other voters. During a game it opens in
a window over the board, so who voted yesterday is found without showing a past board to mistake for
the live one.

Playback of a replay starts only on request, and a replay never changes the saved log
([Store](store.md#the-cursor)).

## Scripts

Custom scripts live on the device ([Store](store.md#custom-scripts-and-settings)). An account may
come later; nothing may assume it.

Most custom scripts are variants of another, so an edition or a saved script opens as a copy to edit.
A copy of an edition starts with the custom logo, so a variant never passes for the official script.

A script file carries no id that other tools keep, so the name is what matches. A different script
under the name of a saved one is most often that script edited on another device, so importing it
offers Replace beside Keep both. Games played on the replaced script keep their own copy.

The paste field and the scanner exist because on an iPhone a tapped link opens in Safari, whose
storage is not the installed app's.

Opening Share is asking for the script's link ([Model](model.md#short-script-links)). The editor has
Share too, since a script still being written is handed between a phone and a tablet as often as a
finished one. The link needs a connection; the file is always offered and needs none. Editions have
no Share, since every device already has them.

### Homebrew characters

Saving a character updates the scripts that carry it, and games keep their own copy. A character can
carry a second image for the side opposite its team, since the tint of the art is the only mark of
alignment on the board. A jinx is offered with the script's own characters, since it shows only when
both are on it, and an official jinx for the same pair is shown instead.

The moments a wake can be placed at follow one rule: whatever makes a player drunk or poisoned wakes
before the characters it can disable, and information wakes after all of it but before the
Chambermaid and Mathematician, who count the night. Characters given the same moment wake in the
order they were given it, never sorted by team or ability.

## Search and sharing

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

## Usage counts

[Model](model.md#usage-counts) says what may be counted and why no banner asks first, and
[Store](store.md#usage-counts) how the device keeps and sends the counts.

The switch in Settings has one sentence under it, in the body ink since it is what the person is
agreeing to, and leaves the full list to `PRIVACY.md`. Counting changes nothing the Storyteller sees
or does: no control waits on it, no prompt asks for it, and a game plays the same with the switch
either way, offline included. A count names what was done, never what was typed or chosen: opening
the bluffs window counts, the bluffs do not.

## What's new

Home's What's new is written for players and Storytellers, not developers, and holds only the changes
worth telling them. It carries no unread mark: the page is there for whoever wants it.
[Contributing](../CONTRIBUTING.md#whats-new) has the rules and [Content](content.md#whats-new) the
format.

## Offline and installation

Everything a game needs is bundled, so after the first full download a game runs with no signal and
no account. Installing is left to the browser's own controls.

A new build waits, with no prompt, until a window of the app is hidden or not on a game or a shared
town, then refreshes every open window. Every edit is already saved, but a reload in the middle of a
game would close a card being shown to a player or an open sheet.
[Store](store.md#offline-build-recovery) owns caches and recovery.

## Language

The language chosen in Settings wins on every screen, whatever the URL. On first use a translated
Home sets it; anywhere else, the root included, the browser's language does, or else English. That
first choice is saved, and only Settings changes it. [Content](content.md#ui-strings) owns the
translations.
