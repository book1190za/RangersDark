# Pre-launch readiness — RangersDark

**Status: NOT READY FOR PUBLIC LAUNCH.** This checklist records verified facts from the current release-readiness branch. Do not merge/deploy solely because CI is green.

## Character skills and roster

- Source catalog audit covers the player roster, not every archived unit.
- 37 player-roster classes have matching original LINE Rangers skill codes.
- 19 classes have source-mapped effects enabled.
- 18 classes retain their original source skill metadata but stay disabled until every effect is supported by the battle engine. No substitute skill, passive, support action, or Ultimate is invented.
- Seven source-unverified monster/mascot classes are excluded from both the player roster and normal gacha.
- A separate Ultimate is only permitted when the original source record provides one; current source records are treated as the character's actual skill for that form.

## Automated checks

- Source skill audit runs in PR and Pages workflows.
- Signup confirmation and password-reset redirects are checked against `https://rangersdark.pages.dev/`.
- Production npm dependencies are audited; the PR workflow applies available non-breaking npm fixes and persists the lockfile.
- Gameplay, roster/save migration, stage/drop/economy, admin, and PWA regression suites run before build.

## Launch blockers

0. Eighteen source-backed player classes still have original effects that the current battle engine cannot reproduce exactly. Keep them disabled until each full effect is implemented and tested, or remove those classes from the playable roster before public launch.
1. Guild Raid currently accepts client-reported damage in `guild_raid_attack(p_damage)`. A modified client can forge a result. Replace this with server-authoritative battle result validation before enabling public score/reward competition.
2. `player_saves` lets an authenticated user update their own JSON save. Progression, collection, and economy are therefore not server-authoritative. Move valuable state changes behind validated server-side actions before monetized/public launch.
3. Auth redirect configuration is statically tested, but a real inbox → email confirmation → canonical site → login → cloud-save end-to-end test remains outstanding.

## Release policy

Keep the release PR as draft and do not deploy to the canonical site until all launch blockers are resolved and the final production deployment plus runtime smoke test succeeds.
