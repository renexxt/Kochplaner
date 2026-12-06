// Kochbuch-Ansicht: vollstaendiges Rezept eines einzelnen Gerichts zum Nachschlagen - Name, Tags, kcal pro
// Portion/gesamt, volle Zutatenliste mit Mengen, volle Zubereitung ausgeschrieben (nicht zugeklappt, anders
// als die kompakte Tagesansicht). Eigener Portionen-Steller nur zum Lesen - skaliert die angezeigten Mengen
// wie die Tagesansicht (F05/F26), beeinflusst aber nie den Wochenplan oder das Sheet. Erreichbar von der
// Tagesansicht (je Hauptgericht/Beilage ein eigener Link) und von der Gerichteliste; "Zurueck" fuehrt zum
// zuletzt besuchten Hauptbildschirm (Plan oder Gerichte), wie die bestehende Hilfe-Navigation (D51) - siehe
// die Route #/kochbuch/:id in main.js (back: () => lastMain).
import { h, icon, clear } from '../dom.js';
import { deNum } from '../../core/format.js';
import { skaliereZutaten, kcalEinzeln } from '../../core/kochbuch.js';
import { MIN_PORTIONEN, MAX_PORTIONEN, clampPortionen } from '../../core/plan.js';
import { dishIconName } from '../../core/dishIcon.js';

export function kochbuchView(app, { id, go }) {
  const S = app.state;
  const root = h('div', { class: 'view kochbuch', 'data-testid': 'kochbuch' });
  if (!S.setup) { root.append(h('p', { class: 'note' }, 'Bitte zuerst unter Einstellungen den Setup-Code einfügen.')); return { el: root }; }
  const gericht = S.norm.gerichte.find((g) => g.id === id);
  if (!gericht) {
    root.append(
      h('p', { class: 'note warn', 'data-testid': 'kochbuch-unbekannt' }, 'Dieses Gericht gibt es nicht (mehr). Vielleicht hilft „Aktualisieren“.'),
      h('button', { class: 'btn', onclick: () => go('#/gerichte') }, 'Zur Gerichteliste'));
    return { el: root };
  }

  // Start bei basis_portionen: zeigt das Rezept zuerst genau so, wie es im Sheet steht (Skalierungsfaktor 1).
  let portionen = clampPortionen(gericht.basis_portionen);
  const portionenEl = h('span', { class: 'portionen', 'data-testid': 'kochbuch-portionen', 'aria-live': 'polite' });
  const unitEl = h('span', { class: 'unit' });
  const kcalEl = h('p', { class: 'kcal', 'data-testid': 'kochbuch-kcal' });
  const zutatenWrap = h('div', { 'data-testid': 'kochbuch-zutaten-wrap' });
  const minusBtn = h('button', {
    class: 'icon-btn round', 'aria-label': 'Eine Portion weniger', 'data-testid': 'kochbuch-minus',
    onclick: () => { portionen = clampPortionen(portionen - 1); render(); },
  }, icon('minus'));
  const plusBtn = h('button', {
    class: 'icon-btn round', 'aria-label': 'Eine Portion mehr', 'data-testid': 'kochbuch-plus',
    onclick: () => { portionen = clampPortionen(portionen + 1); render(); },
  }, icon('plus'));

  function render() {
    portionenEl.textContent = String(portionen);
    unitEl.textContent = portionen === 1 ? 'Portion' : 'Portionen';
    minusBtn.disabled = portionen <= MIN_PORTIONEN;
    plusBtn.disabled = portionen >= MAX_PORTIONEN;

    const kt = kcalEinzeln(gericht, S.norm.lebensmittel, S.norm.richtgewichte, portionen);
    clear(kcalEl);
    kcalEl.append(kt.kcal_pro_portion !== null
      ? h('span', {},
        h('span', { 'data-testid': 'kochbuch-kcal-pro' }, kt.text), ' · ',
        h('span', { 'data-testid': 'kochbuch-kcal-gesamt' }, `${deNum(kt.kcal_gesamt)} kcal gesamt`))
      : h('span', { class: 'missing', 'data-testid': 'kochbuch-kcal-fehlt' }, 'kcal fehlt'));

    clear(zutatenWrap);
    const zl = skaliereZutaten(gericht, portionen);
    if (zl.length === 0) {
      zutatenWrap.append(h('p', { class: 'hint', 'data-testid': 'kochbuch-zutaten-leer' }, 'Keine Zutaten eingetragen.'));
    } else {
      zutatenWrap.append(h('ul', { class: 'bullets', 'data-testid': 'kochbuch-zutaten' },
        zl.map((z, i) => h('li', { 'data-testid': `kochbuch-zutat-${i}` }, z.anzeige))));
    }
  }

  root.append(
    // h('div', ...) statt zwei einzelner Kinder: root.append() ist die native DOM-Methode und filtert anders als
    // der projekteigene h()-Helfer kein "null" heraus (wuerde sonst als Text "null" erscheinen, wenn keine Tags da sind).
    h('div', {},
      // Kategorie-Icon statt Foto (dishIcon.js, Urheberrecht im oeffentlichen Repo, Auftrag vom 29.11.2026):
      // als Geschwister-Element, nicht im h2 verschachtelt, damit kochbuch-name weiterhin exakt gericht.name ist.
      h('div', { class: 'row' }, icon(dishIconName(gericht), 26, 'dish-ico'), h('h2', { class: 'form-title', 'data-testid': 'kochbuch-name' }, gericht.name)),
      gericht.tags.length ? h('p', { class: 'hint', 'data-testid': 'kochbuch-tags' }, gericht.tags.join(', ')) : null,
      gericht.dauer_minuten !== null
        ? h('p', { class: 'hint', 'data-testid': 'kochbuch-dauer' }, icon('clock', 16), ` ${gericht.dauer_minuten} Min.`)
        : null,
      // Direkter Sprung zum Bearbeiten-Formular (z. B. um die Zubereitungsdauer einzutragen), ohne den Umweg
      // ueber die Gerichteliste (Nutzerwunsch).
      h('button', { class: 'btn quiet small', 'data-testid': 'kochbuch-bearbeiten', onclick: () => go('#/gericht/' + gericht.id) }, icon('edit', 16), 'Gericht bearbeiten')),
    h('section', { class: 'card' },
      h('div', { class: 'row between' },
        h('span', { class: 'lbl' }, 'Portionen'),
        h('div', { class: 'stepper' }, minusBtn, portionenEl, unitEl, plusBtn)),
      kcalEl),
    h('section', { class: 'card' }, h('h3', {}, 'Zutaten'), zutatenWrap),
    h('section', { class: 'card' },
      h('h3', {}, 'Zubereitung'),
      gericht.schritte
        ? h('p', { class: 'schritte-text', 'data-testid': 'kochbuch-schritte' }, gericht.schritte)
        : h('p', { class: 'hint', 'data-testid': 'kochbuch-schritte-leer' }, 'Keine Zubereitung eingetragen.')));

  render();
  return { el: root };
}
