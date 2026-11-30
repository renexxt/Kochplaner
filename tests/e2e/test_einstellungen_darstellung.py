"""Darstellung (3 Skins Hell/Dunkel/Bunt, Auftrag vom 29.11.2026): Einstellungen > Darstellung, gespeichert in
app.state.prefs.skin wie name/sheetLink (storage.js), angewendet als html[data-skin] in main.js.
Abwaertskompatibilitaet: ohne jede Auswahl bleibt es beim bisherigen automatischen Hell/Dunkel nach
Systemeinstellung - das ist der wichtigste Einzelfall hier und wird deshalb zuerst geprueft."""


def test_darstellung_ohne_auswahl_bleibt_kein_data_skin_attribut_gesetzt(lab):
    rec = lab.rec
    m = lab.mock()
    app = lab.geraet(m, "iphone")

    rec.schritt("Frisch verbunden, noch nie einen Skin gewaehlt")
    attr = app.page.evaluate("document.documentElement.getAttribute('data-skin')")
    rec.pruefe("SKIN", attr is None, f"ohne Auswahl ist data-skin nicht gesetzt (Ist: {attr!r}) - automatisches Hell/Dunkel nach Systemeinstellung bleibt wie bisher")

    rec.schritt("Neu laden: weiterhin kein data-skin-Attribut")
    app.neu_laden()
    attr2 = app.page.evaluate("document.documentElement.getAttribute('data-skin')")
    rec.pruefe("SKIN", attr2 is None, f"bleibt auch nach dem Neuladen so (Ist: {attr2!r})")


def test_darstellung_skin_waehlen_wirkt_sofort_und_bleibt_nach_neuladen(lab):
    rec = lab.rec
    m = lab.mock()
    app = lab.geraet(m, "iphone")
    app.tab("einstellungen")

    rec.schritt("Noch kein Skin aktiv: keiner der drei Knoepfe ist gedrueckt")
    for k in ("hell", "dunkel", "bunt"):
        rec.gleich("SKIN", app.t(f"einst-skin-{k}").get_attribute("aria-pressed"), "false", f"{k} ist zu Beginn nicht aktiv")
    rec.shot(app.page, "einstellungen_darstellung_ohne_auswahl")

    rec.schritt("'Dunkel' waehlen")
    app.t("einst-skin-dunkel").click()
    rec.gleich("SKIN", app.page.evaluate("document.documentElement.getAttribute('data-skin')"), "dunkel", "data-skin wird sofort gesetzt")
    rec.gleich("SKIN", app.t("einst-skin-dunkel").get_attribute("aria-pressed"), "true", "Knopf zeigt den aktiven Skin")
    rec.gleich("SKIN", app.t("einst-skin-hell").get_attribute("aria-pressed"), "false", "die anderen beiden Knoepfe sind nicht aktiv")
    rec.gleich("SKIN", app.t("einst-skin-bunt").get_attribute("aria-pressed"), "false", "die anderen beiden Knoepfe sind nicht aktiv")
    hg_dunkel = app.page.evaluate("getComputedStyle(document.body).backgroundColor")
    rec.shot(app.page, "einstellungen_darstellung_dunkel")

    rec.schritt("'Bunt' waehlen: Hintergrundfarbe aendert sich sichtbar gegenueber 'Dunkel'")
    app.t("einst-skin-bunt").click()
    rec.gleich("SKIN", app.page.evaluate("document.documentElement.getAttribute('data-skin')"), "bunt", "data-skin wechselt auf bunt")
    hg_bunt = app.page.evaluate("getComputedStyle(document.body).backgroundColor")
    rec.pruefe("SKIN", hg_bunt != hg_dunkel, f"Hintergrundfarbe unterscheidet sich zwischen den Skins (dunkel {hg_dunkel} / bunt {hg_bunt})")
    rec.shot(app.page, "einstellungen_darstellung_bunt")

    rec.schritt("Neu laden: der gewaehlte Skin (bunt) bleibt erhalten, auch der Knopf zeigt es weiterhin an")
    app.neu_laden()
    rec.gleich("SKIN", app.page.evaluate("document.documentElement.getAttribute('data-skin')"), "bunt", "data-skin bleibt nach dem Neuladen gesetzt")
    app.tab("einstellungen")
    rec.gleich("SKIN", app.t("einst-skin-bunt").get_attribute("aria-pressed"), "true", "Knopf zeigt den Skin nach dem Neuladen weiterhin als aktiv")


def test_darstellung_hell_und_dunkel_wirken_unabhaengig_von_der_systemeinstellung(lab):
    rec = lab.rec
    m = lab.mock()
    app = lab.geraet(m, "iphone")
    app.tab("einstellungen")

    rec.schritt("System steht auf dunkel, 'Hell' wird trotzdem ausdruecklich gewaehlt")
    app.page.emulate_media(color_scheme="dark")
    app.t("einst-skin-hell").click()
    bg_hell = app.page.evaluate("getComputedStyle(document.body).backgroundColor")
    rec.gleich("SKIN", bg_hell, "rgb(250, 245, 236)", "Hintergrund ist der helle Wert #faf5ec, obwohl das System dunkel steht (erzwungen)")

    rec.schritt("System steht auf hell, 'Dunkel' wird trotzdem ausdruecklich gewaehlt")
    app.page.emulate_media(color_scheme="light")
    app.t("einst-skin-dunkel").click()
    bg_dunkel = app.page.evaluate("getComputedStyle(document.body).backgroundColor")
    rec.gleich("SKIN", bg_dunkel, "rgb(19, 25, 22)", "Hintergrund ist der dunkle Wert #131916, obwohl das System hell steht (erzwungen)")
