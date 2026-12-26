// Everything that is drawn. Reads the game, never changes it.

import * as THREE from 'three';
import { clamp, damp, lerp, lerpAngle, wrapAngle } from '../core/math.js';
import { textOf } from '../sim/rivals.js';
import { PACE } from '../sim/sleigh.js';
import { Airflow, burst, Guide, Presents, Shards, Snowfall, splat, Spray, Stars, Tracks, markTrail } from './effects.js';
import { buildGround } from './ground.js';
import { Pipeline } from './pipeline.js';
import { placeRocks } from './rocks.js';
import { Sky } from './sky.js';
import { Snowslide } from './snowslide.js';
import { Fleet } from './sleighs.js';
import { plantTrees } from './trees.js';
import { glowSprite, Village } from './village.js';

// What is given up when frames take too long: share of the pixels, shadows. None of it builds new programs for the
// graphics card: that would stop the picture for a second or more in the middle of a race.
const LOW = [[1, true], [0.8, true], [0.65, true], [0.65, false], [0.5, false]];
const HIGH = [[1, 2], [1, true], [0.82, true], [0.67, true], [0.55, false]];
// The shadow picture: half its side, how far before the player its middle lies, its pixels, and how far round the
// middle trees and rocks throw shadows. `far` is for "High": shadows stand long before the sleigh gets there.
const NEAR = { half: 48, ahead: 18, size: 2048, reach: 68 };
const FAR = { half: 120, ahead: 80, size: 4096, reach: 150 };

const COLORS = ['#b8202c', '#2f7d4f', '#3a63b5', '#c9ced8', '#c4762a', '#6b3fa0', '#d3b04a', '#2b8b93'];

