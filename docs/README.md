# How the app is built

One file per area. Each one says what the code relies on and why, not every detail: the code is
the reference for those.

| File | What it covers | Read it when you change |
| --- | --- | --- |
| [App](app.md) | The big idea, a manual grimoire, and what character support may include. Then why each feature works as it does: setup, night, day, history, the spectator view, the shared town, scripts and their links, offline use, language, attribution | A feature, what the app represents, whether a character needs code, `worker/room.ts` or `worker/library.ts` |
| [Store](store.md) | The events a game is made of, how the board is rebuilt from them, saved games, migrations, undo and replay, scripts, settings and drafts, and the offline build's recovery | An edit, how the board is computed, saved data, undo or replay, or the service worker |
| [Content](content.md) | Character data, scripts, homebrew characters, translations, What's new, art and generated files | Bundled material or its format |
| [UI](ui.md) | The rules no test checks for the look, controls, motion and layout | How something looks or responds |
| [Admin](admin.md) | Usage counts from the device to the totals: what may be counted and why, the Worker's rows and queries, and the private stats page behind Access, with its setup | What the app counts, `src/store/usage*.ts`, `worker/usage.ts` or `worker/admin/` |
| [CI](ci.md) | The checks, what they miss, and the deploy | The checks, the workflow or the hosting |
| [Assets](../assets/README.md) | Sources, credits, icon builds and board captures | The artwork, README cover or site previews |

## Source folders

Six folders under `src/` import downward only: routes in `app/`, screens in `features/`, then shared
pieces in `ui/` and saved games in `store/`, which never import each other, then the board reducer in
`engine/`, and static data in `content/`. `eslint.config.js` has the exact rules and checks them.

A feature never imports another feature. A saved operation two features share belongs in `store/`, a
shared visual interaction in `ui/`, and the game route hands the board the setup and day windows, the
day timer and the history window. Put a new capability in the smallest layer that explains it. No
feature rebuilds a character-rules interpreter above the reducer.

Outside `src/`, `worker/` is the Cloudflare Worker that serves the site's API: the shared town's
relay, short script links and usage counts, typechecked against its own runtime.
[tools/README.md](../tools/README.md) lists the scripts in `tools/`.

## What belongs in the docs

The docs hold the context the code cannot show. One file per subject, read before changing that
subject.

| Information | Where it goes |
| --- | --- |
| A decision or a rejected option, with its reason | `docs/` |
| An outside constraint: a law, a vendor, a competitor, a promise to players | `docs/` |
| Configuration done outside the repository | `docs/` |
| A reason that concerns one place in the code | A comment there |
| A rule for every task | `AGENTS.md` |
| What the code does: behavior, values, routes, screens | The code alone |
| The history of changes | Git |

A doc changes when a decision or a constraint changes. The new text replaces the old.

When the code and a doc disagree, the latest explicit decision wins: fix whichever is out of date.
