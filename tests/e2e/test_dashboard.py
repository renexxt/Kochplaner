"""Dashboard (Plan-Bildschirm als Uebersicht, Auftrag vom 29.11.2026):
- kcal pro Portion ist immer die optisch grosse Zahl, kcal gesamt eine kleinere Zusatzinfo (F04 bleibt erfuellt).
- Ausgaben-Kachel zeigt die Summe der angezeigten Plan-Woche und eine kleine Vorschau der letzten Eintraege.
- Wochenkalorien-Kachel, Reihenfolge/Sichtbarkeit aller drei Kacheln individualisierbar und ueber ein Neuladen
  hinweg gespeichert (wie tourDone, siehe app/js/adapters/storage.js).
- "Nie wieder" direkt von der Tageskachel aus, ohne in die Gerichteliste zu wechseln (bestehender nie_wieder-
  Schalter aus dishes.js/F13, hier nur von einem neuen Ort aus erreichbar).
"""
import kp
from kp import PROFILE


def anna(lab, art="iphone", **kw):
    p = PROFILE["anna"]
    m = lab.mock(p["datei"])
    return m, lab.geraet(m, art, jetzt=p["start"] + "T07:00:00Z", **kw)


def kachel_ids(app):
    return app.page.evaluate(
        "[...document.querySelectorAll('[data-testid=\"dashboard-kacheln\"] > .dash-kachel')].map(e => e.dataset.testid)"
    )


def test_dashboard_reihenfolge_und_sichtbarkeit_bleiben_nach_neuladen_erhalten(lab):
    rec = lab.rec
    m, app = anna(lab)

    rec.schritt("Dashboard zeigt die drei Kacheln in der Standard-Reihenfolge, nichts versteckt")
    rec.gleich("DASH", kachel_ids(app), ["dash-wochenraster", "dash-wochenkalorien", "dash-ausgaben"], "Standard-Reihenfolge")
    rec.gleich("DASH", app.text("btn-dashboard-anpassen"), "Anpassen", "Anpassen-Modus ist zu Beginn aus")

    rec.schritt("Anpassen-Modus an: Steuerung (hoch/runter/Auge) wird sichtbar")
    app.t("btn-dashboard-anpassen").click()
    rec.gleich("DASH", app.text("btn-dashboard-anpassen"), "Fertig", "Knopf zeigt jetzt 'Fertig'")
    rec.pruefe("DASH", app.t("dash-ausgaben-hoch").is_visible(), "Steuerung ist im Anpassen-Modus sichtbar und bedienbar")

    rec.schritt("Ausgaben-Kachel einmal nach oben verschieben (steht danach vor Wochenkalorien)")
    app.t("dash-ausgaben-hoch").click()
    rec.gleich("DASH", kachel_ids(app), ["dash-wochenraster", "dash-ausgaben", "dash-wochenkalorien"], "Ausgaben vor Wochenkalorien")

    rec.schritt("Wochenkalorien-Kachel ausblenden")
    app.t("dash-wochenkalorien-sichtbar").click()
    rec.pruefe("DASH", "versteckt" in (app.t("dash-wochenkalorien").get_attribute("class") or ""),
               "im Anpassen-Modus bleibt die Kachel sichtbar, aber als 'versteckt' markiert (damit man sie wieder einblenden kann)")
    rec.shot(app.page, "dashboard_anpassen_modus")

    rec.schritt("Anpassen-Modus aus: die ausgeblendete Kachel verschwindet jetzt ganz")
    app.t("btn-dashboard-anpassen").click()
    rec.pruefe("DASH", not app.da("dash-wochenkalorien"), "versteckte Kachel ist ausserhalb des Anpassen-Modus nicht mehr im DOM")
    rec.gleich("DASH", kachel_ids(app), ["dash-wochenraster", "dash-ausgaben"], "verbleibende Reihenfolge ohne die versteckte Kachel")

    rec.schritt("Neu laden: Reihenfolge und Sichtbarkeit bleiben erhalten, der Anpassen-Modus selbst ist wieder aus")
    app.neu_laden()
    rec.gleich("DASH", app.text("btn-dashboard-anpassen"), "Anpassen", "Anpassen-Modus ist nach dem Neuladen wieder aus (reiner UI-Zustand, nicht gespeichert)")
    rec.gleich("DASH", kachel_ids(app), ["dash-wochenraster", "dash-ausgaben"], "Reihenfolge/Sichtbarkeit bleiben ueber das Neuladen hinweg erhalten")
    rec.shot(app.page, "dashboard_nach_reload")


