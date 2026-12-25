# Starfall Sleigh

**Play it live: https://starfall-sleigh.laszlokasa6.workers.dev**

A 3D Christmas game for the browser, on PC and phone. The stars have fallen into a snowy valley: bring them home with your reindeer sleigh, then race the other sleighs.
Plain ES modules and three.js 0.180, no build step. Online rooms run on a small Cloudflare Worker. Sound and music are made in code.

## Valleys

**Star Valley** has a forest and wide bends. **Frozen Lake** crosses slippery ice and a gorge of basalt. Choose one at the top of the menu; every mode works in both.

## Modes

| Mode | What happens |
| --- | --- |
| **Christmas Eve** | Three minutes to bring stars to the village tree. Every star lights a house and a piece of the Milky Way, and gives a better place on the grid and more boost in the race that follows. |
| **Star hunt** | All twelve stars against the clock, with medals. The stars lie somewhere else every day. |
| **Knockout race** | Eight sleighs, one lap, five gates. The last one at every gate is out, three reach the finish. `N` shows all gates on the map. Drive close behind another sleigh for its slipstream, then pull out and pass. Seven rivals with habits of their own, and one avalanche on the way. |
| **Play with friends** | Online: open a room, send the code, up to eight people. The host chooses the knockout race, where computer drivers take the free places, or **Stars together**: three minutes to bring home as many stars as you can as a team. |
| **Ghost lap** | One lap against your own best drive. Send the lap to a friend as a link: they race your ghost and can send their lap back. The whole lap is inside the link, nothing is stored on a server. |

Every star lies on a side path that leads back to the trail; pink lights show the way. Three tasks a day, one of them a hidden golden present, open new sleigh colours.

A sleigh carries four stars. Every star on board makes it heavier and looser, and a hard crash throws one off.

## Presents

They lie on the trail in every mode and work at once.

| Present | Inside |
| --- | --- |
| Red | Full boost |
| Blue | Three seconds of speed |
| White | A snowball that slows the sleigh in front (races only) |

Nothing in the game flashes: lamps rise in 1.5 s, shine for 6 s, fade in 1.5 s and rest for 2 s.

## Controls

| Action | Keys |
| --- | --- |
| Drive | `W A S D` or arrow keys |
| Drift, let go for a push | hold `Space` |
| Boost | `E` or `Enter` |
| Back to the trail | `R` |
| Large map | `N`, or tap the small map |
| Pause, mute, full screen | `Esc` or `P`, `M`, `F` |

Phones get buttons: hold `Gas` to drive, let go to stop; the thumb may slide from `Gas` to `Boost`. Slide the left thumb for gentle or sharp turns; it need not stay on the arrows. The menu can show the frames per second (`FPS`).

## Run it

```bash
npm start
```

Open <http://localhost:5173>. Opening `index.html` from disk does not work, because browsers block ES modules on `file://`.

## Online rooms

```bash
npm install
npm run online
```

starts the game with its rooms on this computer. On Cloudflare, connect the repository under Workers & Pages; no build command is needed, and the deploy command is `npx wrangler deploy`. Rooms need no database set-up. Players send small messages about their own sleigh; names and codes are gone once everybody has left.

## Test

```bash
npm test
```

runs the rules and an automatic player in Node. `tools/check/play.cjs keys|touch|eve` plays in a real browser, `tools/check/view.cjs` takes pictures, `tools/check/online.cjs server|race` tests the rooms (all need Playwright).

## Folders

| Folder | Content |
| --- | --- |
| `src/sim` | Rules without a browser: valley, sleigh, star hunt, race, automatic player |
| `src/net`, `worker` | Connection to a room, and the server of the rooms |
| `src/render` | Everything drawn: sky, snow, trees, village, sleighs, effects |
| `src/ui`, `src/audio`, `src/core` | Panels, sound, input and helpers |
| `assets` | Pictures and models, made by `make-snow.py`, `make-scenery.py` and `build-models.py` in `tools` |
| `raw` | The original pictures |
| `docs` | Handoff and picture prompts (Hungarian) |

## License

Code: MIT, see [LICENSE](LICENSE). Pictures: all rights reserved, see [ASSETS-LICENSE.md](ASSETS-LICENSE.md).
