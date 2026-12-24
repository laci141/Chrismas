# Starfall Sleigh: project memory

Christmas game for the browser in three.js 0.180. Plain ES modules, no bundler.

## How to work here

- Chat in short Hungarian. Code, comments, UI text, commits and `CHANGELOG.md` in English.
- Every commit adds a line to `CHANGELOG.md` under today's date (`## YYYY-MM-DD`) and ends with "🤖 Generated with Claude Code" only: no session link, no trailer, no model name.
- The repository is public: no private data. `.claude/` and `PROMPT.md` stay out of commits.
- Keep the glass panels on phone and desktop and say so in the answer. The middle of the picture stays free of panels. No moon in the sky.
- A push to `main` deploys https://starfall-sleigh.laszlokasa6.workers.dev by itself.

## Rules of the engine

- Heading `h` points along `(sin h, cos h)` in `(x, z)`; left is `(cos h, -sin h)`. Positive steer means left.
- `src/sim` knows nothing about the browser. `Hunt` and `Race` report what happened through `events`; `src/main.js` reads them.
- `Valley.heightAt` uses exactly the triangles of the drawn ground. Change both together.
- Anything solid goes in with `valley.addSolid`. Trees, rocks and stars keep away from it by themselves.
- `tools/build-models.py` makes `reindeer`, `sleigh` and `driver` from `raw/`. The joints of the legs stand twice: in the script and in `LEGS` (`src/render/sleighs.js`). `*-mask.webp`: red = takes the colour of the player, green = shines.
- `tools/make-scenery.py` cuts village, stalls, presents, mountains and trees; `src/render/buildings.js` folds the fronts into buildings, in pixels of the picture at 2576 wide.
- Online: `worker/index.js` only passes messages on. Everybody computes their own sleigh; the host also drives the empty places and decides who is out (`src/sim/netrace.js`). A new message type needs a line in both. The field on the grid comes from the seed.
- The sky picture is a level strip of the Milky Way (`tools/make-snow.py`), laid four times round, mirrored.
- `valley.paths`: side paths (loops from the trail and back) and shortcuts, made in `valley.js` from `LOOPS` and `CUTS`. `src/sim/network.js` finds the way, `src/sim/missions.js` holds the daily tasks.
- Map (`src/ui/map.js`): white trail, blue paths, green dashed shortcuts, pink way; only stars are yellow.
- No flashing light: use `rhythm()` from `src/render/rhythm.js`. Single flashes may only fade.
- Presents and snowballs: `src/sim/gifts.js`; online every hit is computed by the one who owns the sleigh.

## Tests

- `npm test`, then `tools/check/play.cjs keys`, `touch` and `eve`, `tools/check/online.cjs server` and `race`, and look at pictures from `tools/check/view.cjs`.
- There is no graphics card in the cloud: frame times measured there say nothing.

## Next

- First real online race between two homes; `LATE` in `src/sim/netrace.js` is the reserve for slow connections.
