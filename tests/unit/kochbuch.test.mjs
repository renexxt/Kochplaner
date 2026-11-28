import test from 'node:test';
import assert from 'node:assert/strict';
import { Fr } from '../../app/js/core/fraction.js';
import { normalize } from '../../app/js/core/normalize.js';
import { skaliereZutat, skaliereZutaten, kcalEinzeln } from '../../app/js/core/kochbuch.js';

// Hilfsfunktion: baut eine Zutat mit echter Bruch-Menge (_menge), wie sie normalize.js liefert.
const zutat = (name, menge, einheit) => ({ name, einheit, _menge: menge === null ? null : Fr.parseDecimal(String(menge)) });
const gericht = (basis_portionen, zutaten) => ({ basis_portionen, zutaten });

test('Kochbuch: skaliert eine Zutat proportional zu Portionen/Basisportionen (wie F05)', () => {
  const z = zutat('Mehl', 200, 'g');
  assert.deepEqual(skaliereZutat(z, 4, 2), { name: 'Mehl', einheit: 'g', menge: 400, anzeige: '400 g Mehl' });
  assert.deepEqual(skaliereZutat(z, 1, 2), { name: 'Mehl', einheit: 'g', menge: 100, anzeige: '100 g Mehl' });
  assert.deepEqual(skaliereZutat(z, 2, 2), { name: 'Mehl', einheit: 'g', menge: 200, anzeige: '200 g Mehl' });
});

test('Kochbuch: 2, dann 5, dann wieder 2 Portionen liefert exakt wieder denselben Wert (F05-Eigenschaft)', () => {
  const z = zutat('Hackfleisch', 300, 'g');
  const basis = 3;
  const bei2 = skaliereZutat(z, 2, basis);
  skaliereZutat(z, 5, basis); // Zwischenschritt, Ergebnis wird nicht weiterverwendet
  const bei2nochmal = skaliereZutat(z, 2, basis);
  assert.deepEqual(bei2nochmal, bei2);
});

test('Kochbuch: Zutat ohne Menge ("nach Geschmack") skaliert nicht, zeigt nur den Namen', () => {
  const z = zutat('Salz', null, 'Prise');
  assert.deepEqual(skaliereZutat(z, 6, 2), { name: 'Salz', einheit: 'Prise', menge: null, anzeige: 'Salz' });
});

test('Kochbuch: skaliereZutaten skaliert die ganze Liste eines Gerichts in Reihenfolge, auch ohne Zutaten', () => {
  const g = gericht(2, [zutat('Mehl', 200, 'g'), zutat('Zucker', 100, 'g'), zutat('Salz', null, 'Prise')]);
  const r = skaliereZutaten(g, 4);
  assert.deepEqual(r.map((x) => x.anzeige), ['400 g Mehl', '200 g Zucker', 'Salz']);
  assert.deepEqual(skaliereZutaten(gericht(2, []), 4), []);
});

test('Kochbuch: skaliereZutaten laesst Zutaten mit einkaufen = nein nicht aus (anders als der Einkaufszettel)', () => {
  const g = gericht(2, [{ name: 'Wasser', einheit: 'ml', einkaufen: false, _menge: Fr.of(500) }]);
  assert.deepEqual(skaliereZutaten(g, 2).map((x) => x.anzeige), ['500 ml Wasser']);
});

test('Kochbuch: Stueck-Mengen werden nicht auf 0,5 aufgerundet (anders als die aggregierte Einkaufsliste, D09)', () => {
  const z = zutat('Ei', 1, 'Stück'); // Basis 4, Zielportionen 3 -> 0,75 Stueck
  assert.deepEqual(skaliereZutat(z, 3, 4), { name: 'Ei', einheit: 'Stück', menge: 0.75, anzeige: '0,75 Stück Ei' });
});

test('Kochbuch: basis_portionen <= 0 faellt auf 1 zurueck (Schutz wie basis_portionen ueberall im Code)', () => {
  const z = zutat('X', 10, 'g');
  assert.deepEqual(skaliereZutat(z, 2, 0), { name: 'X', einheit: 'g', menge: 20, anzeige: '20 g X' });
});

test('Kochbuch: kcalEinzeln liefert kcal pro Portion (automatisch berechnet) und kcal gesamt fuer die gewaehlten Portionen', () => {
  const g = { basis_portionen: 2, kcal_pro_portion: null, zutaten: [{ name: 'Reis', menge: 200, einheit: 'g' }] };
  const r = kcalEinzeln(g, [{ name: 'Reis', kcal_je_100g: 130 }], [], 5);
  assert.equal(r.kcal_pro_portion, 130);
  assert.equal(r.quelle, 'berechnet');
  assert.equal(r.kcal_gesamt, 650, '130 kcal pro Portion x 5 Portionen');
});

test('Kochbuch: kcalEinzeln - manueller Wert bleibt unangetastet, kcal gesamt skaliert trotzdem mit', () => {
  const g = { basis_portionen: 2, kcal_pro_portion: 400, zutaten: [] };
  const r = kcalEinzeln(g, [], [], 3);
  assert.equal(r.quelle, 'manuell');
  assert.equal(r.kcal_pro_portion, 400);
  assert.equal(r.kcal_gesamt, 1200);
});

test('Kochbuch: kcalEinzeln - kcal fehlt (kein Treffer) ergibt kcal_gesamt = null statt zu raten', () => {
  const g = { basis_portionen: 2, kcal_pro_portion: null, zutaten: [{ name: 'Unbekannt', menge: 100, einheit: 'g' }] };
  const r = kcalEinzeln(g, [], [], 3);
  assert.equal(r.kcal_pro_portion, null);
  assert.equal(r.kcal_gesamt, null);
  assert.equal(r.text, 'kcal fehlt');
});

test('Kochbuch: zusammen mit normalize.js - echtes Gericht aus Rohdaten skaliert korrekt', () => {
  const norm = normalize({
    Gerichte: [{ id: 'G001', name: 'Testgericht', basis_portionen: 4 }],
    Zutaten: [
      { gericht_id: 'G001', pos: 1, name: 'Mehl', menge: '500', einheit: 'g' },
      { gericht_id: 'G001', pos: 2, name: 'Salz', menge: '', einheit: 'Prise' },
    ],
  });
  const r = skaliereZutaten(norm.gerichte[0], 2);
  assert.deepEqual(r.map((x) => x.anzeige), ['250 g Mehl', 'Salz']);
});
