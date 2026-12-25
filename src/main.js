// Puts the layers together: screens, the game that is running, sound and picture.

import { Sound } from './audio/audio.js';
import { Input } from './core/input.js';
import { FixedLoop } from './core/loop.js';
import { Pace } from './core/pace.js';
import { formatTime } from './core/math.js';
import { load, save } from './core/storage.js';
import { loadAssets } from './render/assets.js';
import { World } from './render/world.js';
import { unpackLap, VERSION } from './sim/duel.js';
import { CARRY, daySeed, EVENING, Hunt, STARS } from './sim/hunt.js';
import { Missions, PAINTS } from './sim/missions.js';
import { NetRace } from './sim/netrace.js';
import { headStart, Race } from './sim/race.js';
import { Network } from './sim/network.js';
import { steady } from './sim/pilot.js';
import { PACE, REST } from './sim/sleigh.js';
import { Together } from './sim/together.js';
import { Valley } from './sim/valley.js';
import { Duel } from './ui/duel.js';
import { Fps } from './ui/fps.js';
import { clock, Hud, nth } from './ui/hud.js';
import { Lobby, SEAT_COLORS } from './ui/lobby.js';

const $ = (id) => document.getElementById(id);
const VALLEY_NAMES = { star: 'Star Valley', lake: 'Frozen Lake' };
const LEVELS = { relaxed: 'Relaxed', keen: 'Keen', fierce: 'Fierce' };
const QUALITY = { auto: 'Auto', high: 'High', low: 'Low' };
const settings = { level: 'keen', quality: 'auto', muted: false, fps: false, valley: 'star', name: '', paint: 'Red', ...load('settings', {}) };
const records = { lands: {}, eve: null, race: null, ...load('records', {}) };
// Times driven under other rules cannot be compared.
if (records.rules !== VERSION) Object.assign(records, { rules: VERSION, lands: {} });

let screen = 'loading'; // loading, menu, room, invite, play, pause, done
let mode = 'eve'; // eve, eve-race, hunt, race, ghost, duel, net
let game;
let home = 12; // stars that stand in the sky
let aurora = true;
let world;
let hud;
let input;
let missions = new Missions(daySeed(), load('missions', null));
let network;
const lands = {}; // valleys that were visited, with their net of ways
let way = null; // to the next star, or home
let mapOpen = false;
let lobby;
let duel;
let rival = null; // lap of a friend: name, time, trace
let seats = []; // ids of the people in the online race, by seat
let auto = false; // test player
let chased = false; // was the last one shortly before this gate
let windSaid = -1e9; // when the slipstream was explained
const sound = new Sound(settings.muted);

const show = (next) => {
  screen = next;
  document.body.dataset.screen = next;
  input?.clear();
  const focus = { menu: 'play-eve', pause: 'resume', done: 'next', room: 'room-create', invite: 'invite-go' }[next];
  if (focus && !input?.touch) $(focus)?.focus({ preventScroll: true });
};

/** Best times of the valley on the screen. */
const mine = () => (records.lands[world.valley.id] ??= { hunt: {}, ghost: null });

/** Another valley. The first visit takes a moment, as the ground and the forest are made then. */
function useValley(id) {
  if (world.valley.id === id) return;
  if (!lands[id]) { const valley = new Valley(id); lands[id] = { valley, network: new Network(valley) }; }
  network = lands[id].network;
  world.useValley(lands[id].valley);
  hud.useValley(lands[id].valley);
}

function start(next, tank = {}) {
  mode = next;
  sound.wake();
  if (next === 'eve' || next === 'hunt') {
    game = new Hunt(world.valley, { limit: next === 'eve' ? EVENING : null });
    home = 0;
    aurora = false;
    hud.say(next === 'eve' ? 'Bring home as many stars as you can in 3 minutes' : `Bring all ${STARS} stars to the village tree`);
    sound.play('calm');
  } else {
    home = STARS;
    aurora = true;
    game = new Race(world.valley, { level: settings.level, solo: next === 'ghost' || next === 'duel', ghost: next === 'duel' ? rival : mine().ghost, seed: next === 'ghost' || next === 'duel' ? 24 : 7 + Math.floor(Math.random() * 1000), ...tank });
    sound.play('race');
  }
  enter();
}

