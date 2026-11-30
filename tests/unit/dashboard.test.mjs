// Dashboard (Plan-Bildschirm als Uebersicht, Auftrag vom 29.11.2026): reine Logik fuer
// - Reihenfolge/Sichtbarkeit der drei Kacheln (Wochenraster, Wochenkalorien, Ausgaben), gespeichert in den
//   vorhandenen app.prefs (wie tourDone ueber storage.js, siehe state.test.mjs).
// - Die Wochenkalorien-Summe (kcal pro Portion ueber alle 7 Plan-Tage) und die Ausgaben-Summe fuer eine Woche.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DASHBOARD_KACHELN, normalizeDashboardPrefs, moveKachel, reorderKachel, toggleHidden, wochenKcal, wochenKcalProTag, summeAusgaben,
} from '../../app/js/core/dashboard.js';

// ---- normalizeDashboardPrefs: tolerant gegen fehlende/unbekannte Eintraege (z. B. nach einem Update, das eine
// neue Kachel einfuehrt, oder einem manipulierten Speicher) -----------------------------------------------------
test('Dashboard: ohne gespeicherte Einstellung ist die Standard-Reihenfolge alle drei Kacheln, nichts versteckt', () => {
  assert.deepEqual(normalizeDashboardPrefs(undefined), { order: DASHBOARD_KACHELN.slice(), hidden: [] });
  assert.deepEqual(normalizeDashboardPrefs(null), { order: DASHBOARD_KACHELN.slice(), hidden: [] });
  assert.deepEqual(normalizeDashboardPrefs({}), { order: DASHBOARD_KACHELN.slice(), hidden: [] });
});

test('Dashboard: eine gespeicherte Reihenfolge/Sichtbarkeit bleibt erhalten', () => {
  const r = normalizeDashboardPrefs({ order: ['ausgaben', 'wochenkalorien', 'wochenraster'], hidden: ['wochenkalorien'] });
  assert.deepEqual(r, { order: ['ausgaben', 'wochenkalorien', 'wochenraster'], hidden: ['wochenkalorien'] });
});

test('Dashboard: unbekannte Kachel-Ids in Reihenfolge/Sichtbarkeit werden ausgefiltert', () => {
  const r = normalizeDashboardPrefs({ order: ['ausgaben', 'erfunden', 'wochenraster', 'wochenkalorien'], hidden: ['erfunden', 'ausgaben'] });
  assert.deepEqual(r.order, ['ausgaben', 'wochenraster', 'wochenkalorien']);
  assert.deepEqual(r.hidden, ['ausgaben']);
});

test('Dashboard: fehlt eine Kachel in einer aelteren gespeicherten Reihenfolge, wird sie hinten angehaengt (verschwindet nicht einfach)', () => {
  const r = normalizeDashboardPrefs({ order: ['ausgaben', 'wochenraster'], hidden: [] });
  assert.deepEqual(r.order, ['ausgaben', 'wochenraster', 'wochenkalorien']);
});

// ---- moveKachel: Nachbartausch, an den Raendern ohne Wirkung ---------------------------------------------------
test('Dashboard: moveKachel vertauscht mit der Nachbarin, am Rand ohne Wirkung', () => {
  const o = ['wochenraster', 'wochenkalorien', 'ausgaben'];
  assert.deepEqual(moveKachel(o, 'wochenkalorien', -1), ['wochenkalorien', 'wochenraster', 'ausgaben']);
  assert.deepEqual(moveKachel(o, 'wochenkalorien', 1), ['wochenraster', 'ausgaben', 'wochenkalorien']);
  assert.deepEqual(moveKachel(o, 'wochenraster', -1), o, 'erste Kachel laesst sich nicht nach oben verschieben');
  assert.deepEqual(moveKachel(o, 'ausgaben', 1), o, 'letzte Kachel laesst sich nicht nach unten verschieben');
  assert.deepEqual(moveKachel(o, 'unbekannt', -1), o, 'unbekannte Id aendert nichts');
});

