// Kleine Hilfen zum Bauen von Oberflaechen ohne Framework.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  const late = {};
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value' || k === 'checked' || k === 'selected') late[k] = v;
    else if (k === 'disabled') el.disabled = true;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  for (const [k, v] of Object.entries(late)) el[k] = v;
  return el;
}

const PATHS = {
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.8"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-3.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 3.5M20 20v-4h-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  cart: '<path d="M3 4h2.5l2 11h10l2-8H7"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 14v4M8 20h8"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 0 1 2-2h8"/>',
  share: '<path d="M12 4v11M8 8l4-4 4 4M6 13v6h12v-6"/>',
  edit: '<path d="M5 19l1-4L16.5 4.5a2 2 0 0 1 3 3L9 18z"/>',
  archive: '<rect x="4" y="5" width="16" height="4" rx="1"/><path d="M6 9v10h12V9M10 13h4"/>',
  // Dashboard (Kacheln anpassen): Reihenfolge (up/down), Sichtbarkeit (eye/eye-off) und seit dem Dashboard-
  // Redesign (Auftrag 29.11.2026) zusaetzlich: Akzent-Icons je Kachel (flame, coin; "calendar" fuer das
  // Wochenraster gibt es oben schon) und ein Drag-Griff (grip) zum Umsortieren per Drag-and-Drop.
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  eye: '<path d="M2 12S5.5 5 12 5s10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  'eye-off': '<path d="M3 3l18 18M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a15.6 15.6 0 0 1-3 3.9M6.5 6.7C4 8.5 2 12 2 12s3.5 7 10 7c1.4 0 2.6-.2 3.7-.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  // Einkaufszettel (F28): Zutat dauerhaft ignorieren ("verboten"-Kreis)
  ban: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  flame: '<path d="M12 3C8 8 6 11 6 14C6 18 9 21 12 21C15 21 18 18 18 14C18 11 16 8 12 3Z"/><path d="M12 10c-1 2-1.6 3.3-1.6 4.6"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M14.5 9a4 4 0 1 0 0 6"/><path d="M8.5 10.5h4M8.5 13.5h4"/>',
  grip: '<circle cx="9" cy="6" r="1.3" fill="currentColor"/><circle cx="9" cy="12" r="1.3" fill="currentColor"/><circle cx="9" cy="18" r="1.3" fill="currentColor"/><circle cx="15" cy="6" r="1.3" fill="currentColor"/><circle cx="15" cy="12" r="1.3" fill="currentColor"/><circle cx="15" cy="18" r="1.3" fill="currentColor"/>',
  // Gericht-Kategorie-Icons statt Fotos (core/dishIcon.js, Urheberrecht im oeffentlichen Repo): je ein
  // einfaches, wiedererkennbares Symbol im selben minimalistischen Strich-Stil wie die obigen Icons.
  huhn: '<ellipse cx="13" cy="9" rx="6" ry="5" transform="rotate(35 13 9)"/><path d="M8.5 13.5L6 19a1.5 1.5 0 0 0 2 2l1-3"/>',
  fisch: '<ellipse cx="10" cy="12" rx="7" ry="4"/><path d="M17 9l4 3-4 3z"/><circle cx="7" cy="12" r=".8" fill="currentColor"/>',
  fleisch: '<rect x="5" y="8" width="14" height="9" rx="4" transform="rotate(-10 12 12)"/><path d="M9 10l2 6M13 9l2 6" transform="rotate(-10 12 12)"/>',
  nudeln: '<path d="M4 8c2 2 0 4 2 6s0 4 2 6"/><path d="M10 8c2 2 0 4 2 6s0 4 2 6"/><path d="M16 8c2 2 0 4 2 6s0 4 2 6"/>',
  suppe: '<circle cx="12" cy="14" r="7"/><path d="M9.5 12.5C9.5 11.5 10.7 11 12 11C13.3 11 14.5 11.5 14.5 12.5C14.5 13.5 13.3 14 12 14C10.7 14 9.5 14.5 9.5 15.5"/><path d="M8.5 6c0 1-1 1-1 2M12 5c0 1-1 1-1 2M15.5 6c0 1-1 1-1 2"/>',
  salat: '<circle cx="12" cy="14" r="7"/><path d="M8 13c1-2 2-3 4-3M12 13c1-2.5 2-3.5 4-2.5M9 15.5c1.5-.5 2.5 0 3 1"/>',
  kuchen: '<rect x="4" y="13" width="16" height="7" rx="2"/><path d="M4 16h16"/><path d="M9 13V9M12 13V8M15 13V9"/><circle cx="12" cy="5.5" r="1.2" fill="currentColor"/>',
  gemuese: '<path d="M12 9c3 0 5 2 5 5 0 4-3 7-5 7s-5-3-5-7c0-3 2-5 5-5z"/><path d="M12 9V5M12 6l-2-2M12 6l2-2"/>',
  reis: '<circle cx="12" cy="14" r="7"/><path d="M8.5 12.5h1M11 11.5h1M13.5 12.5h1M9.5 15h1M12 15.5h1M14.5 14.5h1"/>',
  beilage: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',
  essen: '<path d="M7 3v5M9.5 3v5M12 3v5M9.5 8v13"/><path d="M16 3c0 2.5-1.5 3.5-1.5 6s1.5 2.5 1.5 2.5v9.5"/>',
  // Zubereitungsdauer (F29)
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
};
export function icon(name, size = 22, cls = '') {
  const span = document.createElement('span');
  span.className = cls ? `ico ${cls}` : 'ico';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${PATHS[name] || ''}</svg>`;
  return span;
}

export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
export const sortDE = (list, key = (x) => x) => list.slice().sort((a, b) => key(a).localeCompare(key(b), 'de'));
