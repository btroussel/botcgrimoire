# Security

BotC Grimoire runs in the browser, with no account and no analytics script. Games, scripts,
homebrew characters and settings stay in the browser's storage on the device. botcgrimoire.com
serves static files, and runs server code for two things only, each started by the Storyteller:

- Sharing the town sends the board as the table may see it through a relay to the screens that
  follow it. The relay forgets a town nobody pushes to for 12 hours.
- Creating a script's link stores that script file, with its images, on the site. Anyone who has
  the link can read it. The device that made it can delete it, and it is forgotten 90 days after
  it was last opened.

Without a connection a script's link carries the script in the address fragment instead, which
the browser never sends to the host.

## Reporting a vulnerability

Report it privately, not in a public issue: use
[Report a vulnerability](https://github.com/btroussel/botcgrimoire/security/advisories/new) on the
repository's Security tab, or write to `contact@botcgrimoire.com`. Say what an attacker could do
and how to reproduce it, for example with the script file, link or QR code that triggers it.

Only the current version is supported. Fixes ship to botcgrimoire.com from `main`, and an
installed app takes them at its next update check.