export class World {
  constructor(canvas, valley, assets) {
    const { pictures } = assets;
    this.pictures = pictures;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#101a35', 0.0031);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 3200);
    this.clock = { value: 0 };
    const sprite = (this.sprite = glowSprite());
    this.scene.add(new THREE.HemisphereLight('#7f9ae0', '#39476e', 1.15));
    this.sun = new THREE.DirectionalLight('#b9ccff', 1.75);
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 10, far: 260 });
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);
    this.lantern = new THREE.PointLight('#ffb366', 13, 24, 1.6);
    this.scene.add(this.lantern);

    this.sky = new Sky(this.scene, pictures['sky-milkyway']);
    this.sky.addMountains(this.scene, pictures.mountains);
    this.village = new Village(this.scene, valley, pictures, this.clock, sprite);
    this.lands = {};
    this.useValley(valley);
    this.color = COLORS[0];
    this.fleet = new Fleet(this.scene, 8, assets);
    this.paint();
    this.ghost = new Fleet(this.scene, 1, assets, true);
    this.ghost.tint(0, '#9fc4ff');
    this.ghost.show(0);
    this.tracks = new Tracks(this.scene, 8);
    this.spray = new Spray(this.scene, sprite);
    this.snow = new Snowfall(this.scene, sprite, 3200);
    this.stars = new Stars(this.scene, sprite);
    this.shards = new Shards(this.scene);
    this.guide = new Guide(this.scene, sprite);
    this.airflow = new Airflow(this.scene);
    this.slide = new Snowslide(this.scene);
    this.presents = new Presents(this.scene, pictures.gifts);
    this.shownHome = 0;
    this.aurora = 0;
    this.shake = 0;
    this.blur = 0;
    this.eye = new THREE.Vector3(0, 12, 60);
    this.look = new THREE.Vector3(0, 6, 0);
    this.yaw = 0;
    this.pipeline = new Pipeline(this.renderer, this.scene, this.camera, { samples: 4 });
    this.setQuality('high');
  }

  /** Ground, trees, rocks and trail of a valley. Sky and village are the same everywhere; a valley seen once is kept. */
  useValley(valley) {
    const { pictures } = this;
    const land = (this.lands[valley.id] ??= (() => {
      const group = new THREE.Group();
      const ground = buildGround(group, valley, pictures.cliff, this.village.lampData);
      const { lights, poles, arches } = markTrail(group, valley, this.sprite);
      this.scene.add(group);
      return { group, ground, lights, arches, poles, fields: [...plantTrees(group, valley.trees, pictures, this.clock), ...placeRocks(group, valley.rocks, pictures.cliff), poles] };
    })());
    for (const { group } of Object.values(this.lands)) group.visible = group === land.group;
    this.valley = valley;
    this.ground = land.ground;
    this.trailLights = land.lights;
    this.fields = land.fields;
    this.seen = null;
    if (!this.quality) return;
    this.tracks.clear();
    for (const part of [land.ground, ...land.fields]) part.setLow(this.quality === 'low');
    this.trailLights.uniforms.uTall.value = this.renderer.domElement.height * 0.87;
    this.warm();
  }

  /** Online everybody has the colour of their seat; alone the player drives the chosen colour. */
  paint(racers) {
    COLORS.forEach((_, i) => {
      const seat = racers?.[i]?.seat;
      if (seat !== undefined) { this.fleet.tint(i, COLORS[seat], seat === 0); return; }
      // A rival who has the colour of the player gets the red sleigh.
      const color = i === 0 ? this.color : COLORS[i] === this.color ? COLORS[0] : COLORS[i];
      this.fleet.tint(i, color, color === COLORS[0]);
    });
  }

  setQuality(id) {
    const low = id === 'low';
    this.quality = id;
    this.step = 0;
    this.renderer.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    for (const part of [...Object.values(this.lands).flatMap((l) => [l.ground, ...l.fields]), this.fleet, this.ghost, this.slide]) part.setLow(low);
    this.snow.setCount(low ? 1200 : 3200);
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    this.#apply();
  }

  /** One step to a lighter picture; false when there is none. */
  slower() {
    if (this.step >= LOW.length - 1) return false;
    this.step++;
    this.#apply();
    return true;
  }

  /** The last `n` steps back. */
  back(n) { this.step = Math.max(0, this.step - n); this.#apply(); }

  #apply() {
    const own = globalThis.devicePixelRatio || 1;
    const [share, shadow] = (this.quality === 'low' ? LOW : HIGH)[this.step];
    this.ratio = this.quality === 'low' ? Math.min(own, 1) * share : Math.min(own, 1.6) * share;
    this.#shade(shadow);
    this.resize();
  }

  /** Without shadows the shadow picture is emptied once and then left alone. Switching the light itself would rebuild every program. */
  #shade(on) {
    const { shadow } = this.sun;
    const box = (this.box = on === 2 ? FAR : NEAR);
    const size = this.quality === 'low' ? 1024 : box.size;
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.setScalar(size);
      shadow.map?.dispose();
      shadow.map = null;
    }
    const { half } = box;
    Object.assign(shadow.camera, { left: -half, right: half, top: half, bottom: -half }, on ? { near: 10, far: 300 } : { near: 9000, far: 9001 });
    shadow.camera.updateProjectionMatrix();
    this.renderer.shadowMap.autoUpdate = !!on;
    this.renderer.shadowMap.needsUpdate = true;
    this.seen = null;
  }

  /** The scene to the screen, in the way of the chosen quality. */
  #show(dt) {
    if (this.quality === 'low') {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    } else {
      this.pipeline.grade.uniforms.uBlur.value = this.blur;
      this.pipeline.render(dt);
    }
  }

  /** Pictures go to the graphics card and programs are built while the loading screen still stands. */
  warm() {
    for (const p of Object.values(this.pictures)) this.renderer.initTexture(p);
    // One picture with everything in it, also what is hidden now: programs are only complete once they were used.
    const hidden = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    this.#show(0);
    for (const o of hidden) o.visible = false;
  }

  resize() {
    // The size of the canvas itself: after a turn of the phone the window may still give the old one.
    const { clientWidth, clientHeight } = this.renderer.domElement;
    const [w, h] = [clientWidth || innerWidth, clientHeight || innerHeight];
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.pipeline.setSize(w, h, this.ratio);
    this.pipeline.grade.uniforms.uAspect.value = w / h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.seen = null;
  }

  /** Straight behind the player, without a swing. */
  snap(sleigh) {
    this.yaw = sleigh.h;
    this.jump = true;
    this.tracks.clear();
  }

  /** The last picture once more, at once: a new size has emptied the canvas. */
  again() { if (this.last) this.draw(this.last[0], this.last[1], 0, this.last[2]); }

  draw(game, alpha, dt, view) {
    const { screen, home, aurora, way } = view;
    this.last = [game, alpha, view];
    const time = (this.clock.value += dt);
    this.shownHome = home < this.shownHome ? home : damp(this.shownHome, home, 0.9, dt);
    this.aurora = damp(this.aurora, aurora ? 1 : 0, 0.5, dt);
    this.sky.update(time, this.shownHome / 12, this.aurora);
    this.village.update(time, dt, home, this.camera);

    const racers = game.racers ?? [{ id: 0, sleigh: game.player }];
    let me = null;
    this.fleet.show(racers.length);
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const s = r?.sleigh;
      if (!s || (r.out && r.id !== 0)) { this.fleet.set(i, { x: 0, y: -80, z: 0, h: 0, speed: 0, air: 1 }, this.valley, dt); continue; }
      const b = s.before ?? s;
      const pose = { x: lerp(b.x, s.x, alpha), y: lerp(b.y, s.y, alpha), z: lerp(b.z, s.z, alpha), h: lerpAngle(b.h, s.h, alpha), steer: s.steer, speed: Math.abs(s.speed), air: s.air, vy: s.vy };
      if (i === 0) me = pose;
      this.fleet.set(i, pose, this.valley, dt);
      if (screen !== 'menu') this.tracks.lay(i, pose, this.valley);
      this.#throwSnow(s, pose, dt, i === 0);
    }
    this.fleet.commit();
    const g = game.ghostAt?.();
    // Before a duel the rival waits beside the player.
    if (g && screen === 'invite') { g[0] += Math.cos(me.h) * 3 + Math.sin(me.h) * 7; g[2] += Math.cos(me.h) * 7 - Math.sin(me.h) * 3; g[1] = this.valley.heightAt(g[0], g[2]); }
    this.ghost.show(g && (game.time > 0 || screen === 'invite') ? 1 : 0);
    this.#nameOthers(game, screen, g);
    if (g) {
      const speed = this.ghostLast ? Math.hypot(g[0] - this.ghostLast[0], g[2] - this.ghostLast[2]) / Math.max(dt, 0.001) : 0;
      this.ghost.set(0, { x: g[0], y: g[1], z: g[2], h: g[3], speed: Math.min(30, speed), air: 0 }, this.valley, dt);
      this.ghost.commit();
      this.ghostLast = g;
    }
    this.stars.update(time, dt, game.stars, me, this.spray);
    this.shards.update(time, game.shards);
    this.presents.update(time, game, this.spray);
    this.slide.update(time, game.avalanche, this.valley);
    const { avalanche } = game;
    if (avalanche?.active && avalanche.time < 5 && Math.abs(avalanche.from - racers[0].dist) < 160) this.shake = Math.max(this.shake, 0.32);
    this.airflow.update(time, game.racers?.[0], me);
    this.guide.update(time, screen === 'play' || screen === 'pause' ? way : null, this.valley);
    this.spray.update(dt);
    this.snow.uniforms.uTime.value = time;
    this.trailLights.uniforms.uTime.value = time;

    this.#film(game, me, dt, screen, time);
    this.lantern.position.set(me.x + Math.sin(me.h) * 2.4, me.y + 2.1, me.z + Math.cos(me.h) * 2.4);
    this.sun.target.position.set(me.x + Math.sin(me.h) * this.box.ahead, me.y, me.z + Math.cos(me.h) * this.box.ahead);
    if (screen === 'menu') this.sun.target.position.set(0, 0, 0);
    this.sun.position.copy(this.sun.target.position).add(new THREE.Vector3(62, 88, -54));
    this.#cull();

    const tall = this.renderer.domElement.height;
    for (const u of [this.slide.uniforms, this.guide.uniforms, this.snow.uniforms, this.spray.uniforms, this.village.bulbs.uniforms, this.trailLights.uniforms]) u.uTall.value = tall * 0.87;
    this.#show(dt);
  }

  /** Chooses the trees, rocks and poles in view, whenever the camera has moved or turned a little. */
  #cull() {
    const { x, z } = this.camera.position;
    const ahead = this.camera.getWorldDirection(new THREE.Vector3());
    const yaw = Math.atan2(ahead.x, ahead.z);
    const wide = Math.atan(Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect);
    const { seen } = this;
    if (seen && Math.hypot(x - seen.x, z - seen.z) < 2 && Math.abs(wrapAngle(yaw - seen.yaw)) < 0.05 && Math.abs(wide - seen.wide) < 0.04) return;
    this.seen = { x, z, yaw, wide };
    // Wider than the picture, so that nothing is missing at the edge until the next choice.
    const view = { x, z, sin: Math.sin(yaw), cos: Math.cos(yaw), half: Math.cos(Math.min(1.5, wide + 0.15)), sx: this.sun.target.position.x, sz: this.sun.target.position.z, reach: this.box.reach };
    for (const f of this.fields) f.update(view);
  }

  /** Picture from the side at the moment the player reaches the finish: `{ src, line }`, `line` the place of the nose, 0 to 1. */
  photo(game) {
    const { valley, camera, renderer } = this;
    const land = this.lands[valley.id];
    const [me] = game.racers;
    game.racers.forEach((r, i) => { if (!r.out) this.fleet.set(i, { ...r.sleigh, speed: Math.abs(r.sleigh.speed) }, valley, 0); });
    this.fleet.commit();
    const { x: w, y: h } = renderer.getSize(new THREE.Vector2());
    const wide = Math.min(w, (h * 16) / 9);
    const high = (wide * 9) / 16;
    const kept = [camera.position.clone(), camera.quaternion.clone(), camera.fov];
    // Beside the trail, high enough to see one sleigh behind the other. The arch and the poles would stand in the way.
    const middle = valley.trail(me.dist + 1.9);
    const from = valley.trail(me.dist + 1.9, -12);
    const y = valley.heightAt(middle.x, middle.z);
    camera.position.set(from.x, Math.max(y + 4.6, valley.heightAt(from.x, from.z) + 1.6), from.z);
    camera.lookAt(middle.x, y + 1.1, middle.z);
    camera.fov = (Math.atan(((7.4 / 12.7) * (w / wide)) / camera.aspect) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const away = [...land.arches, land.lights, land.poles.near, land.poles.far, this.airflow.mesh].filter((o) => o.visible);
    for (const o of away) o.visible = false;
    this.seen = null;
    this.#cull();
    const { blur } = this;
    this.blur = 0;
    this.#show(0);
    this.blur = blur;
    const picture = document.createElement('canvas');
    [picture.width, picture.height] = [640, 360];
    const k = renderer.domElement.width / w;
    picture.getContext('2d').drawImage(renderer.domElement, ((w - wide) / 2) * k, ((h - high) / 2) * k, wide * k, high * k, 0, 0, 640, 360);
    const nose = new THREE.Vector3(me.sleigh.x + Math.sin(me.sleigh.h) * 5, y + 1.3, me.sleigh.z + Math.cos(me.sleigh.h) * 5).project(camera);
    for (const o of away) o.visible = true;
    camera.position.copy(kept[0]);
    camera.quaternion.copy(kept[1]);
    camera.fov = kept[2];
    camera.updateProjectionMatrix();
    this.seen = null;
    return { src: picture.toDataURL('image/jpeg', 0.86), line: 0.5 + (nose.x / 2) * (w / wide) };
  }

  burst(gift) { burst(this.spray, gift); }

  splat(sleigh) { splat(this.spray, sleigh); }

  /** Names over the sleighs of other people online, over the ghost of a friend, and over the two nearest rivals. */
  #nameOthers(game, screen, ghost) {
    this.tags ??= Array.from({ length: 8 }, () => { const e = document.getElementById('names').appendChild(document.createElement('span')); e.append(document.createElement('b'), document.createElement('small')); return e; });
    const me = game.player;
    const list = [];
    if (screen === 'play') {
      if (game.online) list.push(...game.racers.filter((r) => r.id && r.human && !r.out).map((r) => ({ ...r, reach: 90 })));
      // While the ghost is inside the player's own sleigh, its name would look like the player's.
      else if (ghost && game.ghost.name) { if (game.time > 0 && Math.hypot(ghost[0] - me.x, ghost[2] - me.z) > 3) list.push({ name: game.ghost.name, reach: 90, sleigh: { x: ghost[0], y: ghost[1], z: ghost[2] } }); }
      else if (game.kind === 'race') for (const r of game.racers) if (r.id && !r.out && r.dist > game.racers[0].dist + 3) list.push({ name: r.name, text: textOf(r.name), color: COLORS[r.id], reach: 52, sleigh: r.sleigh });
    }
    let shown = list.map((r) => {
      const at = new THREE.Vector3(r.sleigh.x, r.sleigh.y + 2.7, r.sleigh.z);
      const far = at.distanceTo(this.camera.position);
      at.project(this.camera);
      return { ...r, far, x: ((at.x + 1) / 2) * innerWidth, y: ((1 - at.y) / 2) * innerHeight, seen: at.z < 1 && far < r.reach && Math.abs(at.x) < 1.05 };
    }).filter((r) => r.seen);
    if (!game.online && game.kind === 'race') {
      // Two at most, and none on top of the other.
      shown.sort((a, b) => a.far - b.far);
      shown = shown.filter((r, i) => i === 0 || (i === 1 && (Math.abs(r.x - shown[0].x) > 150 || Math.abs(r.y - shown[0].y) > 46)));
    }
    this.tags.forEach((tag, i) => {
      const r = shown[i];
      if (tag.hidden === Boolean(r)) tag.hidden = !r;
      if (!r) return;
      const [name, text] = tag.children;
      if (name.textContent !== r.name) name.textContent = r.name;
      if (text.textContent !== (r.text ?? '')) text.textContent = r.text ?? '';
      if (tag.dataset.color !== (r.color ?? '')) { tag.dataset.color = r.color ?? ''; tag.style.borderColor = r.color ?? 'transparent'; }
      tag.style.transform = `translate(${r.x}px, ${r.y}px) translate(-50%, -100%) scale(${Math.max(0.65, 1 - r.far / 160)})`;
    });
  }

  #throwSnow(s, pose, dt, mine) {
    if (pose.air > 0) return;
    if (s.landedNow) {
      for (let k = 0; k < (mine ? 26 : 8); k++) { const a = Math.random() * 6.28; this.spray.emit(pose.x + Math.cos(a), pose.y + 0.2, pose.z + Math.sin(a), Math.cos(a) * 5, 2 + Math.random() * 3, Math.sin(a) * 5, { size: 0.9 }); }
      s.landedNow = 0;
    }
    const rate = (Math.max(0, pose.speed / PACE - 6) * 0.6 + Math.abs(s.slip) * 5) * (mine ? 1 : 0.35);
    s.puff = (s.puff ?? 0) + rate * dt;
    while (s.puff > 1) {
      s.puff--;
      const side = Math.random() < 0.5 ? -0.6 : 0.6;
      const [sin, cos] = [Math.sin(pose.h), Math.cos(pose.h)];
      const back = -1.2 - Math.random() * 0.6;
      const push = -s.slip * 0.4 + side * 1.6;
      const hot = s.push > 0 || s.boosting;
      this.spray.emit(pose.x + sin * back + cos * side, pose.y + 0.15, pose.z + cos * back - sin * side, s.vx * 0.35 + cos * push, 1.4 + Math.random() * 1.8, s.vz * 0.35 - sin * push, { life: 0.5 + Math.random() * 0.4, size: 0.5 + Math.random() * 0.5, color: hot && Math.random() < 0.6 ? [2.4, 1.3, 0.45] : undefined });
    }
  }

  #film(game, me, dt, screen, time) {
    const { eye, look } = this;
    let fov = 60;
    if (screen === 'menu') {
      const a = time * 0.045 + 2.6;
      eye.set(Math.sin(a) * 31, 7.5, Math.cos(a) * 31);
      look.set(-Math.sin(a) * 12, 13.5, -Math.cos(a) * 12);
      this.blur = 0;
    } else {
      const s = game.player;
      const fast = clamp(me.speed / (36 * PACE), 0, 1);
      // Follows the way the sleigh really goes, so a drift is seen from the side.
      const course = me.speed > 5 * PACE && !(s.speed < 0) ? Math.atan2(s.vx, s.vz) : me.h;
      const goal = lerpAngle(me.h, course, 0.45);
      this.yaw = this.jump ? me.h : lerpAngle(this.yaw, goal, 1 - Math.exp(-5.5 * dt));
      const narrow = this.camera.aspect < 1 ? 1.35 : 1;
      const back = (7.6 + fast * 1.6) * narrow;
      const want = new THREE.Vector3(me.x - Math.sin(this.yaw) * back, me.y + 3.9 * narrow, me.z - Math.cos(this.yaw) * back);
      want.y = Math.max(want.y, this.valley.heightAt(want.x, want.z) + 1.7);
      eye.x = want.x;
      eye.z = want.z;
      eye.y = this.jump ? want.y : damp(eye.y, want.y, 9, dt);
      this.shake = Math.max(0, this.shake - dt * 2.4);
      const q = this.shake ** 2 * 0.5;
      const target = new THREE.Vector3(me.x + Math.sin(this.yaw) * 9, me.y + 3.5, me.z + Math.cos(this.yaw) * 9);
      if (this.jump) look.copy(target); else { look.x = target.x; look.z = target.z; look.y = damp(look.y, target.y, 9, dt); }
      look.x += (Math.random() - 0.5) * q;
      look.y += (Math.random() - 0.5) * q;
      const hot = s.boosting || s.push > 0;
      fov = 58 + fast * 12 + (hot ? 7 : 0);
      this.blur = damp(this.blur, hot ? 0.13 : fast * 0.035, 5, dt);
      this.jump = false;
    }
    if (screen === 'done' && game.home === 12) { eye.y += 1.5; look.y += 6; }
    this.camera.fov = damp(this.camera.fov, fov, 4, dt);
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(eye);
    this.camera.lookAt(look);
  }
}
