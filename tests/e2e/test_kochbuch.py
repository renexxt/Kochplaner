"""Kochbuch-Ansicht: ausfuehrliches Nachschlagewerk eines einzelnen Gerichts (Name, Tags, kcal, volle
Zutatenliste mit Mengen, volle Zubereitung nicht zugeklappt), erreichbar von der Tagesansicht (Hauptgericht
UND Beilage je ein eigener Link) und von der Gerichteliste. Eigener Portionen-Steller nur zum Lesen,
beeinflusst nie den Wochenplan. Dazu: typ=dessert (dritter Wert neben hauptgericht/beilage, D74) taucht nie
im Wochenplan-Wuerfeln auf, aber im eigenen Gerichteliste-Filter "Desserts" und im Kochbuch.
"""
import kp

START = "2026-11-18"  # Mittwoch, leerer Plan in profile_beilage.xlsx -> defaultStart() landet direkt auf "heute"


def geraet(lab, art="iphone"):
    m = lab.mock("profile_beilage.xlsx")
    app = lab.geraet(m, art, jetzt=START + "T07:00:00Z")
    return m, app


def waehlen(app, tag_index, gericht_id, beilage=False):
    """Oeffnet die Auswahl (Hauptgericht oder Beilage) eines Tages und waehlt ein bestimmtes Gericht per Testid."""
    app.t(f"day-{tag_index}-{'beilage-' if beilage else ''}name").click()
    app.page.wait_for_selector('[data-testid="chooser"]')
    app.t("choice-" + gericht_id).click()
    app.gespeichert()


def test_kochbuch_golden_path_von_der_tagesansicht(lab):
    """Hauptgericht + Beilage waehlen -> je ein eigener Kochbuch-Link -> Beilage-Link oeffnet die Beilage ->
    zurueck -> Hauptgericht-Link: Zutaten/Zubereitung vollstaendig sichtbar -> Portionen aendern -> Mengen
    skalieren, Wochenplan-Tag bleibt unberuehrt -> zurueck zum Plan."""
    rec = lab.rec
    m, app = geraet(lab)
    rec.schritt("Hauptgericht G009 (Schnitzel mit Kartoffelsalat) und Beilage G041 (Bohnengemüse) waehlen")
    waehlen(app, 0, "G009")
    waehlen(app, 0, "G041", beilage=True)
    portionen_tag_vorher = app.tage()[0]["portionen"]  # auf dem Plan erfassen, bevor wir ins Kochbuch wechseln

    rec.schritt("Die Tageskachel zeigt fuer Hauptgericht UND Beilage je einen eigenen Kochbuch-Link")
    rec.pruefe("KB", app.da("day-0-kochbuch"), "Hauptgericht hat einen Kochbuch-Link")
    rec.pruefe("KB", app.da("day-0-beilage-kochbuch"), "Beilage hat einen eigenen, zweiten Kochbuch-Link")

    rec.schritt("Beilage-Link oeffnet das Kochbuch der Beilage (nicht das des Hauptgerichts)")
    app.t("day-0-beilage-kochbuch").click()
    app.page.wait_for_function("location.hash.startsWith('#/kochbuch/')")
    rec.gleich("KB", app.text("kochbuch-name"), "Bohnengemüse", "Beilage-Link fuehrt zur Beilage, nicht zum Hauptgericht")
    app.t("btn-zurueck").click()
    app.page.wait_for_function("location.hash === '#/plan'")

    rec.schritt("Kochbuch des Hauptgerichts oeffnen")
    app.t("day-0-kochbuch").click()
    app.page.wait_for_function("location.hash.startsWith('#/kochbuch/')")
    rec.gleich("KB", app.text("kochbuch-name"), "Schnitzel mit Kartoffelsalat", "Name im Kochbuch")
    rec.pruefe("KB", app.page.locator('[data-testid="kochbuch-schritte"] summary').count() == 0,
               "Zubereitung ist kein zugeklapptes <details> (anders als die kompakte Tagesansicht)")
    schritte_text = app.text("kochbuch-schritte") or ""
    rec.pruefe("KB", len(schritte_text) > 0, f"Zubereitung ist vollstaendig ausgeschrieben sichtbar: {schritte_text!r}")
    zutaten_vor = app.page.locator('[data-testid^="kochbuch-zutat-"]').all_inner_texts()
    rec.pruefe("KB", len(zutaten_vor) > 0, f"Volle Zutatenliste mit Mengen sichtbar: {zutaten_vor}")
    rec.shot(app.page, "kochbuch_hauptgericht")

    rec.schritt("Portionen am Kochbuch aendern (eigener Steller, unabhaengig vom Wochenplan)")
    app.t("kochbuch-plus").click()
    app.t("kochbuch-plus").click()
    zutaten_nach = app.page.locator('[data-testid^="kochbuch-zutat-"]').all_inner_texts()
    rec.pruefe("KB", zutaten_nach != zutaten_vor, f"Mengen skalieren mit den Portionen: {zutaten_vor} -> {zutaten_nach}")

    rec.schritt("Zurueck zum Plan (wie die Hilfe-Navigation, D51) - der Wochenplan-Tag ist unveraendert")
    app.t("btn-zurueck").click()
    app.page.wait_for_function("location.hash === '#/plan'")
    rec.pruefe("KB", app.da("day-0"), "zurueck auf der Tagesansicht")
    rec.gleich("KB", app.tage()[0]["portionen"], portionen_tag_vorher, "Der Portionen-Steller im Kochbuch hat den Wochenplan-Tag nicht veraendert")


