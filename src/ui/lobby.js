// The room screen: open or enter a room, see who is there, start.

import { createRoom, Link, roomsAvailable } from '../net/room.js';

const $ = (id) => document.getElementById(id);
const WHY = { missing: 'There is no room with this code.', full: 'This room is full.', lost: 'The connection was lost.' };
export const SEAT_COLORS = ['#ff5562', '#4fc07d', '#6f9bff', '#e6eaf2', '#f0a050', '#b083e8', '#f0d36a', '#4fc9d2'];

export class Lobby {
  /** @param hooks levels, name (get), saveName, onStart(message, lobby), onMessage, onRoom, onLost */
  constructor(hooks) {
    this.hooks = hooks;
    this.room = null;
    $('player-name').value = hooks.name();
    $('player-name').onchange = () => hooks.saveName(this.name);
    $('room-create').onclick = () => this.#create();
    $('room-form').onsubmit = (e) => { e.preventDefault(); this.join($('room-code').value); };
    $('room-start').onclick = () => this.start();
    $('room-level').onclick = () => { const names = Object.keys(hooks.levels); this.link?.send({ t: 'level', level: names[(names.indexOf(this.room.level) + 1) % names.length] }); };
    $('room-copy').onclick = async () => {
      const url = `${location.origin}${location.pathname}?room=${this.link.code}`;
      try { await navigator.clipboard.writeText(url); $('room-copy').textContent = 'Link copied'; } catch { $('room-copy').textContent = url; }
    };
  }

  get name() { return $('player-name').value.trim().slice(0, 12) || 'Player'; }

  get isHost() { return Boolean(this.link) && this.room?.host === this.link.id; }

  /** Name of every seat of the race that is running. */
  people(seats) { return seats.map((id) => this.room?.players.find((p) => p.id === id)?.name ?? 'Player'); }

  async open(code) {
    this.#say('');
    this.#paint();
    if (this.link) return;
    this.#busy(true);
    const ready = await roomsAvailable();
    this.#busy(!ready);
    if (!ready) this.#say('Online rooms only work on the game’s own web address, and this page is not it, or the server cannot be reached.');
    else if (code) this.join(code);
  }

  async #create() {
    this.#busy(true);
    try { this.join(await createRoom()); } catch { this.#say('A room could not be opened. Please try again.'); this.#busy(false); }
  }

  join(text) {
    const code = String(text).toUpperCase().replace(/[^A-Z]/g, '');
    if (code.length !== 4) { this.#say('A code has four letters.'); return; }
    this.leave();
    this.#busy(true);
    this.#say('');
    this.hooks.saveName(this.name);
    this.link = new Link(code, this.name, (m) => this.#hear(m));
  }

  start() { if (this.isHost) this.link.send({ t: 'start' }); }

  leave() {
    this.link?.close();
    this.link = this.room = null;
    this.#busy(false);
    this.#paint();
  }

  #hear(m) {
    if (m.t === 'room') { this.room = m; this.#busy(false); this.#paint(); this.hooks.onRoom(m); } else if (m.t === 'start') this.hooks.onStart(m);
    else if (m.t === 'closed') { this.link = this.room = null; this.#busy(false); this.#paint(); this.#say(WHY[m.why]); this.hooks.onLost(); } else this.hooks.onMessage(m);
  }

  #busy(on) { for (const id of ['room-create', 'room-join']) $(id).disabled = on; }

  #say(text) { $('room-note').textContent = text; }

  #paint() {
    const { room } = this;
    $('room-door').hidden = Boolean(room);
    $('room-inside').hidden = !room;
    if (!room) return;
    $('room-letters').textContent = this.link.code;
    $('room-players').replaceChildren(...room.players.map((p, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--seat', SEAT_COLORS[i]);
      li.textContent = `${p.name}${p.id === this.link.id ? ' (you)' : ''}${p.id === room.host ? ', host' : ''}`;
      return li;
    }));
    const free = 8 - room.players.length;
    $('room-hint').textContent = room.phase === 'race' ? 'A race is running. You are in the next one.' : this.isHost ? `${free ? `Computer drivers take the ${free} free ${free === 1 ? 'place' : 'places'}.` : 'All places are taken.'}` : 'The host starts the race.';
    $('room-start').hidden = !this.isHost || room.phase === 'race';
    $('room-level').disabled = !this.isHost;
    $('room-level').textContent = `Computer drivers: ${this.hooks.levels[room.level]}`;
  }
}
