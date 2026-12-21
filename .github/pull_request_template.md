## Problem

<!-- What's wrong or missing, and when it shows. Link the issue it closes, like "Closes #12". -->

## Fix

<!-- What you changed, and why this way. For a UI change, attach before and after screenshots
here rather than committing them. -->

## What's new

<!-- The line this adds to src/content/locales/*/news.json, in English, as a player would read it:
"On a phone or tablet, a long press on a character's token opens its reminders." Write "None"
unless the change is worth telling players about. CONTRIBUTING.md has the rules. -->

## Checks

- [ ] `npm run check` passes, or `node tools/check-links.mjs` for a docs-only change, and CI
  (`npm run verify`) is green
- [ ] I read the whole diff and tried the change in the app
- [ ] A change worth telling players about adds its What's new line in every language
- [ ] No character automation, and game content only changes through
  `node tools/sync-upstream.mjs`
