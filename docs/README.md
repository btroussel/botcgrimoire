# How the app is built

One file per area. Each one says what the code relies on and why, not every detail: the code is
the reference for those.

| File | What it covers | Read it when you change |
| --- | --- | --- |
| [Model](model.md) | The big idea: a manual grimoire, what character support may include, the main boundaries | What the app represents, or whether a character needs code |
| [Content](content.md) | Character data, scripts, translations, art and generated files | Bundled material or its format |
| [Engine](engine.md) | The events a game is made of and how the board is rebuilt from them | An edit or how the board is computed |
| [Store](store.md) | Saving games, scripts and drafts, migrations, recovery, undo and replay | Saved data, undo or replay |
| [App](app.md) | What the app leaves to the Storyteller and why each feature works as it does, sharing, offline use, language | A feature |
| [UI](ui.md) | The rules no test checks for the look, controls, motion and layout | How something looks or responds |
| [Assets](../assets/README.md) | Sources, credits, icon builds and board captures | The artwork, README cover or site previews |
| [CI](ci.md) | The checks, what they miss, and the deploy | The checks or the workflow |
| [Admin](admin.md) | Usage counts in the Worker, what their rows and queries rest on, and the private stats page behind Access, with its setup | `worker/usage.ts`, `worker/admin/`, or what the app counts |
| [Model](model.md#the-shared-town) | The Worker's other jobs: the shared town's relay and short script links | `worker/room.ts`, `worker/library.ts`, `worker/index.ts` |

## Source folders

Imports flow downward: routes in `app/`, screens in `features/`, shared pieces in `ui/`, saved
games in `store/`, the board reducer in `engine/`, and static data in `content/`. Not every
downward import is allowed: [App](app.md#layers) says what goes where, and `eslint.config.js`
has the exact rules. Outside `src/`, `worker/` is the Cloudflare Worker that serves the site's API:
the shared town's relay, short script links and usage counts, typechecked against its own runtime.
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
