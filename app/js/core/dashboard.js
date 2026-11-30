// Dashboard (Plan-Bildschirm als Uebersicht, Auftrag vom 29.11.2026): reine Logik, kein DOM.
// - Reihenfolge und Sichtbarkeit der drei Kacheln (Wochenraster, Wochenkalorien, Ausgaben); gespeichert in den
//   vorhandenen app.prefs (state.js setPrefs/storage.js), wie schon tourDone - kein neuer Speicherschluessel.
// - Wochenkalorien-Uebersicht: Summe der kcal pro Portion ueber alle Plan-Tage mit mindestens einem Gericht.
//   Nutzt kcalTag() aus kcal.js unveraendert (mit portionen=1, damit kcalTag().kcal_gesamt genau "kcal pro
//   Portion" ist), statt die Zuordnungslogik (Lebensmittel/Richtgewichte, "ca."-Flag) zu duplizieren. kcal.js
//   wird bewusst nicht angefasst, es wird von mehreren parallelen Agenten genutzt (vgl. D75 zu kochbuch.js).
// - Ausgaben-Summe fuer einen Zeitraum (hier: die angezeigte Plan-Woche), rein informativ fuer die Dashboard-Kachel.
// - Dashboard-Redesign (Auftrag vom 29.11.2026): wochenKcalProTag liefert die Werte je Tag fuer das kleine
//   Balkendiagramm der Wochenkalorien-Kachel (wochenKcal nutzt dieselbe Funktion fuer die Summe/den Durchschnitt,
//   keine doppelte Logik); reorderKachel verschiebt eine Kachel per Drag-and-Drop an eine beliebige Position
//   (zusaetzlich zu moveKachel fuer die weiterhin vorhandenen Auf/Ab-Knoepfe).
import { kcalTag } from './kcal.js';

export const DASHBOARD_KACHELN = ['wochenraster', 'wochenkalorien', 'ausgaben'];

// Platzhalter wie in plan.js (KEIN_GERICHT): kcalTag() braucht fuer "kein Hauptgericht, aber eine Beilage" ein
// Objekt statt null, siehe dortiger Kommentar. Absichtlich lokal statt aus kcal.js importiert (dort nicht
// exportiert, kcal.js wird bewusst nicht angefasst, siehe Dateikopf).
const KEIN_GERICHT = { kcal_pro_portion: null, basis_portionen: 1, zutaten: [] };

/**
 * Liest gespeicherte Dashboard-Einstellungen tolerant: unbekannte Kachel-Ids fallen weg, eine fehlende bekannte
 * Kachel (z. B. nach einem Update, das eine neue Kachel einfuehrt) wird hinten angehaengt statt zu verschwinden.
 * Ohne jede gespeicherte Einstellung ist das Ergebnis die Standard-Reihenfolge, nichts versteckt.
 */
export function normalizeDashboardPrefs(prefs) {
  const order = (Array.isArray(prefs && prefs.order) ? prefs.order : []).filter((k) => DASHBOARD_KACHELN.includes(k));
  for (const k of DASHBOARD_KACHELN) if (!order.includes(k)) order.push(k);
  const hidden = (Array.isArray(prefs && prefs.hidden) ? prefs.hidden : []).filter((k) => DASHBOARD_KACHELN.includes(k));
  return { order, hidden };
}

/** Vertauscht eine Kachel mit ihrer Nachbarin (delta -1 = nach oben, +1 = nach unten). Am Rand oder bei einer
 *  unbekannten Id ohne Wirkung (gibt dieselbe Liste zurueck). */
export function moveKachel(order, id, delta) {
  const i = order.indexOf(id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= order.length) return order;
  const copy = order.slice();
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return copy;
}

/** Schaltet eine Kachel sichtbar/versteckt um. */
export function toggleHidden(hidden, id) {
  return hidden.includes(id) ? hidden.filter((k) => k !== id) : [...hidden, id];
}

/**
 * Verschiebt eine Kachel per Drag-and-Drop an eine beliebige neue Position (anders als moveKachel, das nur mit
 * der direkten Nachbarin tauscht): "vonId" (gezogene Kachel) landet genau an der Stelle, an der vorher "nachId"
 * (Ablageziel) stand, der Rest rutscht zusammen. vonId === nachId oder eine unbekannte Id aendert nichts (gibt
 * dieselbe Liste zurueck). Ergaenzt moveKachel, ersetzt es nicht - die Auf/Ab-Knoepfe bleiben unveraendert.
 */