def test_kochbuch_von_der_gerichteliste_und_zurueck_dorthin(lab):
    rec = lab.rec
    m, app = geraet(lab)
    app.tab("gerichte")
    rec.schritt("In der Gerichteliste hat jedes Gericht einen eigenen Kochbuch-Link (Bearbeiten bleibt separat)")
    app.t("gericht-G001-kochbuch").click()
    app.page.wait_for_function("location.hash.startsWith('#/kochbuch/')")
    rec.pruefe("KB", app.da("kochbuch-name"), "Kochbuch oeffnet sich auch von der Gerichteliste aus")
    app.t("btn-zurueck").click()
    app.page.wait_for_function("location.hash === '#/gerichte'")
    rec.pruefe("KB", app.da("gerichte-liste"), "zurueck auf der Gerichteliste, nicht auf dem Plan (wie die Hilfe-Navigation, D51)")


def test_kochbuch_unbekanntes_gericht_zeigt_hinweis_statt_fehlerseite(lab):
    rec = lab.rec
    m, app = geraet(lab)
    app.page.evaluate("location.hash = '#/kochbuch/G999'")
    app.page.wait_for_selector('[data-testid="kochbuch-unbekannt"]')
    rec.pruefe("KB", True, "unbekanntes Gericht zeigt einen deutschen Hinweis statt eines weissen Bildschirms")


def test_dessert_taucht_nicht_im_wochenplan_wuerfeln_auf_aber_in_filter_und_kochbuch(lab):
    rec = lab.rec
    m, app = geraet(lab)
    rec.schritt("Dessert-Gericht anlegen (wie ein Claude-Chat-Import mit typ=dessert)")
    r = m.api("gericht_speichern", gericht={"name": "Tiramisu Testdessert", "basis_portionen": 4, "angelegt_am": START, "typ": "dessert"},
              zutaten=[{"name": "Mascarpone", "menge": 250, "einheit": "g", "einkaufen": "ja"},
                       {"name": "Löffelbiskuit", "menge": "", "einheit": "", "einkaufen": "ja"}])
    dessert_id = r["id"]
    app.t("btn-aktualisieren").click()
    app.page.wait_for_function("(id) => window.__kp && window.__kp.app.state.norm.gerichte.some((g) => g.id === id)", arg=dessert_id)

    rec.schritt("Alle würfeln und Beilagen würfeln: das Dessert erscheint in keinem der beiden Pools")
    app.wuerfeln()
    plan = m.tab("Plan")
    rec.pruefe("KB", all(row["gericht_id"] != dessert_id for row in plan), "Dessert erscheint nie als Hauptgericht im gespeicherten Plan")
    app.t("btn-shuffle-beilage").click()
    app.gespeichert()
    plan2 = m.tab("Plan")
    rec.pruefe("KB", all(row.get("beilage_id") != dessert_id for row in plan2), "Dessert erscheint auch nie als Beilage")

    rec.schritt("Gerichteliste: eigener Filter 'Desserts' zeigt das Dessert")
    app.tab("gerichte")
    app.t("filter-desserts").click()
    gefunden = app.page.locator(f'[data-testid="gericht"][data-id="{dessert_id}"]')
    rec.pruefe("KB", gefunden.count() == 1 and gefunden.is_visible(), "Dessert ist unter dem Filter 'Desserts' sichtbar")

    rec.schritt("Kochbuch des Desserts zeigt Name und Zutaten (inkl. 'nach Geschmack' ohne Menge)")
    app.t(f"gericht-{dessert_id}-kochbuch").click()
    app.page.wait_for_function("location.hash.startsWith('#/kochbuch/')")
    rec.gleich("KB", app.text("kochbuch-name"), "Tiramisu Testdessert", "Dessert-Name im Kochbuch sichtbar")
    zutaten = app.page.locator('[data-testid^="kochbuch-zutat-"]').all_inner_texts()
    rec.pruefe("KB", any("Mascarpone" in z for z in zutaten) and any(z == "Löffelbiskuit" for z in zutaten),
               f"Zutaten mit und ohne Menge korrekt angezeigt: {zutaten}")
    rec.shot(app.page, "kochbuch_dessert")


