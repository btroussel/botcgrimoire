# Content: bundled reference material

Character data, scripts, translations and art. All of it ships with the app, so a game never needs
the network. [Model](model.md) explains why content is plain data, [App](app.md) how it's used.

## Sources and records

The sync tool mirrors game data from The Pandemonium Institute's repositories into `assets/data/raw`
at pinned commits; nobody edits it by hand. [Assets](../assets/README.md) says where each file comes
from, the [README](../README.md#licensing) who owns it.

- `roles.json`: ids, teams, editions, names, abilities, reminders and setup flags.
- `nightsheet.json`: the two night orders. A character's index is its reference ordinal, or it has
  no entry on that sheet. The order is a reference: it never decides who wakes in a game.
- `jinxes.json`: each pair and its reason, shown when both are on the script. Nothing enforces it.

`src/content/upstream.ts` reads the raw files, and the app gets joined, readonly records from
`src/content/index.ts`. A reminder is a name, a count and a global flag, with no effect or expiry.
Content holds no per-character rules: [Model](model.md#character-support) sets that boundary, and
the [setup shuffle](app.md#setup) works from ids, never ability text.

## Script data

A script is a bundled edition id or an embedded custom script in the official schema, kept in
`assets/schema` as the reference the import follows. [Store](store.md) owns saving it.

- A script can be saved with just its name and no characters. The official schema asks for at
  least five items including `_meta`, so a tool that checks the schema may refuse a short export.
- Official characters reduce to their ids. Other character objects are
  [homebrew characters](#homebrew-characters).
- An id the bundled data doesn't know is kept, since it's usually a newer character. The sheet names
  it on a line of its own until an update bundles it.
- `_meta` keeps the name, author, logo and the Bootlegger's rules, printed under the Bootlegger.
  The almanac link, background link and `hideTitle` are for other apps, kept so a file round-trips
  and never shown. Any other field, the night order arrays included, is dropped.
- The logo is an image the Storyteller picked, embedded as a `data:` URL so no screen fetches it,
  or the web address another tool wrote. An embedded one is far longer than the 250 characters the
  schema allows `logo`, so a tool that checks files against the schema may refuse the export.

A composed script lists each team's official characters in the official order, then that team's
homebrew by name, and an id the app doesn't know after every team. An imported script keeps its own
order. A custom script's Fabled and Loric belong to it: they print after the Travellers, never count
toward a team target, and start in play outside the ring. A script with homebrew characters or rules
lists the Bootlegger. Teensyville (six Townsfolk, two Outsiders, two Minions, one Demon) is
recognised by size, since the schema has no flag for it.

## Homebrew characters

A homebrew character is a script item in the schema's object form, so the file stays readable by
other tools. Import needs an id, name, team and ability, and drops a wrongly typed optional field
rather than refusing the file. `special` features are kept for other apps, never run. The one the
app reads is a `signal` named `card`, the official app's custom Storyteller card: its text and
the character's token are offered as a ready note to show, since showing words runs nothing.

Lookups fall back to a registry of homebrew records, so a homebrew character shows wherever a
bundled one does. A bundled id always wins. The script being read fills the registry after what the
device holds, so a sheet shows the copy it carries, an imported file's art before it is saved
included. The open game's script fills it last, so a game shows the copy it was made with. Its text
is in one language.

Night positions are ordinals on the bundled sheets, and zero or none means it doesn't wake. A file
counts one higher, as the official Script Tool does, so reading takes one off and writing adds it.
A sync that adds a character shifts every later ordinal, so a waking record also names the sheet
step it wakes just after, and that step decides its gap while the sheet has it. The fraction of
its number decides its place in the gap, among the homebrew characters after the same step, since
a sync leaves it alone. A whole number from another tool sits mid-gap. Two records at one place
wake in the script's order. Reading a file pins each wake to the step its number lands after;
writing one turns the step back into a number with the same fraction and leaves the step out,
since the schema rejects fields it does not know.

Waking just after another homebrew character takes the place halfway between it and whatever wakes
next, rather than naming it. Moving or deleting that character never moves this one, there is no
chain or loop to resolve, and a file's numbers carry the order to other tools.

Only an embedded `data:image/` icon is drawn. A web address is kept but never fetched, since a game
must not need the network or tell another server who is playing. An icon made in the app is cropped
to its visible pixels, or a photo to a centred disc, then sized like the bundled icons.

The schema lists a character's icons as its usual side then its flipped one, or for a Traveller
unaligned, good and evil, and one icon serves every side, with one exception: a good character with
no evil icon is drawn evil from a copy of its good one. The copy turns only the blue pixels red,
through a colour table `tools/fit-evil-tint.mjs` learns from the official good and evil pairs, so
gold, green or skin stay as drawn. It is made on a canvas when first needed and never saved, so the
script keeps the icons its author gave it. The editor writes a main icon and an
optional flipped one in that order. The board draws every Traveller good or evil, so a Traveller's
main icon fills its first two places.

## UI strings

The app's own text lives in `src/content/locales/<tag>/<area>.json`, one folder per BCP 47 tag.
English is the reference key set. A value is a string with named placeholders like `{n}`, or a
plural: the forms its language's rule picks, plus `other` as the fallback. English takes `one` for
1, French for 0 and 1, and Polish adds `few` and `many`. A count shown in a string is a plural. The
`t` helper in `src/content/i18n.ts` falls back to English, and shows a key English lacks as the key
itself, so a gap stays visible. TypeScript checks the keys passed to the translator against the
English JSON files, including keys built from a finite set of choices. Tests check key parity,
plural forms and punctuation.

To add a language: add its folder, add its tag to `locales` in `assets/upstream.json` with `_` for
`-`, run the sync and `npm run content`, and add its Home page to `public/sitemap.xml`. A tag like
`es-419` also needs an entry in `searchLanguages` in `src/features/shell/homePages.ts`; a script tag
like `zh-Hans` does not. The sync takes the latest upstream commits, so review its whole diff
([CI](ci.md)). Upstream's `app/` folder holds the official app's own text in each language: our
strings are not its strings, but it gives the terms a new language should use.

Character names, abilities, reminders and jinx reasons come from upstream's translations. The one
piece of game text a locale writes itself is the Minion and Demon info instruction in `night.json`:
upstream's sentence without the player count lead-in, which the night reference checks itself
([App](app.md#night)). The app never parses ability text or notes for rules.

## What's new

`news.json` in each locale folder is the What's new page ([App](app.md#whats-new)). Each line is one
change, keyed `YYYY-MM-DD.kind.name`, where the date is the day it went live and the kind is `new`,
`better` or `fix`. Lines are newest date first, and the English file sets the order; key parity makes
every language carry every line. `src/content/news.ts` groups them by day and tests check the keys,
the order and that an English line stays under 160 characters.

## Character art

Character and team icons keep upstream's names. The sync crops their fully transparent edges without
resizing and re-encodes a cropped icon as WebP, lossy in colour and exact in alpha; an icon with
nothing to crop keeps upstream's bytes. Other art keeps its whole canvas, since a rim overlay's
transparent area places its marks. `tools/normalize-character-art.mjs` runs the same filter on the
icons in the tree, and running it twice changes nothing. Start an encoding change from upstream's
originals, so the lossy step happens once. [UI](ui.md) owns how the art sits on a token.
`tools/fit-evil-tint.mjs` relearns the homebrew evil tint from the pairs and writes
`src/ui/evilTintTable.ts`; run it after a sync brings new art.

## Generated files

`npm run content` writes `src/content/generated/`, and `--check` compares without writing.
[Tools](../tools/README.md) lists the other scripts.

- `art.ts` gives Metro a static `require` for each character, edition, token, community badge and
  night marker. The UI imports the village, paper, bag and velvet where it draws them.
  [Assets](../assets/README.md#original-art) explains why the board scenes live in `public/`.
- `locales.ts`, `locales-initial*.ts`, `locale-<tag>.ts`: the locale registry, tiny cross-locale
  metadata, and one chunk per non-English language so the browser loads only the active locale.
- `nightText.ts`: the English text of the non-character night steps, so the English translation
  file isn't bundled.
