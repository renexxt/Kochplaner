// F25 Ausgaben erfassen: Validierung des Betrags (D03, D59) und Sortierung der Liste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBetrag, betragGueltig, BETRAG_MAX, sortAusgaben, ausgabenStatistik } from '../../app/js/core/expenses.js';

test('parseBetrag: Zahl, Dezimalkomma und -punkt, Leerzeichen am Rand', () => {
  assert.equal(parseBetrag('23,50'), 23.5);
  assert.equal(parseBetrag('23.50'), 23.5);
  assert.equal(parseBetrag('  23,50  '), 23.5);
  assert.equal(parseBetrag(23.5), 23.5);
  assert.equal(parseBetrag('0'), 0);
  assert.equal(parseBetrag(0), 0);
});

test('parseBetrag: leer, nicht lesbar oder falscher Typ ergibt null', () => {
  assert.equal(parseBetrag(''), null);
  assert.equal(parseBetrag('   '), null);
  assert.equal(parseBetrag(null), null);
  assert.equal(parseBetrag(undefined), null);
  assert.equal(parseBetrag('abc'), null);
  assert.equal(parseBetrag('12,50 €'), null);
  assert.equal(parseBetrag(true), null);
  assert.equal(parseBetrag('-5'), null);
  assert.equal(parseBetrag(NaN), null);
});

test('parseBetrag: mehrdeutiger Tausenderpunkt wie bei Mengen/kcal nicht extra geprueft (Backend validiert Bereich, nicht Eindeutigkeit)', () => {
  // Bewusst anders als core/parse.js parseAmount: hier geht es nur um Geldbetraege, keine Bruch-/Mengensyntax.
  assert.equal(parseBetrag('1/2'), null);
  assert.equal(parseBetrag('½'), null);
});

test('betragGueltig: groesser als 0, hoechstens BETRAG_MAX', () => {
  assert.equal(betragGueltig(parseBetrag('23,50')), true);
  assert.equal(betragGueltig(0), false);
  assert.equal(betragGueltig(-5), false);
  assert.equal(betragGueltig(BETRAG_MAX), true);
  assert.equal(betragGueltig(BETRAG_MAX + 0.01), false);
  assert.equal(betragGueltig(null), false);
  assert.equal(betragGueltig(undefined), false);
  assert.equal(betragGueltig(NaN), false);
});

test('sortAusgaben: neueste (angelegt_am) zuerst, Original bleibt unveraendert', () => {
  const l = [
    { datum: '2026-11-10', betrag: 10, beschreibung: 'A', angelegt_am: '2026-11-10T08:00:00' },
    { datum: '2026-11-12', betrag: 20, beschreibung: 'B', angelegt_am: '2026-11-12T08:00:00' },
    { datum: '2026-11-11', betrag: 30, beschreibung: 'C', angelegt_am: '2026-11-11T08:00:00' },
  ];
  const kopie = JSON.stringify(l);
  assert.deepEqual(sortAusgaben(l).map((x) => x.beschreibung), ['B', 'C', 'A']);
  assert.equal(JSON.stringify(l), kopie, 'sortAusgaben aendert die uebergebene Liste nicht');
});

test('sortAusgaben: gleiche angelegt_am-Sekunde (zwei Ausgaben kurz nacheinander) - die zuletzt angelegte Zeile bleibt oben', () => {
  // ausgaben_lesen liefert Zeilen immer in Anlege-Reihenfolge (Append-only); bei Zeitstempel-Gleichstand
  // (Sekundenaufloesung) muss die spaeter angelegte (hinten in der Liste) trotzdem oben erscheinen.
  const l = [
    { datum: '2026-10-05', betrag: 45.9, beschreibung: 'Zuerst', angelegt_am: '2026-11-20T18:00:05' },
    { datum: '2026-11-20', betrag: 12.3, beschreibung: 'Danach', angelegt_am: '2026-11-20T18:00:05' },
  ];
  assert.deepEqual(sortAusgaben(l).map((x) => x.beschreibung), ['Danach', 'Zuerst']);
});

