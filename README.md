# Portal Par

A 2D top-down tabletop mini-golf game for the browser. Plain HTML, CSS and ES modules: no build step, no dependencies, relative paths only.

## Run it

```bash
python3 -m http.server 5180
```

Then open http://localhost:5180. It needs a server because levels load as JSON; opening `index.html` directly will not work.

## Controls

- Drag back anywhere and release to putt.
- Cancel with right-click, Esc, a second finger, or by dragging back to where you started.
- `R` restarts the level, `M` mutes.

## Where things are

| File | Job |
| --- | --- |
| `js/config.js` | Every number that affects feel: power, friction, bounce, cup, crown rule |
| `js/physics.js` | The simulation, with no drawing or DOM. Also used by the aim preview and the solver |
| `js/game.js` | Rules and flow: strokes, win, fail, revive |
| `js/render.js`, `js/effects.js` | Drawing; trail, squash, particles |
| `js/rewards.js`, `js/looks.js` | What crowns earn; how each ball, trail and putter is drawn |
| `js/scenery-space.js` | World 2's look: portals, planets, rocket, glow stars |
| `js/scenery-workshop.js` | World 3's look: cutting mat, ruler rims, belts, buttons, tools |
| `js/scenery.js` | Trees, windmill, table props and felt markings |
| `js/audio.js` | Synthesised sound |
| `js/input.js`, `js/ui.js`, `js/storage.js` | Pointer input; HTML interface; saved progress |
| `js/platform.js` | Portal SDK stubs. Wire Poki in here, including the rewarded ad |
| `levels/*.json` | One file per world, listed in `levels/worlds.json` |

## Levels

The felt is 960 x 540 units. `x`/`y` is the top-left corner for `wall`, `sand` and `gate`. A `bumper` runs from `x1,y1` to `x2,y2`. A `gate` slides by `dx,dy` and back every `period` seconds, resting at each end for `hold` (a fraction of the period).

`outline` gives a course its own shape: clockwise `points`, with every corner rounded by `corner`. Without it the course is the full rectangle. `decor` places scenery from `js/scenery.js` (trees, houses, ponds, windmill, table props) and is never solid, so keep it off the parts of the felt the ball can reach.

`outline` can also be a list of separate islands. A `portal` has two ends, `a` and `b`, each with a `heading` in degrees; a ball going in along one heading comes out along the other. A `planet` is solid with radius `r` and bends moving balls within `reach`. A `belt` covers a rectangle and carries the ball along `heading` at `speed`; never let one push into a dead end, or the ball cannot come to rest. A `button` opens every `door` whose `name` matches its `opens`, until the level restarts; `wire` is the painted line between them. A world opens after the level named in `unlockAfter` is finished, or once the world before it has `unlockCrowns` crowns. A world marked `"draft": true` only appears in the dev menu.

After changing a level or the physics, check that every level can still be crowned (macOS only, nothing to install):

```bash
./tools/solve.sh
```

## Rewards

Crowns earn balls, trails and putters. They are cosmetic only. `REWARDS` in `js/rewards.js` lists what each step gives: `crowns` counts all worlds, `world` asks for every crown in one world. To add an item, list it there, name it in `NAMES`, and draw it in `js/looks.js`.

## Release

- Vercel serves the repository root as it is.
- Add `?dev=1` to the address for the level selector and `Reset progress`. Players never see it.
- `./tools/build-poki.sh` makes `dist/portal-par-poki.zip` for upload to Poki: their SDK added, dev tools removed. `js/platform.js` is the only file that talks to the SDK; without it, ads are skipped and the extra shot is free.
- Zip for a portal: `zip -r portal-par.zip index.html icon.svg css js levels`
