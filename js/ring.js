// The light on whatever the old man is talking about: a ring laid over it, which closes in on it and then
// breathes. It is no part of the thing itself, so no shape a button is cut to can cut its ring off, and a
// browser that darkens pages by itself leaves the ring as bright as it is.

export class Rings {
  constructor(el) { this.el = el; this.all = []; this.frame = 0; }

  // where(): the thing's place on the screen, { left, top, right, bottom }, or null while it isn't to be seen.
  add(where, look) {
    const el = document.createElement('i');
    el.className = `ring ${look}`;
    this.all.push({ el, where, at: null });
    this.place();
    this.el.append(el);
    if (!this.frame) this.frame = requestAnimationFrame(() => this.follow());
  }

  clear() {
    this.all = [];
    this.el.replaceChildren();
    cancelAnimationFrame(this.frame); this.frame = 0;
  }

  // Things move: a sheet drops in or is scrolled, the screen turns, the scenery is leant in on.
  follow() {
    this.place();
    this.frame = this.all.length ? requestAnimationFrame(() => this.follow()) : 0;
  }
  place() {
    for (const r of this.all) {
      const b = r.where(), at = b ? [b.left, b.top, b.right - b.left, b.bottom - b.top].map(v => `${Math.round(v)}px`) : [];
      if (String(at) === r.at) continue;
      r.at = String(at);
      r.el.hidden = !b;
      if (b) [r.el.style.left, r.el.style.top, r.el.style.width, r.el.style.height] = at;
    }
  }
}

// Where something is on the page, unless it isn't shown on this screen or is scrolled out of its sheet.
export function placeOf(el) {
  const r = el.getBoundingClientRect(), sheet = el.closest('dialog');
  if (r.width < 12 || r.height < 12) return null;
  if (sheet) {
    const s = sheet.getBoundingClientRect(), mid = (r.top + r.bottom) / 2;
    if (mid < s.top || mid > s.bottom) return null;
  }
  return r;
}
