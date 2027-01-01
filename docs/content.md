# Content: bundled reference material

Character data, scripts, translations and art. All of it ships with the app, so a game never needs
the network. [App](app.md#character-support) explains why content is plain data.

## Sources and records

The sync tool mirrors game data from The Pandemonium Institute's repositories into `assets/data/raw`
at pinned commits; nobody edits it by hand. [Assets](../assets/README.md) says where each file comes
from, the [README](../README.md#licensing) who owns it.

The night order is a reference and never decides who wakes in a game, and nothing enforces a jinx.
Content holds no per-character rules: [App](app.md#character-support) sets that boundary, and
the [setup shuffle](app.md#setup) works from ids, never ability text.

## Script data

A custom script follows the official schema, kept in `assets/schema` as the reference the import
follows. [Store](store.md) owns saving it. The app departs from the schema in two places, so a tool
that checks files against it may refuse an export:

- A script can be saved with just its name and no characters, where the schema asks for at least
  five items including `_meta`.
- An embedded logo is a `data:` URL, so no screen fetches it, far longer than the 250 characters the
  schema allows `logo`.

An id the bundled data doesn't know is kept, since it's usually a newer character. The fields of
`_meta` that are for other apps, such as the almanac link, are kept so a file round-trips and never
shown. Any other field, the night order arrays included, is dropped.

A composed script lists each team's official characters in the official order, then that team's
homebrew by name, and an id the app doesn't know after every team. An imported script keeps its own
order. A custom script's Fabled and Loric belong to it: they print after the Travellers, never count
toward a team target, and start in play outside the ring. A script with homebrew characters or rules
lists the Bootlegger, as the official tool insists. Teensyville (six Townsfolk, two Outsiders, two
Minions, one Demon) is recognised by size, since the schema has no flag for it.

## Homebrew characters

A homebrew character is a script item in the schema's object form, so the file stays readable by
other tools. Import drops a wrongly typed optional field rather than refusing the file. `special`
features are kept for other apps, never run. The one the app reads is a `signal` named `card`, the
official app's custom Storyteller card: its text and the character's token are offered as a ready
note to show, since showing words runs nothing.

A homebrew character shows wherever a bundled one does, and a bundled id always wins. The open
game's own copy comes before the script being read, and that before what the device holds, so a game
shows the copy it was made with. Its text is in one language, its author's.

Night positions are ordinals on the bundled sheets, and zero or none means it doesn't wake. A file
counts one higher, as the official Script Tool does. A sync that adds a character shifts every later
ordinal, so a waking record also names the sheet step it wakes just after, and that step wins while
the sheet has it. The fraction of its number decides its place in that gap, since a sync leaves it
alone. The step never goes into a file, since the schema rejects fields it does not know.

Waking just after another homebrew character takes the place halfway between it and whatever wakes
next, rather than naming it. Moving or deleting that character never moves this one, there is no
chain or loop to resolve, and a file's numbers carry the order to other tools.

The moments the editor offers to place a wake at follow one rule: whatever makes a player drunk or
poisoned wakes before the characters it can disable, and information wakes after all of it but before
the Chambermaid and Mathematician, who count the night. Characters given the same moment wake in the
order they were given it, never sorted by team or ability.

A jinx is offered with the script's own characters, since it shows only when both are on it, and an
official jinx for the same pair is shown instead.

Only an embedded `data:image/` icon is drawn. A web address is kept but never fetched, since a game
must not need the network or tell another server who is playing.

A character can carry a second image for the side opposite its team, since the tint of the art is the
only mark of alignment on the board. Without one, its icon serves every side, with one exception: a
good character with no evil icon is drawn evil from a copy of its good one. The copy turns only the
blue pixels red, through a colour table learned from the official good and evil pairs, so gold, green
or skin stay as drawn. It is made when first needed and never saved, so the script keeps the icons
its author gave it.

## UI strings

The app's own text lives in `src/content/locales/<tag>/<area>.json`, one folder per BCP 47 tag.
English is the reference key set. A count shown in a string is a plural, with the forms its
language's rule picks plus `other` as the fallback. A key missing in a language falls back to
English. A test checks key parity; plural forms and punctuation are checked by reading.

To add a language: add its folder, add its tag to `locales` in `assets/upstream.json` with `_` for
`-`, run the sync and `npm run content`, and add its Home page to `public/sitemap.xml`. A tag like
`es-419` also needs an entry in `searchLanguages` in `src/features/shell/homePages.ts`; a script tag
like `zh-Hans` does not. The sync takes the latest upstream commits, so review its whole diff
([CI](ci.md)). Upstream's `app/` folder holds the official app's own text in each language: our
strings are not its strings, but it gives the terms a new language should use.

Character names, abilities, reminders and jinx reasons come from upstream's translations. The one
piece of game text a locale writes itself is the Minion and Demon info instruction in `night.json`:
upstream's sentence without the player count lead-in, which the night reference checks itself. The
app never parses ability text or notes for rules.

## What's new

Home's What's new is written for players and Storytellers, not developers, and holds only the changes
worth telling them. It carries no unread mark: the page is there for whoever wants it.
[Contributing](../CONTRIBUTING.md#whats-new) has the rules for writing a line.

The page is `news.json` in each locale folder. Each line is one change, keyed `YYYY-MM-DD.kind.name`,
where the date is the day it went live and the kind is `new`, `better` or `fix`. The English file
sets the order; key parity makes every language carry every line. Keep the newest day first and an
English line under 160 characters.

## Character art

Character and team icons keep upstream's names. The sync crops their fully transparent edges without
resizing and re-encodes a cropped icon as WebP, lossy in colour and exact in alpha; an icon with
nothing to crop keeps upstream's bytes. Other art keeps its whole canvas, since a rim overlay's
transparent area places its marks. Start an encoding change from upstream's originals, so the lossy
step happens once.

After a sync brings new art, run `tools/fit-evil-tint.mjs` so the homebrew evil tint is learned again
from the pairs. [Tools](../tools/README.md) lists the scripts, and `npm run content` writes
`src/content/generated/`.
