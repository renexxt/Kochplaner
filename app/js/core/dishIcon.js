// Kategorie-Icon statt Foto je Gericht (Auftrag vom 29.11.2026): echte Fotos wurden bewusst abgelehnt
// (Urheberrechtsrisiko im oeffentlichen Repo), stattdessen waehlt dishIconName() anhand des Namens (und
// ersatzweise des typs) eine von elf Icon-Kategorien aus app/js/ui/dom.js (PATHS). Reine Funktion, kein DOM.
//
// Namensabgleich ueber collate() aus parse.js (bereits vorhanden, wird nicht veraendert): casefold + Umlaute/
// Akzente entfernt (NFKD), damit "Hähnchen", "HAHNCHEN" und "haehnchen"-Schreibvarianten gleich behandelt
// werden, ohne dass hier von Hand transliteriert werden muss - collate() macht aus beiden Seiten des Vergleichs
// (Gerichtname und Suchwort) dieselbe Normalform.
//
// Reihenfolge der Kategorien ist Absicht (siehe Auftrag): die erste treffende Kategorie gewinnt, z. B. kommt
// "fleisch" vor "nudeln" - ein Gericht mit sowohl einem Fleisch- als auch einem Nudel-Wort im Namen (z. B.
// "Spaghetti mit Hackfleisch") bekommt das Fleisch-Icon. Kein Treffer im Namen: typ entscheidet (dessert ->
// kuchen, beilage -> beilage), sonst der allgemeine Fallback "essen".
import { collate } from './parse.js';

const KATEGORIEN = [
  ['huhn', ['Hähnchen', 'Huhn', 'Hühner', 'Pute', 'Puten', 'Geflügel']],
  ['fisch', ['Fisch', 'Lachs', 'Garnelen', 'Meeresfrüchte', 'Thunfisch', 'Forelle', 'Scampi', 'Hering']],
  ['fleisch', ['Steak', 'Rind', 'Rinder', 'Schwein', 'Hack', 'Wurst', 'Schnitzel', 'Gulasch', 'Braten', 'Lamm', 'Kalb', 'Leber', 'Speck']],
  ['nudeln', ['Spaghetti', 'Nudel', 'Nudeln', 'Pasta', 'Spätzle', 'Penne', 'Tagliatelle', 'Ravioli', 'Gnocchi', 'Lasagne']],
  ['suppe', ['Suppe', 'Eintopf']],
  ['salat', ['Salat']],
  ['kuchen', ['Kuchen', 'Torte', 'Küchle', 'Zopf', 'Biskuit', 'Gebäck']],
  ['gemuese', ['Gemüse', 'Kohl', 'Brokkoli', 'Blumenkohl', 'Zucchini', 'Paprika', 'Spinat', 'Pilze']],
  ['reis', ['Reis', 'Risotto', 'Paella']],
];

/**
 * Icon-Kategorie fuer ein Gericht, z. B. fuer icon(dishIconName(gericht), 20) aus ui/dom.js.
 * gericht: { name, typ } (normalisiertes Gericht aus normalize.js reicht, auch ein Teilobjekt ist ok).
 * Rueckgabe: 'huhn'|'fisch'|'fleisch'|'nudeln'|'suppe'|'salat'|'kuchen'|'gemuese'|'reis'|'beilage'|'essen'.
 */
export function dishIconName(gericht) {
  const name = collate((gericht && gericht.name) || '');
  for (const [kategorie, woerter] of KATEGORIEN) {
    if (woerter.some((wort) => name.includes(collate(wort)))) return kategorie;
  }
  const typ = gericht && gericht.typ;
  if (typ === 'dessert') return 'kuchen';
  if (typ === 'beilage') return 'beilage';
  return 'essen';
}
