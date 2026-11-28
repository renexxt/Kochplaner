// Automatische Kalorienberechnung aus den Zutaten eines Gerichts ueber die Tabs "Lebensmittel" und "Richtgewichte".
// Reine Funktion: nimmt ein normalisiertes Gericht und die normalisierten Lebensmittel/Richtgewichte (aus normalize.js)
// und gibt kcal_pro_portion zurueck. Manuell im Sheet eingetragene Werte gehen immer vor (siehe ZIELDOKUMENT.md F24).
import { nameKey } from './parse.js';
import { deNum } from './format.js';

// g/ml direkt ohne Dichte-Annahme (1 ml = 1 g), kg/l wie in shopping.js per 1000 umgerechnet. Alle anderen Einheiten
// (Stück, EL, TL, Dose, Bund, Packung, Prise, auch unbekannte) muessen ueber "Richtgewichte" in Gramm umgerechnet werden.
const GRAMM_DIREKT = { g: 1, kg: 1000, ml: 1, l: 1000 };

function indexByName(lebensmittel) {
  const map = new Map();
  for (const l of lebensmittel || []) {
    const key = nameKey(l.name);
    if (key && !map.has(key)) map.set(key, l);
  }
  return map;
}

function indexByNameEinheit(richtgewichte) {
  const map = new Map();
  for (const r of richtgewichte || []) {
    const key = nameKey(r.name) + '\u0000' + r.einheit;
    if (!map.has(key)) map.set(key, r);
  }
  return map;
}

/**
 * Berechnet kcal_pro_portion fuer ein Gericht aus seiner Zutatenliste, wenn kein manueller Wert gesetzt ist.
 *
 * gericht: normalisiertes Gericht { kcal_pro_portion, basis_portionen, zutaten: [{name, menge, einheit}] } (app/js/core/normalize.js)
 * lebensmittel: [{name, kcal_je_100g}], richtgewichte: [{name, einheit, gramm}] (ebenfalls aus normalize.js)
 *
 * Rueckgabe: { kcal_pro_portion, quelle: 'manuell'|'berechnet'|'unbekannt', ca: boolean, nicht_zuordenbar: number }
 * - quelle 'manuell': kcal_pro_portion unangetastet aus dem Gericht uebernommen.
 * - quelle 'berechnet': aus mindestens einer Zutat berechnet; ca = true, wenn dabei Zutaten ausgelassen wurden.
 * - quelle 'unbekannt': keine einzige Zutat konnte zugeordnet werden (kcal_pro_portion = null).
 * Zutaten ohne Menge ("nach Geschmack") tragen nichts zur Summe bei und zaehlen nicht als nicht zuordenbar.
 */
export function berechneKcalProPortion(gericht, lebensmittel, richtgewichte) {
  const manuell = gericht && gericht.kcal_pro_portion;
  if (manuell !== null && manuell !== undefined && manuell !== '') {
    return { kcal_pro_portion: gericht.kcal_pro_portion, quelle: 'manuell', ca: false, nicht_zuordenbar: 0 };
  }
  const lmByName = indexByName(lebensmittel);
  const rgByNameEinheit = indexByNameEinheit(richtgewichte);
  let summeKcal = 0;
  let nichtZuordenbar = 0;
  let gefunden = false;
  for (const z of (gericht && gericht.zutaten) || []) {
    const menge = z.menge;
    if (menge === null || menge === undefined || menge === '') continue; // ohne Menge: zaehlt nicht mit, auch nicht als unbekannt
    let gramm;
    if (Object.prototype.hasOwnProperty.call(GRAMM_DIREKT, z.einheit)) {
      gramm = Number(menge) * GRAMM_DIREKT[z.einheit];
    } else {
      const rg = rgByNameEinheit.get(nameKey(z.name) + '\u0000' + z.einheit);
      if (!rg) { nichtZuordenbar += 1; continue; }
      gramm = Number(menge) * Number(rg.gramm);
    }
    const lm = lmByName.get(nameKey(z.name));
    if (!lm) { nichtZuordenbar += 1; continue; }
    summeKcal += (gramm * Number(lm.kcal_je_100g)) / 100;
    gefunden = true;
  }
  if (!gefunden) return { kcal_pro_portion: null, quelle: 'unbekannt', ca: nichtZuordenbar > 0, nicht_zuordenbar: nichtZuordenbar };
  const basis = gericht.basis_portionen > 0 ? gericht.basis_portionen : 1;
  const kcal_pro_portion = Math.round((summeKcal / basis) * 1e4) / 1e4;
  return { kcal_pro_portion, quelle: 'berechnet', ca: nichtZuordenbar > 0, nicht_zuordenbar: nichtZuordenbar };
}

/**
 * F26: Verdrahtung von berechneKcalProPortion fuer die Anzeige ("kcal pro Portion"). Eine Stelle fuer den fertigen
 * deutschen Text, damit Tagesansicht, Auswahl-Dialog (chooser.js) und Gerichteliste (dishes.js) dieselbe
 * Formulierung zeigen. Ist kein einziger Treffer da (kcal_pro_portion = null), bleibt es bei "kcal fehlt" wie
 * bisher - "ca." zeigt die App nur vor einer tatsaechlichen Zahl, nie vor "fehlt".
 */
export function kcalAnzeige(gericht, lebensmittel, richtgewichte) {
  const r = berechneKcalProPortion(gericht, lebensmittel, richtgewichte);
  if (r.kcal_pro_portion === null) return { ...r, text: 'kcal fehlt' };
  const hinweis = r.ca ? ` (${r.nicht_zuordenbar} ${r.nicht_zuordenbar === 1 ? 'Zutat' : 'Zutaten'} nicht zuordenbar)` : '';
  return { ...r, text: `${r.ca ? 'ca. ' : ''}${deNum(r.kcal_pro_portion)} kcal pro Portion${hinweis}` };
}

const rund4 = (n) => Math.round(n * 1e4) / 1e4;

/**
 * F26: Kalorien eines Tages fuer die Tagesansicht, Hauptgericht und Beilage je einzeln (kcal gesamt = kcal pro
 * Portion x Portionen, wie kcalTotal in shopping.js) sowie zusammen. beilage darf null sein (Tag ohne Beilage) -
 * dann bleibt "zusammen" null, weil die Hauptgericht-Summe die ganze Mahlzeit schon zeigt. Fehlt bei einer der
 * beiden Komponenten die Zahl ganz ("kcal fehlt"), bleibt auch "zusammen" ohne Zahl statt zu raten (D67); eine
 * "ca."-Schaetzung einer Komponente faerbt auf die Summe ab.
 */
export function kcalTag(haupt, beilage, lebensmittel, richtgewichte, portionen) {
  const einzeln = (g) => {
    const r = kcalAnzeige(g, lebensmittel, richtgewichte);
    return { ...r, kcal_gesamt: r.kcal_pro_portion === null ? null : rund4(r.kcal_pro_portion * portionen) };
  };
  const h = einzeln(haupt);
  if (!beilage) return { haupt: h, beilage: null, zusammen: null };
  const b = einzeln(beilage);
  let zusammen = null;
  if (h.kcal_gesamt !== null && b.kcal_gesamt !== null) {
    const kcal_gesamt = rund4(h.kcal_gesamt + b.kcal_gesamt);
    const ca = h.ca || b.ca;
    zusammen = { kcal_gesamt, ca, text: `${ca ? 'ca. ' : ''}${deNum(kcal_gesamt)} kcal insgesamt` };
  }
  return { haupt: h, beilage: b, zusammen };
}
