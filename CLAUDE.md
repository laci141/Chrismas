# Starfall Sleigh: project memory

Christmas game for the browser in three.js 0.180. Plain ES modules, no bundler. State, open work, lessons and solved faults: `docs/HANDOFF.md`, read it before starting. What was done last and what is left: `docs/MEMORIA.md`.

## How to work here

- Chat in short Hungarian. Code, comments, UI text, commits and `CHANGELOG.md` in English; `docs/` in Hungarian.
- Changes to the look or the rules: first a sample picture and a talk, build after the user agrees.
- Every commit adds a line to `CHANGELOG.md` under today's date (`## YYYY-MM-DD`) and ends with "🤖 Generated with Claude Code" only: no session link, no trailer, no model name.
- Finished work goes into a pull request against `main`, never straight to `main`. The user looks at it and merges it ("Squash and merge"). That puts https://starfall-sleigh.laszlokasa6.workers.dev live by itself in about half a minute to two minutes; check the live address afterwards and start the next branch from the new `main`.
- The repository is public: no private data. `.claude/` and `PROMPT.md` stay out of commits.
- Glass panels on phone and desktop, and say so in the answer. The middle of the picture stays free of panels. No moon in the sky.
- A new size empties the canvas: draw again at once (`World.again()`), otherwise it flashes.
- Nothing may build programs for the graphics card during a game: the picture stands still. So no `setQuality()`, `castShadow` or number of lights then; `World.warm()` builds all of them before. `freeze.cjs` counts them.
- No flashing light: use `rhythm()` (`src/render/rhythm.js`). Single flashes may only fade.

## Rules of the engine

- Heading `h` points along `(sin h, cos h)` in `(x, z)`; left is `(cos h, -sin h)`. Positive steer means left.
- `src/sim` knows nothing about the browser. `Hunt` and `Race` report through `events`; `src/main.js` reads them.
- Speed: change only `TOP` in `sleigh.js`. Everything that depends on speed is multiplied by `PACE`; new rules and pictures have to do the same. Then raise `VERSION` in `duel.js`; that also clears best laps.
- Loading: the script in `index.html` (`loading`) speaks up when files are missing, so it must not depend on any other file. Nothing may wait for the fonts without a limit.
- Two valleys: `PLANS` in `valley.js` (corners, jumps, lake, gorge, place of the avalanche). `useValley()` in `main.js` changes ground, map and ways; `World.lands` keeps those seen once. The ground shader is made for each valley, hence its `customProgramCacheKey`. The worker has its own list `VALLEYS`.
- Avalanche: rules in `src/sim/avalanche.js`, computed by everybody from the place of the leader; picture in `src/render/snowslide.js`. Habits of the rivals: `src/sim/rivals.js`. After a change to either, check that a middling driver still finishes about as often.
- `Valley.heightAt` uses exactly the triangles of the drawn ground. Change both together.
- Anything solid goes in with `valley.addSolid`; trees, rocks and the golden present keep away from it. Ways come first: trees and rocks also keep away from the trail and from `valley.paths`.
- `valley.paths` (side paths and shortcuts) come from `LOOPS` and `CUTS` in `valley.js`. `network.js` finds the way, `missions.js` holds the daily tasks, `gifts.js` presents and snowballs.
- Online: `worker/index.js` only passes messages on. Everybody computes their own sleigh, also its hits; the host drives the empty places and decides who is out (`netrace.js`). A new message type needs a line in both files. The field comes from the seed.
- Stars together: `src/sim/together.js` with `kind: 'hunt'` and `team: true`, so map, arrow and panels of the hunt work. Everybody sends `star` messages (`pick`, `lose`, `home`); the lower seat wins a star that two pick at once. Sleighs of others come from `replay.js`, as in the race.
- Photo finish: `World.photo()` draws one extra picture from the side at the moment of the finish, `CLOSE` in `main.js` says how close.
- Slipstream: `DRAFT` in `race.js`, `WIND` in `sleigh.js`; clean landing: `FLIGHT` and `JUMP` there. `game.chase` is the sleigh to pass while the player is last near a gate; edge, drums and messages follow it.
- Knockout: `LAPS`, `GATES`, `GRID` in `race.js`. Laps times gates minus one sleighs drop out, so with a field of 8 that has to stay 5 for three at the finish.
- A ghost lap in a link (`#lap=`): bytes in `src/sim/duel.js`, panel in `src/ui/duel.js`. Raise `VERSION` when the trail or the format changes.
- Phones: nothing drives by itself, `read()` turns a released gas into a part of the brake. Steering in `src/core/input.js` (`wheel`), help in races in `pilot.js` (`steady`). `src/core/pace.js` asks for a lighter picture, `LOW` in `world.js` holds the steps.
- Things that stand in large numbers go through `Field` (`src/render/field.js`), which draws only what is in view. The sky is drawn last. On "Low" (`body.lite`) nothing over the moving picture may use `backdrop-filter`.
- Map (`src/ui/map.js`): white trail, blue paths, green dashed shortcuts, pink way; only stars are yellow.
- Models: `tools/build-models.py` from `raw/`, then `tools/make-light.mjs` for the light triangles of "Low". The joints of the legs stand twice, in that script and in `LEGS` (`src/render/sleighs.js`). `*-mask.webp`: red = takes the colour of the player, green = shines.
- Rock: `raw/basalt.jpg` through `tools/make-rock.py` to `cliff.webp`, for the slopes (`ground.js`) and the boulders (`rocks.js`).
- Scenery: `tools/make-scenery.py`; `src/render/buildings.js` counts in pixels of the picture at 2576 wide. Sky: a level strip of the Milky Way, four times round, mirrored (`tools/make-snow.py`).

## Tests

- `npm test`, then `tools/check/play.cjs keys`, `touch`, `eve`, `duel`, `duel-phone`, `thrill.cjs`, `mobile.cjs`, `freeze.cjs <folder> low`, `auto`, `plan.cjs pc`, `phone`, `sizes`, `loading`, and `online.cjs server`, `room`, `stars`, `race`. `engines.py` runs the game in Firefox and WebKit. Results by point: `docs/TESZTJELENTES.md`. Run at most three browser checks together, `online.cjs race` alone. Look at pictures too: `view.cjs`, `valleys.cjs`, `paths.cjs`, `gifts.cjs`, `spots.cjs`, `model.cjs`.
- There is no graphics card in the cloud: frame times measured there say nothing.
