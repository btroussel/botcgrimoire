# UI: presentation and interaction

The rules a change to a screen must not break, and why. How a screen looks today lives in the code
and in the before and after images a UI pull request carries. Keep that look unless the task is to
change it. [App](app.md) owns what each action does.

Nothing tests the screens, so a rule here is often the only guard. Most reasons that concern one
piece are in the comment above it: read that comment before changing its layout or its gestures.

## The look

The board follows the physical grimoire: round parchment tokens carry the official art, reminders
sit against their seats and the dead fade. The art is what a Storyteller recognises first, and the
name is printed wherever players need it to tell characters apart. Keep warm highlights for seats,
votes and other marks that must stand out on every background.

One theme sets the scenery, cloth, paper and ink of the whole app, and text keeps its contrast on
both paper and felt. Never tint character art, whose blue and red tell the two sides apart. Each
device keeps its own theme, including when it follows a shared town.

The village, trees, sky and grain are original drawings, one set per theme, and stay behind the
words and the character art. The logo is for the favicon and the installed icon, never on app
screens. [Assets](../assets/README.md#original-art) lists the files.

The team colours come from the official Script Tool's stylesheet and are fixed, because players know
them from the official material. The felt, the parchment and the accent are the design's to choose.

## Type

Two faces, both bundled, since the app runs offline. Grenze for display: a serif with blackletter
bones that reads as the game's world. Atkinson Hyperlegible for everything you read: it was drawn
for low vision, and a Storyteller reading ability text in a dim room is that case.

Both faces cover Latin script only. Cyrillic, Chinese, Japanese, Korean and Thai text falls back to
the device's own fonts, which every phone and computer reading those languages has: bundling faces
for them would add megabytes to the offline download.

## Controls

- Touch targets are at least 44 points. A mis-tap on a phone records an edit.
- A press never moves the control, and labels may wrap.
- Keyboard focus always shows, on felt and on paper.
- Escape closes only the topmost layer, and a phone's Back does the same before it leaves the page.
  A screen drawn inside its route with its own back arrow takes Back to where that arrow goes, with
  `useBackStep`. Where a player may still hold the phone, Back does nothing, so it never opens the
  grimoire.
- Icon buttons carry a translated name, for hover and for screen readers. A phone has no hover to
  name a glyph, so a rare action there goes in a More menu that writes it out.
- Nothing is told by colour alone: a selected token gets a check as well as an outline, and the
  nominator's and the nominee's marks have different shapes.
- A choice among a few options is a set of native radios under a group label, one tab stop.
- A field keeps a visible label, which the heading right above it can be. The one exception is a
  card's words: the card is the player's preview, so its field carries only a placeholder on screen
  and a name for screen readers.
- Delete sits apart from the actions you use often.

Editing windows float in the centre with a margin on every side, phones included, and never stick to
an edge. There are two exceptions, both where what is being filled must stay in view:

- A card is typed from token keys docked where a device's keyboard lives, so the card above is its
  own preview and the Storyteller sees exactly what the player will.
- The sheets that choose tokens for the board or the bag are a drawer from the foot, since a centred
  window would cover the seats they change. Keys that came down from the top edge read as a keyboard
  upside down, out of the thumb's reach. Whatever is read rather than scanned keeps the centred
  window: notes, language and history.

A drawer that picks one key closes on it. One that picks a set records nothing until Save at its
foot, and a tap outside discards. The top row never holds an action that records on one tap, such as
clearing a seat's character: beside the cross, a tap meant to close the drawer would hit it.

Token keys are laid out for reading wherever they appear: as many across as keep each key large
enough for the name on its arc, four or five on a phone and seven on a tablet. Seven small keys
across showed a whole script at once but no name could be read, and a Storyteller who does not know
the art by heart needs the name. The keys scroll instead.

## Motion

Changes of state animate instead of snapping. Animation never delays an accepted action or hides the
current state, and a closing window takes no taps. Three moments get a real show: revealing a token
to a player, dealing the tokens and the win.

Reduced motion removes all movement and keeps only short fades. It takes priority over the
background motion switch without changing the saved preference. The board's scenery pauses during
votes and while seats are being arranged, so the only movement to follow is the count or the seat in
hand.

## The device

The floor is a phone in portrait, held in one hand by a Storyteller walking around a table in a dim
room. Pointer and keyboard are extra ways in: every action is still a tap. Layout follows the window
width, never the device name.

- Everything fits a 320-point-wide phone, with the longest translated labels.
- Text fields use at least 16 CSS pixels, or phones zoom in on focus.
- The on-screen keyboard resizes only the visible viewport, never the page, so layout choices such
  as orientation do not flip while you type. With it open, the focused field stays reachable and the
  actions stay above it.
- The paper and scenery reach the edges. Only text and controls need the safe area.
- An exported page paints before its script runs, and a tap before hydration is lost. Until then its
  controls look disabled and take no taps, while its text keeps its full strength for readers and
  search engines.

The app is meant to run installed or full screen, since the browser bars take space the board needs.

Draw a screen first at 390 by 664 points, the window most phones leave once the browser has taken
its bars. Most visits are on a phone, and large tables of eleven players or more are common.

## Tokens and art

Alignment is the tint of the art and nothing else: blue for good, red for evil, no extra ring or
badge. A dead token fades toward grey but keeps a trace of its tint.

Loading art never delays navigation or holds a screen until its images arrive.

## Shared pieces

Editions and custom scripts share one presentation. A shared piece gets its choices and callbacks
from the feature: it never checks impairment, previews a consequence or reads a character id for a
rule, as [App](app.md#the-storyteller-decides-the-app-records) explains. The script sheet names two ids, the Djinn and the Bootlegger,
only to put the jinxes and the homebrew rules under them.

Every other view of the town, the spectator window and a player's /town page, is the Storyteller's
board, not a look-alike. A player's page runs the same seat ring, seat menu, pickers and notes on a
private local grimoire, and hides what is the Storyteller's alone, such as deaths and removing a
seat. A view that needs something the board lacks adds it to the board's pieces, so a Storyteller
who knows the grimoire knows every screen, and a fix reaches all of them.

A script is listed the same way wherever it is listed, so the list to play from and the library read
as one list.

## Setup

The Setup window is numbered in the order most Storytellers go: deal, prepare the first night, start.
The number of a step only guides, so its buttons stay live whatever the others say
([App](app.md#setup)). The window hides the bag's tokens once players have begun to draw, since one
of them may be handing the device back. After the deal it steps aside while the tokens land, then
returns on the next step, unless the Storyteller has touched the board meanwhile.

The new game sheet is long, so the bag it fills is drawn as tokens: beside the sheet where the
window has room for both, else in a last look before the grimoire opens.

The Setup window changes a bag on that same sheet, so there is one way to pick characters for a bag.
Sharing the town stands above the first step, since players sit down before the deal, and has no
number, since most tables play without it.

The draw hands the phone from player to player, so it must never leak a role:

- The neutral back is the same for everyone, and nothing on the bag names a character or an
  alignment. A token's place in the bag says nothing, since the bag is shuffled when it is filled.
- Hiding removes the face at once, with no closing animation that could leave a role readable.
- The board is unmounted meanwhile, not just covered.
- A player may hold the device, so its screens have no close control, and the way back to the
  grimoire warns that it reveals everything.

## The board

- No disc or name overlaps another seat, and no token goes below the touch target. Only when the
  smallest tokens cannot fit does the seating area scroll, and the controls stay put.
- The floating controls keep their order in every phase and width, and their first tap always acts.
- Undo stands alone in a corner with no other control, because a stray one is costly
  ([App](app.md#undo-history-and-replay)).
- The arrangement's controls stand in the toolbar's corner, Done included. Between the turns in the
  ring's middle, Done read as one more tool, and it moved to the foot whenever a laid-out room had no
  clear middle.
- The ring never jumps while a reference drawer is dragged, and wider than a phone a fully open
  drawer leaves some board in reach.
- A tap meant to put a drawer's paper away must not change the game: over covered seats it closes the
  drawer and records nothing.
- On an upright phone the vote's keys and a finished game's actions always dock at the foot, so they
  are under the thumbs in the same place every game, whatever the table's size.
- Whatever is turned to the table, a card or the sharing window, fills the screen and hides the
  grimoire.

## The tour

Some of the board's controls have no visible sign: a long press on a token, a reminder that drags,
tabs that pull, the plaque that is also the phase control, the bluffs that a tap chooses and
a long press shows, the eye. A short tour points at them on a live board at a quiet moment, so it
never lands on a tap in progress or over the night's reading. A new hidden gesture needs a step.

Each step is shown once on a device, whichever screen came first, so a card has nothing to turn off
and nothing plays the tour again. A step added later is shown alone, with a New seal for someone
whose first game on the device is older than the gesture, so an update shows only what changed.

## History

The list is for finding a game and a game's page for reading one, so a row never unfolds: a list
that grows a page inside it loses its place, and the game its name. The page reads in one scroll and
hides nothing behind a tab. Nothing on it is set under 14 pixels: it is the screen turned round to
the table after a game.

## The script sheet

The official player sheet is the model, kept where it works and adapted where paper and phone
differ. It is the players' sheet, so the Storyteller's night instructions stay off it. The preview
scales the very pages the browser prints, and the browser's own print shortcut on the reader prints
the plain sheet from the same characters, night orders and counts.

Usual team counts are suggestions wherever they show: nothing waits on them, and a script saves with
no characters at all.

The share QR code stays black on white with the standard quiet zone in every theme so a camera can
read it.

## The theme

`theme.ts` holds the palette, type, spacing and touch sizes, and `themes.css` sets each theme's
colours on the document. Two colours are read before any theme is chosen and are written twice, so
change both copies together: `defaultFelt` in `theme.ts` repeats the first theme's `--felt`, and the
manifest's `theme_color` repeats `phoneBar` in `barColour.ts`. The print layout and the QR code stay
independent of the theme.

## Ideas already turned down

The developer has refused these. Do not propose them again without a new reason.

- **The board**: anything in its middle by day, a strip of the night order at the foot, role names
  under the players, a control for the size of the tokens, other buttons on the seat menu's ring, a
  character's card or wiki page inside the drawer.
- **Day and seats**: putting a player on the block from the seat menu, a popup or a dark veil for the
  block question, a swap of characters anywhere but in Arrange, a tap outside that ends Arrange.
- **Cards**: ready phrases that ask whether a player voted or nominated today, seat names as keys on
  the Minion and Demon cards, brighter or moving scenery behind a card, which makes a player wonder
  where to look.
- **Setup**: a step that passes the phone round so each player sees their character.
- **Home and the app**: painted or 3D animated scenes on Home, an Install button, an unread dot on
  What's new, a reload when a piece of the app fails to load during an update.
- **Settings**: text size, animation and left-handed options, a list of what the usage counts send.

What is asked for instead: few words and a clear order of importance, no small grey captions, a flow
that leads to its next step by itself, and a key that opens something on demand rather than one more
control always on screen.
