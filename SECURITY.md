# Security

BotC Grimoire runs in the browser, with no account, no third-party script and no cookie. Games,
scripts, homebrew characters and settings stay in the browser's storage on the device.
botcgrimoire.com serves static files, and runs server code for three things only. The Storyteller
starts the first two:

- Sharing the town sends the board as the table may see it through a relay to the screens that
  follow it. The relay forgets a town nobody pushes to for 12 hours.
- Opening Share on a custom script stores that script file, with its images, on the site, and
  gives its link. Anyone who has the link can read it. The device that made it can delete it,
  and it is forgotten 90 days after it was last opened.
- The app sends anonymous usage counts on its own, at most once an hour, unless Settings turns
  them off. They are counts and ranges from a fixed list, with error messages stripped of quoted
  text and addresses, and never a name, a note, anything typed or an identifier. The site keeps
  only the listed fields, for three months. [PRIVACY.md](PRIVACY.md) lists them.

The site has no page for the totals of those counts: the maintainer reads them in a private
dashboard, through their own Cloudflare account. A script's file, exported from the device, goes
through no server of ours.

## Reporting a vulnerability

Report it privately, not in a public issue: use
[Report a vulnerability](https://github.com/btroussel/botcgrimoire/security/advisories/new) on the
repository's Security tab, or write to `contact@botcgrimoire.com`. Say what an attacker could do
and how to reproduce it, for example with the script file, link or QR code that triggers it.

Only the current version is supported. Fixes ship to botcgrimoire.com from `main`, and an
installed app takes them at its next update check.
