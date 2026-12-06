// Einstellungen und Setup (F15): Setup-Code, Plan-Einstellungen, dieses Geraet
import { h, icon, clear } from '../dom.js';
import { encodeSetup } from '../../core/setupcode.js';
import { fehlerInfo } from '../../state.js';
import { APP_VERSION } from '../../version.js';
import { timeHM } from '../../core/format.js';
import { KURZ } from '../../core/dates.js';

export function settingsView(app, { go, startTour }) {
  const S = app.state;
  const root = h('div', { class: 'view settings' });
  const verb = h('section', { class: 'card', 'data-testid': 'verbindung' });
  const planCard = h('section', { class: 'card', 'data-testid': 'plan-einstellungen' });
  // Zeiteinstellungen (F29, Nutzerwunsch): wie der Arbeits-/Stundenplan, je Wochentag kurz/mittel/gross
  // einstellbar. Rein lokal auf diesem Geraet (app.state.prefs.zeiten, wie prefs.dashboard/prefs.skin - kein
  // neuer Speicherschluessel, keine Sheet-Aenderung noetig), weil die verfuegbare Kochzeit Geraet fuer Geraet
  // (bzw. Person fuer Person) unterschiedlich sein kann. Wirkt beim Wuerfeln ueber bevorzugeNachDauer()
  // (core/dauer.js), bewusst in einer eigenen Datei statt shuffle.js anzufassen (D75-Prinzip).
  const ZEIT_KAT = [['kurz', 'Kurz'], ['mittel', 'Mittel'], ['gross', 'Groß']];
  const zeitCard = h('section', { class: 'card', 'data-testid': 'zeiteinstellungen' });
  function renderZeit() {
    clear(zeitCard);
    const z = S.prefs.zeiten || {};
    const tage = z.tage || {};
    const schwelleKurz = z.schwelleKurz ?? 20;
    const schwelleMittel = z.schwelleMittel ?? 45;
    const setZeiten = (patch) => app.setPrefs({ zeiten: { tage, schwelleKurz, schwelleMittel, ...patch } });
    const grid = h('div', { class: 'week-grid zeit-grid', role: 'group', 'aria-label': 'Verfügbare Kochzeit je Wochentag' });
    for (const tag of KURZ) {
      const aktuell = tage[tag] || '';
      const label = aktuell ? ZEIT_KAT.find(([k]) => k === aktuell)[1] : '–';
      grid.append(h('button', {
        class: 'zeit-tag' + (aktuell ? ' zeit-' + aktuell : ''), 'data-testid': `zeit-tag-${tag}`,
        'aria-label': `${tag}: ${aktuell ? label : 'keine Angabe'}, antippen zum Ändern`,
        onclick: () => {
          const i = ZEIT_KAT.findIndex(([k]) => k === aktuell);
          const naechste = aktuell === '' ? ZEIT_KAT[0][0] : (i === ZEIT_KAT.length - 1 ? '' : ZEIT_KAT[i + 1][0]);
          const t2 = { ...tage }; if (naechste) t2[tag] = naechste; else delete t2[tag];
          setZeiten({ tage: t2 }); renderZeit();
        },
      }, h('b', {}, tag), label));
    }
    zeitCard.append(
      h('h2', {}, 'Zeit zum Kochen'),
      h('p', { class: 'hint' }, 'Tag antippen: keine Angabe → Kurz → Mittel → Groß → keine Angabe. Beim Würfeln bevorzugt die App an „Kurz“-Tagen, wo möglich, ein schnelles Hauptgericht.'),
      grid,
      h('div', { class: 'two' },
        field('Kurz, bis zu (Minuten)', h('input', {
          // renderZeit() erst NACH dem change/blur-Vorgang (queueMicrotask): synchron wuerde clear(zeitCard)
          // genau das Eingabefeld entfernen, das den Blur gerade noch verarbeitet (DOM-Fehler "removeChild").
          type: 'text', inputmode: 'numeric', value: String(schwelleKurz), 'data-testid': 'zeit-schwelle-kurz',
          onchange: (e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n > 0 && n < schwelleMittel) setZeiten({ schwelleKurz: n }); queueMicrotask(renderZeit); },
        })),
        field('Mittel, bis zu (Minuten)', h('input', {
          type: 'text', inputmode: 'numeric', value: String(schwelleMittel), 'data-testid': 'zeit-schwelle-mittel',
          onchange: (e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n > schwelleKurz) setZeiten({ schwelleMittel: n }); queueMicrotask(renderZeit); },
        }))));
  }
  let codeText = ''; let connecting = false; let connMsg = null; let showCode = false;

  const field = (label, input, hint) => h('label', { class: 'field' }, h('span', { class: 'lbl' }, label), input, hint ? h('span', { class: 'hint' }, hint) : null);

  async function doConnect() {
    connecting = true; connMsg = null; renderConn();
    try {
      const n = await app.connect(codeText);
      const meldung = `Verbunden. ${n} ${n === 1 ? 'Gericht' : 'Gerichte'} geladen.`;
      connMsg = { art: 'ok', text: meldung };
      codeText = '';
      app.toast(meldung, 'ok');
      go('#/plan');
      if (!S.prefs.tourDone) startTour({ angebot: true });
    } catch (e) { connMsg = { art: 'fehler', text: fehlerInfo(e).meldung }; }
    connecting = false; renderConn(); renderPlan();
  }

  function renderConn() {
    clear(verb);
    verb.append(h('h2', {}, 'Verbindung zum Google Sheet'));
    if (S.setup) {
      const host = new URL(S.setup.url).host;
      verb.append(
        h('p', { class: 'ok-line', 'data-testid': 'verbunden' }, icon('check', 18), ` Verbunden mit ${host}`),
        h('p', { class: 'hint' }, `${S.norm.gerichte.length} Gerichte geladen${S.syncedAt ? ' · letzter Abgleich ' + timeHM(new Date(S.syncedAt)) + ' Uhr' : ''}`),
        h('div', { class: 'row wrap' },
          h('button', { class: 'btn', 'data-testid': 'btn-code-zeigen', onclick: () => { showCode = !showCode; renderConn(); } }, icon('copy', 18), showCode ? 'Setup-Code verbergen' : 'Setup-Code für ein anderes Gerät'),
          h('button', { class: 'btn quiet', 'data-testid': 'btn-trennen', onclick: () => { if (confirm('Verbindung auf diesem Gerät trennen? Die Daten im Sheet bleiben erhalten.')) { app.disconnect(); renderConn(); renderPlan(); } } }, 'Verbindung trennen')));
      if (showCode) {
        const code = encodeSetup(S.setup);
        verb.append(h('div', { class: 'note' }, h('p', {}, 'Diesen Code auf dem anderen Gerät unter Einstellungen einfügen. Er enthält den Zugangsschlüssel, bitte nur an Personen schicken, die das Sheet nutzen sollen.'),
          h('textarea', { readonly: true, rows: 4, 'data-testid': 'setup-code-anzeige', onclick: (e) => e.target.select() }, code),
          h('button', { class: 'btn', 'data-testid': 'btn-code-kopieren', onclick: async (e) => { const ok = await app.copyText(code); e.target.textContent = ok ? 'Kopiert' : 'Bitte von Hand markieren'; } }, 'Code kopieren')));
      }
      verb.append(h('hr'), h('p', { class: 'lbl' }, 'Anderen Setup-Code verwenden'));
    } else {
      verb.append(h('p', {}, 'Füge den Setup-Code ein, den du bei der Einrichtung bekommen hast. Er beginnt mit KP1. und enthält die Adresse der Schnittstelle und den Zugangsschlüssel.'));
    }
    verb.append(
      h('textarea', { rows: 4, placeholder: 'KP1.…', 'aria-label': 'Setup-Code', 'data-testid': 'setup-code', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', value: codeText, oninput: (e) => { codeText = e.target.value; } }),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', 'data-testid': 'btn-verbinden', disabled: connecting, onclick: doConnect }, connecting ? 'Verbinde …' : 'Verbinden'),
        h('button', { class: 'btn quiet', onclick: () => go('#/hilfe/einrichtung') }, 'Wo bekomme ich den Code?')),
      connMsg ? h('p', { class: 'note ' + connMsg.art, role: connMsg.art === 'fehler' ? 'alert' : 'status', 'data-testid': 'verbinden-meldung' }, connMsg.text) : null);
  }

  function renderPlan() {
    clear(planCard);
    planCard.append(h('h2', {}, 'Planung'));
    if (!S.setup) { planCard.append(h('p', { class: 'hint' }, 'Diese Einstellungen stehen im Sheet und gelten für alle, die es nutzen. Sie sind nach dem Verbinden verfügbar.')); return; }
    let por = String(S.norm.einstellungen.standard_portionen); let sp = String(S.norm.einstellungen.wiederholungssperre_tage);
    const status = h('p', { class: 'note', hidden: true, role: 'status', 'data-testid': 'einstellung-meldung' });
    const save = async (key, val, lo, hi, name) => {
      const n = Number(String(val).replace(',', '.'));
      status.hidden = false;
      if (!Number.isInteger(n) || n < lo || n > hi) { status.className = 'note fehler'; status.textContent = `${name}: bitte eine ganze Zahl von ${lo} bis ${hi} eingeben.`; return; }
      try { await app.saveSetting(key, n); status.className = 'note ok'; status.textContent = `${name} gespeichert.`; } catch (e) { status.className = 'note fehler'; status.textContent = fehlerInfo(e).meldung; }
    };
    planCard.append(
      field('Standard-Portionen pro Tag', h('div', { class: 'row' }, h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 20, value: por, 'data-testid': 'einst-portionen', oninput: (e) => { por = e.target.value; } }),
        h('button', { class: 'btn', 'data-testid': 'einst-portionen-speichern', onclick: () => save('standard_portionen', por, 1, 20, 'Standard-Portionen') }, 'Speichern')), 'Gilt für neue Tage. Pro Tag kannst du die Portionen im Plan ändern.'),
      field('Wiederholungssperre in Tagen', h('div', { class: 'row' }, h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 60, value: sp, 'data-testid': 'einst-sperre', oninput: (e) => { sp = e.target.value; } }),
        h('button', { class: 'btn', 'data-testid': 'einst-sperre-speichern', onclick: () => save('wiederholungssperre_tage', sp, 1, 60, 'Wiederholungssperre') }, 'Speichern')), 'So viele Tage vor dem Start werden bereits gekochte Gerichte beim Vorschlag möglichst vermieden.'),
      status);
  }

  const deviceCard = h('section', { class: 'card', 'data-testid': 'geraet' },
    h('h2', {}, 'Dieses Gerät'),
    field('Dein Name (für Bewertungen)', h('input', { type: 'text', value: S.prefs.name, placeholder: 'z. B. Anna', maxlength: 40, 'data-testid': 'einst-name', onchange: (e) => app.setPrefs({ name: e.target.value.trim() }) }), 'Optional. So können zwei Personen dasselbe Gericht am selben Tag getrennt bewerten.'),
    field('Link zum Google Sheet (optional)', h('input', { type: 'url', value: S.prefs.sheetLink, placeholder: 'https://docs.google.com/spreadsheets/…', 'data-testid': 'einst-sheetlink', onchange: (e) => app.setPrefs({ sheetLink: e.target.value.trim() }) }), 'Wird nur in die Chat-Vorlage unter „Neues Gericht“ eingesetzt und bleibt auf diesem Gerät.'));

  // Darstellung (3 Skins, Auftrag vom 29.11.2026): Hell/Dunkel erzwingen die bisherigen Farbwerte unabhaengig
  // von der Systemeinstellung, Bunt ist ein neues, kraeftiges Farbschema (siehe app.css [data-skin]). Liegt in
  // app.state.prefs.skin wie name/sheetLink oben - selbes setPrefs/storage.js, kein neuer Speicherschluessel,
  // kein Eintrag = noch nicht gewaehlt (main.js laesst es dann automatisch bei Hell/Dunkel nach Systemeinstellung).
  // Die Anwendung selbst (document.documentElement.dataset.skin) passiert zentral in main.js.
  const SKINS = [['hell', 'Hell'], ['dunkel', 'Dunkel'], ['bunt', 'Bunt']];
  const darstellungCard = h('section', { class: 'card', 'data-testid': 'darstellung' });
  function renderDarstellung() {
    clear(darstellungCard);
    const aktiv = S.prefs.skin || '';
    darstellungCard.append(
      h('h2', {}, 'Darstellung'),
      h('p', { class: 'hint' }, 'Farbschema für dieses Gerät. Ohne Auswahl richtet sich die App wie bisher automatisch nach der Systemeinstellung (Hell/Dunkel).'),
      h('div', { class: 'skin-choices', role: 'group', 'aria-label': 'Farbschema' },
        ...SKINS.map(([k, label]) => h('button', {
          class: 'btn' + (aktiv === k ? ' primary' : ''), 'aria-pressed': aktiv === k ? 'true' : 'false',
          'data-testid': `einst-skin-${k}`, onclick: () => { app.setPrefs({ skin: k }); renderDarstellung(); },
        }, label))));
  }
  // Ignorierte Zutaten (F28): Gegenstueck zum "ignorieren"-Icon im Einkaufszettel - von hier aus rueckgaengig
  // machbar ("wieder einkaufen"), sonst gaebe es keinen Weg zurueck, sobald eine Zutat nicht mehr auf dem Zettel
  // auftaucht. Eigenes data-testid je Eintrag (Name, nicht Index) fuer einen stabilen Test-Zugriff.
  const ignoriertCard = h('section', { class: 'card', 'data-testid': 'ignorierte-zutaten' });
  function renderIgnoriert() {
    clear(ignoriertCard);
    const liste = S.norm.ignorierteZutaten || [];
    ignoriertCard.append(
      h('h2', {}, 'Ignorierte Zutaten'),
      h('p', { class: 'hint' }, 'Diese Zutaten lässt der Einkaufszettel immer weg, unabhängig vom Gericht (Icon im Einkaufszettel).'));
    if (!liste.length) { ignoriertCard.append(h('p', { class: 'hint', 'data-testid': 'ignoriert-leer' }, 'Noch keine.')); return; }
    const list = h('ul', { class: 'rank-list' });
    for (const name of liste) {
      list.append(h('li', {}, h('span', { class: 'nm' }, name),
        h('button', {
          class: 'btn small', 'data-testid': `ignoriert-entfernen-${name}`,
          onclick: async () => { const ok = await app.setZutatIgnoriert(name, false); if (ok) renderIgnoriert(); },
        }, 'Wieder einkaufen')));
    }
    ignoriertCard.append(list);
  }
  // Ausgaben (F25): eigenstaendiger Einstiegspunkt, jederzeit nutzbar, unabhaengig vom aktuellen Einkaufszettel.
  const expensesCard = h('section', { class: 'card' },
    h('h2', {}, 'Ausgaben'),
    h('p', { class: 'hint' }, 'Erfasse Einkäufe und Sonderausgaben wie „10 kg Mehl, Mühle“ – unabhängig vom Wochenplan.'),
    h('button', { class: 'btn', 'data-testid': 'btn-ausgaben-oeffnen', onclick: () => go('#/ausgaben') }, 'Ausgaben erfassen'));

  const aboutCard = h('section', { class: 'card' },
    h('h2', {}, 'Hilfe und Info'),
    h('div', { class: 'stack' },
      h('button', { class: 'btn', 'data-testid': 'btn-tour', onclick: () => startTour({}) }, 'Tour starten'),
      h('button', { class: 'btn', onclick: () => go('#/hilfe') }, 'Hilfe öffnen')),
    h('p', { class: 'hint', 'data-testid': 'version' }, `Kochplaner Version ${APP_VERSION}`));

  // Reihenfolge (Nutzerwunsch): haeufig gebrauchte Einstellungen oben, die Sheet-Verbindung (einmalig
  // eingerichtet, danach selten gebraucht) ganz unten statt wie bisher ganz oben.
  root.append(zeitCard, planCard, expensesCard, ignoriertCard, deviceCard, darstellungCard, aboutCard, verb);
  renderConn(); renderPlan(); renderDarstellung(); renderIgnoriert(); renderZeit();
  let sig = `${!!S.setup}|${S.syncedAt}|${S.norm.gerichte.length}|${(S.norm.ignorierteZutaten || []).join(',')}`;
  return {
    el: root,
    update: () => {
      const n = `${!!S.setup}|${S.syncedAt}|${S.norm.gerichte.length}|${(S.norm.ignorierteZutaten || []).join(',')}`;
      if (n !== sig && !connecting) { sig = n; renderConn(); renderPlan(); renderIgnoriert(); }
    },
  };
}
