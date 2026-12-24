# Starfall Sleigh

A 3D Christmas game for the browser, on PC and phone. The stars have fallen into a snowy valley: bring them home with your reindeer sleigh, then race the other sleighs.
Plain ES modules and three.js 0.180, no build step. Sound and music are made in code.

## Modes

| Mode | What happens |
| --- | --- |
| **Christmas Eve** | Three minutes to bring stars to the village tree. Every star lights a house and a piece of the Milky Way, and gives a better place on the grid and more boost in the race that follows. |
| **Star hunt** | All twelve stars against the clock, with medals. The stars lie somewhere else every day. |
| **Knockout race** | Eight sleighs, two laps. The last one at every gate is out, three reach the finish. |
| **Ghost lap** | One lap against your own best drive. |

A sleigh carries four stars. Every star on board makes it heavier and looser, and a hard crash throws one off.

## Controls

| Action | Keys |
| --- | --- |
| Drive | `W A S D` or arrow keys |
| Drift, let go for a push | hold `Space` |
| Boost | `E` or `Enter` |
| Back to the trail | `R` |
| Pause, mute, full screen | `Esc` or `P`, `M`, `F` |

Phones get buttons; the sleigh drives by itself there.

## Run it

```bash
npm start
```

Open <http://localhost:5173>. Opening `index.html` from disk does not work, because browsers block ES modules on `file://`.

## Test

```bash
npm test
```

runs the rules and an automatic player in Node. `tools/check/play.cjs keys|touch|eve` plays in a real browser, `tools/check/view.cjs` takes pictures (both need Playwright).

## Folders

| Folder | Content |
| --- | --- |
| `src/sim` | Rules without a browser: valley, sleigh, star hunt, race, automatic player |
| `src/render` | Everything drawn: sky, snow, trees, village, sleighs, effects |
| `src/ui`, `src/audio`, `src/core` | Panels, sound, input and helpers |
| `assets` | Pictures and models, made by `tools/make-snow.py` and `tools/build-models.py` |
| `raw` | The four-view pictures the models are made from |
| `docs/image-prompts.md` | Prompts for better pictures (Hungarian) |

## License

Code: MIT, see [LICENSE](LICENSE). Pictures: all rights reserved, see [ASSETS-LICENSE.md](ASSETS-LICENSE.md).
