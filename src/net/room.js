// Connection to a room on the server.

const base = () => new URL('api/rooms', location.href);

/** Rooms exist only on the game's own address, not where just the files are served. */
export async function roomsAvailable() {
  try {
    const answer = await fetch(base(), { signal: AbortSignal.timeout(6000) });
    return answer.ok && (await answer.json()).rooms === true;
  } catch { return false; }
}

export async function createRoom() {
  const answer = await fetch(base(), { method: 'POST' });
  if (!answer.ok) throw new Error('No free room');
  return (await answer.json()).code;
}

export class Link {
  /** @param on called with every message; `{ t: 'closed', why }` is the last one */
  constructor(code, name, on) {
    this.code = code;
    this.on = on;
    this.id = null;
    const url = new URL(`api/rooms/${code}`, location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    this.socket = new WebSocket(url);
    let why = 'lost';
    this.socket.onopen = () => this.send({ t: 'name', name });
    this.socket.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'you') this.id = m.id;
      if (m.t === 'refused') why = m.why;
      on(m);
    };
    this.socket.onclose = () => { if (!this.closed) on({ t: 'closed', why }); this.closed = true; };
  }

  send = (m) => { if (this.socket.readyState === 1) this.socket.send(JSON.stringify(m)); };

  /** The network is gone. The browser itself may need minutes to notice. */
  lose() { if (this.closed) return; this.close(); this.on({ t: 'closed', why: 'lost' }); }

  close() { this.closed = true; this.socket.close(); }
}
