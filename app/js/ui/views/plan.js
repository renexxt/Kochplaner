// Plan-Ansicht (F01 bis F05, F10, F22, F26, F27): Startdatum, Dashboard (Wochenraster, Wochenkalorien, Ausgaben -
// individualisierbar, Auftrag vom 29.11.2026), 7 Tage mit Hauptgericht und Beilage, Shuffle, Tag aendern,
// fixieren, Portionen, Zubereitung, Bewerten, "Nie wieder" direkt vom Tag aus.
import { h, icon, clear } from '../dom.js';
import { weekDays, formatDE, addDays } from '../../core/dates.js';
import { kcalTag } from '../../core/kcal.js';
import { ratingStats } from '../../core/ratings.js';
import { deNum, stars } from '../../core/format.js';
import { sortAusgaben } from '../../core/expenses.js';
import { normalizeDashboardPrefs, moveKachel, reorderKachel, toggleHidden, wochenKcal, wochenKcalProTag, summeAusgaben } from '../../core/dashboard.js';
import { dishIconName } from '../../core/dishIcon.js';
import { gesamtdauer } from '../../core/dauer.js';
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
  // Anpassen-Modus der Dashboard-Kacheln: reiner UI-Zustand dieser Ansicht, bewusst NICHT gespeichert - nach
  // einem Neuladen ist er immer wieder aus. Reihenfolge/Sichtbarkeit selbst stehen in app.state.prefs.dashboard
  // (siehe dashPrefs/setDashPrefs unten) und bleiben ueber storage.js erhalten (wie tourDone).
  let editing = false;
  const root = h('div', { class: 'view plan' });
  if (!S.setup) { root.append(setupNeeded()); return { el: root }; }

  const startInput = h('input', {
    type: 'date', id: 'startdatum', value: S.startIso, 'data-testid': 'plan-start', 'aria-label': 'Startdatum',
    onchange: (e) => { if (!app.setStart(e.target.value)) e.target.value = S.startIso; },
  });
  const rangeEl = h('p', { class: 'range', 'data-testid': 'plan-bereich' });
  // Ein gemeinsamer Modus-Schalter (Diät/Alle/Lecker, Single-Choice) gilt fuer beide Wuerfel-Knoepfe darunter
  // (Hauptgerichte, Beilagen), aber jeder Knopf wird einzeln geklickt - so lassen sich Hauptgericht und Beilage
  // mit unterschiedlichem Modus wuerfeln (z. B. Hauptgericht Lecker, Beilage Diät), wenn man den Schalter
  // zwischen den beiden Klicks umstellt (D83, loest die automatische Kopplung aus D81 wieder ab: die war zu
  // starr, weil beide Komponenten immer denselben Modus bekamen). Reiner UI-Zustand dieser Ansicht, nicht
  // gespeichert - der jeweils zuletzt tatsaechlich benutzte Modus je Komponente steht in app.state.shuffleModus
  // / shuffleModusBeilage (state.js) und bestimmt den Modus beim Neu-wuerfeln eines einzelnen Tages.
  const MODI = [['diaet', 'Diät'], ['alle', 'Alle'], ['lecker', 'Lecker']];
  let modus = 'alle';
  const modusSegEl = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Modus für Würfeln' });
  function renderModusSeg() {
    clear(modusSegEl);
    for (const [k, label] of MODI) {
      modusSegEl.append(h('button', {
        class: 'seg' + (modus === k ? ' on' : ''), 'aria-pressed': modus === k ? 'true' : 'false',
        'data-testid': `modus-${k}`, onclick: () => { modus = k; renderModusSeg(); },
      }, label));
    }
  }
  renderModusSeg();
  const shuffleHauptBtn = h('button', { class: 'btn primary', 'data-testid': 'btn-shuffle-haupt', 'data-tour': 'shuffle', onclick: () => app.shuffleAll(modus) }, icon('dice', 20), h('span', {}, 'Hauptgerichte würfeln'));
  const shuffleBeilageBtn = h('button', { class: 'btn primary', 'data-testid': 'btn-shuffle-beilage', onclick: () => app.shuffleAllBeilage(modus) }, icon('dice', 20), h('span', {}, 'Beilagen würfeln'));
  const statusEl = h('p', { class: 'plan-status', 'data-testid': 'plan-status', role: 'status' });
  const warnEl = h('div', { 'data-testid': 'plan-warnung' });
  const listEl = h('ol', { class: 'days', 'data-testid': 'plan-tage' });
  const grid = weekGrid(app, { listEl });

  // ---- Dashboard: drei individualisierbare Kacheln (Wochenraster, Wochenkalorien, Ausgaben). Reihenfolge und
  // Sichtbarkeit liegen in app.state.prefs.dashboard; dashPrefs() liest sie tolerant (normalizeDashboardPrefs),
  // setDashPrefs() schreibt ueber das vorhandene app.setPrefs (storage.js) - kein neuer Speicherschluessel.
  const dashPrefs = () => normalizeDashboardPrefs(S.prefs.dashboard);
  const setDashPrefs = (p) => app.setPrefs({ dashboard: normalizeDashboardPrefs(p) });

  // Baut eine Kachel mit Icon (neben dem Titel, Dashboard-Redesign vom 29.11.2026), eigener Akzentfarbe
  // (CSS-Klasse dash-kachel--ID, siehe app.css: nur im Skin "bunt" unterschiedlich) und den Anpassen-Knoepfen
  // (Drag-Griff, hoch, runter, ein-/ausblenden). Die Knoepfe bleiben immer im DOM (nur per "hidden" ein-/
  // ausgeblendet), damit renderDashboard() nichts an- und abbauen muss. Der Drag-Griff ist zusaetzlich zu
  // hoch/runter da (Nutzerentscheidung "beides"), nicht als Ersatz: natives HTML5 Drag-and-Drop (dragstart auf
  // dem Griff, dragover/drop auf der ganzen Kachel) - setDashPrefs() uebernimmt reorderKachel() aus
  // dashboard.js. "el" wird unten erst zugewiesen, die Drag-Handler greifen aber erst beim tatsaechlichen
  // Ziehen zu (Closure), also lange nachdem el feststeht.
  function kachel(id, titel, iconName, ...body) {
    const upBtn = h('button', {
      class: 'icon-btn', 'data-testid': `dash-${id}-hoch`, 'aria-label': `${titel} nach oben verschieben`,
      onclick: () => setDashPrefs({ order: moveKachel(dashPrefs().order, id, -1), hidden: dashPrefs().hidden }),
    }, icon('up', 18));
    const downBtn = h('button', {
      class: 'icon-btn', 'data-testid': `dash-${id}-runter`, 'aria-label': `${titel} nach unten verschieben`,
      onclick: () => setDashPrefs({ order: moveKachel(dashPrefs().order, id, 1), hidden: dashPrefs().hidden }),
    }, icon('down', 18));
    const eyeBtn = h('button', {
      class: 'icon-btn', 'data-testid': `dash-${id}-sichtbar`,
      onclick: () => setDashPrefs({ order: dashPrefs().order, hidden: toggleHidden(dashPrefs().hidden, id) }),
    });
    const gripBtn = h('button', {
      class: 'icon-btn drag-handle', 'data-testid': `dash-${id}-griff`, 'aria-label': `${titel} verschieben (ziehen zum Umsortieren)`,
      ondragstart: (e) => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); },
      ondragend: () => el.classList.remove('dragging'),
    }, icon('grip', 18));
    gripBtn.draggable = false;
    const ctl = h('div', { class: 'dash-ctl row', 'data-testid': `dash-${id}-ctl` }, gripBtn, upBtn, downBtn, eyeBtn);
    const el = h('section', {
      class: `card dash-kachel dash-kachel--${id}`, 'data-testid': `dash-${id}`,
      ondragover: (e) => { if (editing) e.preventDefault(); },
      ondrop: (e) => {
        e.preventDefault();
        if (!editing) return;
        const vonId = e.dataTransfer.getData('text/plain');
        if (!vonId || vonId === id) return;
        setDashPrefs({ order: reorderKachel(dashPrefs().order, vonId, id), hidden: dashPrefs().hidden });
      },
    }, h('h3', {}, icon(iconName, 20), titel), ...body, ctl);
    return { id, titel, el, upBtn, downBtn, eyeBtn, gripBtn, ctl };
  }

  const wgKachel = kachel('wochenraster', 'Woche auf einen Blick', 'calendar', grid.el);
  wgKachel.el.classList.add('week-grid-card');

  const wkSummeEl = h('p', { class: 'dash-big', 'data-testid': 'dash-wochenkalorien-summe' });
  // Balkendiagramm (7 Saeulen Mo-So, Auftrag vom 29.11.2026): role=img mit textuellem aria-label, da die
  // Balkenhoehen selbst fuer Screenreader nicht lesbar sind (siehe renderDashboard). Ergaenzt die grosse
  // Durchschnittszahl und die Hinweiszeile, ersetzt beide nicht.
  const wkChartEl = h('div', { class: 'kcal-chart', 'data-testid': 'dash-wochenkalorien-chart', role: 'img' });
  const wkHintEl = h('p', { class: 'hint', 'data-testid': 'dash-wochenkalorien-hinweis' });
  const wkKachel = kachel('wochenkalorien', 'Kalorien diese Woche', 'flame', wkSummeEl, wkChartEl, wkHintEl);

  const ausSummeEl = h('p', { class: 'dash-big', 'data-testid': 'dash-ausgaben-summe' });
  const ausListeEl = h('ul', { class: 'dash-mini-liste', 'data-testid': 'dash-ausgaben-liste' });
  const ausLinkBtn = h('button', { class: 'btn quiet small', 'data-testid': 'dash-ausgaben-link', onclick: () => go('#/ausgaben') }, 'Alle Ausgaben', icon('chevron', 16));
  const ausKachel = kachel('ausgaben', 'Ausgaben', 'coin', ausSummeEl, h('p', { class: 'hint' }, 'diese Woche ausgegeben'), ausListeEl, ausLinkBtn);

  const KACHELN = { wochenraster: wgKachel, wochenkalorien: wkKachel, ausgaben: ausKachel };

  const anpassenBtn = h('button', {
    class: 'btn quiet small', 'data-testid': 'btn-dashboard-anpassen', 'aria-pressed': 'false',
    onclick: () => { editing = !editing; renderList(); },
  }, 'Anpassen');
  const dashListEl = h('div', { class: 'dash-liste', 'data-testid': 'dashboard-kacheln' });

  // Zahlen/Hinweise der Kacheln aktualisieren und Reihenfolge/Sichtbarkeit anwenden. Baut die Kacheln nicht neu
  // auf (siehe kachel() oben), nur dashListEl wird geleert und in der aktuellen Reihenfolge neu befuellt -
  // append() verschiebt die vorhandenen Kachel-Elemente, erzeugt sie nicht neu (Fokus/Zustand bleiben erhalten).
  function renderDashboard() {
    anpassenBtn.textContent = editing ? 'Fertig' : 'Anpassen';
    anpassenBtn.setAttribute('aria-pressed', editing ? 'true' : 'false');

    const wk = wochenKcal(S.norm, S.slots);
    if (wk.tage > 0) {
      wkSummeEl.hidden = false;
      wkSummeEl.textContent = `${wk.ca ? 'ca. ' : ''}${deNum(wk.durchschnitt)} kcal/Tag`;
      wkHintEl.textContent = `Ø aus ${wk.tage} von 7 Tagen${wk.fehlt ? `, ${wk.fehlt} ohne Angabe` : ''} · Woche gesamt ${deNum(wk.summe)} kcal`;
    } else {
      wkSummeEl.hidden = true;
      wkHintEl.textContent = 'Noch keine Kalorienangaben für diese Woche.';
    }

    // Balkendiagramm (7 Saeulen Mo-So): Balkenhoehe relativ zum Tages-Maximum der Woche; ein Tag ohne jede
    // kcal-Zahl (kein Gericht ODER Gericht ohne zuordenbare kcal) wird als duenner, gestrichelter leerer Balken
    // dargestellt statt als Farbflaeche (CSS: .bar.leer), damit kein erfundener Wert suggeriert wird.
    const tageKcal = wochenKcalProTag(S.norm, S.slots);
    const maxKcal = Math.max(0, ...tageKcal.map((t) => (t.hatGericht && t.kcal !== null ? t.kcal : 0)));
    const tageLabels = weekDays(S.startIso);
    clear(wkChartEl);
    const chartBeschreibung = [];
    tageKcal.forEach((t, i) => {
      const leer = !t.hatGericht || t.kcal === null;
      const hoehe = !leer && maxKcal > 0 ? Math.max(6, Math.round((t.kcal / maxKcal) * 100)) : 20;
      chartBeschreibung.push(`${tageLabels[i].kurz} ${leer ? 'keine Angabe' : `${t.ca ? 'ca. ' : ''}${deNum(t.kcal)} kcal`}`);
      wkChartEl.append(h('div', { class: 'bar-wrap' },
        h('div', { class: 'bar' + (leer ? ' leer' : ''), style: `height:${hoehe}%` }),
        h('span', { class: 'bar-tag' }, tageLabels[i].kurz)));
    });
    wkChartEl.setAttribute('aria-label', `Kalorien pro Tag diese Woche, als Balkendiagramm: ${chartBeschreibung.join(', ')}`);

    const bisIso = addDays(S.startIso, 6);
    ausSummeEl.textContent = `${deNum(summeAusgaben(S.ausgaben, S.startIso, bisIso), 2)} €`;
    clear(ausListeEl);
    const letzteAusgaben = sortAusgaben(S.ausgaben || []).slice(0, 2);
    if (!letzteAusgaben.length) ausListeEl.append(h('li', { class: 'hint' }, 'Noch keine Ausgaben erfasst.'));
    else for (const a of letzteAusgaben) ausListeEl.append(h('li', {}, h('span', {}, a.beschreibung), h('span', {}, `${deNum(a.betrag, 2)} €`)));

    const dp = dashPrefs();
    clear(dashListEl);
    dp.order.forEach((id, pos) => {
      const k = KACHELN[id];
      const versteckt = dp.hidden.includes(id);
      if (versteckt && !editing) return; // ausser im Anpassen-Modus verschwindet eine versteckte Kachel ganz
      k.el.classList.toggle('versteckt', versteckt);
      k.ctl.hidden = !editing;
      k.gripBtn.draggable = editing;
      k.upBtn.disabled = pos === 0;
      k.downBtn.disabled = pos === dp.order.length - 1;
      clear(k.eyeBtn);
      k.eyeBtn.append(icon(versteckt ? 'eye-off' : 'eye', 18));
      k.eyeBtn.setAttribute('aria-label', versteckt ? `${k.titel} einblenden` : `${k.titel} ausblenden`);
      k.eyeBtn.setAttribute('aria-pressed', versteckt ? 'true' : 'false');
      dashListEl.append(k.el);
    });
  }

  // Startdatum steht man einmal ein und braucht es danach selten - deshalb standardmaessig eingeklappt (Layout-
  // Wunsch, Mockup 3A), nur eine Kurzinfo (Datumsbereich) sichtbar. Natives <details>/<summary> statt eigenem
  // Auf/Zu-Zustand: braucht kein JS, ist von Haus aus per Tastatur/Screenreader bedienbar und bleibt offen,
  // sobald man es einmal geoeffnet hat (kein versehentliches Wieder-Zuklappen nach einer Datumsaenderung).
  const startKurzEl = h('span', { 'data-testid': 'start-kurzinfo' });
  root.append(
    h('details', { class: 'card start', 'data-tour': 'start', 'data-testid': 'start-details' },
      h('summary', {}, icon('calendar', 18), startKurzEl),
      h('label', { for: 'startdatum', class: 'lbl' }, 'Startdatum'),
      h('div', { class: 'row' }, startInput, h('button', { class: 'btn quiet', 'aria-label': 'Heute als Start', 'data-testid': 'start-heute', onclick: () => { app.setStart(app.today()); } }, 'Heute')),
      rangeEl),
    h('div', { class: 'row between dash-head' }, h('h2', {}, 'Dashboard'), anpassenBtn),
    dashListEl,
    h('section', { class: 'card shuffle-card' }, modusSegEl,
      h('div', { class: 'actions row shuffle-row' }, shuffleHauptBtn, shuffleBeilageBtn)),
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
      g && g.dauer_minuten !== null
        ? h('span', { class: 'dauer-badge', 'data-testid': `${testid}-dauer` }, icon('clock', 14), `${g.dauer_minuten} Min.`)
        : null,
      h('button', {
        class: 'dish-btn' + (g ? '' : ' empty'), 'data-testid': `${testid}-name`, 'data-tour': i === 0 && !beilage ? 'tag' : null,
        'aria-label': g ? `${beilage ? 'Beilage' : 'Hauptgericht'} ändern: ${g.name}` : (beilage ? 'Beilage wählen' : 'Gericht wählen'),
        onclick: () => openChooser(app, i, overlay, { typ: beilage ? 'beilage' : 'hauptgericht' }),
      },
      // Kategorie-Icon statt Foto (dishIcon.js, Urheberrecht im oeffentlichen Repo), nur bei gewaehltem Gericht.
      g ? icon(dishIconName(g), 20, 'dish-ico') : null,
      h('span', { class: 'dish-name' }, g ? g.name : (beilage ? 'Beilage hinzufügen' : 'Gericht wählen')),
      g && st ? h('span', { class: 'avg', 'data-testid': `${testid}-schnitt` }, `Ø ${deNum(st.durchschnitt, 1)} (${st.anzahl})`) : null, icon('chevron', 18)),
      // kcal pro Portion ist immer die grosse, auffaellige Zahl und aendert sich nie durch die Portionenwahl
      // (sie steht schon vorher nicht von portionen ab, siehe kcal.js); kcal gesamt bleibt als kleinere
      // Zusatzinfo sichtbar (F04 bleibt technisch erfuellt, nur die visuelle Gewichtung aendert sich).
      g ? (kcalInfo.kcal_pro_portion !== null
        ? h('div', { class: 'kcal-block', 'data-testid': `${testid}-kcal` },
            h('p', { class: 'kcal-pro', 'data-testid': `${testid}-kcal-pro` }, kcalInfo.text),
            h('p', { class: 'kcal-gesamt', 'data-testid': `${testid}-kcal-gesamt` }, `${deNum(kcalInfo.kcal_gesamt)} kcal gesamt`))
        : h('p', { class: 'kcal', 'data-testid': `${testid}-kcal` }, h('span', { class: 'missing', 'data-testid': `${testid}-kcal-fehlt` }, 'kcal fehlt'))) : null,
      schritteBlock(g, `${testid}-schritte`),
      // Drei gleich breite Kacheln in einer Zeile statt untereinander (Layout-Wunsch, Mockup 2B): Icon und Text
      // nebeneinander, schmalere Schrift, damit "Im Kochbuch ansehen" (hier verkuerzt zu "Kochbuch") noch passt.
      h('div', { class: 'row tile-row-3' },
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
        }, icon('book', 18), 'Kochbuch') : null,
        // Schnelles Feedback direkt vom Tag aus (Auftrag "Dashboard", Punkt 5): derselbe nie_wieder-Schalter wie
        // in der Gerichteliste (app.setDishFlag, dishes.js), nur von hier aus erreichbar. Wirkt erst beim
        // naechsten Wuerfeln (eligibleIds/selectableIds schliessen nie_wieder aus), aendert diesen Tag nicht.
        g ? h('button', {
          class: 'btn quiet small nie' + (g.nie_wieder ? ' on' : ''), 'data-testid': `${testid}-nie-wieder`,
          'aria-pressed': g.nie_wieder ? 'true' : 'false',
          'aria-label': `${g.name}: ${g.nie_wieder ? 'Markierung "nie wieder" aufheben' : 'als "nie wieder" markieren, wird dann nicht mehr vorgeschlagen'}`,
          onclick: () => app.setDishFlag(g.id, 'nie_wieder', !g.nie_wieder),
        }, icon('ban', 18), 'Nie wieder') : null));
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
      // HCI-Politur der Tageskachel (Auftrag vom 29.11.2026): Wochentag/Datum steht jetzt in einer eigenen,
      // vollbreiten Zeile mit Kalender-Icon (groesser, deutlich besser sichtbar als vorher) statt sich die
      // Zeile mit "heute"-Chip und Fixieren-Knopf zu teilen; die zweite Zeile bleibt fuer "heute" und Fixieren.
      // data-testid und Text von day-X-datum/day-X-fix sind unveraendert (bestehende Tests lesen nur die).
      h('div', { class: 'day-head' },
        h('div', { class: 'day-head-top' },
          icon('calendar', 20, 'day-head-ico'),
          h('span', { class: 'wd', 'data-testid': `day-${i}-datum` }, `${wd.wochentag}, ${formatDE(slot.datum)}`)),
        h('div', { class: 'day-head-sub' },
          heute ? h('span', { class: 'tag' }, 'heute') : null,
          h('button', {
            class: 'chip day-head-fix' + (slot.fixiert ? ' on' : ''), 'aria-pressed': slot.fixiert ? 'true' : 'false', 'aria-label': slot.fixiert ? 'Fixierung lösen' : 'Tag fixieren',
            'data-testid': `day-${i}-fix`, 'data-tour': i === 0 ? 'fix' : null, disabled: !g, onclick: () => app.fixToggle(i),
          }, icon(slot.fixiert ? 'lock' : 'unlock', 18), slot.fixiert ? 'Fixiert' : 'Fixieren'))),
      mealPart(i, slot, g, kt && kt.haupt, state.stats, { beilage: false }),
      mealPart(i, slot, bg, kt && kt.beilage, state.stats, { beilage: true }),
      kt && kt.zusammen ? h('p', { class: 'kcal zusammen', 'data-testid': `day-${i}-kcal-zusammen` }, kt.zusammen.text) : null,
      // Gesamtdauer (F29): Hauptgericht voll + Beilage halb (gesamtdauer()), nur wenn beide (falls eine Beilage
      // gewaehlt ist) eine bekannte Dauer haben - keine geratene Summe (D67-Prinzip, wie bei kt.zusammen).
      (() => { const d = gesamtdauer(g, bg); return d !== null ? h('p', { class: 'dauer-gesamt', 'data-testid': `day-${i}-dauer-gesamt` }, icon('clock', 16), ` ${d} Min. insgesamt`) : null; })(),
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
    startKurzEl.textContent = `${formatDE(days[0].datum)} – ${formatDE(days[6].datum)}`;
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
    renderDashboard();
    if (keep) {
      const el = listEl.querySelector(`[data-testid="${keep.id}"]`);
      if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(keep.s, keep.e); } catch { /* egal */ } }
    }
  }

  renderList();
  // Ausgaben (F25): eigener, unabhaengiger Zustand (siehe state.js), wird beim Oeffnen des Dashboards einmal
  // geladen - genau wie expensesView das bisher schon beim Oeffnen von #/ausgaben macht. Die Dashboard-Kachel
  // zeigt bis zur Antwort den zuletzt lokal gemerkten Stand (persistAusgaben in state.js), nicht "0 €".
  app.loadAusgaben();
  return { el: root, update: renderList };
}