// ---- toggleHidden: An/Aus --------------------------------------------------------------------------------------
test('Dashboard: toggleHidden schaltet eine Kachel sichtbar/versteckt um', () => {
  assert.deepEqual(toggleHidden([], 'ausgaben'), ['ausgaben']);
  assert.deepEqual(toggleHidden(['ausgaben'], 'ausgaben'), []);
  assert.deepEqual(toggleHidden(['wochenkalorien'], 'ausgaben'), ['wochenkalorien', 'ausgaben']);
});

// ---- reorderKachel: Drag-and-Drop an eine beliebige Position (ergaenzt moveKachel, ersetzt es nicht) ----------
test('Dashboard reorderKachel: die gezogene Kachel landet genau an der Stelle der Ablage-Kachel, der Rest rutscht zusammen', () => {
  const o = ['wochenraster', 'wochenkalorien', 'ausgaben'];
  assert.deepEqual(reorderKachel(o, 'ausgaben', 'wochenraster'), ['ausgaben', 'wochenraster', 'wochenkalorien'], 'von hinten nach vorne');
  assert.deepEqual(reorderKachel(o, 'wochenraster', 'ausgaben'), ['wochenkalorien', 'wochenraster', 'ausgaben'], 'von vorne nach hinten');
  assert.deepEqual(reorderKachel(o, 'wochenkalorien', 'wochenraster'), ['wochenkalorien', 'wochenraster', 'ausgaben'], 'Nachbar-Tausch ergibt dasselbe wie moveKachel(-1)');
});
test('Dashboard reorderKachel: vonId === nachId oder eine unbekannte Id aendert nichts', () => {
  const o = ['wochenraster', 'wochenkalorien', 'ausgaben'];
  assert.deepEqual(reorderKachel(o, 'ausgaben', 'ausgaben'), o, 'auf sich selbst gezogen');
  assert.deepEqual(reorderKachel(o, 'erfunden', 'ausgaben'), o, 'unbekannte gezogene Kachel');
  assert.deepEqual(reorderKachel(o, 'ausgaben', 'erfunden'), o, 'unbekanntes Ablageziel');
});

// ---- wochenKcal: Summe der kcal pro Portion ueber die 7 Plan-Tage ----------------------------------------------
const gericht = (id, kcal_pro_portion, basis_portionen = 2, zutaten = []) => ({ id, kcal_pro_portion, basis_portionen, zutaten });
const zutat = (name, menge, einheit) => ({ name, menge, einheit });

test('Dashboard wochenKcal: Tage ohne jedes Gericht zaehlen nicht mit (auch nicht als "fehlt")', () => {
  const norm = { gerichte: [], lebensmittel: [], richtgewichte: [] };
  const slots = [{ gericht_id: null, beilage_id: null }, { gericht_id: null, beilage_id: null }];
  assert.deepEqual(wochenKcal(norm, slots), { summe: 0, tage: 0, fehlt: 0, ca: false, durchschnitt: null });
});

test('Dashboard wochenKcal: addiert kcal pro Portion ueber Hauptgericht und Beilage je Tag; Tage mit Gericht, aber ganz ohne Zahl, zaehlen als "fehlt"', () => {
  const norm = {
    gerichte: [
      gericht('G1', 400), // Tag 0: nur Hauptgericht, manuell
      gericht('G2', null, 2, [zutat('Reis', 200, 'g')]), // Tag 1 Hauptgericht: berechnet (130)
      gericht('G3', null, 1, [zutat('Unbekannt', 50, 'g')]), // Tag 2: kein Treffer -> "kcal fehlt"
      gericht('G4', 50, 1), // Tag 1 + Tag 4: Beilage, manuell
      gericht('G5', null, 2, [zutat('Mehl', 100, 'g'), zutat('Geheimzutat', 10, 'Stück')]), // Tag 5: ca. (eine Zutat nicht zuordenbar)
    ],
    lebensmittel: [{ name: 'Reis', kcal_je_100g: 130 }, { name: 'Mehl', kcal_je_100g: 360 }],
    richtgewichte: [],
  };
  const slots = [
    { gericht_id: 'G1', beilage_id: null }, // 400
    { gericht_id: 'G2', beilage_id: 'G4' }, // 130 + 50 = 180
    { gericht_id: 'G3', beilage_id: null }, // fehlt
    { gericht_id: null, beilage_id: null }, // leer, zaehlt nicht
    { gericht_id: null, beilage_id: 'G4' }, // nur Beilage: 50
    { gericht_id: 'G5', beilage_id: null }, // 180, ca.
    { gericht_id: null, beilage_id: null }, // leer, zaehlt nicht
  ];
  const r = wochenKcal(norm, slots);
  assert.equal(r.tage, 4, 'vier Tage mit mindestens einer kcal-Zahl (0,1,4,5)');
  assert.equal(r.fehlt, 1, 'ein Tag mit Gericht, aber ohne jede kcal-Zahl (Tag 2)');
  assert.equal(r.summe, 400 + 180 + 50 + 180);
  assert.equal(r.ca, true, 'mindestens ein beitragender Tag ist eine Schaetzung (Tag 5)');
  assert.equal(r.durchschnitt, (400 + 180 + 50 + 180) / 4, 'Durchschnitt zaehlt nur ueber die Tage mit Zahl (4), nicht ueber alle 7 Plan-Tage');
});

