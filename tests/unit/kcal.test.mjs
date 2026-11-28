import test from 'node:test';
import assert from 'node:assert/strict';
import { berechneKcalProPortion, kcalAnzeige, kcalTag } from '../../app/js/core/kcal.js';
import { normalize } from '../../app/js/core/normalize.js';

// Hilfsfunktion: baut ein normalisiertes Gericht direkt (ohne Umweg ueber ein xlsx), passend zur Form aus normalize.js.
const gericht = (basis_portionen, kcal_pro_portion, zutaten) => ({ basis_portionen, kcal_pro_portion, zutaten });
const zutat = (name, menge, einheit) => ({ name, menge, einheit });

test('F24: bekannte Zutat in g wird direkt ueber Lebensmittel.kcal_je_100g umgerechnet', () => {
  const g = gericht(2, null, [zutat('Reis', 200, 'g')]);
  const lebensmittel = [{ name: 'Reis', kcal_je_100g: 130 }];
  const r = berechneKcalProPortion(g, lebensmittel, []);
  // 200 g * 130 kcal/100g = 260 kcal fuer 2 Portionen -> 130 kcal pro Portion
  assert.deepEqual(r, { kcal_pro_portion: 130, quelle: 'berechnet', ca: false, nicht_zuordenbar: 0 });
});

test('F24: bekannte Zutat in Stück wird erst ueber Richtgewichte in Gramm umgerechnet, dann ueber Lebensmittel', () => {
  const g = gericht(2, null, [zutat('Ei', 4, 'Stück')]);
  const lebensmittel = [{ name: 'Ei', kcal_je_100g: 155 }];
  const richtgewichte = [{ name: 'Ei', einheit: 'Stück', gramm: 55 }];
  const r = berechneKcalProPortion(g, lebensmittel, richtgewichte);
  // 4 Stück * 55 g = 220 g; 220 g * 155 kcal/100g = 341 kcal fuer 2 Portionen -> 170,5 kcal pro Portion
  assert.deepEqual(r, { kcal_pro_portion: 170.5, quelle: 'berechnet', ca: false, nicht_zuordenbar: 0 });
});

test('F24: unbekannte Zutat wird bei der Summe ausgelassen, Ergebnis bekommt "ca." und die Anzahl', () => {
  const g = gericht(1, null, [zutat('Reis', 100, 'g'), zutat('Drachenfrucht', 50, 'g')]);
  const lebensmittel = [{ name: 'Reis', kcal_je_100g: 130 }]; // Drachenfrucht fehlt absichtlich
  const r = berechneKcalProPortion(g, lebensmittel, []);
  assert.equal(r.kcal_pro_portion, 130, 'nur Reis zaehlt, Drachenfrucht wird ausgelassen');
  assert.equal(r.quelle, 'berechnet');
  assert.equal(r.ca, true);
  assert.equal(r.nicht_zuordenbar, 1);
});

test('F24: fehlt das Richtgewicht einer Stueck-Zutat, ist sie auch dann nicht zuordenbar, wenn Lebensmittel sie kennt', () => {
  const g = gericht(1, null, [zutat('Zwiebel', 1, 'Stück')]);
  const lebensmittel = [{ name: 'Zwiebel', kcal_je_100g: 40 }]; // bekannt, aber kein Richtgewicht fuer Stueck vorhanden
  const r = berechneKcalProPortion(g, lebensmittel, []);
  assert.equal(r.kcal_pro_portion, null);
  assert.equal(r.quelle, 'unbekannt');
  assert.equal(r.ca, true);
  assert.equal(r.nicht_zuordenbar, 1);
});

test('F24: kein einziger Treffer ergibt kcal_pro_portion = null mit quelle unbekannt (nicht raten)', () => {
  const g = gericht(1, null, [zutat('Unbekanntes Gemüse', 100, 'g')]);
  const r = berechneKcalProPortion(g, [], []);
  assert.deepEqual(r, { kcal_pro_portion: null, quelle: 'unbekannt', ca: true, nicht_zuordenbar: 1 });
});

test('F24: Zutat ohne Menge ("nach Geschmack") traegt nichts bei und zaehlt nicht als nicht zuordenbar', () => {
  const g = gericht(1, null, [zutat('Salz', null, 'Prise'), zutat('Pfeffer', '', '')]);
  const r = berechneKcalProPortion(g, [{ name: 'Salz', kcal_je_100g: 0 }], []);
  // Keine Zutat mit Menge vorhanden -> nichts berechenbar, aber auch nichts als "nicht zuordenbar" markiert.
  assert.deepEqual(r, { kcal_pro_portion: null, quelle: 'unbekannt', ca: false, nicht_zuordenbar: 0 });
});