def test_dashboard_wochenkalorien_kachel_zeigt_balkendiagramm_zusaetzlich_zur_zahl(lab):
    """Balkendiagramm (7 Saeulen Mo-So, Dashboard-Redesign 29.11.2026) ergaenzt die grosse Durchschnittszahl und
    die kleine Hinweiszeile, ersetzt keine der beiden."""
    rec = lab.rec
    m, app = anna(lab)

    rec.schritt("Start auf einen Montag setzen (2026-11-16), damit die Tagesbeschriftung eindeutig Mo-So ist")
    app.start_setzen("2026-11-16")
    rec.schritt("Woche wuerfeln, damit es ueberhaupt Kalorienangaben gibt")
    app.wuerfeln()
    app.page.wait_for_function("document.querySelector('[data-testid=\"dash-wochenkalorien-summe\"]')?.innerText.includes('kcal')")

    rec.pruefe("DASH", app.da("dash-wochenkalorien-summe"), "die grosse Durchschnittszahl ist weiterhin da")
    rec.pruefe("DASH", app.da("dash-wochenkalorien-hinweis"), "die kleine Hinweiszeile ist weiterhin da")
    balken = app.page.locator('[data-testid="dash-wochenkalorien-chart"] .bar-wrap').count()
    rec.gleich("DASH", balken, 7, "das Balkendiagramm hat genau 7 Saeulen")
    tage = app.page.locator('[data-testid="dash-wochenkalorien-chart"] .bar-tag').all_inner_texts()
    rec.gleich("DASH", tage, ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], "Tagesbeschriftung Mo-So unter den Saeulen")
    label = app.t("dash-wochenkalorien-chart").get_attribute("aria-label") or ""
    rec.pruefe("DASH", len(label) > 10, f"aria-label beschreibt die Werte textlich fuer Screenreader: {label[:80]}")
    rec.shot(app.page, "dashboard_wochenkalorien_chart")


def _drag_and_drop(griff, ziel):
    """Natives HTML5 Drag-and-Drop auslösen: playwright locator.drag_to() simuliert nur Maus-Events
    (mousedown/mousemove/mouseup) - das reicht fuer den Chrome-Rechner (channel="chrome") nicht aus, um
    dragstart/dragover/drop auszuloesen, geprueft per Diagnoseskript (weder drag_to() noch eine manuelle
    20-Schritt-Mausbewegung hat ein einziges drag*-Event ausgeloest, auch headless-Chrome-bedingt - ein bekanntes
    Playwright/Chromium-Verhalten). Stattdessen feuert dispatch_event() mit einem echten DataTransfer die
    tatsaechlichen DOM-Events direkt (so, wie es Playwright fuer genau diesen Fall selbst empfiehlt) - das
    prueft exakt denselben Code (ondragstart/ondragover/ondrop in plan.js), nur ohne auf die Browser-interne
    Erkennung einer Mausgeste als "Drag" angewiesen zu sein.
    """
    data_transfer = griff.page.evaluate_handle("() => new DataTransfer()")
    griff.dispatch_event("dragstart", {"dataTransfer": data_transfer})
    ziel.dispatch_event("dragover", {"dataTransfer": data_transfer})
    ziel.dispatch_event("drop", {"dataTransfer": data_transfer})
    griff.dispatch_event("dragend", {"dataTransfer": data_transfer})