export function reorderKachel(order, vonId, nachId) {
  if (vonId === nachId) return order;
  const von = order.indexOf(vonId);
  const nach = order.indexOf(nachId);
  if (von < 0 || nach < 0) return order;
  const copy = order.slice();
  copy.splice(von, 1);
  copy.splice(copy.indexOf(nachId), 0, vonId);
  return copy;
}

const rund4 = (n) => Math.round(n * 1e4) / 1e4;

/**
 * Kalorien pro Tag/Slot (Grundlage fuer wochenKcal und das Balkendiagramm der Dashboard-Kachel, Auftrag vom
 * 29.11.2026): ein Eintrag je Tag, in derselben Reihenfolge wie slots. hatGericht = false, wenn der Tag ganz
 * ohne Hauptgericht UND ohne Beilage ist (dann kcal/ca ohne Bedeutung, immer null/false); sonst hatGericht =
 * true und kcal entweder die Zahl (Hauptgericht + Beilage, wenn beide eine Zahl liefern) oder null, wenn sich
 * fuer diesen Tag gar keine kcal-Zahl ermitteln liess. ca = Schaetz-Flag, nur gesetzt, wenn kcal auch gesetzt ist.
 */
export function wochenKcalProTag(norm, slots) {
  const dish = (id) => norm.gerichte.find((g) => g.id === id) || null;
  return (slots || []).map((slot) => {
    const g = dish(slot.gericht_id);
    const bg = dish(slot.beilage_id);
    if (!g && !bg) return { hatGericht: false, kcal: null, ca: false };
    const kt = kcalTag(g || KEIN_GERICHT, bg, norm.lebensmittel, norm.richtgewichte, 1);
    const wert = kt.zusammen
      || (kt.haupt.kcal_gesamt !== null ? kt.haupt : null)
      || (kt.beilage && kt.beilage.kcal_gesamt !== null ? kt.beilage : null);
    return { hatGericht: true, kcal: wert ? wert.kcal_gesamt : null, ca: wert ? !!wert.ca : false };
  });
}

/**
 * Summe der kcal pro Portion (Hauptgericht + Beilage, wenn beide eine Zahl liefern) ueber alle Tage mit
 * mindestens einem Gericht. Tage ganz ohne Gericht zaehlen nicht mit (nicht einmal als "fehlt"); ein Tag mit
 * Gericht, aber ganz ohne kcal-Zahl (weder Haupt- noch Beilagegericht zuordenbar), zaehlt als "fehlt".
 * Rueckgabe: { summe, tage, fehlt, ca, durchschnitt } - ca = true, wenn mindestens ein beitragender Tag eine
 * Schaetzung ist; durchschnitt = summe/tage (kcal pro Tag im Schnitt, nur ueber die Tage mit Zahl), null ohne
 * jede Zahl (tage = 0), damit die Oberflaeche nicht faelschlich "0 kcal/Tag" anzeigt.
 * Baut auf wochenKcalProTag auf (keine doppelte Zuordnungslogik) - das Rueckgabeformat selbst ist unveraendert.
 */
export function wochenKcal(norm, slots) {
  let summe = 0; let tage = 0; let fehlt = 0; let ca = false;
  for (const t of wochenKcalProTag(norm, slots)) {
    if (!t.hatGericht) continue;
    if (t.kcal !== null) { summe += t.kcal; tage += 1; if (t.ca) ca = true; } else fehlt += 1;
  }
  const durchschnitt = tage > 0 ? rund4(summe / tage) : null;
  return { summe: rund4(summe), tage, fehlt, ca, durchschnitt };
}

/** Summe aller Ausgaben mit datum zwischen vonIso und bisIso (beide einschliesslich; ISO "JJJJ-MM-TT" ist
 *  lexikalisch vergleichbar, ein Zeitanteil wird abgeschnitten). Rein informativ, aendert die Liste nicht. */
export function summeAusgaben(ausgaben, vonIso, bisIso) {
  const summe = (ausgaben || [])
    .filter((a) => { const d = String(a.datum || '').slice(0, 10); return d >= vonIso && d <= bisIso; })
    .reduce((s, a) => s + Number(a.betrag || 0), 0);
  return Math.round(summe * 100) / 100;
}