test('F24: Zutat ohne Menge zaehlt auch dann nicht mit, wenn andere Zutaten berechnet werden', () => {
  const g = gericht(2, null, [zutat('Reis', 200, 'g'), zutat('Salz', null, 'Prise')]);
  const r = berechneKcalProPortion(g, [{ name: 'Reis', kcal_je_100g: 130 }], []);
  assert.equal(r.kcal_pro_portion, 130);
  assert.equal(r.ca, false);
  assert.equal(r.nicht_zuordenbar, 0, 'Salz ohne Menge ist nicht "nicht zuordenbar"');
});

test('F24: manuell gesetzter Wert bleibt unangetastet, manuell geht vor automatisch', () => {
  const g = gericht(2, 500, [zutat('Irgendwas', 100, 'g')]);
  // Lebensmittel/Richtgewichte wuerden ein anderes Ergebnis liefern, duerfen aber gar nicht erst betrachtet werden.
  const r = berechneKcalProPortion(g, [{ name: 'Irgendwas', kcal_je_100g: 999 }], []);
  assert.deepEqual(r, { kcal_pro_portion: 500, quelle: 'manuell', ca: false, nicht_zuordenbar: 0 });
});

test('F24: kg und l werden wie bei der Skalierung direkt umgerechnet (kg/l * 1000), nicht ueber Richtgewichte', () => {
  const kg = berechneKcalProPortion(gericht(1, null, [zutat('Kartoffeln', 1, 'kg')]), [{ name: 'Kartoffeln', kcal_je_100g: 77 }], []);
  assert.deepEqual(kg, { kcal_pro_portion: 770, quelle: 'berechnet', ca: false, nicht_zuordenbar: 0 });
  const l = berechneKcalProPortion(gericht(1, null, [zutat('Milch', 0.5, 'l')]), [{ name: 'Milch', kcal_je_100g: 64 }], []);
  assert.deepEqual(l, { kcal_pro_portion: 320, quelle: 'berechnet', ca: false, nicht_zuordenbar: 0 });
});

test('F24: Namensabgleich wie beim Einkaufszettel (ohne Gross-/Kleinschreibung, normalisierte Leerzeichen, D06)', () => {
  const g = gericht(1, null, [zutat('  ZWIEBEL   rote ', 100, 'g')]);
  const r = berechneKcalProPortion(g, [{ name: 'zwiebel rote', kcal_je_100g: 40 }], []);
  assert.equal(r.kcal_pro_portion, 40);
  assert.equal(r.quelle, 'berechnet');
});

test('F24: zusammen mit normalize.js - Lebensmittel/Richtgewichte aus Rohdaten gelesen und eingesetzt', () => {
  const norm = normalize({
    Gerichte: [{ id: 'G001', name: 'Testgericht', basis_portionen: 2 }],
    Zutaten: [
      { gericht_id: 'G001', pos: 1, name: 'Reis', menge: 200, einheit: 'g' },
      { gericht_id: 'G001', pos: 2, name: 'Ei', menge: 2, einheit: 'Stk.' },
    ],
    Lebensmittel: [{ name: 'Reis', kcal_je_100g: '130' }, { name: 'Ei', kcal_je_100g: 155 }],
    Richtgewichte: [{ name: 'Ei', einheit: 'STÜCK', gramm: 55 }],
  });
  assert.equal(norm.lebensmittel.length, 2);
  assert.equal(norm.richtgewichte.length, 1);
  assert.equal(norm.richtgewichte[0].einheit, 'Stück', 'Einheit wird wie bei Zutaten normalisiert');
  const r = berechneKcalProPortion(norm.gerichte[0], norm.lebensmittel, norm.richtgewichte);
  // Reis: 200g*130/100=260; Ei: 2*55g=110g, 110*155/100=170.5; Summe 430.5 / 2 Portionen = 215.25
  assert.equal(r.kcal_pro_portion, 215.25);
  assert.equal(r.quelle, 'berechnet');
  assert.equal(r.ca, false);
});

// F26: Verdrahtung von berechneKcalProPortion mit der Anzeige (Tagesansicht, Auswahl-Dialog, Gerichteliste).
// kcalAnzeige liefert einen fertigen deutschen Text, damit die Formulierung an allen drei Stellen gleich ist.
test('F26: kcalAnzeige - manueller Wert bleibt ohne "ca."-Hinweis', () => {
  const g = gericht(2, 720, [zutat('Irgendwas', 1, 'g')]);
  const r = kcalAnzeige(g, [], []);
  assert.deepEqual(r, { kcal_pro_portion: 720, quelle: 'manuell', ca: false, nicht_zuordenbar: 0, text: '720 kcal pro Portion' });
});

test('F26: kcalAnzeige - vollstaendig berechnet (alle Zutaten zuordenbar) ohne "ca."', () => {
  const g = gericht(2, null, [zutat('Reis', 200, 'g')]);
  const r = kcalAnzeige(g, [{ name: 'Reis', kcal_je_100g: 130 }], []);
  assert.equal(r.text, '130 kcal pro Portion');
  assert.equal(r.ca, false);
});