def test_zurueck_aus_dem_kochbuch_behaelt_die_scroll_position_der_gerichteliste(lab):
    """Fehlerbericht: Gerichteliste bis zu einem Gericht weiter unten (z. B. Buchstabe F) gescrollt, "Im Kochbuch
    ansehen" angetippt, "zurueck" gedrueckt -> sprang an den Anfang der Liste (Buchstabe A) statt zur vorherigen
    Position. Gilt genauso fuer "bearbeiten" (#/gericht/:id), das ebenfalls fest zu #/gerichte zurueckfuehrt."""
    rec = lab.rec
    m = lab.mock("profile_beilage.xlsx")
    app = lab.geraet(m, "iphone", jetzt="2026-11-18T07:00:00Z")
    app.tab("gerichte")
    app.page.wait_for_selector('[data-testid="gericht"]')

    rec.schritt("Liste herunterscrollen")
    app.page.evaluate("document.querySelector('#view').scrollTop = 600")
    vorher = app.page.evaluate("document.querySelector('#view').scrollTop")
    rec.pruefe("KB", vorher > 0, f"Liste ist tatsaechlich gescrollt: {vorher}")

    rec.schritt("Ein Gericht im Kochbuch ansehen, dann zurueck (per el.click(), Playwrights .click() wuerde das"
                " Element erst zurueck in den sichtbaren Bereich scrollen und damit genau die Scroll-Position"
                " zerstoeren, die hier geprueft werden soll)")
    app.page.locator('[data-testid$="-kochbuch"]').first.evaluate("el => el.click()")
    app.page.wait_for_function("location.hash.startsWith('#/kochbuch/')")
    app.t("btn-zurueck").click()
    app.page.wait_for_function("location.hash === '#/gerichte'")
    nachher = app.page.evaluate("document.querySelector('#view').scrollTop")
    rec.gleich("KB", nachher, vorher, "Scroll-Position der Gerichteliste bleibt nach 'zurueck' aus dem Kochbuch erhalten")

    rec.schritt("Dasselbe gilt fuer 'bearbeiten' (#/gericht/:id)")
    app.page.evaluate("document.querySelector('#view').scrollTop = 0")
    app.page.evaluate("document.querySelector('#view').scrollTop = 600")
    vorher2 = app.page.evaluate("document.querySelector('#view').scrollTop")
    app.page.locator('[data-testid$="-oeffnen"]').first.evaluate("el => el.click()")
    app.page.wait_for_function("location.hash.startsWith('#/gericht/')")
    app.t("btn-zurueck").click()
    app.page.wait_for_function("location.hash === '#/gerichte'")
    nachher2 = app.page.evaluate("document.querySelector('#view').scrollTop")
    rec.gleich("KB", nachher2, vorher2, "Scroll-Position bleibt auch nach 'zurueck' aus dem Bearbeiten-Formular erhalten")
