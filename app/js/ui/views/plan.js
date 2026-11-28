// Plan-Ansicht (F01 bis F05, F10, F22, F26, F27): Startdatum, Wochenraster, 7 Tage mit Hauptgericht und Beilage,
// Shuffle, Tag aendern, fixieren, Portionen, Zubereitung, Bewerten
import { h, icon, clear } from '../dom.js';
import { weekDays, formatDE, addDays } from '../../core/dates.js';
import { kcalTag } from '../../core/kcal.js';
import { ratingStats } from '../../core/ratings.js';
import { deNum, stars } from '../../core/format.js';
import { openChooser } from '../chooser.js';
import { weekGrid } from '../weekgrid.js';
import { MIN_PORTIONEN, MAX_PORTIONEN } from '../../core/plan.js';

// Platzhalter fuer kcalTag, wenn es (noch) kein Hauptgericht gibt, aber schon eine Beilage (z. B. nach "Beilage
// würfeln" ohne vorheriges Hauptgericht): kcal_pro_portion bleibt null, "zusammen" damit immer null (siehe kcal.js).
const KEIN_GERICHT = { kcal_pro_portion: null, basis_portionen: 1, zutaten: [] };

const STATUS = {
  leer: '', ok: 'Gespeichert', wartet: 'Änderung wird gleich gespeichert …', speichert: 'Speichert …',
  fehler: 'Nicht gespeichert', offline: 'Offline: nicht gespeichert',
};