/** The game that was just made begins. */
function enter() {
  if (heavy) {
    // Never in the middle of a game: the change rebuilds the programs of the graphics card, and the picture stands still.
    heavy = false;
    settings.weak = true;
    save('settings', settings);
    applyQuality();
    world.warm();
  }
  openMap(false);
  way = null;
  for (const id of ['toast', 'task-note']) $(id).classList.remove('show'); // an old note would start again with the panels
  document.body.classList.remove('danger', 'chase');
  hud.last.chase = hud.last.danger = chased = false;
  world.paint(game.racers);
  world.snap(game.player);
  world.stars.flights = [];
  if (!aurora) world.aurora = 0;
  loop.paused = false;
  show('play');
}

/** The next star, or the village when the sleigh is full, the stars are gathered or time runs out. */
function findWay() {
  if (game?.kind !== 'hunt' || game.done) { way = null; return; }
  const carried = game.carried.length;
  const open = game.stars.filter((s) => s.state === 'fallen');
  const goHome = carried === CARRY || !open.length || (carried && game.limit && game.limit - game.time < 40);
  way = network.way(game.player, goHome ? [{ x: 0, z: 0 }] : open);
}

function openMap(on) {
  if (mapOpen === on) return;
  mapOpen = on;
  document.body.classList.toggle('map', on);
  if (screen === 'play' && mode !== 'net') loop.paused = on;
  input?.clear();
  if (on) hud.map.drawLarge(game, home, way);
}

function track(event) {
  if (mode === 'net') return;
  const finished = missions.hear(event, game);
  for (const { text, paint } of finished) hud.task(text, paint);
  if (finished.length || event.type !== 'drift') save('missions', missions.state);
  if (finished.length) sound.event({ type: 'deliver' });
}

function fillTasks() {
  if (missions.day !== daySeed()) missions = new Missions(daySeed(), missions.state);
  for (const id of ['tasks', 'pause-tasks']) {
    $(id).replaceChildren(...missions.rows.map((r) => {
      const li = document.createElement('li');
      li.classList.toggle('done', r.done);
      const [a, b] = [document.createElement('span'), document.createElement('span')];
      a.textContent = r.text;
      b.textContent = r.done ? 'Done' : r.goal > 1 ? `${r.now} of ${r.goal}` : '';
      li.append(a, b);
      return li;
    }));
  }
  const next = PAINTS.find((p) => p.need > missions.total);
  $('task-next').textContent = next ? `${next.need - missions.total} more to open the ${next.name.toLowerCase()} sleigh` : 'All sleigh colours are open';
}

function startOnline(m) {
  const seat = m.seats.indexOf(lobby.link.id);
  if (seat < 0) return;
  useValley(m.valley);
  mode = 'net';
  seats = m.seats;
  sound.wake();
  if (m.mode === 'stars') {
    home = 0;
    aurora = false;
    game = new Together(world.valley, { people: lobby.people(seats), seat, seed: m.seed, send: lobby.link.send });
    sound.play('calm');
    enter();
    hud.say('Bring home as many stars as you can, together', '', 'Three minutes. When all twelve are home, new ones fall.');
    return;
  }
  home = STARS;
  aurora = true;
  game = new NetRace(world.valley, { people: lobby.people(seats), seat, seed: m.seed, level: m.level, host: lobby.isHost, send: lobby.link.send });
  sound.play('race');
  enter();
}

/** Second half of Christmas Eve: the stars at home decide place and boost. */
function lineUp(stars) {
  start('race', headStart(stars));
  mode = 'eve-race';
  home = stars;
  aurora = stars === STARS;
}

/** Behind the room screen stands the valley of the race. */
function showRoomValley(room) {
  if (!room || room.valley === world.valley.id) return;
  useValley(room.valley);
  game = new Hunt(world.valley);
}

function openRoom(code) {
  toMenu();
  showRoomValley(lobby.room);
  show('room');
  lobby.open(code);
}

