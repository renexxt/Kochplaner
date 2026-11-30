// Ausgaben erfassen (F25): eigenstaendig, nicht an einen bestimmten Einkaufszettel oder Plan gebunden.
// Validierung des Betrags wie bei Mengen/kcal (D03): Dezimalkomma oder -punkt, kein Tausenderpunkt.
import { cmpStr } from './parse.js';

export const BETRAG_MAX = 100000;

/** "23,50", "23.5", 23.5 -> Zahl; "", null, nicht lesbar, negativ -> null. */
export function parseBetrag(v) {
  if (v === null || v === undefined || typeof v === 'boolean') return null;
  if (typeof v === 'number' && Number.isNaN(v)) return null;
  const s = String(v).trim();
  if (s === '') return null;
  const norm = s.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(norm)) return null;
  const n = Number(norm);
  return Number.isFinite(n) ? n : null;
}

/** true, wenn n ein gueltiger Betrag ist: Zahl, groesser als 0, hoechstens BETRAG_MAX. */
export const betragGueltig = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= BETRAG_MAX;

/** Zuletzt erfasste Ausgaben zuerst (nach angelegt_am, als Zeitstempel-Text sortierbar). Aendert die Liste nicht.
 *  cmpStr statt localeCompare (D10): auf jedem Geraet dasselbe Ergebnis. angelegt_am hat nur Sekundenaufloesung
 *  (wie geaendert_am im Protokoll): zwei Ausgaben in derselben Sekunde brauchen den urspruenglichen Index als
 *  Tiebreaker, sonst landet bei einer Zeitstempel-Gleichheit die zuerst angelegte wieder oben (Bug, per E2E-Test
 *  F25 gefunden: ausgaben_lesen liefert Zeilen immer in Anlege-Reihenfolge, das ist die verlaessliche Grundlage). */
export function sortAusgaben(list) {
  return list
    .map((a, i) => ({ a, i }))
    .sort((p, q) => cmpStr(String(q.a.angelegt_am || q.a.datum), String(p.a.angelegt_am || p.a.datum)) || (q.i - p.i))
    .map((x) => x.a);
}

const rund2 = (n) => Math.round(n * 100) / 100; // wie summeAusgaben in core/dashboard.js: Cent-genau, keine Gleitkomma-Reste

/**
 * Kennzahlen ueber alle Ausgaben fuer die Uebersicht-Karte (F25). Rein informativ, aendert die Liste nicht.
 *  - anzahl: Anzahl aller Eintraege.
 *  - summe: Gesamtsumme aller Betraege, auf 2 Nachkommastellen gerundet (wie summeAusgaben).
 *  - proWoche: Durchschnitt pro Woche = summe / Anzahl Wochen. "Anzahl Wochen" ist die Tagesspanne zwischen
 *    dem fruehesten und dem spaetesten datum (beide Tage eingeschlossen, Zeitanteil abgeschnitten wie bei
 *    sortAusgaben) geteilt durch 7 und aufgerundet (eine angefangene Woche zaehlt als ganze Woche), mindestens
 *    aber 1 Woche. Ohne dieses Mindestmass wuerden z. B. zwei Ausgaben an zwei aufeinanderfolgenden Tagen durch
 *    2/7 Wochen geteilt und dadurch einen Vielfachen des tatsaechlichen Betrags als "pro Woche" zeigen - mit
 *    dem Mindestmass zaehlt jede angefangene Woche (und jede kuerzere Spanne) als mindestens eine volle Woche.
 *    null bei 0 Eintraegen.
 *  - hoechste: die Ausgabe (das ganze Objekt) mit dem hoechsten Betrag; bei Gleichstand die im Array zuerst
 *    stehende. null bei 0 Eintraegen.
 */
export function ausgabenStatistik(ausgaben) {
  const liste = ausgaben || [];
  if (!liste.length) return { anzahl: 0, summe: 0, proWoche: null, hoechste: null };

  const summe = rund2(liste.reduce((s, a) => s + Number(a.betrag || 0), 0));

  const tage = liste.map((a) => String(a.datum || '').slice(0, 10)).sort(cmpStr);
  const spanneTage = Math.round((new Date(tage[tage.length - 1]) - new Date(tage[0])) / 86400000) + 1;
  const wochen = Math.max(1, Math.ceil(spanneTage / 7));
  const proWoche = rund2(summe / wochen);

  let hoechste = liste[0];
  for (const a of liste) {
    if (Number(a.betrag || 0) > Number(hoechste.betrag || 0)) hoechste = a;
  }

  return { anzahl: liste.length, summe, proWoche, hoechste };
}
