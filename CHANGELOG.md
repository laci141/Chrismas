# Changelog

## 2026-12-26

### Added

- `docs/MEMORIA.md`: what was done in the last two days, lessons, and what is left.

### Changed

- On "High" the shadows now reach about 200 m ahead (before: about 66 m), so they no longer appear as the sleigh gets near.

## 2026-12-25

### Added

- Photo finish: when the player and the nearest sleigh are less than 0.3 s apart, the result shows a picture of the finish from the side, with the line and the gap.
- Stars together, online for up to eight: three minutes, one sky. All gather the same stars, a full sky brings twelve new ones, everybody's share is counted, and the best is kept for each valley. The host chooses between this and the race.
- A second valley, Frozen Lake: 2.4 km with a slippery lake that mirrors the northern lights, and a gorge of basalt. Every mode works in both; best laps are kept for each. Online the host chooses, challenge links remember it.
- Once in a race an avalanche comes down from the left. It rumbles for three seconds first; whoever is caught is slowed and pushed aside, a lane on the right stays free.
- Rivals with habits: Holly slipstreams, Juniper is quick in bends, Frost throws snowballs, Ember starts fast, Clove blocks, Birch is strong at the end, Aster gains from jumps. The two nearest in front carry their names.
- Slipstream: 4 to 20 m behind another sleigh everybody gets up to 12 % faster and keeps the swing for a moment, with streaks of air and a blue speed panel. Also online.
- Drama at the gates: the last one hears a drum roll, sees a red edge that rises slowly, and reads whom to pass; "Safe!" when it worked.
- A clean landing after a jump gives 20 % boost.
- Checks for letting go of the gas and being hit from behind: `tests/release.test.mjs` and `tools/check/freeze.cjs`.
- `docs/TESZTJELENTES.md`: the test plan with real results. `tools/check/plan.cjs`, `online.cjs room` and `engines.py` (Firefox and WebKit) repeat it.
- A "Try again" button while loading, and a tab icon.
- After a lost connection the code of the room is filled in, so that one press leads back.

### Fixed

- After a photo finish the result stayed on the screen, over the menu and the next race, on lying phones and in low windows.
- The picture stood still for up to a second or more in the middle of a race when the graphics became lighter: more than twenty programs of the graphics card were built again. Now none are; "Auto" goes over to "Low" only at the start of the next game.
- A sleigh pushed off the trail could end with its nose against a tree and not move again. With gas alone it now turns to the free side.
- The landscape was gone for one frame when the graphics became lighter on a slow phone, or when the phone was turned.
- An old note no longer shows up again when the next race starts.
- On phones the panel above the map did not turn red for the last one.
- Boulders on slopes no longer hang in the air on their lower side.
- The game stayed on the loading screen for ever when the letters, the 3D library or a picture did not arrive. Lost files are fetched again, the letters are not waited for, and the screen says what is wrong.
- On phones 320 to 390 pixels wide the panels covered each other, and the top of the menu could not be reached.
- In windows about 900 to 1024 pixels wide the tasks covered the list of keys.
- The invitation link could not be copied by hand when the browser forbids the clipboard; phones now open their share menu.
- A phone without network noticed it only after minutes in an online race.

### Changed

- Computer drivers go around a sleigh that is much slower or stands, instead of running into it from behind.
- Rivals are a little stronger on Fierce, so that the slipstream does not make it easier.
- Everybody drives 30 % faster: 63 km/h, 87 with boost. A knockout race takes about 1:50. Best laps and challenge links from before no longer count.
- Cliffs and boulders are made of basalt columns with snow on the ledges (`raw/basalt.jpg`, `tools/make-rock.py`), and more of the rock can be seen.
- The knockout race has one lap with five gates instead of two laps, about 2:20 instead of 4:30, also online. The player starts from the fifth place, which keeps it as hard as before.
- The large map shows the start and all gates of a race, and the panel counts gates instead of laps.
- Finished work now goes through pull requests; `CLAUDE.md` and `docs/HANDOFF.md` say so and list the work of the day before.