export function planView(app, { overlay, setupNeeded, go }) {
  const S = app.state;
  const drafts = new Map();
  const root = h('div', { class: 'view plan' });
  if (!S.setup) { root.append(setupNeeded()); return { el: root }; }

  const startInput = h('input', {
    type: 'date', id: 'startdatum', value: S.startIso, 'data-testid': 'plan-start', 'aria-label': 'Startdatum',
    onchange: (e) => { if (!app.setStart(e.target.value)) e.target.value = S.startIso; },
  });
  const rangeEl = h('p', { class: 'range', 'data-testid': 'plan-bereich' });
  const shuffleDiaetBtn = h('button', { class: 'btn primary', 'data-testid': 'btn-shuffle-diaet', onclick: () => app.shuffleAll('diaet') }, icon('dice', 20), h('span', {}, 'Diät würfeln'));
  const shuffleAlleBtn = h('button', { class: 'btn primary', 'data-testid': 'btn-shuffle-alle', 'data-tour': 'shuffle', onclick: () => app.shuffleAll('alle') }, icon('dice', 20), h('span', {}, 'Alle würfeln'));
  const shuffleLeckerBtn = h('button', { class: 'btn primary', 'data-testid': 'btn-shuffle-lecker', onclick: () => app.shuffleAll('lecker') }, icon('dice', 20), h('span', {}, 'Lecker würfeln'));
  // Beilage (F26): eigene, deutlich kleinere Zeile statt eines vierten Feldes in shuffle-row (die drei Knoepfe dort
  // teilen sich die Breite schon knapp auf iPhone) und bewusst nur ein Modus (kein Diaet/Alle/Lecker fuer Beilagen).
  const shuffleBeilageBtn = h('button', { class: 'btn quiet', 'data-testid': 'btn-shuffle-beilage', onclick: () => app.shuffleAllBeilage() }, icon('dice', 18), h('span', {}, 'Beilagen würfeln'));
  const statusEl = h('p', { class: 'plan-status', 'data-testid': 'plan-status', role: 'status' });
  const warnEl = h('div', { 'data-testid': 'plan-warnung' });
  const listEl = h('ol', { class: 'days', 'data-testid': 'plan-tage' });
  const grid = weekGrid(app, { listEl });

  root.append(
    h('section', { class: 'card start', 'data-tour': 'start' },
      h('label', { for: 'startdatum', class: 'lbl' }, 'Startdatum'),
      h('div', { class: 'row' }, startInput, h('button', { class: 'btn quiet', 'aria-label': 'Heute als Start', 'data-testid': 'start-heute', onclick: () => { app.setStart(app.today()); } }, 'Heute')),
      rangeEl),
    h('section', { class: 'card week-grid-card' }, h('h2', {}, 'Woche auf einen Blick'), grid.el),
    h('div', { class: 'actions row shuffle-row' }, shuffleDiaetBtn, shuffleAlleBtn, shuffleLeckerBtn),
    h('div', { class: 'actions row' }, shuffleBeilageBtn),
    warnEl, statusEl, listEl);

  const dish = (id) => S.norm.gerichte.find((g) => g.id === id) || null;

  function ratingBox(slot, i, g, firstRate) {
    if (slot.datum > app.today()) return h('p', { class: 'hint', 'data-testid': `day-${i}-bewerten-spaeter` }, 'Bewerten ist ab dem Kochtag möglich.');
    const own = app.ownRating(slot.gericht_id, slot.datum);
    const d = drafts.get(i) || { sterne: own ? own.sterne : 0, notiz: own ? own.notiz : '', gericht: slot.gericht_id };
    if (d.gericht !== slot.gericht_id) { d.sterne = own ? own.sterne : 0; d.notiz = own ? own.notiz : ''; d.gericht = slot.gericht_id; }
    drafts.set(i, d);
    const info = h('span', { class: 'hint', 'data-testid': `day-${i}-bewertung-status` }, own ? `Gespeichert: ${stars(own.sterne)}${own.notiz ? ' · ' + own.notiz : ''}` : 'Noch nicht bewertet');
    const save = h('button', {
      class: 'btn', 'data-testid': `day-${i}-bewertung-speichern`, disabled: d.sterne === 0,
      onclick: async () => {
        const r = await app.rate(i, d.sterne, d.notiz);
        if (r.ok) { drafts.delete(i); app.toast('Bewertung gespeichert.', 'ok'); }
      },
    }, 'Bewertung speichern');
    return h('div', { class: 'rate', 'data-testid': `day-${i}-bewertung`, 'data-tour': firstRate ? 'bewerten' : null },
      h('div', { class: 'rate-label' }, 'Wie war es?'),
      h('div', { class: 'stars', role: 'group', 'aria-label': 'Sterne' },
        [1, 2, 3, 4, 5].map((n) => h('button', {
          class: 'star' + (n <= d.sterne ? ' on' : ''), 'aria-label': `${n} ${n === 1 ? 'Stern' : 'Sterne'}`, 'aria-pressed': n === d.sterne ? 'true' : 'false',
          'data-testid': `day-${i}-stern-${n}`, onclick: () => { d.sterne = n; renderList(); },
        }, n <= d.sterne ? '★' : '☆'))),
      h('input', {
        type: 'text', placeholder: 'Notiz (optional)', value: d.notiz, maxlength: 500, 'aria-label': 'Notiz zur Bewertung', 'data-testid': `day-${i}-notiz`,
        oninput: (e) => { d.notiz = e.target.value; },
      }),
      h('div', { class: 'row between' }, save, info));
  }

  // Zubereitung (schritte) eines Gerichts, zugeklappt wie die "Alle bewerteten Gerichte"-Liste in ranking.js.
  function schritteBlock(gericht, testid) {
    if (!gericht || !gericht.schritte) return null;
    return h('details', { class: 'schritte', 'data-testid': testid },
      h('summary', { 'data-testid': `${testid}-toggle` }, 'Zubereitung'),
      h('p', { class: 'schritte-text' }, gericht.schritte));
  }

  // Ein Gerichts-Teil (Hauptgericht oder Beilage) der Tageskachel: Auswahl, kcal, Zubereitung, Neu-wuerfeln.
  // "Neu würfeln" bleibt wie bisher auch ohne gewaehltes Gericht klickbar (fuellt den leeren Teil, siehe shuffle.js).
  function mealPart(i, slot, g, kcalInfo, stats, { beilage }) {
    const testid = beilage ? `day-${i}-beilage` : `day-${i}`;
    const st = g ? stats.get(g.id) : null;
    return h('div', { class: 'meal-part' + (beilage ? ' beilage' : '') },
      h('span', { class: 'meal-lbl' }, beilage ? 'Beilage' : 'Hauptgericht'),
      h('button', {
        class: 'dish-btn' + (g ? '' : ' empty'), 'data-testid': `${testid}-name`, 'data-tour': i === 0 && !beilage ? 'tag' : null,
        'aria-label': g ? `${beilage ? 'Beilage' : 'Hauptgericht'} ändern: ${g.name}` : (beilage ? 'Beilage wählen' : 'Gericht wählen'),
        onclick: () => openChooser(app, i, overlay, { typ: beilage ? 'beilage' : 'hauptgericht' }),
      }, h('span', { class: 'dish-name' }, g ? g.name : (beilage ? 'Beilage hinzufügen' : 'Gericht wählen')),
      g && st ? h('span', { class: 'avg', 'data-testid': `${testid}-schnitt` }, `Ø ${deNum(st.durchschnitt, 1)} (${st.anzahl})`) : null, icon('chevron', 18)),
      g ? h('p', { class: 'kcal', 'data-testid': `${testid}-kcal` },
        kcalInfo.kcal_pro_portion !== null
          ? [h('span', { 'data-testid': `${testid}-kcal-pro` }, kcalInfo.text), ' · ', h('span', { 'data-testid': `${testid}-kcal-gesamt` }, `${deNum(kcalInfo.kcal_gesamt)} kcal gesamt`)]
          : h('span', { class: 'missing', 'data-testid': `${testid}-kcal-fehlt` }, 'kcal fehlt')) : null,
      schritteBlock(g, `${testid}-schritte`),
      h('div', { class: 'row' },
        h('button', {
          class: 'btn quiet small', 'data-testid': `${testid}-reroll`, disabled: slot.fixiert,
          'aria-label': `${beilage ? 'Beilage' : 'Hauptgericht'} neu würfeln, nur dieser Tag`,
          onclick: () => (beilage ? app.rerollBeilage(i) : app.reroll(i)),
        }, icon('dice', 18), 'Neu würfeln'),
        // Kochbuch (Nachschlagewerk): eigener Link je Komponente, damit Hauptgericht und Beilage getrennt
        // verlinkt sind (zwei Links an einem Tag mit Beilage), konsistent mit der sonstigen Trennung in F26.
        g ? h('button', {
          class: 'btn quiet small', 'data-testid': `${testid}-kochbuch`,
          'aria-label': `${g.name} im Kochbuch ansehen`,
          onclick: () => go('#/kochbuch/' + g.id),
        }, icon('book', 18), 'Im Kochbuch ansehen') : null));
  }

  function dayCard(slot, i, state) {
    const g = dish(slot.gericht_id);
    const bg = dish(slot.beilage_id);
    const wd = weekDays(S.startIso)[i];
    const kt = (g || bg) ? kcalTag(g || KEIN_GERICHT, bg, S.norm.lebensmittel, S.norm.richtgewichte, slot.portionen) : null;
    const heute = slot.datum === app.today();
    const firstRate = !!g && slot.datum <= app.today() && !state.rateShown;
    if (firstRate) state.rateShown = true;
    return h('li', { class: 'day' + (slot.fixiert ? ' fixed' : '') + (heute ? ' heute' : ''), 'data-testid': `day-${i}`, 'data-datum': slot.datum, tabindex: '-1' },
      h('div', { class: 'day-head' },
        h('span', { class: 'wd', 'data-testid': `day-${i}-datum` }, `${wd.wochentag}, ${formatDE(slot.datum)}`),
        heute ? h('span', { class: 'tag' }, 'heute') : null,
        h('button', {
          class: 'chip' + (slot.fixiert ? ' on' : ''), 'aria-pressed': slot.fixiert ? 'true' : 'false', 'aria-label': slot.fixiert ? 'Fixierung lösen' : 'Tag fixieren',
          'data-testid': `day-${i}-fix`, 'data-tour': i === 0 ? 'fix' : null, disabled: !g, onclick: () => app.fixToggle(i),
        }, icon(slot.fixiert ? 'lock' : 'unlock', 18), slot.fixiert ? 'Fixiert' : 'Fixieren')),
      mealPart(i, slot, g, kt && kt.haupt, state.stats, { beilage: false }),
      mealPart(i, slot, bg, kt && kt.beilage, state.stats, { beilage: true }),
      kt && kt.zusammen ? h('p', { class: 'kcal zusammen', 'data-testid': `day-${i}-kcal-zusammen` }, kt.zusammen.text) : null,
      h('div', { class: 'row between ctl' },
        h('div', { class: 'stepper', 'data-tour': i === 0 ? 'portionen' : null },
          h('button', { class: 'icon-btn round', 'aria-label': 'Eine Portion weniger', 'data-testid': `day-${i}-minus`, disabled: slot.portionen <= MIN_PORTIONEN, onclick: () => app.portionen(i, -1) }, icon('minus')),
          h('span', { class: 'portionen', 'data-testid': `day-${i}-portionen`, 'aria-live': 'polite' }, String(slot.portionen)), h('span', { class: 'unit' }, slot.portionen === 1 ? 'Portion' : 'Portionen'),
          h('button', { class: 'icon-btn round', 'aria-label': 'Eine Portion mehr', 'data-testid': `day-${i}-plus`, disabled: slot.portionen >= MAX_PORTIONEN, onclick: () => app.portionen(i, 1) }, icon('plus')))),
      g ? ratingBox(slot, i, g, firstRate) : null);
  }

  function renderList() {
    // Beim Neuaufbau Fokus und Cursor im Notizfeld behalten (sonst schliesst sich auf dem iPhone die Tastatur beim Tippen)
    const ae = document.activeElement;
    const keep = ae && ae.tagName === 'INPUT' && ae.dataset.testid && listEl.contains(ae) ? { id: ae.dataset.testid, s: ae.selectionStart, e: ae.selectionEnd } : null;
    const days = weekDays(S.startIso);
    if (startInput.value !== S.startIso) startInput.value = S.startIso;
    rangeEl.textContent = `${days[0].wochentag}, ${formatDE(days[0].datum)} bis ${days[6].wochentag}, ${formatDE(days[6].datum)} (7 Tage)`;
    clear(warnEl);
    if (S.warnung === 'WENIGER_ALS_7') warnEl.append(h('p', { class: 'note warn', role: 'alert' }, 'Es gibt weniger als 7 passende Gerichte. Einzelne Gerichte kommen deshalb mehrfach vor. Lege weitere Gerichte an, damit es abwechslungsreicher wird.'));
    if (S.warnung === 'WENIGER_ALS_7_BEILAGE') warnEl.append(h('p', { class: 'note warn', role: 'alert', 'data-testid': 'plan-warnung-beilage' }, 'Es gibt weniger als 7 passende Beilagen-Gerichte. Einzelne Beilagen kommen deshalb mehrfach vor. Lege weitere Beilagen-Gerichte an (Typ „Beilage“), damit es abwechslungsreicher wird.'));
    if (S.norm.gerichte.length === 0) warnEl.append(h('p', { class: 'note', 'data-testid': 'plan-keine-gerichte' }, 'Im Sheet gibt es noch keine Gerichte. Unter „Gerichte“ kannst du eines anlegen, oder du lässt Claude welche eintragen (siehe Hilfe).'));
    statusEl.textContent = STATUS[S.planStatus] || '';
    statusEl.className = 'plan-status ' + S.planStatus;
    clear(listEl);
    const state = { stats: ratingStats(S.norm), rateShown: false };
    S.slots.forEach((slot, i) => listEl.append(dayCard(slot, i, state)));
    grid.update();
    if (keep) {
      const el = listEl.querySelector(`[data-testid="${keep.id}"]`);
      if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(keep.s, keep.e); } catch { /* egal */ } }
    }
  }

  renderList();
  return { el: root, update: renderList };
}