test('F26: kcalAnzeige - teilweise berechnet zeigt "ca." und die Anzahl nicht zuordenbarer Zutaten (Einzahl)', () => {
  const g = gericht(1, null, [zutat('Reis', 100, 'g'), zutat('Drachenfrucht', 50, 'g')]);
  const r = kcalAnzeige(g, [{ name: 'Reis', kcal_je_100g: 130 }], []);
  assert.equal(r.text, 'ca. 130 kcal pro Portion (1 Zutat nicht zuordenbar)');
  assert.equal(r.ca, true);
});

test('F26: kcalAnzeige - Mehrzahl "Zutaten" bei mehr als einer nicht zuordenbaren Zutat', () => {
  const g = gericht(1, null, [zutat('Reis', 100, 'g'), zutat('A', 1, 'g'), zutat('B', 1, 'g')]);
  const r = kcalAnzeige(g, [{ name: 'Reis', kcal_je_100g: 130 }], []);
  assert.equal(r.text, 'ca. 130 kcal pro Portion (2 Zutaten nicht zuordenbar)');
});

test('F26: kcalAnzeige - kein einziger Treffer ergibt "kcal fehlt" (nicht "ca."), wie die bisherige Anzeige', () => {
  const g = gericht(1, null, [zutat('Unbekanntes Gemüse', 100, 'g')]);
  const r = kcalAnzeige(g, [], []);
  assert.deepEqual(r, { kcal_pro_portion: null, quelle: 'unbekannt', ca: true, nicht_zuordenbar: 1, text: 'kcal fehlt' });
});

test('F26: kcalAnzeige - Gericht ohne Zutaten und ohne manuellen Wert ergibt ebenfalls "kcal fehlt"', () => {
  const g = gericht(2, null, []);
  assert.equal(kcalAnzeige(g, [], []).text, 'kcal fehlt');
});

// F26: kcalTag fasst Hauptgericht und Beilage eines Tages zusammen (kcal gesamt je Komponente + Summe beider,
// siehe Tagesansicht). Ohne Beilage bleibt "zusammen" null - die Hauptgericht-Summe allein deckt die ganze
// Mahlzeit schon ab und muss nicht nochmal als "zusammen" wiederholt werden.
test('F26: kcalTag - ohne Beilage: zusammen bleibt null, Hauptgericht-Summe = kcal pro Portion x Portionen', () => {
  const haupt = gericht(2, 400, []);
  const r = kcalTag(haupt, null, [], [], 3);
  assert.equal(r.haupt.kcal_gesamt, 1200);
  assert.equal(r.beilage, null);
  assert.equal(r.zusammen, null);
});

test('F26: kcalTag - Hauptgericht und Beilage beide bekannt: Summe = beide kcal-Gesamtwerte addiert', () => {
  const haupt = gericht(2, 400, []); // 400 * 2 Portionen = 800
  const beilage = gericht(2, 100, []); // 100 * 2 = 200
  const r = kcalTag(haupt, beilage, [], [], 2);
  assert.equal(r.haupt.kcal_gesamt, 800);
  assert.equal(r.beilage.kcal_gesamt, 200);
  assert.deepEqual(r.zusammen, { kcal_gesamt: 1000, ca: false, text: '1.000 kcal insgesamt' });
});

test('F26: kcalTag - "ca." einer Komponente faerbt auf die Summe ab', () => {
  const haupt = gericht(1, null, [zutat('Reis', 100, 'g'), zutat('Drachenfrucht', 50, 'g')]); // ca., 130 kcal
  const beilage = gericht(1, 50, []); // manuell, kein "ca."
  const r = kcalTag(haupt, beilage, [{ name: 'Reis', kcal_je_100g: 130 }], [], 1);
  assert.equal(r.haupt.ca, true);
  assert.equal(r.beilage.ca, false);
  assert.equal(r.zusammen.ca, true, '"ca." der Hauptgericht-Schaetzung gilt auch fuer die Summe');
  assert.equal(r.zusammen.text, 'ca. 180 kcal insgesamt');
});

test('F26: kcalTag - fehlt bei einer Komponente die Zahl ganz, bleibt die Summe ohne Zahl statt zu raten', () => {
  const haupt = gericht(2, null, [zutat('Unbekannt', 100, 'g')]); // kcal fehlt
  const beilage = gericht(2, 100, []);
  const r = kcalTag(haupt, beilage, [], [], 2);
  assert.equal(r.haupt.kcal_gesamt, null);
  assert.equal(r.beilage.kcal_gesamt, 200);
  assert.equal(r.zusammen, null, 'eine unbekannte Zahl plus eine bekannte zu addieren waere Raten');
});
