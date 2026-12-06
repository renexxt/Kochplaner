// Zubereitungsdauer kombinieren und mit der verfuegbaren Kochzeit je Wochentag abgleichen (F29): reine
// Funktionen, eigene Datei statt kcal.js/dashboard.js/shuffle.js anzufassen (von mehreren Agenten/Features
// genutzte bzw. empfindliche, bereits gruendlich getestete Dateien bewusst in Ruhe lassen, siehe D75).
import { KURZ, weekdayIndex } from './dates.js';
//
// Nutzervorgabe: Hauptgericht zaehlt immer voll, eine Beilage nur zur Haelfte (geht meist parallel zum
// Hauptgericht, braucht aber trotzdem noch etwas Aufmerksamkeit nebenbei).
//
// Keine geratene Summe (D67-Prinzip, wie bei kcalTag "zusammen"): ohne Hauptgericht keine Gesamtzeit; ist beim
// Hauptgericht oder - falls vorhanden - bei der Beilage keine Dauer bekannt, bleibt das Ergebnis null statt eine
// Komponente stillschweigend mit 0 zu zaehlen.
export function gesamtdauer(haupt, beilage) {
  if (!haupt) return null;
  const hd = haupt.dauer_minuten;
  if (hd === null || hd === undefined) return null;
  if (!beilage) return hd;
  const bd = beilage.dauer_minuten;
  if (bd === null || bd === undefined) return null;
  return hd + bd / 2;
}

// Drei Zeit-Kategorien, Schwellen vom Nutzer einstellbar (Minuten, siehe Einstellungen > Zeiteinstellungen):
// kurz < schwelleKurz, mittel < schwelleMittel, sonst gross. Fehlt die Gesamtdauer (null), keine Kategorie.
export function dauerKategorie(minuten, schwelleKurz, schwelleMittel) {
  if (minuten === null || minuten === undefined) return null;
  if (minuten < schwelleKurz) return 'kurz';
  if (minuten < schwelleMittel) return 'mittel';
  return 'gross';
}

const tagKategorie = (datum, zeitTage) => (zeitTage && zeitTage[KURZ[weekdayIndex(datum)]]) || null;
const dishDauer = (norm, id) => { const g = norm.gerichte.find((x) => x.id === id); return g ? g.dauer_minuten : null; };

/** Passt das Hauptgericht dieses Tages zur eingestellten Zeit-Kategorie des Wochentags? Ohne Wunsch an diesem
 *  Tag oder ohne bekannte Dauer immer ja (keine Zeitangabe schliesst nie ein Gericht aus, siehe D67-Prinzip). */
function passtZuTag(norm, slot, zeitTage, schwelleKurz, schwelleMittel) {
  const kat = tagKategorie(slot.datum, zeitTage);
  if (!kat) return true;
  const d = dishDauer(norm, slot.gericht_id);
  if (d === null) return true;
  return dauerKategorie(d, schwelleKurz, schwelleMittel) === kat;
}

/**
 * Nach dem normalen Wuerfeln (proposePlan/proposeField in shuffle.js, bewusst unveraendert, siehe D75-Prinzip):
 * An Tagen mit eingestelltem Zeit-Wunsch (kurz/mittel/gross), an denen das gewuerfelte Hauptgericht nicht passt,
 * wird - wenn moeglich - mit einem Tag OHNE Zeit-Wunsch getauscht, dessen Hauptgericht passen wuerde. Nur
 * Hauptgerichte werden getauscht (Beilage bleibt, wo sie war), fixierte Tage werden nie angefasst.
 * Best-effort: findet sich kein Tauschpartner, bleibt der Tag wie gewuerfelt - keine Zeitangabe schliesst ein
 * Gericht aus oder erzwingt eine Wiederholung, sie verschiebt hoechstens die Reihenfolge innerhalb der Woche.
 */
export function bevorzugeNachDauer(slots, norm, zeitTage, schwelleKurz = 20, schwelleMittel = 45) {
  if (!zeitTage || !Object.keys(zeitTage).length) return slots;
  const next = slots.map((s) => ({ ...s }));
  for (let i = 0; i < next.length; i++) {
    if (next[i].fixiert || passtZuTag(norm, next[i], zeitTage, schwelleKurz, schwelleMittel)) continue;
    const j = next.findIndex((s, k) => k !== i && !s.fixiert && !tagKategorie(s.datum, zeitTage)
      && passtZuTag(norm, { ...next[i], gericht_id: s.gericht_id }, zeitTage, schwelleKurz, schwelleMittel));
    if (j === -1) continue;
    const tausch = next[i].gericht_id;
    next[i].gericht_id = next[j].gericht_id;
    next[j].gericht_id = tausch;
  }
  return next;
}
