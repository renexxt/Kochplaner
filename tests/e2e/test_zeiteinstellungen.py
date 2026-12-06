"""Zeiteinstellungen (F29, Nutzerwunsch): je Wochentag kurz/mittel/gross einstellbar, rein lokal auf diesem
Geraet (app.state.prefs.zeiten, wie prefs.skin/prefs.dashboard). Dazu: die Sheet-Verbindung steht jetzt ganz
unten in den Einstellungen statt ganz oben (Nutzerwunsch, selten gebraucht nach der Einrichtung)."""


def test_zeit_tag_zyklus_kurz_mittel_gross_keine_angabe_und_bleibt_nach_neuladen(lab):
    rec = lab.rec
    m = lab.mock()
    app = lab.geraet(m, "iphone")
    app.tab("einstellungen")
    app.page.wait_for_selector('[data-testid="zeiteinstellungen"]')

    rec.schritt("Mi ist zu Beginn ohne Angabe")
    rec.gleich("ZEIT", app.text("zeit-tag-Mi"), "Mi\n–", "keine Angabe zu Beginn")

    rec.schritt("Viermal antippen: Kurz -> Mittel -> Groß -> wieder keine Angabe")
    app.t("zeit-tag-Mi").click()
    rec.gleich("ZEIT", app.text("zeit-tag-Mi"), "Mi\nKurz", "1. Tipp: Kurz")
    app.t("zeit-tag-Mi").click()
    rec.gleich("ZEIT", app.text("zeit-tag-Mi"), "Mi\nMittel", "2. Tipp: Mittel")
    app.t("zeit-tag-Mi").click()
    rec.gleich("ZEIT", app.text("zeit-tag-Mi"), "Mi\nGroß", "3. Tipp: Groß")
    app.t("zeit-tag-Mi").click()
    rec.gleich("ZEIT", app.text("zeit-tag-Mi"), "Mi\n–", "4. Tipp: wieder keine Angabe")

    rec.schritt("Do auf Kurz stellen, Schwellen aendern, neu laden: alles bleibt")
    app.t("zeit-tag-Do").click()
    app.t("zeit-schwelle-kurz").fill("15")
    app.t("zeit-schwelle-kurz").dispatch_event("change")
    app.t("zeit-schwelle-mittel").fill("40")
    app.t("zeit-schwelle-mittel").dispatch_event("change")
    app.neu_laden()
    app.tab("einstellungen")
    app.page.wait_for_selector('[data-testid="zeiteinstellungen"]')
    rec.gleich("ZEIT", app.text("zeit-tag-Do"), "Do\nKurz", "Do bleibt auf Kurz")
    rec.gleich("ZEIT", app.t("zeit-schwelle-kurz").input_value(), "15", "Schwelle 'kurz' bleibt")
    rec.gleich("ZEIT", app.t("zeit-schwelle-mittel").input_value(), "40", "Schwelle 'mittel' bleibt")


def test_verbindung_zum_sheet_steht_jetzt_ganz_unten(lab):
    rec = lab.rec
    m = lab.mock()
    app = lab.geraet(m, "iphone")
    app.tab("einstellungen")
    app.page.wait_for_selector('[data-testid="zeiteinstellungen"]')
    reihenfolge = app.page.evaluate("""
      [...document.querySelectorAll('.view.settings > section')].map((s) => s.dataset.testid || s.querySelector('h2')?.textContent)
    """)
    rec.pruefe("ZEIT", reihenfolge[0] == "zeiteinstellungen", f"Zeiteinstellungen steht ganz oben: {reihenfolge}")
    rec.pruefe("ZEIT", reihenfolge[-1] == "verbindung", f"Sheet-Verbindung steht ganz unten: {reihenfolge}")
