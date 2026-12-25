// Close views of the village, with all lights on, and of the rocks: `boulder` and `cliff`. Usage: node tools/check/spots.cjs [out folder] [spot,spot]
const { open } = require('./lib.cjs');

const SPOTS = { church: [3, 17, 4, 5], cabin: [5, 15, 3, 4], bakery: [1, 15, 3, 5], back: [3, -24, 7, 6], stall: [4, 23, 2, 1.8], tree: [null, 17, 4, 7] };
(async () => {
  const g = await open({ size: '900x600', out: process.argv[2], settings: { quality: 'high' } });
  await g.page.evaluate(() => {
    STARFALL.start('ghost');
    document.getElementById('hud').style.display = 'none';
    const { world, loop } = STARFALL;
    loop.paused = true;
    const look = world.camera.lookAt.bind(world.camera);
    world.camera.lookAt = () => { const { from, to } = STARFALL.spot; world.camera.position.set(...from); look(...to); };
    STARFALL.spot = { from: [0, 5, 30], to: [0, 5, 0] };
  });
  await g.page.waitForTimeout(1500);
  // The largest boulder and the steepest slope, each seen from the lower side.
  const wild = await g.page.evaluate(() => {
    const { valley: v } = STARFALL.world;
    const rock = v.rocks.reduce((a, b) => (b.size > a.size ? b : a));
    let steep = { k: 0 };
    for (let x = -470; x <= 470; x += 8) for (let z = -470; z <= 470; z += 8) {
      const [a, b] = v.slopeAt(x, z);
      const k = Math.hypot(a, b);
      if (Math.hypot(x, z) < 470 && k > steep.k) steep = { k, x, z, a: a / k, b: b / k };
    }
    const high = (x, z, up) => [x, v.heightAt(x, z) + up, z];
    return { boulder: { from: high(rock.x + 5, rock.z + 6, 2.2), to: high(rock.x, rock.z, 0.8) }, cliff: { from: high(steep.x - steep.a * 60, steep.z - steep.b * 60, 6), to: high(steep.x, steep.z, 0) } };
  });
  for (const name of process.argv[3]?.split(',') ?? [...Object.keys(SPOTS), ...Object.keys(wild)]) {
    if (wild[name]) await g.page.evaluate((spot) => { STARFALL.spot = spot; }, wild[name]);
    else     await g.page.evaluate(([house, away, high, aim]) => {
      const h = house === null ? { x: 0, z: 0, h: 1.31 } : STARFALL.world.valley.houses[house];
      const turn = h.h + 0.45;
      STARFALL.spot = { from: [h.x + Math.sin(turn) * away, high, h.z + Math.cos(turn) * away], to: [h.x, aim, h.z] };
    }, SPOTS[name]);
    await g.page.waitForTimeout(800);
    await g.shot(`spot-${name}`);
  }
  console.log((await g.close()).join('\n') || 'no errors');
})();
