// Kategorie-Icon statt Foto je Gericht (Auftrag vom 29.11.2026, siehe app/js/core/dishIcon.js). dishIconName()
// sucht zuerst im Namen (ueber collate() aus parse.js: Gross-/Kleinschreibung und Umlaute egal), dann im typ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dishIconName } from '../../app/js/core/dishIcon.js';

test('dishIconName: Gefluegel-Woerter im Namen -> huhn', () => {
  assert.equal(dishIconName({ name: 'Hähnchenschenkel mit Kartoffelbrei', typ: 'hauptgericht' }), 'huhn');
  assert.equal(dishIconName({ name: 'HAHNCHENBRUST mit Reis', typ: 'hauptgericht' }), 'huhn', 'Gross-/Kleinschreibung egal');
  assert.equal(dishIconName({ name: 'Putengeschnetzeltes' }), 'huhn');
});

test('dishIconName: Fisch/Meeresfruechte-Woerter -> fisch', () => {
  assert.equal(dishIconName({ name: 'Lachsfilet mit Spargel' }), 'fisch');
  assert.equal(dishIconName({ name: 'Garnelenpfanne' }), 'fisch');
});

test('dishIconName: Fleisch-Woerter -> fleisch', () => {
  assert.equal(dishIconName({ name: 'Rindergulasch' }), 'fleisch');
  assert.equal(dishIconName({ name: 'Schweineschnitzel mit Pommes' }), 'fleisch');
});

test('dishIconName: Nudeln/Pasta -> nudeln ("Spaghetti Bolognese" aus dem Auftrag)', () => {
  assert.equal(dishIconName({ name: 'Spaghetti Bolognese' }), 'nudeln');
  assert.equal(dishIconName({ name: 'Käsespätzle' }), 'nudeln');
  assert.equal(dishIconName({ name: 'Lasagne' }), 'nudeln');
});

test('dishIconName: Suppe/Eintopf -> suppe, Salat -> salat', () => {
  assert.equal(dishIconName({ name: 'Linsensuppe' }), 'suppe');
  assert.equal(dishIconName({ name: 'Gemüseeintopf' }), 'suppe', 'Eintopf vor Gemuese (steht vorn im Auftrag)');
  assert.equal(dishIconName({ name: 'Griechischer Salat' }), 'salat');
});

test('dishIconName: Kuchen/Torte -> kuchen ("Zitronenkuchen" aus dem Auftrag)', () => {
  assert.equal(dishIconName({ name: 'Zitronenkuchen' }), 'kuchen');
  assert.equal(dishIconName({ name: 'Käsekuchen' }), 'kuchen');
  assert.equal(dishIconName({ name: 'Apfeltorte' }), 'kuchen');
});

test('dishIconName: Dessert ohne Namenstreffer -> kuchen ueber den typ-Fallback', () => {
  assert.equal(dishIconName({ name: 'Panna Cotta', typ: 'dessert' }), 'kuchen');
});

test('dishIconName: Gemuese- und Reis-Woerter', () => {
  assert.equal(dishIconName({ name: 'Brokkoliauflauf' }), 'gemuese');
  assert.equal(dishIconName({ name: 'Gemüsepfanne' }), 'gemuese');
  assert.equal(dishIconName({ name: 'Pilzrisotto' }), 'reis');
  assert.equal(dishIconName({ name: 'Gemüsereispfanne' }), 'gemuese', 'Gemuese steht vor Reis in der Reihenfolge des Auftrags');
});

test('dishIconName: unbekannter Name mit typ=beilage -> beilage', () => {
  assert.equal(dishIconName({ name: 'Xyzzy-Gericht', typ: 'beilage' }), 'beilage');
});

test('dishIconName: komplett unbekannt (kein Namenstreffer, kein dessert/beilage-typ) -> essen', () => {
  assert.equal(dishIconName({ name: 'Xyzzy-Gericht', typ: 'hauptgericht' }), 'essen');
  assert.equal(dishIconName({ name: 'Mysteriöses Gericht' }), 'essen');
});

test('dishIconName: robust gegen fehlende Angaben (kein Absturz ohne gericht/name/typ)', () => {
  assert.equal(dishIconName(null), 'essen');
  assert.equal(dishIconName({}), 'essen');
  assert.equal(dishIconName({ name: '' }), 'essen');
});
