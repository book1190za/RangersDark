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
- Full PR CI passed on head `bd48ab67` (run `53018569955`), including the 80-enemy import with unique thumbnails, 100-stage validation, and deploy-output checks that require all 80 sprite/animation sets in the built site. The pinned-manifest revision is undergoing a fresh CI run.
- Signup confirmation and password-reset redirects are checked against `https://rangersdark.pages.dev/`.
- Production npm dependencies are audited; the PR workflow applies available non-breaking npm fixes and persists the lockfile.
- Gameplay, roster/save migration, stage/drop/economy, admin, PWA, and pre-launch security regression suites run before build.
- Campaign stages use a pinned manifest of 80 unique original Hard/Extreme enemy sprite sets from the 181-record LINE Rangers enemy reference dataset; the importer verifies unique thumbnail hashes and each chapter gets eight distinct models. These assets are marked `enemyOnly=true` and `approved=false`; the pinned manifest is stable across builds, and the generated schema/loader/tests reject overlap with playable Ranger assets. All 10 Guild Raid bosses use the dedicated monster-only subset.
- Supabase migrations `prelaunch_security_hardening` and `guild_tables_read_only` are applied and verified: anonymous access to player saves/guild tables is revoked; authenticated clients have read-only guild table access; save deletion and client-callable guild raid damage RPC are revoked.
- Supabase migration `index_guild_foreign_keys` is applied; all six foreign-key indexes flagged by the database advisor now exist. Low-volume unused-index notices are expected until data grows.
- Supabase migration `player_save_payload_limits` is applied: cloud saves must be JSON objects under 1 MiB and `updated_at` is now assigned by a database trigger.
- Guild boss records that previously used Moon, Cony, and James art are corrected. All ten live boss rows now reference dedicated monster assets; a database CHECK constraint prevents reintroducing playable Ranger assets.

## Launch blockers

1. Eighteen source-backed player classes still have original effects that the current battle engine cannot reproduce exactly. Keep them disabled until each full effect is implemented and tested, or remove those classes from the playable roster before public launch.
1. Guild Raid's client-damage RPC is now revoked and the UI is locked. The battle still runs in the browser; implement server-side deterministic battle replay using server-validated lineup/state before re-enabling score/reward competition.
2. Anonymous save access and authenticated save deletion are revoked; payload size/shape is constrained and timestamps are server-owned. However, authenticated users can still edit their own `player_saves.save_data` JSON, so progression, collection, and economy remain client-authoritative. Migrate valuable state to server-owned tables/actions and stop trusting the legacy save blob before monetized/public launch.
3. Supabase Auth leaked-password protection is disabled (Supabase security advisor warning). Enable it in Authentication → Settings / Password Security; this setting is not exposed through the connected Supabase database tools.
4. Auth redirect configuration is statically tested, but a real inbox → email confirmation → canonical site → login → cloud-save end-to-end test remains outstanding.

## Release policy

Keep the release PR as draft and do not deploy to the canonical site until all launch blockers are resolved and the final production deployment plus runtime smoke test succeeds.