// ---- ausgabenStatistik: Kennzahlen fuer die Uebersicht-Karte (F25) ---------------------------------------------
test('ausgabenStatistik: leere/fehlende Liste - anzahl und summe 0, proWoche und hoechste null', () => {
  assert.deepEqual(ausgabenStatistik([]), { anzahl: 0, summe: 0, proWoche: null, hoechste: null });
  assert.deepEqual(ausgabenStatistik(undefined), { anzahl: 0, summe: 0, proWoche: null, hoechste: null });
});

test('ausgabenStatistik: ein Eintrag - proWoche gleich der Summe (mindestens 1 Woche als Nenner), hoechste ist der Eintrag selbst', () => {
  const a = { datum: '2026-11-10', betrag: 42, beschreibung: 'Wocheneinkauf', angelegt_am: '2026-11-10T08:00:00' };
  assert.deepEqual(ausgabenStatistik([a]), { anzahl: 1, summe: 42, proWoche: 42, hoechste: a });
});

test('ausgabenStatistik: mehrere Eintraege ueber mehrere Wochen - proWoche ist Summe geteilt durch aufgerundete Wochenzahl', () => {
  const liste = [
    { datum: '2026-11-01', betrag: 70, beschreibung: 'Woche 1', angelegt_am: '2026-11-01T08:00:00' },
    { datum: '2026-11-08', betrag: 50, beschreibung: 'Woche 2', angelegt_am: '2026-11-08T08:00:00' },
    { datum: '2026-11-15', betrag: 30, beschreibung: 'Woche 3', angelegt_am: '2026-11-15T08:00:00' },
  ];
  // Spanne 01.11. bis 15.11. = 15 Tage (beide Tage eingeschlossen) -> Math.ceil(15 / 7) = 3 Wochen.
  assert.deepEqual(ausgabenStatistik(liste), { anzahl: 3, summe: 150, proWoche: 50, hoechste: liste[0] });
});

test('ausgabenStatistik: wenige Eintraege innerhalb weniger Tage - mindestens 1 Woche als Nenner, kein unrealistisch hoher Wert', () => {
  const liste = [
    { datum: '2026-11-10', betrag: 20, beschreibung: 'Montag' },
    { datum: '2026-11-11', betrag: 20, beschreibung: 'Dienstag' },
  ];
  // Spanne nur 2 Tage; ohne Mindestmass waere der Nenner 2/7 Wochen und proWoche damit (unrealistisch) 140.
  assert.equal(ausgabenStatistik(liste).proWoche, 40);
});

test('ausgabenStatistik: zwei gleich hohe Hoechstbetraege - die zuerst gefundene (fruehester Index) gilt', () => {
  const liste = [
    { datum: '2026-11-10', betrag: 50, beschreibung: 'Zuerst' },
    { datum: '2026-11-11', betrag: 50, beschreibung: 'Danach' },
    { datum: '2026-11-12', betrag: 10, beschreibung: 'Klein' },
  ];
  assert.equal(ausgabenStatistik(liste).hoechste.beschreibung, 'Zuerst');
});

test('ausgabenStatistik: Datum mit Uhrzeit-Suffix wird wie bei sortAusgaben auf den Tag gekuerzt', () => {
  const liste = [
    { datum: '2026-11-10T08:00:00', betrag: 10, beschreibung: 'morgens' },
    { datum: '2026-11-10T20:00:00', betrag: 5, beschreibung: 'abends' },
  ];
  // Beide Eintraege am selben Kalendertag (Zeitanteil wird abgeschnitten) -> Spanne 1 Tag -> 1 Woche als Nenner.
  assert.deepEqual(ausgabenStatistik(liste), { anzahl: 2, summe: 15, proWoche: 15, hoechste: liste[0] });
});

test('ausgabenStatistik: Summe und proWoche runden auf 2 Nachkommastellen (keine Gleitkomma-Reste)', () => {
  const liste = [
    { datum: '2026-11-10', betrag: 0.1, beschreibung: 'a' },
    { datum: '2026-11-10', betrag: 0.2, beschreibung: 'b' },
  ];
  const s = ausgabenStatistik(liste);
  assert.equal(s.summe, 0.3);
  assert.equal(s.proWoche, 0.3);
});