def test_dashboard_kacheln_per_drag_and_drop_umsortieren(lab):
    """Dashboard-Redesign (Auftrag 29.11.2026): Drag-Griff zusaetzlich zu den Auf/Ab-Knoepfen, nicht als Ersatz -
    beide Wege muessen die Reihenfolge aendern und ueber ein Neuladen hinweg gespeichert bleiben."""
    rec = lab.rec
    m, app = anna(lab)

    rec.schritt("Anpassen-Modus an: Drag-Griffe werden sichtbar (zusaetzlich zu hoch/runter/Auge)")
    app.t("btn-dashboard-anpassen").click()
    rec.pruefe("DASH", app.t("dash-ausgaben-griff").is_visible(), "Drag-Griff der Ausgaben-Kachel ist im Anpassen-Modus sichtbar")
    rec.pruefe("DASH", app.t("dash-ausgaben-hoch").is_visible(), "die Auf/Ab-Knoepfe bleiben zusaetzlich sichtbar")
    rec.shot(app.page, "dashboard_drag_griff_sichtbar")

    rec.schritt("Ausgaben-Kachel per Drag-and-Drop auf die Wochenraster-Kachel ziehen")
    _drag_and_drop(app.t("dash-ausgaben-griff"), app.t("dash-wochenraster"))
    rec.gleich("DASH", kachel_ids(app), ["dash-ausgaben", "dash-wochenraster", "dash-wochenkalorien"],
               "Ausgaben landet vor Wochenraster (reorderKachel: an die Stelle des Ablageziels)")

    rec.schritt("Die bestehenden Auf/Ab-Knoepfe funktionieren unveraendert weiter (Nutzerentscheidung: beides)")
    app.t("dash-wochenkalorien-hoch").click()
    rec.gleich("DASH", kachel_ids(app), ["dash-ausgaben", "dash-wochenkalorien", "dash-wochenraster"],
               "weiterhin per Knopf verschiebbar, auch nach dem Drag-and-Drop")

    rec.schritt("Neu laden: die Reihenfolge (Drag-and-Drop + Knopf) bleibt erhalten, wie bei den Knoepfen allein")
    app.neu_laden()
    rec.gleich("DASH", kachel_ids(app), ["dash-ausgaben", "dash-wochenkalorien", "dash-wochenraster"],
               "Reihenfolge bleibt ueber das Neuladen hinweg erhalten")
    rec.shot(app.page, "dashboard_nach_drag_and_drop")


def test_dashboard_ausgaben_kachel_zeigt_summe_der_angezeigten_woche_und_eine_vorschau(lab):
    rec = lab.rec
    m, app = anna(lab)  # Anna: Start Mi 18.11.2026, angezeigte Woche bis Di 24.11.2026

    rec.schritt("Vier Ausgaben anlegen: zwei innerhalb der angezeigten Woche, eine davor, eine danach")
    m.api("ausgabe_speichern", datum="2026-11-17", betrag=99, beschreibung="vor der Woche")
    m.api("ausgabe_speichern", datum="2026-11-19", betrag=12.34, beschreibung="Wocheneinkauf")
    m.api("ausgabe_speichern", datum="2026-11-23", betrag=23.45, beschreibung="Bäckerei")
    m.api("ausgabe_speichern", datum="2026-11-25", betrag=50, beschreibung="nach der Woche")

    rec.schritt("Dashboard neu laden, damit die Ausgaben-Kachel die eben angelegten Eintraege laedt")
    app.neu_laden()
    app.page.wait_for_function("document.querySelector('[data-testid=\"dash-ausgaben-summe\"]')?.innerText.includes('€')")
    rec.gleich("DASH", app.text("dash-ausgaben-summe"), "35,79 €", "Summe nur der beiden Ausgaben innerhalb der angezeigten Woche (12,34 + 23,45)")

    rec.schritt("Kleine Vorschau zeigt die letzten Eintraege (hoechstens 2), mit Link auf die volle Seite")
    vorschau = app.page.locator('[data-testid="dash-ausgaben-liste"] li').all_inner_texts()
    rec.gleich("DASH", len(vorschau), 2, f"genau zwei Eintraege in der Vorschau: {vorschau}")
    rec.shot(app.page, "dashboard_ausgaben_kachel")

    app.t("dash-ausgaben-link").click()
    app.page.wait_for_function("location.hash === '#/ausgaben'")
    rec.pruefe("DASH", app.da("ausgaben-liste"), "Link fuehrt zur vollen Ausgaben-Seite (#/ausgaben)")


