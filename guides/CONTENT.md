# Building heroes, NPCs and levels

Use the Workshop (`docs/workshop/`, linked from the launcher). It saves on your device, and **Test play** drops you straight into the real game.

To ship something to everyone, press **Export** and merge the file into `docs/content/content.json`. Then run `node --test tests/*.mjs`, which plays every shipped item to the end with a bot. Exports contain everything in your Workshop, so remove what you don't want.

All values are clamped by `docs/remastered/js/content.js`. The limits below live there.

## Heroes

| Field | Range | The Bro |
| --- | --- | --- |
| `base` | bro, rex, shade, bun, dev | bro |
| `hp` | 50 to 200 | 100 |
| `speed` | 4 to 10 | 6.4 |
| `jump` / `jumps` | 15 to 22 / 1 to 3 | 18.5 / 2 |
| `melee` | 0.5 to 2 | 1 |
| `defense` (damage taken, lower is tougher) | 0.6 to 1.5 | 1 |
| `shot` | kind, dmg, speed, cd (steps between shots), blast, twin | marker |
| `song` | reaching, hall, toccata, cancan, turca, comeatme, swamp | reaching |
| `special` | supersize, flame, strike, storm, debug | supersize |

A good hero is great at one thing and poor at another. Keep the Workshop's balance score inside the built-in range.

## NPCs

`ai` sets behaviour, `look` sets the sprite.

| `ai` | Behaviour |
| --- | --- |
| `bee` | Circles, then dives |
| `stinger` | Hovers and shoots |
| `boom` | Flies in and explodes |
| `bro` | Runs up and punches |
| `gunner` | Keeps away and throws |
| `big` | Slams and charges |

- `speed` is a multiplier for flyers (0.4 to 2) and pixels per step for walkers.
- `power` scales damage and `pace` scales attack rate. Raise one, not both.
- A fighter that takes more than about 10 hits belongs in groups of one or two.

## Levels

Levels use the original 10906 x 768 backdrop. Ground is y 728. Past the shore (x 6440) everything happens on the boat or on platforms.

- **Areas** are at least 900 wide. On land a fight starts at `trigger`; on water the boat stops at `boat`.
- **Platforms** are one-way. A double jump reaches about 330 up.
- **Waves** are lists of `{ "type", "n", "how" }`. `"how": "drop"` lands them from above; use it for walkers over water.
- **Boss** is only available in an area that reaches the end of the map.

The Workshop lists problems, such as unreachable platforms, under the map. Shipped levels must have none.

## New art or new behaviour

These need code:

- **New hero body:** add the pose sources to `tools/build_sprites.py`, run it, and add the id to `HERO_BASES`. Never edit `frames.js` by hand.
- **New AI:** add a method in `enemies.js`, an entry in `ENEMIES` and `AIS`, and a sim test that a bot can beat it.
- **New song:** add it to `SONGS` in `songs.js`. The notation is explained at the top, and the tests check that every bar adds up.
- **New special:** add it in `player.js`, `SPECIALS` and `render.js`.
