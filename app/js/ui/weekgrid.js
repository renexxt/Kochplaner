// Kompaktes Wochenraster (F27): "wie so ein Kalender" - 7 Tage als Grid, im Kleinformat nur Wochentag, Datum und
// Gerichtname(n), ohne Zusatzinfos (Portionen, kcal, Fixiert-Status zeigt nur die grosse Tageskachel). Folgt den
// 7 Tagen des gewaehlten Startdatums wie die bestehende Tagesliste, nicht zwingend Montag-bis-Sonntag: Die App
// unterstuetzt laut F01 ein frei waehlbares Startdatum (z. B. "Mi-Mi"); ein erzwungenes Mo-So-Raster wuerde Tage
// ausserhalb der echten Planwoche zeigen oder echte Plantage verstecken. Tippen auf einen Tag scrollt zur
// bestehenden, grossen Tageskachel und setzt den Fokus dorthin (fuer Tastatur/Screenreader und zum Testen).
import { h, clear } from './dom.js';
import { weekDays } from '../core/dates.js';
import { compactMeal } from '../core/format.js';

export function weekGrid(app, { listEl }) {
  const S = app.state;
  const grid = h('div', {
    class: 'week-grid', role: 'group', 'data-testid': 'wochenraster',
    'aria-label': 'Wochenübersicht im Kleinformat, Tag antippen springt zur Tagesansicht',
  });

  function jumpTo(i) {
    const el = listEl.querySelector(`[data-testid="day-${i}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  }

  function render() {
    clear(grid);
    const dish = (id) => S.norm.gerichte.find((g) => g.id === id) || null;
    const days = weekDays(S.startIso);
    S.slots.forEach((slot, i) => {
      const g = dish(slot.gericht_id);
      const bg = dish(slot.beilage_id);
      const d = days[i];
      const tagNr = slot.datum.slice(8, 10);
      grid.append(h('button', {
        type: 'button', class: 'week-cell' + (slot.datum === app.today() ? ' heute' : ''), 'data-testid': `wochenraster-tag-${i}`,
        'aria-label': `${d.wochentag}, ${d.anzeige.slice(3)}: ${compactMeal(g && g.name, bg && bg.name)}. Zu diesem Tag springen.`,
        onclick: () => jumpTo(i),
      }, h('span', { class: 'wg-wd' }, d.kurz + ' ' + tagNr), h('span', { class: 'wg-tag' }, compactMeal(g && g.name, bg && bg.name))));
    });
  }

  render();
  return { el: grid, update: render };
}