## 2026-12-24

### Added

- The game: Christmas Eve (collect stars for three minutes, then race with the place and boost they earned), a daily star hunt with medals, a knockout race with eight sleighs, and a ghost lap.
- Snowy valley with the Milky Way that comes back star by star, northern lights, a village with twelve houses, market stalls and a big tree, trees, boulders, sleighs with galloping reindeer, tracks and spray in the snow.
- Reindeer, sleigh and driver as 3D models made from photographs by `tools/build-models.py`: legs with moving joints, coats and sleighs in eight colours, shining lanterns, presents on board.
- Side paths to the stars and shortcuts to the village, with blue and green lamps, and pink lights that lead to the next star.
- A clearer map in the corner with distances, and a large one of the whole valley (`N`).
- Three tasks a day, a hidden golden present, and eight sleigh colours to open.
- Presents on the trail that burst into confetti: full boost, three seconds of speed, or a snowball that slows the sleigh in front, also online.
- Online knockout race for up to eight friends: a room with a four-letter code or a link, computer drivers on the free places, names over the sleighs, and a new host when the first one leaves.
- Village church, log cabins, farmhouses, a bakery and three market stalls built from photographs, a decorated tree with presents under it, spruces, and an alpine range on the horizon, cut by `tools/make-scenery.py`.
- Snowy versions of trees, houses and rock from Touge Night, barrels from Ashfall, made by `tools/make-snow.py`.
- Sleigh bells, wind, and two old carols on a music box, all made in code.
- Glass panels and controls for keyboard and phone, three strengths of rivals, graphics levels that adapt by themselves.
- Tests for the rules, an automatic player, browser checks, and prompts for better pictures in `docs/image-prompts.md`.
- FPS display, switched on and off in the menu, and a full screen button.
- `tools/check/mobile.cjs` and `tests/phone.test.mjs`: menu, turning, thumbs and drawing cost on a phone.
- Challenge a friend: a ghost lap travels inside a link, the friend races the named ghost and can send a lap back.
- `tools/check/online.cjs` can also test the live address.
- `docs/HANDOFF.md`: state, open work, lessons and solved faults; `CLAUDE.md` tidied.

### Changed

- Everybody drives at half of the former speed: about 49 km/h, 68 with boost. Bends, brakes, medals, crashes and snowballs follow it. Best laps and challenge links from before no longer count.
- The next goal stands above the map and the speed below it, on every screen.
- Phones have a Gas button: the sleigh drives only while Gas, Boost or Drift is held, and stops and stays when the thumb lets go. An empty Boost looks empty and says so.
- Steering on a phone follows the thumb: near the middle gently, outside fully, anywhere in the lower left of the screen. In races the reindeer follow the trail while nobody steers.
- "Low" draws about a third of the triangles in roughly half of the time (measured without a graphics card): only what is in view is drawn, sleighs and far trees are simpler, noise comes from a picture, and the panels over the moving picture no longer blur it.
- "Low" gives up pixels, then shadows, when frames still take too long, and goes back when that does not help.
- On a lying phone the speed panel stands at the top, so that it does not cover the sleigh.
- The Milky Way runs level over the mountains in every direction and stays sharp at speed.
- Reindeer trot when slow and gallop when fast: feet that stand and pull, folding legs and a back that bends.
- Stars lie on side paths instead of anywhere in the wood.
- The ghost sleigh is a stronger blue and easier to see on snow.
- Beams of the stars and all Christmas lamps rise slowly, shine for 6 seconds and rest; nothing flashes.

### Fixed

- The menu on a lying phone fits the screen and can be scrolled; its first button used to be cut off.
- A thumb that slips off an arrow or a button keeps its wish until it is lifted.
- Below 10 frames a second the graphics never became lighter.
- Typing a name no longer switches the sound or the full screen.
- A sleigh with its nose against a tree can turn on the spot, so nobody gets stuck.