test('Dashboard wochenKcal: ohne jede Schaetzung bleibt ca. false', () => {
  const norm = { gerichte: [gericht('G1', 400), gericht('G2', 200)], lebensmittel: [], richtgewichte: [] };
  const slots = [{ gericht_id: 'G1', beilage_id: null }, { gericht_id: 'G2', beilage_id: null }];
  const r = wochenKcal(norm, slots);
  assert.deepEqual(r, { summe: 600, tage: 2, fehlt: 0, ca: false, durchschnitt: 300 });
});

test('Dashboard wochenKcal: Durchschnitt rundet (nicht glatt teilbare Summe)', () => {
  const norm = { gerichte: [gericht('G1', 100), gericht('G2', 100), gericht('G3', 101)], lebensmittel: [], richtgewichte: [] };
  const slots = [{ gericht_id: 'G1', beilage_id: null }, { gericht_id: 'G2', beilage_id: null }, { gericht_id: 'G3', beilage_id: null }];
  const r = wochenKcal(norm, slots);
  assert.equal(r.summe, 301);
  assert.equal(r.tage, 3);
  assert.equal(r.durchschnitt, Math.round((301 / 3) * 1e4) / 1e4, 'auf 4 Nachkommastellen gerundet wie die Summe (rund4)');
});

