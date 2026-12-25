// The room screen: open or enter a room, see who is there, start.

import { createRoom, Link, roomsAvailable } from '../net/room.js';

const $ = (id) => document.getElementById(id);
const WHY = { missing: 'There is no room with this code.', full: 'This room is full.', lost: 'The connection was lost. Press Join to go back to your room.' };
export const SEAT_COLORS = ['#ff5562', '#4fc07d', '#6f9bff', '#e6eaf2', '#f0a050', '#b083e8', '#f0d36a', '#4fc9d2'];

export class Lobby {
  /** @param hooks touch (get), valley (get), valleys, levels, name (get), saveName, onStart(message, lobby), onMessage, onRoom, onLost */
  constructor(hooks) {
    this.hooks = hooks;
    this.room = null;
    $('player-name').value = hooks.name();
    $('player-name').onchange = () => hooks.saveName(this.name);
    $('room-create').onclick = () => this.#create();
    $('room-form').onsubmit = (e) => { e.preventDefault(); this.join($('room-code').value); };
    $('room-start').onclick = () => this.start();
    $('room-level').onclick = () => { const names = Object.keys(hooks.levels); this.link?.send({ t: 'level', level: names[(names.indexOf(this.room.level) + 1) % names.length] }); };
    $('room-valley').onclick = () => { const names = Object.keys(hooks.valleys); this.link?.send({ t: 'valley', valley: names[(names.indexOf(this.room.valley) + 1) % names.length] }); };
    for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => this.link?.send({ t: 'mode', mode: b.dataset.mode });
    $('room-copy').onclick = async () => {
      const url = `${location.origin}${location.pathname}?room=${this.link.code}`;
      if (hooks.touch() && navigator.share) {
        try { await navigator.share({ title: 'Starfall Sleigh', text: `${this.name} invites you to a sleigh race!`, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      try { await navigator.clipboard.writeText(url); $('room-copy').textContent = 'Link copied'; } catch {
        // Some browsers forbid the clipboard: then the link stands there to be copied by hand.
        $('room-link').hidden = false;
        $('room-link').value = url;
        $('room-link').select();
        $('room-copy').textContent = 'Copy the link below';
      }
    };
    $('room-link').onfocus = () => $('room-link').select();
    addEventListener('offline', () => this.link?.lose());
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
    if (m.t === 'room') {
      // Whoever opens a room brings the valley they play in.
      if (!this.room && m.host === this.link.id && m.players.length === 1 && m.valley !== this.hooks.valley()) this.link.send({ t: 'valley', valley: this.hooks.valley() });
      this.room = m; this.#busy(false); this.#paint(); this.hooks.onRoom(m); } else if (m.t === 'start') this.hooks.onStart(m);
    else if (m.t === 'closed') {
      if (m.why === 'lost') $('room-code').value = this.link.code;
      this.link = this.room = null; this.#busy(false); this.#paint(); this.#say(WHY[m.why]); this.hooks.onLost(); } else this.hooks.onMessage(m);
  }

  #busy(on) { for (const id of ['room-create', 'room-join']) $(id).disabled = on; }

  #say(text) { $('room-note').textContent = text; }

  #paint() {
    const { room } = this;
    $('room-door').hidden = Boolean(room);
    $('room-inside').hidden = !room;
    if (!room) { $('room-link').hidden = true; $('room-copy').textContent = 'Send invitation link'; return; }
    $('room-letters').textContent = this.link.code;
    $('room-players').replaceChildren(...room.players.map((p, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--seat', SEAT_COLORS[i]);
      li.textContent = `${p.name}${p.id === this.link.id ? ' (you)' : ''}${p.id === room.host ? ', host' : ''}`;
      return li;
    }));
    const free = 8 - room.players.length;
    const stars = room.mode === 'stars';
    for (const b of document.querySelectorAll('[data-mode]')) { b.disabled = !this.isHost || room.phase === 'race'; b.setAttribute('aria-pressed', b.dataset.mode === room.mode); }
    $('room-hint').textContent = room.phase === 'race' ? 'A game is running. You are in the next one.' : stars ? 'Three minutes, one sky: every star counts for all of you.' : this.isHost ? `${free ? `Computer drivers take the ${free} free ${free === 1 ? 'place' : 'places'}.` : 'All places are taken.'}` : 'The host starts the race.';
    $('room-start').hidden = !this.isHost || room.phase === 'race';
    $('room-start').textContent = stars ? 'Start together' : 'Start the race';
    $('room-level').hidden = stars;
    $('room-valley').disabled = $('room-level').disabled = !this.isHost || room.phase === 'race';
    $('room-valley').textContent = `Valley: ${this.hooks.valleys[room.valley]}`;
    $('room-level').textContent = `Computer drivers: ${this.hooks.levels[room.level]}`;
  }
}