def test_dashboard_nie_wieder_direkt_vom_tag_markiert_gericht_im_sheet(lab):
    rec = lab.rec
    m, app = anna(lab)
    start = PROFILE["anna"]["start"]

    rec.schritt("Woche wuerfeln, damit Tag 0 ein Gericht hat")
    app.wuerfeln()
    gid = m.plan(start)[0]["gericht_id"]
    rec.pruefe("DASH", bool(gid), "Tag 0 hat nach dem Wuerfeln ein Gericht")
    row = lambda: next(x for x in m.tab("Gerichte") if x["id"] == gid)
    rec.gleich("DASH", row()["nie_wieder"], "nein", "vor dem Markieren nicht gesetzt")

    rec.schritt("'Nie wieder' direkt von der Tageskachel aus antippen (ohne in die Gerichteliste zu wechseln)")
    app.t("day-0-nie-wieder").click()
    app.page.wait_for_function("document.querySelector('[data-testid=\"day-0-nie-wieder\"]')?.getAttribute('aria-pressed') === 'true'")
    rec.gleich("DASH", row()["nie_wieder"], "ja", "nie_wieder steht im Sheet, derselbe Schalter wie in der Gerichteliste (F13)")
    rec.pruefe("DASH", app.da("day-0-name"), "das Gericht bleibt an diesem Tag stehen - die Markierung wirkt erst beim naechsten Wuerfeln")
    rec.shot(app.page, "dashboard_nie_wieder")

    rec.schritt("Erneutes Antippen hebt die Markierung wieder auf")
    app.t("day-0-nie-wieder").click()
    app.page.wait_for_function("document.querySelector('[data-testid=\"day-0-nie-wieder\"]')?.getAttribute('aria-pressed') === 'false'")
    rec.gleich("DASH", row()["nie_wieder"], "nein", "zurueckgesetzt")


def test_dashboard_kcal_pro_portion_ist_optisch_die_grosse_zahl_und_aendert_sich_nicht_mit_den_portionen(lab):
    rec = lab.rec
    m, app = anna(lab)
    r = m.api("gericht_speichern",
              gericht={"name": "Dashboard-Testgericht", "basis_portionen": 2, "kcal_pro_portion": 300, "angelegt_am": PROFILE["anna"]["start"]},
              zutaten=[{"name": "Testzutat", "menge": 1, "einheit": "Stück", "einkaufen": "ja"}])
    gid = r["id"]
    app.t("btn-aktualisieren").click()
    app.page.wait_for_function("(id) => window.__kp.app.state.norm.gerichte.some((g) => g.id === id)", arg=gid)

    rec.schritt("Testgericht fuer Tag 0 waehlen (2 Portionen Standard bei Anna: nein, Anna hat 1 - erst hochstellen)")
    app.t("day-0-name").click()
    app.page.wait_for_selector('[data-testid="chooser"]')
    app.t("choice-" + gid).click()
    app.gespeichert()
    app.t("day-0-plus").click()  # Anna: Standard 1 Portion -> 2 Portionen
    app.page.wait_for_function("document.querySelector('[data-testid=\"day-0-portionen\"]')?.innerText === '2'")

    rec.gleich("DASH", app.text("day-0-kcal-pro"), "300 kcal pro Portion", "kcal pro Portion sichtbar")
    rec.gleich("DASH", app.text("day-0-kcal-gesamt"), "600 kcal gesamt", "kcal gesamt = 300 x 2 Portionen")
    groesse = app.page.evaluate("""() => {
      const pro = document.querySelector('[data-testid="day-0-kcal-pro"]');
      const ges = document.querySelector('[data-testid="day-0-kcal-gesamt"]');
      return {pro: parseFloat(getComputedStyle(pro).fontSize), gesamt: parseFloat(getComputedStyle(ges).fontSize)};
    }""")
    rec.pruefe("DASH", groesse["pro"] > groesse["gesamt"], f"kcal pro Portion ist optisch groesser dargestellt als kcal gesamt: {groesse}")
    rec.shot(app.page, "dashboard_kcal_gewichtung")

    rec.schritt("Eine Portion mehr: kcal pro Portion bleibt textlich unveraendert, nur kcal gesamt aendert sich")
    app.t("day-0-plus").click()
    app.page.wait_for_function("document.querySelector('[data-testid=\"day-0-portionen\"]')?.innerText === '3'")
    rec.gleich("DASH", app.text("day-0-kcal-pro"), "300 kcal pro Portion", "kcal pro Portion aendert sich nicht durch die Portionenwahl")
    rec.gleich("DASH", app.text("day-0-kcal-gesamt"), "900 kcal gesamt", "kcal gesamt aendert sich mit (300 x 3)")