// ---- wochenKcalProTag: Rohdaten pro Tag, Grundlage von wochenKcal (oben) und dem Balkendiagramm der Dashboard-
// Kachel (plan.js renderDashboard) ------------------------------------------------------------------------------
test('Dashboard wochenKcalProTag: ein Tag ganz ohne Gericht hat hatGericht=false, kcal und ca bleiben ohne Bedeutung', () => {
  const norm = { gerichte: [], lebensmittel: [], richtgewichte: [] };
  assert.deepEqual(wochenKcalProTag(norm, [{ gericht_id: null, beilage_id: null }]), [{ hatGericht: false, kcal: null, ca: false }]);
  assert.deepEqual(wochenKcalProTag(norm, []), [], 'keine Slots -> leeres Array');
});
test('Dashboard wochenKcalProTag: ein Eintrag je Slot in derselben Reihenfolge, mit Haupt+Beilage-Summe, "fehlt" als kcal:null und ca je Tag', () => {
  const norm = {
    gerichte: [
      gericht('G1', 400), // Tag 0: nur Hauptgericht, manuell
      gericht('G2', null, 2, [zutat('Reis', 200, 'g')]), // Tag 1 Hauptgericht: berechnet (130)
      gericht('G3', null, 1, [zutat('Unbekannt', 50, 'g')]), // Tag 2: kein Treffer -> kcal null
      gericht('G4', 50, 1), // Tag 1 + Tag 4: Beilage, manuell
      gericht('G5', null, 2, [zutat('Mehl', 100, 'g'), zutat('Geheimzutat', 10, 'Stück')]), // Tag 5: ca. (eine Zutat nicht zuordenbar)
    ],
    lebensmittel: [{ name: 'Reis', kcal_je_100g: 130 }, { name: 'Mehl', kcal_je_100g: 360 }],
    richtgewichte: [],
  };
  const slots = [
    { gericht_id: 'G1', beilage_id: null }, // 400
    { gericht_id: 'G2', beilage_id: 'G4' }, // 130 + 50 = 180
    { gericht_id: 'G3', beilage_id: null }, // kcal null, trotzdem hatGericht
    { gericht_id: null, beilage_id: null }, // ganz leer
    { gericht_id: null, beilage_id: 'G4' }, // nur Beilage: 50
    { gericht_id: 'G5', beilage_id: null }, // 180, ca.
  ];
  const r = wochenKcalProTag(norm, slots);
  assert.equal(r.length, 6, 'ein Eintrag je Slot, auch der ganz leere Tag');
  assert.deepEqual(r[0], { hatGericht: true, kcal: 400, ca: false });
  assert.deepEqual(r[1], { hatGericht: true, kcal: 180, ca: false });
  assert.deepEqual(r[2], { hatGericht: true, kcal: null, ca: false }, 'Gericht ohne jede kcal-Zahl: kcal null (kein eigenes "fehlt"-Feld wie bei wochenKcal)');
  assert.deepEqual(r[3], { hatGericht: false, kcal: null, ca: false });
  assert.deepEqual(r[4], { hatGericht: true, kcal: 50, ca: false }, 'nur eine Beilage reicht fuer hatGericht/kcal');
  assert.deepEqual(r[5], { hatGericht: true, kcal: 180, ca: true });
});
test('Dashboard wochenKcalProTag/wochenKcal: konsistent zueinander (wochenKcal baut auf wochenKcalProTag auf, keine doppelte Logik)', () => {
  const norm = { gerichte: [gericht('G1', 400), gericht('G2', 200)], lebensmittel: [], richtgewichte: [] };
  const slots = [{ gericht_id: 'G1', beilage_id: null }, { gericht_id: null, beilage_id: null }, { gericht_id: 'G2', beilage_id: null }];
  const proTag = wochenKcalProTag(norm, slots);
  const tageMitGericht = proTag.filter((t) => t.hatGericht);
  const mitZahl = tageMitGericht.filter((t) => t.kcal !== null);
  const wk = wochenKcal(norm, slots);
  assert.equal(wk.tage, mitZahl.length);
  assert.equal(wk.fehlt, tageMitGericht.length - mitZahl.length);
  assert.equal(wk.summe, mitZahl.reduce((s, t) => s + t.kcal, 0));
});

// ---- summeAusgaben: Summe im Zeitraum (beide Grenzen einschliesslich) ------------------------------------------
test('Dashboard summeAusgaben: nur Eintraege im Zeitraum (einschliesslich beider Grenzen) zaehlen', () => {
  const ausgaben = [
    { datum: '2026-11-17', betrag: 10, beschreibung: 'vor der Woche' },
    { datum: '2026-11-18', betrag: 12.5, beschreibung: 'erster Tag' },
    { datum: '2026-11-20', betrag: 23.5, beschreibung: 'mitten in der Woche' },
    { datum: '2026-11-24', betrag: 7, beschreibung: 'letzter Tag' },
    { datum: '2026-11-25', betrag: 100, beschreibung: 'nach der Woche' },
  ];
  assert.equal(summeAusgaben(ausgaben, '2026-11-18', '2026-11-24'), 12.5 + 23.5 + 7);
});

test('Dashboard summeAusgaben: leere Liste und fehlender Treffer ergeben 0, Datum mit Uhrzeit wird auf den Tag gekuerzt', () => {
  assert.equal(summeAusgaben([], '2026-11-18', '2026-11-24'), 0);
  assert.equal(summeAusgaben(undefined, '2026-11-18', '2026-11-24'), 0);
  const ausgaben = [{ datum: '2026-11-20T09:30:00', betrag: 5, beschreibung: 'x' }];
  assert.equal(summeAusgaben(ausgaben, '2026-11-18', '2026-11-24'), 5);
});

test('Dashboard summeAusgaben: rundet auf 2 Nachkommastellen (keine Gleitkomma-Reste)', () => {
  const ausgaben = [{ datum: '2026-11-18', betrag: 0.1 }, { datum: '2026-11-19', betrag: 0.2 }];
  assert.equal(summeAusgaben(ausgaben, '2026-11-18', '2026-11-24'), 0.3);
});
