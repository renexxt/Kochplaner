// Auswahl-Blatt zum Aendern des Gerichts an einem Tag (F03) oder der Beilage (F26): Suche ueber alle aktiven,
// fertigen Gerichte des jeweiligen Typs. Ein zweiter Aufruf mit typ:'beilage' bedient die Beilage getrennt vom
// Hauptgericht (eigener Pool, eigenes Wuerfeln/Tauschen); die Dialog-Huelle (Suche, Liste, Neu-wuerfeln-Knopf,
// Testids) ist fuer beide Typen dieselbe, weil nie beide gleichzeitig offen sind.
import { h, icon, clear } from './dom.js';
import { collate, cmpStr, nameKey } from '../core/parse.js';
import { formatDE, weekDays } from '../core/dates.js';
import { deNum } from '../core/format.js';
import { kcalAnzeige } from '../core/kcal.js';
import { ratingStats } from '../core/ratings.js';

export function openChooser(app, index, overlay, { typ = 'hauptgericht' } = {}) {
  const S = app.state;
  const beilage = typ === 'beilage';
  const slot = S.slots[index];
  const currentId = beilage ? slot.beilage_id : slot.gericht_id;
  const wd = weekDays(S.startIso)[index];
  const stats = ratingStats(S.norm);
  const ids = new Set(beilage ? app.selectableBeilage() : app.selectable());
  const dishes = S.norm.gerichte.filter((g) => ids.has(g.id)).sort((a, b) => cmpStr(collate(a.name), collate(b.name)) || cmpStr(a.id, b.id));
  let q = '';
  const list = h('ul', { class: 'choices', 'data-testid': 'chooser-liste' });
  const close = () => { overlay.classList.remove('open'); clear(overlay); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const waehlen = (id) => { if (beilage) app.chooseBeilage(index, id); else app.chooseDish(index, id); close(); };

  function renderList() {
    clear(list);
    const terms = nameKey(q).split(' ').filter(Boolean);
    const hits = dishes.filter((g) => {
      const hay = nameKey(g.name + ' ' + g.tags.join(' '));
      return terms.every((t) => hay.includes(t));
    });
    // "Keine Beilage" ist bei der Beilage ein dauerhaft gueltiger Zustand (anders als beim Hauptgericht, D53) und
    // steht deshalb immer oben in der Liste, auch waehrend einer Suche.
    if (beilage) {
      list.append(h('li', {}, h('button', {
        class: 'choice' + (currentId ? '' : ' current'), 'data-testid': 'choice-keine-beilage',
        onclick: () => waehlen(null),
      }, h('span', { class: 'choice-name' }, 'Keine Beilage'), h('span', { class: 'choice-meta' }, 'Nur das Hauptgericht an diesem Tag'))));
    }
    if (dishes.length === 0) {
      list.append(h('li', { class: 'empty' }, beilage
        ? 'Es gibt noch keine Beilagen-Gerichte (Typ „Beilage“), die man auswählen kann. Lege unter „Gerichte“ eines an.'
        : 'Es gibt noch keine Gerichte, die man auswählen kann. Lege unter „Gerichte“ eines an oder lass es von Claude eintragen.'));
    } else if (hits.length === 0) {
      list.append(h('li', { class: 'empty', 'data-testid': 'chooser-leer' }, 'Kein Gericht gefunden. Versuche einen anderen Suchbegriff.'));
    }
    for (const g of hits) {
      const st = stats.get(g.id);
      list.append(h('li', {}, h('button', {
        class: 'choice' + (g.id === currentId ? ' current' : ''), 'data-testid': 'choice-' + g.id, 'data-id': g.id,
        onclick: () => waehlen(g.id),
      },
      h('span', { class: 'choice-name' }, g.name, g.favorit ? h('span', { class: 'badge fav' }, '★ Favorit') : null, g.nie_wieder ? h('span', { class: 'badge nie' }, 'nie wieder') : null),
      h('span', { class: 'choice-meta' }, [kcalAnzeige(g, S.norm.lebensmittel, S.norm.richtgewichte).text, g.tags.length ? g.tags.join(', ') : null, st ? `Ø ${deNum(st.durchschnitt, 1)} (${st.anzahl})` : null].filter(Boolean).join(' · ')),
      )));
    }
  }

  const search = h('input', {
    type: 'search', placeholder: 'Suche nach Name oder Tag', 'aria-label': 'Suche', 'data-testid': 'chooser-suche', autocomplete: 'off', enterkeyhint: 'search',
    oninput: (e) => { q = e.target.value; renderList(); },
  });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': beilage ? 'Beilage auswählen' : 'Gericht auswählen', 'data-testid': 'chooser' },
    h('div', { class: 'sheet-head' },
      h('div', {}, h('div', { class: 'sheet-title' }, beilage ? 'Beilage auswählen' : 'Gericht auswählen'), h('div', { class: 'sheet-sub' }, `${wd.wochentag}, ${formatDE(slot.datum)}`)),
      h('button', { class: 'icon-btn', 'aria-label': 'Schließen', 'data-testid': 'chooser-schliessen', onclick: close }, icon('close'))),
    h('div', { class: 'sheet-tools' },
      h('label', { class: 'search' }, icon('search', 18), search),
      h('div', { class: 'row' },
        h('button', {
          class: 'btn', 'data-testid': 'chooser-wuerfeln', disabled: slot.fixiert, title: 'Nur diesen Tag neu würfeln',
          'aria-label': beilage ? 'Beilage neu würfeln, nur dieser Tag' : 'Neu würfeln, nur dieser Tag',
          onclick: () => { if (beilage ? app.rerollBeilage(index) : app.reroll(index)) close(); },
        }, icon('dice', 18), 'Neu würfeln'))),
    list);
  const backdrop = h('div', { class: 'backdrop', onclick: close });
  clear(overlay);
  overlay.append(backdrop, sheet);
  overlay.classList.add('open');
  document.addEventListener('keydown', onKey);
  renderList();
  setTimeout(() => search.focus({ preventScroll: true }), 50);
  return { close };
}