/** Somebody opened the link of a friend's lap. */
async function openDuel() {
  const text = location.hash.match(/^#lap=(.*)$/)?.[1];
  if (text === undefined || mode === 'net') return false;
  const lap = await unpackLap(text);
  lobby.leave();
  toMenu(true);
  rival = lap;
  $('invite-title').textContent = lap ? `${lap.name} challenges you` : 'This link is damaged';
  $('invite-text').textContent = lap ? `Beat this lap in ${VALLEY_NAMES[lap.valley]}. ${lap.name}’s ghost drives beside you.` : 'It was cut off on the way or comes from another version of the game. Ask your friend to send it again.';
  $('invite-time').textContent = lap ? formatTime(lap.time) : '';
  $('invite-go').textContent = lap ? `Race ${lap.name}’s ghost` : 'Drive your own lap';
  $('invite-go').onclick = () => start(lap ? 'duel' : 'ghost');
  if (lap) {
    useValley(lap.valley);
    game = new Race(world.valley, { solo: true, ghost: lap, seed: 24 });
    world.snap(game.player);
  }
  show('invite');
  return true;
}

/** The list after gathering stars together. */
function showTeam() {
  $('result-table').replaceChildren(...game.table.map((r) => {
    const li = document.createElement('li');
    li.style.setProperty('--seat', SEAT_COLORS[r.seat]);
    li.classList.toggle('me', r.me);
    const [name, count] = [document.createElement('span'), document.createElement('span')];
    name.textContent = r.name;
    count.textContent = `${r.count} ${r.count === 1 ? 'star' : 'stars'}`;
    li.append(name, count);
    return li;
  }));
  const best = (game.before ??= mine().team ?? 0); // the best from before this game, however often the list is drawn
  if (game.total > best) { mine().team = game.total; save('records', records); }
  $('result-title').textContent = `${game.total} ${game.total === 1 ? 'star' : 'stars'} together`;
  $('result-text').textContent = game.total > best && best ? 'A new best for this valley.' : game.wave ? `You filled the whole sky${game.wave > 1 ? ` ${game.wave} times` : ''}.` : 'The sky shines again a little more.';
  rows([['Best in this valley', String(mine().team ?? 0)]]);
  $('next').disabled = !lobby.isHost;
  $('next').textContent = lobby.isHost ? 'Once more' : 'The host starts again';
}

function showTable() {
  if (game.team) { showTeam(); return; }
  $('result-table').replaceChildren(...game.table.map((r) => {
    const li = document.createElement('li');
    li.style.setProperty('--seat', SEAT_COLORS[r.seat]);
    li.classList.toggle('me', r.me);
    const [name, state] = [document.createElement('span'), document.createElement('span')];
    name.textContent = `${r.place}. ${r.name}`;
    state.textContent = r.time !== null ? formatTime(r.time) : r.out ? 'out' : 'racing';
    li.append(name, state);
    return li;
  }));
  const ready = game.settled;
  $('next').disabled = !lobby.isHost || !ready;
  $('next').textContent = !ready ? 'Others are still racing' : lobby.isHost ? 'Race again' : 'The host starts the next race';
}

/** `keep` leaves the lap of a friend in the address, so that a reload brings it back. */
function toMenu(keep = false) {
  openMap(false);
  mode = 'eve';
  useValley(settings.valley);
  rival = null;
  if (!keep && location.hash.startsWith('#lap=')) history.replaceState(null, '', location.pathname + location.search);
  way = null;
  game = new Hunt(world.valley);
  world.paint();
  home = 12;
  aurora = true;
  loop.paused = false;
  sound.play('calm');
  fillMenu();
  show('menu');
}

const rows = (list) => { $('result-rows').replaceChildren(...list.map(([k, v]) => { const d = document.createElement('div'); const [a, b] = [document.createElement('dt'), document.createElement('dd')]; a.textContent = k; b.textContent = v; d.append(a, b); return d; })); };

/** One sentence for a close finish, otherwise nothing. */
const closeCall = ({ close }) => (!close || Math.abs(close.gap) >= CLOSE ? '' : close.gap > 0 ? `Ahead of ${close.name} by ${close.gap.toFixed(2)} s.` : `${close.name} was ${Math.abs(close.gap).toFixed(2)} s faster.`);
const CLOSE = 0.3; // seconds; about every third finish is that close

function showPhoto({ name, gap }) {
  const { src, line } = world.photo(game);
  const [img, mark, , time] = $('photo').children;
  img.src = src;
  mark.style.left = `${line * 100}%`;
  time.textContent = `${gap > 0 ? '+' : '−'}${Math.abs(gap).toFixed(2)} s`;
  $('photo').title = gap > 0 ? `Ahead of ${name}` : `${name} was ahead`;
  $('photo').hidden = false;
  $('done').classList.add('pictured');
}

function finish(e) {
  const title = $('result-title');
  const text = $('result-text');
  const next = $('next');
  const store = () => save('records', records);
  next.disabled = false;
  $('result-table').replaceChildren();
  $('versus').hidden = $('photo').hidden = true;
  $('done').classList.remove('pictured');
  if (e.close && Math.abs(e.close.gap) < CLOSE) showPhoto(e.close);
  duel.offer(null);
  if (mode === 'net') {
    title.textContent = e.reached ? (e.place === 1 ? 'You won the race' : `${nth(e.place)} place`) : `Out in ${nth(e.place)} place`;
    text.textContent = closeCall(e);
    rows([]);
    showTable();
    next.onclick = () => lobby.start();
  } else if (game.kind === 'hunt' && mode === 'eve') {
    const { slot, tank } = headStart(e.home);
    title.textContent = e.home === STARS ? 'Every star is home' : `${e.home} ${e.home === 1 ? 'star' : 'stars'} home`;
    text.textContent = 'The village has light again. Now the sleighs line up for the race: the last one at every gate is out.';
    rows([['Your place on the grid', nth(slot + 1)], ['Boost at the start', `${Math.round(tank * 100)}%`]]);
    next.textContent = 'Line up';
    next.onclick = () => lineUp(e.home);
    if (e.home > (records.eve ?? -1)) { records.eve = e.home; store(); }
  } else if (game.kind === 'hunt') {
    const day = String(daySeed());
    const best = mine().hunt.day === day ? mine().hunt.time : Infinity;
    if (e.time < best) { mine().hunt = { day, time: e.time }; store(); }
    title.textContent = e.medal === 'finished' ? 'The sky is whole again' : `${e.medal[0].toUpperCase()}${e.medal.slice(1)} medal`;
    text.textContent = 'All twelve stars are home. Tomorrow they fall somewhere else.';
    rows([['Your time', formatTime(e.time)], ['Best today', formatTime(Math.min(best, e.time))], ['Gold', clock(game.medals.gold)], ['Silver', clock(game.medals.silver)], ['Bronze', clock(game.medals.bronze)]]);
    next.textContent = 'Again';
    next.onclick = () => start('hunt');
  } else if (game.kind === 'race') {
    title.textContent = e.reached ? (e.place === 1 ? 'You won the race' : `${nth(e.place)} place`) : `Out in ${nth(e.place)} place`;
    text.textContent = e.reached ? (e.place === 1 ? 'The whole village cheers for you.' : 'You are one of the three who reached the finish.') : 'You were the last one at the gate. Drift through the corners and save the boost for the metres before a gate.';
    if (closeCall(e)) text.textContent = closeCall(e);
    if (!records.race || e.place < records.race) { records.race = e.place; store(); }
    rows([['Rivals', LEVELS[settings.level]], ['Time', formatTime(e.time)], ['Best place', nth(records.race)]]);
    next.textContent = 'Race again';
    const again = mode;
    next.onclick = () => { if (again === 'eve-race') lineUp(home); else start('race'); };
  } else if (mode === 'duel') {
    const won = e.time < rival.time;
    const lap = { time: e.time, trace: game.trace, valley: world.valley.id };
    if (!mine().ghost || e.time < mine().ghost.time) { mine().ghost = lap; store(); }
    title.textContent = won ? `You beat ${rival.name}` : `${rival.name} was faster`;
    text.textContent = won ? `Send your lap back and see if ${rival.name} can answer.` : 'Try again, or send your lap back all the same.';
    $('versus').hidden = false;
    $('versus-me').textContent = formatTime(e.time);
    $('versus-name').textContent = rival.name;
    $('versus-rival').textContent = formatTime(rival.time);
    $('versus-me').parentElement.classList.toggle('win', won);
    $('versus-rival').parentElement.classList.toggle('win', !won);
    rows([['Difference', `${won ? '−' : '+'}${Math.abs(e.time - rival.time).toFixed(3)} s`]]);
    duel.offer(lap, { label: 'Send my lap back', main: won, askName: !settings.name });
    next.textContent = 'Try again';
    next.onclick = () => start('duel');
  } else {
    const old = mine().ghost?.time;
    if (e.better) { mine().ghost = { time: e.time, trace: game.trace, valley: world.valley.id }; store(); }
    title.textContent = !old ? 'First lap saved' : e.better ? 'New best lap' : 'The ghost was faster';
    text.textContent = e.better ? 'Send this lap to a friend. Your ghost drives beside them.' : 'Try again: your best lap drives beside you.';
    rows([['Your lap', formatTime(e.time)], ['Best lap', formatTime(mine().ghost.time)], ...(old ? [['Difference', `${e.time < old ? '−' : '+'}${Math.abs(e.time - old).toFixed(2)} s`]] : [])]);
    duel.offer(mine().ghost, { label: e.better ? 'Challenge a friend' : 'Send my best lap', main: e.better });
    next.textContent = 'Next lap';
    next.onclick = () => start('ghost');
  }
  setTimeout(() => { if (screen === 'play' && game.done) show('done'); }, game.kind === 'hunt' && e.home ? 2600 : 1500);
}

function handle(e) {
  sound.event(e);
  if (['deliver', 'gift', 'finish'].includes(e.type)) track(e);
  if (['pick', 'deliver', 'spill', 'reset'].includes(e.type)) findWay();
  if (e.type === 'pick') hud.say(e.count === CARRY ? 'Sleigh is full. Off to the village tree!' : `Star on board, ${e.count} of ${CARRY}`, 'gold');
  else if (e.type === 'spill') { hud.say('A star fell off!', 'red'); }
  else if (e.type === 'deliver') {
    home = e.home;
    aurora = home === STARS;
    world.stars.launch(e.stars.length);
    const many = e.stars.length === 1 ? 'one star' : `${e.stars.length} stars`;
    const more = game.team && e.left ? `${e.left} more until new ones fall` : '';
    if (game.team && !e.mine) hud.say(`${e.name} brought ${many} home`, 'gold', more); else hud.say(`${many[0].toUpperCase()}${many.slice(1)} back in the sky`, 'gold', more);
  } else if (e.type === 'wave') {
    home = 0;
    aurora = false;
    findWay();
    sound.play('calm');
    hud.say('The sky is full!', 'gold', 'Twelve new stars are falling');
  } else if (e.type === 'count') hud.count(String(e.n));
  else if (e.type === 'go') hud.count('Go!');
  else if (e.type === 'out' && e.id !== 0) {
    if (chased) { chased = false; sound.event({ type: 'safe' }); hud.say('Safe!', 'green', `${e.name} is out, ${e.left} left`); } else hud.say(`${e.name} is out, ${e.left} left`);
  } else if (e.type === 'slide') {
    if (game.racers[0].dist < game.avalanche.from + 45) hud.say('Avalanche!', 'red', `Keep to the ${e.side > 0 ? 'right' : 'left'}`);
  } else if (e.type === 'buried') {
    sound.event(e);
    if (e.mine) { world.shake = 0.8; hud.say('Caught by the avalanche!', 'red'); }
  } else if (e.type === 'wind') { if (!game.chase && performance.now() - windSaid > 9000) { windSaid = performance.now(); hud.say('Slipstream!', '', 'Pull out and pass'); } sound.event(e); }
  else if (e.type === 'gift') {
    world.burst(e.gift);
    if (e.mine) hud.say(e.gift.kind === 'gold' ? 'The golden present!' : e.gift.kind === 'turbo' ? 'Full boost!' : e.gift.kind === 'rush' ? 'Three seconds of speed!' : e.thrown ? 'Snowball on its way!' : 'Nobody in reach: some boost instead', 'gold');
  } else if (e.type === 'splat') {
    world.splat(e.racer.sleigh);
    if (e.mine) { world.shake = 0.7; hud.say('Hit by a snowball!', 'red'); }
  } else if (e.type === 'left') hud.say(e.stars ? `${e.name} left` : `${e.name} left, a computer driver takes over`);
  else if (e.type === 'table') { if (screen === 'done') showTable(); }
  else if (e.type === 'reset') { world.snap(game.player); }
  else if (e.type === 'finish') finish(e);
}

const thumbs = (wish) => (input.touch && game.kind !== 'hunt' ? steady(game.player, game.racers[0].dist, wish) : wish);

/** Says why nothing happens: no boost left, or a thumb that waits for the sleigh to start by itself. */
let pressed = false;
let waiting = 0;
function explain(wish, p) {
  if (wish.boost && !pressed && p.tank < 0.02) hud.say('Boost is empty. Crystals and presents fill it.');
  pressed = wish.boost;
  if (!input.touch || auto || game.done || waiting < 0) return;
  if (wish.gas) waiting = -1; else if (!(game.time < 0) && (waiting += 1 / 120) > 2) { waiting = -1; hud.say('Hold Gas to drive'); }
}

/** How loud the avalanche is here, 0 to 1. */
function rumbling() {
  const { avalanche: a } = game;
  if (!a?.active || screen !== 'play') return 0;
  return a.weight * Math.min(1, a.time / 2) * (a.time > 5.5 ? 0.35 : 1) * Math.max(0, 1 - Math.abs(a.from - game.racers[0].dist) / 260);
}

let wayAge = 0;
const loop = new FixedLoop({
  step(dt) {
    if (['menu', 'room', 'invite'].includes(screen) || !game) return;
    for (const s of game.sleighs) s.before = { x: s.x, y: s.y, z: s.z, h: s.h };
    const wish = screen === 'play' && !game.done ? (auto ? game.auto() : thumbs(input.read())) : { ...REST, brake: game.kind === 'hunt' ? 1 : 0 };
    if (game.done && game.player.speed < 0.5) wish.brake = 0;
    game.step(dt, wish);
    const p = game.player;
    explain(wish, p);
    if (p.landed) { p.landedNow = 1; if (p.landed > 0.4) world.shake = Math.max(world.shake, 0.45); }
    if (p.landed > 0.25) track({ type: 'flight' });
    if (p.clean) { sound.event({ type: 'clean' }); hud.say('Clean landing!', 'gold', '+20% boost'); }
    if (game.chase) chased = true;
    if (p.released) {
      track({ type: 'drift', level: p.released }); sound.event({ type: 'push' }); hud.say(p.released === 2 ? 'Perfect drift!' : 'Drift push'); }
    if (p.hit > 5 * PACE) { world.shake = Math.min(1, p.hit / (14 * PACE)); sound.event({ type: 'hit' }); }
    if (game.events.length) for (const e of game.events.splice(0)) handle(e);
  },
  render(alpha, dt, elapsed) {
    if (!game) return;
    fps.frame(elapsed);
    // Before the drawing: another size empties the canvas, and an empty one must never be seen.
    if (screen === 'play' && !document.hidden) pace.frame(elapsed);
    if (screen === 'play' && !mapOpen && (wayAge += dt) > 0.4) { wayAge = 0; findWay(); }
    const still = screen === 'pause' && mode !== 'net';
    world.draw(game, still ? 1 : alpha, still ? 0 : dt, { screen: screen === 'room' ? 'menu' : screen, home, aurora, way });
    if (screen === 'play') hud.update(game, home, world.yaw, way);
    if (mapOpen && mode === 'net') hud.map.drawLarge(game, home, way);
    const p = game.player;
    sound.update(dt, { speed: Math.abs(p.speed), slip: p.slip, air: p.air, playing: screen === 'play', drums: Boolean(screen === 'play' && !game.done && game.chase), rumble: rumbling() });
  },
});

// Too slow: first fewer pixels, then simpler shadows. Only "Auto" may go from High to Low; High stays as it was chosen.
let heavy = false; // "Auto" takes Low from the next game on
const pace = new Pace({
  slower() {
    if (settings.quality === 'high') return false;
    if (settings.quality === 'auto' && world.quality === 'high' && world.step > 0) heavy = true;
    return world.slower();
  },
  back: () => { heavy = false; world.back(2); },
});
const fps = new Fps($('fps'));

function applyQuality() {
  const small = matchMedia('(pointer: coarse)').matches;
  world.setQuality(settings.quality === 'auto' ? (small || settings.weak ? 'low' : 'high') : settings.quality);
  document.body.classList.toggle('lite', world.quality === 'low');
  pace.reset();
}

function fillMenu() {
  for (const b of document.querySelectorAll('[data-valley]')) b.setAttribute('aria-pressed', b.dataset.valley === settings.valley);
  $('set-level').textContent = `Rivals: ${LEVELS[settings.level]}`;
  $('set-quality').textContent = `Graphics: ${QUALITY[settings.quality]}`;
  $('set-fps').textContent = `FPS: ${settings.fps ? 'on' : 'off'}`;
  $('set-full').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen';
  $('set-sound').textContent = `Sound: ${settings.muted ? 'off' : 'on'}`;
  fillTasks();
  const paint = missions.paints.find((p) => p.name === settings.paint) ?? PAINTS[0];
  $('set-paint').textContent = `Sleigh: ${paint.name}`;
  $('set-paint').disabled = missions.paints.length < 2;
  if (world.color !== paint.color) { world.color = paint.color; world.paint(); }
  $('best-eve').textContent = records.eve === null ? 'Collect, then race' : `Best: ${records.eve} stars`;
  $('best-hunt').textContent = mine().hunt.day === String(daySeed()) ? `Today: ${formatTime(mine().hunt.time)}` : 'New places every day';
  $('best-race').textContent = records.race ? `Best: ${nth(records.race)} place` : 'Eight sleighs, three finish';
  $('best-ghost').textContent = mine().ghost ? `Best: ${formatTime(mine().ghost.time)}` : 'Against your own best lap';
}

const turn = (key, list) => { const names = Object.keys(list); settings[key] = names[(names.indexOf(settings[key]) + 1) % names.length]; save('settings', settings); fillMenu(); };
const mute = () => { settings.muted = !settings.muted; save('settings', settings); sound.wake(); sound.setMuted(settings.muted); fillMenu(); };
const pause = () => {
  if (mapOpen) { openMap(false); return; }
  if (screen === 'play' && !game.done) { loop.paused = mode !== 'net'; $('restart').hidden = mode === 'net'; fillTasks(); show('pause'); } else if (screen === 'pause') { loop.paused = false; show('play'); }
};

function act(name) {
  if (name === 'mute') mute();
  else if (name === 'map') { if (screen === 'play' && !game.done) openMap(!mapOpen); }
  else if (name === 'pause') pause();
  else if (name === 'reset' && screen === 'play' && !game.done && !(game.time < 0)) game.reset();
  else if (name === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); }
}

