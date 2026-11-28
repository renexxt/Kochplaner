import test from 'node:test';
import assert from 'node:assert/strict';
import { compactMeal } from '../../app/js/core/format.js';

// F27: Formatierung der Kompaktraster-Zeile im Wochenraster (nur Name(n), keine Zusatzinfos).
test('F27: compactMeal - nur Hauptgericht', () => {
  assert.equal(compactMeal('Spaghetti Bolognese', null), 'Spaghetti Bolognese');
  assert.equal(compactMeal('Spaghetti Bolognese', undefined), 'Spaghetti Bolognese');
  assert.equal(compactMeal('Spaghetti Bolognese', ''), 'Spaghetti Bolognese');
});

test('F27: compactMeal - Hauptgericht und Beilage werden mit " + " verbunden', () => {
  assert.equal(compactMeal('Hähnchenschlägel', 'Bohnengemüse'), 'Hähnchenschlägel + Bohnengemüse');
});

test('F27: compactMeal - leerer Tag ergibt einen Gedankenstrich, nicht einen leeren Text', () => {
  assert.equal(compactMeal(null, null), '–');
  assert.equal(compactMeal(undefined, undefined), '–');
  assert.equal(compactMeal('', ''), '–');
});

test('F27: compactMeal - nur Beilage ohne Hauptgericht (kommt in der App nicht vor, aber keine Ausnahme)', () => {
  assert.equal(compactMeal(null, 'Bohnengemüse'), 'Bohnengemüse');
});
