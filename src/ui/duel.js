// Sending a ghost lap to a friend: name, link, and the note under the buttons.

import { cleanName, packLap } from '../sim/duel.js';

const $ = (id) => document.getElementById(id);

export class Duel {
  /** @param hooks name (get), saveName, touch (get) */
  constructor(hooks) {
    this.hooks = hooks;
    this.lap = null;
    $('duel-name').oninput = () => { hooks.saveName(this.name); this.#prepare(); };
    $('duel-send').onclick = () => this.#send();
    $('duel-link').onfocus = () => $('duel-link').select();
  }

  get name() { return cleanName($('duel-name').value); }

  /** Offers to send this lap; `main` makes it the first choice of the panel. Without a lap the offer goes away. */
  offer(lap, { label = 'Challenge a friend', main = true, askName = true } = {}) {
    this.lap = lap;
    $('duel-box').hidden = !lap;
    $('next').classList.toggle('main', !lap || !main);
    $('duel-send').classList.toggle('main', main);
    if (!lap) return;
    $('duel-name').value = this.hooks.name();
    $('duel-name').parentElement.hidden = !askName;
    $('duel-send').textContent = label;
    this.#prepare();
  }

  // Ready before the click: phones only open their share menu right after a touch.
  #prepare() {
    $('duel-note').textContent = '';
    $('duel-link').hidden = true;
    this.url = packLap({ ...this.lap, name: this.name }).then((text) => text && `${location.origin}${location.pathname}#lap=${text}`);
  }

  async #send() {
    const say = (text) => { $('duel-note').textContent = text; };
    const url = await this.url.catch(() => null);
    if (!url) { say('This lap is too long for a link.'); return; }
    if (this.hooks.touch() && navigator.share) {
      try { await navigator.share({ title: 'Starfall Sleigh', text: `${this.name} challenges you to a sleigh lap!`, url }); say('Challenge sent.'); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); say('Link copied. Send it to your friend.'); } catch {
      $('duel-link').hidden = false;
      $('duel-link').value = url;
      say('Copy this link and send it to your friend.');
    }
  }
}
