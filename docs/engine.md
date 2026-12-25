# Engine: events and the board

The engine turns a game's event log into the board. It is pure: no React, no storage, no clock.
[Store](store.md) saves the log, stamps its times and runs undo and replay, and [Model](model.md)
explains why the Storyteller, not the app, resolves every ability.

## Events

The event set is closed: one union in `events.ts`, and the reducer ends with an exhaustiveness
check, so a new kind does not compile until it is handled. The audience an event carries controls
nothing ([Model](model.md#one-offline-device) says why).

Each event does one thing. Changing a character keeps the seat's reminders, a death leaves ghost
votes alone, a vote does not spend a ghost vote, and marking an execution kills nobody: each of
those is its own edit. A vote total is a recorded number, never recounted from the hands, and
`endGame` records the winner the Storyteller names.

An `unvote` for a seat with no hand up changes no board field and still has to stay in the log: the
count records a hand kept down that way, and reads its own place back from the seats a vote's edits
name.

Some kinds have no control today, such as `nightChecklist`, `wake` and `override`. They stay valid so
saved games replay and a control can return without a format change.

## The board is rebuilt from the log

The log is the saved state, and a prefix of it gives the board at that point, which is all replay
needs. Undo and redo only change the log, so the reducer never knows about them. A seat keeps its id
when it moves, is renamed or changes character, and a reminder or ability annotation remembers the
event that placed it, so a removal names exactly one.

## No character automation

The manual reducer never branches on a character and checks no rule, so none of the automation
[Model](model.md#the-storyteller-owns-the-game) rules out can live in it. Whether a player may
nominate, vote, die or survive is the Storyteller's call. The helpers beside it, such as the night
order or the nomination threshold, read the board and never append.

## Older games

The union still holds the older `choice`, `prepareInfo`, `dayAction` and `resolveDecision`
payloads, so old logs load and display. They change nothing on the board and cannot be appended.

Every new event carries `manual: true`. An event without it goes first to `engine/legacy.ts`,
which holds every old reduction that differs, such as the cleanup an old character change did. If
it has no case, the manual reduction runs. That file is the only engine code that names a
character, and it only ever replays history already recorded: no new edit reaches it, so old
games read as they did and no automatic workflow comes back.
