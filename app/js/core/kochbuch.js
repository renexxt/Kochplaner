// Reine Logik fuer die Kochbuch-Ansicht (Nachschlagewerk eines einzelnen Gerichts, von Tagesansicht und
// Gerichteliste aus erreichbar): skaliert die Zutatenmengen auf eine frei waehlbare Portionenzahl, unabhaengig
// vom Wochenplan - rein zum Lesen, es wird nichts gespeichert. Nutzt dieselbe exakte Bruchrechnung und
// scaleFactor wie der Einkaufszettel (shopping.js), aber ohne Aggregation ueber mehrere Gerichte/Tage und ohne
// das Stueck-Aufrunden auf 0,5 (das gilt nur fuer die Einkaufsliste nach dem Addieren mehrerer Tage, D09) -
// hier zeigt jede Zutat ihre eigene, genaue skalierte Menge, wie beim Portionen-Steller der Tagesansicht (F05).
// Anders als der Einkaufszettel laesst skaliereZutaten Zutaten mit einkaufen = nein (z. B. Wasser) nicht aus:
// ein Rezept braucht sie trotzdem, auch wenn man sie nicht einkaufen muss.
import { Fr, fmtNum, round2 } from './fraction.js';
import { scaleFactor } from './shopping.js';
import { kcalAnzeige } from './kcal.js';

/**
 * Skaliert eine Zutat (normalisiert, mit exakter Bruch-Menge `_menge`, siehe normalize.js) auf eine
 * Portionenzahl. Zutaten ohne Menge ("nach Geschmack") behalten nur ihren Namen, sie skalieren nicht (F05).
 * Rueckgabe: { name, einheit, menge: Zahl|null, anzeige: fertiger Text "<Menge> <Einheit> <Name>" }.
 */
export function skaliereZutat(zutat, portionen, basisPortionen) {
  if (zutat._menge === null || zutat._menge === undefined) {
    return { name: zutat.name, einheit: zutat.einheit, menge: null, anzeige: zutat.name };
  }
  const basis = basisPortionen > 0 ? basisPortionen : 1;
  // scaleFactor (shopping.js) erwartet die Basis wie dort (d._basis) als Fr, nicht als rohe Zahl.
  const amt = zutat._menge.mul(scaleFactor(portionen, Fr.of(basis)));
  const anzeige = `${fmtNum(amt)}${zutat.einheit ? ' ' + zutat.einheit : ''} ${zutat.name}`;
  return { name: zutat.name, einheit: zutat.einheit, menge: round2(amt).toNumber(), anzeige };
}

/** Skaliert die ganze Zutatenliste eines Gerichts (siehe skaliereZutat), gleiche Reihenfolge wie gericht.zutaten. */
export function skaliereZutaten(gericht, portionen) {
  const basis = gericht && gericht.basis_portionen > 0 ? gericht.basis_portionen : 1;
  return ((gericht && gericht.zutaten) || []).map((z) => skaliereZutat(z, portionen, basis));
}

/**
 * kcal pro Portion (automatisch berechnet, falls im Gericht leer, siehe kcal.js) und kcal gesamt fuer die
 * gewaehlte Portionenzahl - derselbe Rechenweg wie bei der Hauptgericht/Beilage-Komponente in kcalTag
 * (app/js/core/kcal.js), hier aber fuer ein einzelnes Gericht ohne Beilage-Paarung.
 */
export function kcalEinzeln(gericht, lebensmittel, richtgewichte, portionen) {
  const r = kcalAnzeige(gericht, lebensmittel, richtgewichte);
  const kcal_gesamt = r.kcal_pro_portion === null ? null : Math.round(r.kcal_pro_portion * portionen * 1e4) / 1e4;
  return { ...r, kcal_gesamt };
}
