# Changelog

## 2026-12-24

### Added

- The game: Christmas Eve (collect stars for three minutes, then race with the place and boost they earned), a daily star hunt with medals, a knockout race with eight sleighs, and a ghost lap.
- Snowy valley with the Milky Way that comes back star by star, northern lights, a village with twelve houses, market stalls and a big tree, trees, boulders, sleighs with galloping reindeer, tracks and spray in the snow.
- Reindeer, sleigh and driver as 3D models made from photographs by `tools/build-models.py`: legs with moving joints, coats and sleighs in eight colours, shining lanterns, presents on board.
- Online knockout race for up to eight friends: a room with a four-letter code or a link, computer drivers on the free places, names over the sleighs, and a new host when the first one leaves.
- Village church, log cabins, farmhouses, a bakery and three market stalls built from photographs, a decorated tree with presents under it, spruces, and an alpine range on the horizon, cut by `tools/make-scenery.py`.
- Snowy versions of trees, houses and rock from Touge Night, barrels from Ashfall, made by `tools/make-snow.py`.
- Sleigh bells, wind, and two old carols on a music box, all made in code.
- Glass panels and controls for keyboard and phone, three strengths of rivals, graphics levels that adapt by themselves.
- Tests for the rules, an automatic player, browser checks, and prompts for better pictures in `docs/image-prompts.md`.
- `tools/check/online.cjs` can also test the live address.

### Fixed

- A sleigh with its nose against a tree can turn on the spot, so nobody gets stuck.
