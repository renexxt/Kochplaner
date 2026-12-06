import test from 'node:test';
import assert from 'node:assert/strict';
import { gesamtdauer, dauerKategorie, bevorzugeNachDauer } from '../../app/js/core/dauer.js';

const g = (dauer_minuten) => ({ dauer_minuten });

test('gesamtdauer: ohne Hauptgericht null, egal was die Beilage sagt', () => {
  assert.equal(gesamtdauer(null, g(20)), null);
  assert.equal(gesamtdauer(null, null), null);
});

test('gesamtdauer: nur Hauptgericht, keine Beilage -> volle Hauptgericht-Dauer', () => {
  assert.equal(gesamtdauer(g(30), null), 30);
});

test('gesamtdauer: Hauptgericht voll + halbe Beilage-Dauer', () => {
  assert.equal(gesamtdauer(g(30), g(20)), 40);
  assert.equal(gesamtdauer(g(25), g(11)), 30.5);
});

test('gesamtdauer: Hauptgericht ohne bekannte Dauer -> null, auch wenn die Beilage eine hat', () => {
  assert.equal(gesamtdauer(g(null), g(20)), null);
});

test('gesamtdauer: Beilage vorhanden, aber ohne bekannte Dauer -> null (keine geratene Summe, D67-Prinzip)', () => {
  assert.equal(gesamtdauer(g(30), g(null)), null);
});

test('dauerKategorie: kurz/mittel/gross anhand der Schwellen, null ohne bekannte Dauer', () => {
  assert.equal(dauerKategorie(null, 20, 45), null);
  assert.equal(dauerKategorie(15, 20, 45), 'kurz');
  assert.equal(dauerKategorie(20, 20, 45), 'mittel');
  assert.equal(dauerKategorie(44, 20, 45), 'mittel');
  assert.equal(dauerKategorie(45, 20, 45), 'gross');
  assert.equal(dauerKategorie(90, 20, 45), 'gross');
});

// Mi 18.11.2026 bis Sa 21.11.2026 (4 Tage, wie im restlichen Projekt ueblich verifiziert)
const norm = { gerichte: [
  { id: 'LANG', dauer_minuten: 60 }, { id: 'KURZ', dauer_minuten: 15 }, { id: 'MITTEL', dauer_minuten: 30 }, { id: 'UNBEKANNT', dauer_minuten: null },
] };
const basisSlots = () => ([
  { datum: '2026-11-18', gericht_id: 'LANG', fixiert: false }, // Mi
  { datum: '2026-11-19', gericht_id: 'KURZ', fixiert: false }, // Do
  { datum: '2026-11-20', gericht_id: 'MITTEL', fixiert: false }, // Fr
  { datum: '2026-11-21', gericht_id: 'LANG', fixiert: false }, // Sa
]);

test('bevorzugeNachDauer: ohne jede Zeit-Einstellung unveraendert', () => {
  const slots = basisSlots();
  assert.deepEqual(bevorzugeNachDauer(slots, norm, null, 20, 45), slots);
  assert.deepEqual(bevorzugeNachDauer(slots, norm, {}, 20, 45), slots);
});

test('bevorzugeNachDauer: Tag mit Wunsch "kurz", aber langem Gericht, tauscht mit einem Tag ohne Wunsch', () => {
  const slots = basisSlots();
  const next = bevorzugeNachDauer(slots, norm, { Mi: 'kurz' }, 20, 45);
  assert.equal(next[0].gericht_id, 'KURZ', 'Mi bekommt das kurze Gericht von Do');
  assert.equal(next[1].gericht_id, 'LANG', 'Do (ohne Wunsch) bekommt im Tausch das lange Gericht');
  assert.equal(next[2].gericht_id, 'MITTEL', 'Fr unveraendert');
  assert.equal(next[3].gericht_id, 'LANG', 'Sa unveraendert');
});

test('bevorzugeNachDauer: passt das Gericht schon, wird nichts getauscht', () => {
  const slots = basisSlots();
  const next = bevorzugeNachDauer(slots, norm, { Do: 'kurz' }, 20, 45);
  assert.deepEqual(next, slots, 'Do hat schon KURZ, keine Aenderung noetig');
});

test('bevorzugeNachDauer: fixierter Tag wird nie angefasst, auch nicht als Tauschquelle', () => {
  const slots = basisSlots();
  slots[1].fixiert = true; // Do (KURZ) ist die einzige passende Quelle, aber fixiert
  const next = bevorzugeNachDauer(slots, norm, { Mi: 'kurz' }, 20, 45);
  assert.deepEqual(next, slots, 'ohne verfuegbaren Tauschpartner bleibt alles wie gewuerfelt');
});

test('bevorzugeNachDauer: unbekannte Dauer blockiert nichts (gilt als passend)', () => {
  const slots = basisSlots();
  slots[0].gericht_id = 'UNBEKANNT';
  const next = bevorzugeNachDauer(slots, norm, { Mi: 'kurz' }, 20, 45);
  assert.deepEqual(next, slots, 'ohne bekannte Dauer gilt der Tag als passend, kein Tausch');
});
