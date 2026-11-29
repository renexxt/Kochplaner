// Dashboard (Plan-Bildschirm als Uebersicht, Auftrag vom 29.11.2026): reine Logik, kein DOM.
// - Reihenfolge und Sichtbarkeit der drei Kacheln (Wochenraster, Wochenkalorien, Ausgaben); gespeichert in den
//   vorhandenen app.prefs (state.js setPrefs/storage.js), wie schon tourDone - kein neuer Speicherschluessel.
// - Wochenkalorien-Uebersicht: Summe der kcal pro Portion ueber alle Plan-Tage mit mindestens einem Gericht.
//   Nutzt kcalTag() aus kcal.js unveraendert (mit portionen=1, damit kcalTag().kcal_gesamt genau "kcal pro
//   Portion" ist), statt die Zuordnungslogik (Lebensmittel/Richtgewichte, "ca."-Flag) zu duplizieren. kcal.js
//   wird bewusst nicht angefasst, es wird von mehreren parallelen Agenten genutzt (vgl. D75 zu kochbuch.js).
// - Ausgaben-Summe fuer einen Zeitraum (hier: die angezeigte Plan-Woche), rein informativ fuer die Dashboard-Kachel.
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

const rund4 = (n) => Math.round(n * 1e4) / 1e4;

/**
 * Summe der kcal pro Portion (Hauptgericht + Beilage, wenn beide eine Zahl liefern) ueber alle Tage mit
 * mindestens einem Gericht. Tage ganz ohne Gericht zaehlen nicht mit (nicht einmal als "fehlt"); ein Tag mit
 * Gericht, aber ganz ohne kcal-Zahl (weder Haupt- noch Beilagegericht zuordenbar), zaehlt als "fehlt".
 * Rueckgabe: { summe, tage, fehlt, ca, durchschnitt } - ca = true, wenn mindestens ein beitragender Tag eine
 * Schaetzung ist; durchschnitt = summe/tage (kcal pro Tag im Schnitt, nur ueber die Tage mit Zahl), null ohne
 * jede Zahl (tage = 0), damit die Oberflaeche nicht faelschlich "0 kcal/Tag" anzeigt.
 */
export function wochenKcal(norm, slots) {
  const dish = (id) => norm.gerichte.find((g) => g.id === id) || null;
  let summe = 0; let tage = 0; let fehlt = 0; let ca = false;
  for (const slot of slots || []) {
    const g = dish(slot.gericht_id);
    const bg = dish(slot.beilage_id);
    if (!g && !bg) continue;
    const kt = kcalTag(g || KEIN_GERICHT, bg, norm.lebensmittel, norm.richtgewichte, 1);
    const wert = kt.zusammen
      || (kt.haupt.kcal_gesamt !== null ? kt.haupt : null)
      || (kt.beilage && kt.beilage.kcal_gesamt !== null ? kt.beilage : null);
    if (wert) { summe += wert.kcal_gesamt; tage += 1; if (wert.ca) ca = true; } else fehlt += 1;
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