/** The letters are worth a short wait, not more: signs and maps are painted with them once. */
function letters() {
  const link = $('fonts');
  const there = link.media === 'all' ? Promise.resolve() : new Promise((ok) => link.addEventListener('load', ok, { once: true }));
  return Promise.race([there.then(() => document.fonts.load('700 58px "Grenze Gotisch"')), new Promise((ok) => setTimeout(ok, 2500))]).catch(() => {});
}

async function boot() {
  let pictures;
  try {
    const assets = await loadAssets((share) => { $('bar').style.transform = `scaleX(${share * 0.9})`; loading.step(); });
    await letters();
    if (!VALLEY_NAMES[settings.valley]) settings.valley = 'star';
    const valley = new Valley(settings.valley);
    network = new Network(valley);
    lands[valley.id] = { valley, network };
    world = new World($('view'), valley, assets);
    pictures = assets.pictures;
    hud = new Hud(valley);
  } catch (error) {
    console.error(error);
    loading.fault(error.network ? 'Some files of the game did not arrive. Please check your connection and try again.'
      : 'The game could not start. It needs a browser with WebGL 2 and a graphics card that is switched on; trying again often helps.');
    return;
  }
  loading.done();
  applyQuality();
  world.warm();
  input = new Input($('touch'), act, () => screen === 'play');
  for (const b of document.querySelectorAll('[data-start]')) b.onclick = () => start(b.dataset.start);
  for (const b of document.querySelectorAll('[data-valley]')) b.onclick = () => { settings.valley = b.dataset.valley; save('settings', settings); toMenu(); };
  $('set-level').onclick = () => turn('level', LEVELS);
  $('set-quality').onclick = () => { settings.weak = heavy = false; turn('quality', QUALITY); applyQuality(); world.warm(); };
  $('set-sound').onclick = mute;
  $('set-fps').onclick = () => { settings.fps = !settings.fps; save('settings', settings); fps.show(settings.fps); fillMenu(); };
  $('set-full').hidden = !document.fullscreenEnabled;
  $('set-full').onclick = () => act('full');
  document.addEventListener('fullscreenchange', fillMenu);
  fps.show(settings.fps);
  $('set-paint').onclick = () => { const names = missions.paints.map((p) => p.name); settings.paint = names[(names.indexOf(settings.paint) + 1) % names.length]; save('settings', settings); fillMenu(); };
  for (const id of ['mapbox', 'bigbox']) $(id).onclick = () => act('map');
  $('resume').onclick = $('pause').onclick = pause;
  $('restart').onclick = () => (mode === 'eve-race' ? lineUp(home) : start(mode));
  for (const id of ['quit', 'leave']) {
    $(id).onclick = () => {
      if (mode !== 'net') { toMenu(); return; }
      // Leaving a race that still runs leaves the room, so that a computer driver can take over.
      if (!game.done) { lobby.leave(); toMenu(); return; }
      if (lobby.isHost && game.settled) lobby.link.send({ t: 'lobby' });
      openRoom();
    };
  }
  lobby = new Lobby({
    touch: () => input.touch, valley: () => settings.valley, valleys: VALLEY_NAMES,
    levels: LEVELS, name: () => settings.name, saveName: (name) => { settings.name = name; save('settings', settings); },
    onStart: startOnline,
    onMessage: (m) => { if (mode === 'net') game.hear(m, seats); },
    onRoom: (room) => { if (mode === 'net') { game.setPeople(lobby.isHost, (seat) => room.players.some((p) => p.id === seats[seat])); if (screen === 'done') showTable(); } else showRoomValley(room); },
    onLost: () => { if (mode === 'net') { toMenu(); show('room'); } },
  });
  duel = new Duel({
    name: () => settings.name, touch: () => input.touch,
    saveName: (name) => { settings.name = $('player-name').value = name; save('settings', settings); },
  });
  $('invite-leave').onclick = () => toMenu();
  addEventListener('hashchange', openDuel);
  $('play-friends').onclick = () => openRoom();
  $('room-leave').onclick = () => { lobby.leave(); show('menu'); };
  // Follows the canvas itself; that also catches the turn of a phone and address bars that come and go.
  new ResizeObserver(() => { world.resize(); world.again(); }).observe($('view'));
  document.addEventListener('visibilitychange', () => { lobby.link?.send({ t: 'away', away: document.hidden }); if (document.hidden) { if (screen === 'play') pause(); sound.sleep(); } else if (sound.ctx) sound.wake(); });
  $('view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); location.reload(); });
  const invited = new URLSearchParams(location.search).get('room');
  if (invited) openRoom(invited); else if (!await openDuel()) toMenu();
  loop.start();
}

// For the checks in tools/check.
globalThis.STARFALL = { get game() { return game; }, get world() { return world; }, get screen() { return screen; }, get lobby() { return lobby; }, get way() { return way; }, get missions() { return missions; }, act, start, lineUp, toMenu, loop, set auto(v) { auto = v; }, set home(v) { home = v; } };

boot();
