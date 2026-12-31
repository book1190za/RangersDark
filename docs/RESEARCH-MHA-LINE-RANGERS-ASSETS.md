# My Hero Academia × LINE Rangers — original asset research

Research date: 2026-12-31

## Source of truth

- Official LINE Rangers collaboration announcement: https://prtimes.com/main/html/rd/p/000000067.000179742.html
- Official collaboration landing page: https://rangers.game.line.me/ja/heroaca/
- LINE Rangers Handbook (states its data/resources come from official game sources and updates automatically): https://rangers.lerico.net/en/data-updates-book
- RangerBook unit database: https://rangerbook.warmycat.com/ranger/ranger/

The collaboration lineup is six playable Rangers: Izuku Midoriya, Katsuki Bakugo, Shoto Todoroki, Ochaco Uraraka, Tomura Shigaraki, and All Might. Tsuyu Asui is a tower skin, not one of these six Ranger units.

## Exact unit IDs and original resource archives

The Handbook's 2026-11-30 and 2026-12-17 resource update records list the following downloadable original resource archives. Archive URLs are listed exactly as published by the Handbook; the archive contents have not yet been imported into this repository.

| Character | Unit ID (base) | Element / class | Original archive |
|---|---|---|---|
| Izuku Midoriya | `u1649e-mi` | Wood / Agility | https://rangers.lerico.net/u1649e-mi/hd_u1649e-mi_20261124183617440.zip |
| Katsuki Bakugo | `u1653e-ba` | Fire / Intelligence | https://rangers.lerico.net/u1653e-ba/hd_u1653e-ba_20261127134303384.zip |
| Shoto Todoroki | `u1655e-to` | Water / Agility | https://rangers.lerico.net/u1655e-to/hd_u1655e-to_20261124183626509.zip |
| Ochaco Uraraka | `u1658e-ur` | Wood / Intelligence | https://rangers.lerico.net/u1658e-ur/hd_u1658e-ur_20261217102320334.zip |
| Tomura Shigaraki | `u1657e-sh` | Water / Intelligence | https://rangers.lerico.net/u1657e-sh/hd_u1657e-sh_20261124183633071.zip |
| All Might | `u1651e-al` | Fire / Strength | https://rangers.lerico.net/u1651e-al/hd_u1651e-al_20261126180311054.zip |

## Evolution / alternate forms also listed by the Handbook

- Midoriya: `u1649h-mi`, `u1649u-mi`, `u1650e-mi`
- Bakugo: `u1653h-ba`, `u1653u-ba`, `u1654e-ba`
- Todoroki: `u1655h-to`, `u1655u-to`, `u1656e-to`
- Ochaco: `u1658h-ur`, `u1658u-ur`, `u1659e-ur`
- Shigaraki: `u1657h-sh`, `u1657u-sh`
- All Might: `u1651h-al`, `u1651u-al`, `u1652e-al`

Corresponding ZIP archives are listed in the Handbook's 2026-11-30 update for Midoriya, Bakugo, Todoroki, Shigaraki, and All Might, and its 2026-12-17 update for Ochaco. The resource folders for the base units Midoriya, Bakugo, Todoroki, Shigaraki, and All Might expose the expected `body.png`, `body.plist`, and `body.sam` files; some also expose projectile atlases. The Handbook update log explicitly lists Ochaco's ZIP even though its public directory listing did not render in the browser check.

## Integration notes

- This game's current renderer uses the SAM animation format (`SamPlayer`, `renderSAMFrame`, `loadRangerAssets`); these resources are structurally compatible in principle, but each archive still needs extraction and a local parser/render test.
- Keep the six collaboration characters isolated from the normal roster and normal summon pool until the user requests the collaboration banner.
- Do not mark assets imported or playable until ZIP extraction, file integrity, clip discovery, and in-game rendering checks pass.
- All six unit records, elements, grades, and skill descriptions are available in RangerBook's `res/Rangers_data.json` and `res/Ranger_index.json`.
