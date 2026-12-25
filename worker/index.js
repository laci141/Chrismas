// Rooms for up to eight players. A room only passes messages on: every player computes their own sleigh, and
// one of them, the host, also drives the empty places and says who is out. Nothing is kept once all have left.

import { DurableObject } from 'cloudflare:workers';

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so no words
const PLACES = 8;
const LEVELS = ['relaxed', 'keen', 'fierce'];
const VALLEYS = ['star', 'lake'];
const MODES = ['race', 'stars'];
const WHAT = ['pick', 'lose', 'home'];
const CODE = /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    // Only pages from this address may use the rooms.
    const origin = request.headers.get('Origin');
    if (origin && new URL(origin).host !== url.host) return new Response('Forbidden', { status: 403 });
    if (url.pathname === '/api/rooms' && request.method === 'GET') return Response.json({ rooms: true });
    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      for (let i = 0; i < 6; i++) {
        const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');
        if (await env.ROOMS.getByName(code).claim()) return Response.json({ code });
      }
      return new Response('No free room', { status: 503 });
    }
    const code = url.pathname.match(/^\/api\/rooms\/([A-Z]{4})$/)?.[1];
    if (!code || !CODE.test(code)) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    return env.ROOMS.getByName(code).fetch(request);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => { this.room = (await ctx.storage.get('room')) ?? null; });
    this.pace = new Map();
  }

  /** Opens the room under this code, unless somebody already uses it. */
  async claim() {
    if (this.room) return false;
    await this.#keep({ phase: 'lobby', level: 'keen', valley: 'star', mode: 'race', next: 1, host: null, seats: [] });
    await this.ctx.storage.setAlarm(Date.now() + 120_000);
    return true;
  }

  async #keep(room) { this.room = room; await this.ctx.storage.put('room', room); }

  /** Closes the room when nobody is in it. */
  async alarm() {
    if (this.ctx.getWebSockets().length) return;
    this.room = null;
    await this.ctx.storage.deleteAll();
  }

  async fetch() {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    const refuse = !this.room ? 'missing' : this.#players().length >= PLACES ? 'full' : null;
    if (refuse) {
      server.send(JSON.stringify({ t: 'refused', why: refuse }));
      server.close(4000, refuse);
      return new Response(null, { status: 101, webSocket: client });
    }
    const id = this.room.next;
    server.serializeAttachment({ id, name: `Player ${id}`, away: false });
    await this.#keep({ ...this.room, next: id + 1, host: this.room.host ?? id });
    server.send(JSON.stringify({ t: 'you', id }));
    this.#tell();
    return new Response(null, { status: 101, webSocket: client });
  }

  #players() { return this.ctx.getWebSockets().map((ws) => ({ ws, ...ws.deserializeAttachment() })).filter((p) => p.id && p.ws.readyState === 1).sort((a, b) => a.id - b.id); }

  #send(message, except = null) {
    const text = JSON.stringify(message);
    for (const p of this.#players()) if (p.ws !== except) try { p.ws.send(text); } catch { /* it is leaving */ }
  }

  #tell() {
    const { phase, level, valley = 'star', mode = 'race', host, seats } = this.room; // rooms from before the second valley have none
    this.#send({ t: 'room', phase, level, valley, mode, host, seats, players: this.#players().map(({ id, name, away }) => ({ id, name, away })) });
  }

  /** The host has to be somebody whose page is visible, because hidden pages stand still. */
  async #chooseHost() {
    const players = this.#players();
    const racing = this.room.phase === 'race' ? players.filter((p) => this.room.seats.includes(p.id)) : players;
    const now = players.find((p) => p.id === this.room.host);
    if (now && !now.away && racing.includes(now)) return;
    const next = racing.find((p) => !p.away) ?? now ?? players[0];
    if (next && next.id !== this.room.host) await this.#keep({ ...this.room, host: next.id });
  }

  async webSocketMessage(ws, data) {
    const me = ws.deserializeAttachment();
    if (!me || !this.room || typeof data !== 'string' || data.length > 3000) return;
    // Nobody needs more than 25 messages a second.
    const second = Math.floor(Date.now() / 1000);
    const pace = this.pace.get(me.id);
    if (pace?.second === second) { if (++pace.n > 60) return; } else this.pace.set(me.id, { second, n: 1 });
    let m;
    try { m = JSON.parse(data); } catch { return; }
    const host = me.id === this.room.host;
    if (m?.t === 's' && Array.isArray(m.s)) this.#send({ t: 's', id: me.id, s: m.s }, ws);
    else if (m?.t === 'ai' && host && Array.isArray(m.list)) this.#send({ t: 'ai', list: m.list }, ws);
    else if (m?.t === 'out' && host && Number.isInteger(m.seat)) this.#send({ t: 'out', seat: m.seat, cut: m.cut }, ws);
    else if (m?.t === 'fin' && Number.isInteger(m.seat) && Number.isFinite(m.time) && (host || this.room.seats[m.seat] === me.id)) this.#send({ t: 'fin', seat: m.seat, time: m.time }, ws);
    else if ((m?.t === 'gift' || m?.t === 'ball') && Number.isInteger(m.seat) && (host || this.room.seats[m.seat] === me.id)) {
      if (m.t === 'gift' && Number.isInteger(m.gift)) this.#send({ t: 'gift', seat: m.seat, gift: m.gift }, ws);
      if (m.t === 'ball' && Number.isInteger(m.to)) this.#send({ t: 'ball', seat: m.seat, to: m.to }, ws);
    } else if (m?.t === 'name' && typeof m.name === 'string') {
      const name = m.name.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 12);
      if (name) { ws.serializeAttachment({ ...me, name }); this.#tell(); }
    } else if (m?.t === 'away') {
      ws.serializeAttachment({ ...me, away: Boolean(m.away) });
      await this.#chooseHost();
      this.#tell();
    } else if (m?.t === 'star' && WHAT.includes(m.what) && Number.isInteger(m.wave) && Array.isArray(m.ids) && m.ids.length <= 12 && m.ids.every((i) => Number.isInteger(i) && i >= 0 && i < 12)) {
      this.#send({ t: 'star', id: me.id, what: m.what, wave: m.wave, ids: m.ids }, ws);
    } else if (m?.t === 'mode' && host && this.room.phase !== 'race' && MODES.includes(m.mode)) { await this.#keep({ ...this.room, mode: m.mode }); this.#tell(); } else if (m?.t === 'valley' && host && this.room.phase !== 'race' && VALLEYS.includes(m.valley)) { await this.#keep({ ...this.room, valley: m.valley }); this.#tell(); } else if (m?.t === 'level' && host && LEVELS.includes(m.level)) { await this.#keep({ ...this.room, level: m.level }); this.#tell(); } else if (m?.t === 'start' && host) {
      const seats = this.#players().map((p) => p.id);
      await this.#keep({ ...this.room, phase: 'race', seats });
      this.#tell();
      this.#send({ t: 'start', seed: crypto.getRandomValues(new Uint32Array(1))[0], level: this.room.level, valley: this.room.valley ?? 'star', mode: this.room.mode ?? 'race', seats });
    } else if (m?.t === 'lobby' && host) { await this.#keep({ ...this.room, phase: 'lobby', seats: [] }); this.#tell(); }
  }

  async #gone(ws) {
    const me = ws.deserializeAttachment();
    if (!me || !this.room) return;
    ws.serializeAttachment(null);
    this.pace.delete(me.id);
    const left = this.#players();
    if (!left.length) {
      await this.#keep({ ...this.room, phase: 'lobby', seats: [], host: null });
      await this.ctx.storage.setAlarm(Date.now() + 60_000);
      return;
    }
    await this.#chooseHost();
    if (!left.some((p) => p.id === this.room.host)) await this.#keep({ ...this.room, host: left[0].id });
    this.#tell();
  }

  async webSocketClose(ws) { await this.#gone(ws); }

  async webSocketError(ws) { await this.#gone(ws); }
}
