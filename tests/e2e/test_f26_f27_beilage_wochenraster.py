"""F26 Hauptgericht/Beilage getrennt (Wuerfeln, Neu wuerfeln, Tauschen, Zubereitung, automatische Kalorien) und
F27 Wochenraster. Nutzt data/profile_beilage.xlsx (40 Hauptgerichte + G041-G044 als Beilagen, Lebensmittel/
Richtgewichte fuer die automatische Kalorienberechnung), eigene Datei statt kochplaner_test.xlsx, siehe
Kommentar bei BEILAGE_EXTRA in data/make_testdata.py.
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


def test_f26_hauptgericht_und_beilage_getrennt_bedienbar(lab):
    """Golden Path: Hauptgericht und Beilage einzeln waehlen, anzeigen, einzeln neu wuerfeln, einzeln tauschen."""
    rec = lab.rec
    m, app = geraet(lab)
    rec.schritt("Hauptgericht G009 (Schnitzel mit Kartoffelsalat, 850 kcal manuell) waehlen")
    waehlen(app, 0, "G009")
    rec.schritt("Beilage G041 (Bohnengemüse, automatisch berechnet) waehlen")
    waehlen(app, 0, "G041", beilage=True)
    tag = app.tage()[0]
    rec.gleich("F26", tag["name"], "Schnitzel mit Kartoffelsalat", "Hauptgericht steht am Tag")
    rec.gleich("F26", tag["beilage_name"], "Bohnengemüse", "Beilage steht getrennt vom Hauptgericht am selben Tag")
    rec.gleich("F26", tag["kcal_pro"], "850 kcal pro Portion", "Hauptgericht: manueller kcal-Wert unveraendert")
    rec.gleich("F26", tag["kcal_gesamt"], "1.700 kcal gesamt", "Hauptgericht kcal gesamt = kcal/Portion x 2 Portionen")
    rec.pruefe("F26", "ca." in tag["beilage_kcal_pro"] and "46,5" in tag["beilage_kcal_pro"], f"Beilage: automatisch berechnet mit 'ca.'-Hinweis: {tag['beilage_kcal_pro']}")
    rec.pruefe("F26", "nicht zuordenbar" in tag["beilage_kcal_pro"], "Hinweis auf nicht zuordenbare Zutat (Roestzwiebeln ohne Lebensmittel-Eintrag)")
    rec.gleich("F26", tag["beilage_kcal_gesamt"], "93 kcal gesamt", "Beilage kcal gesamt = 46,5 x 2 Portionen")
    rec.gleich("F26", tag["kcal_zusammen"], "ca. 1.793 kcal insgesamt", "Hauptgericht + Beilage zusammen, 'ca.' faerbt von der Beilage ab")
    rec.shot(app.page, "haupt_und_beilage")

    rec.schritt("Zubereitung beider Komponenten steht in der Tagesansicht (gab es vorher nicht)")
    app.t("day-0-schritte-toggle").click()
    rec.pruefe("F26", "Schnitzel" in app.text("day-0-schritte") or "panieren" in app.text("day-0-schritte"), "Zubereitung Hauptgericht sichtbar: " + (app.text("day-0-schritte") or ""))
    app.t("day-0-beilage-schritte-toggle").click()
    rec.pruefe("F26", "Röstzwiebeln" in app.text("day-0-beilage-schritte"), "Zubereitung Beilage sichtbar: " + (app.text("day-0-beilage-schritte") or ""))

    rec.schritt("Beilage einzeln neu wuerfeln: Hauptgericht bleibt unveraendert")
    vor_haupt = app.tage()[0]["name"]
    vor_beilage = app.tage()[0]["beilage_name"]
    app.t("day-0-beilage-reroll").click()
    app.gespeichert()
    nach = app.tage()[0]
    rec.gleich("F26", nach["name"], vor_haupt, "Hauptgericht unveraendert nach 'Beilage neu würfeln'")
    rec.pruefe("F26", nach["beilage_name"] != vor_beilage, f"Beilage hat sich geaendert: {vor_beilage!r} -> {nach['beilage_name']!r}")
    rec.shot(app.page, "beilage_neu_gewuerfelt")

    rec.schritt("Beilage einzeln per Auswahl tauschen: Kartoffelstampf (vollstaendig berechnet, ohne 'ca.')")
    waehlen(app, 0, "G042", beilage=True)
    tag2 = app.tage()[0]
    rec.gleich("F26", tag2["name"], vor_haupt, "Hauptgericht weiterhin unveraendert nach Beilage-Tausch")
    rec.gleich("F26", tag2["beilage_name"], "Kartoffelstampf", "Beilage getauscht")
    rec.pruefe("F26", tag2["beilage_kcal_pro"] == "242,32 kcal pro Portion", f"vollstaendig berechnet, ohne 'ca.': {tag2['beilage_kcal_pro']}")

    rec.schritt("Beilage per Auswahl wieder entfernen (Keine Beilage)")
    app.t("day-0-beilage-name").click()
    app.page.wait_for_selector('[data-testid="chooser"]')
    app.t("choice-keine-beilage").click()
    app.gespeichert()
    rec.gleich("F26", app.tage()[0]["beilage_name"], "Beilage hinzufügen", "Tag hat wieder keine Beilage (Platzhalter wie 'Gericht wählen' beim Hauptgericht)")
    rec.pruefe("F26", not app.da("day-0-beilage-kcal"), "ohne Beilage keine kcal-Zeile fuer die Beilage")


def test_f26_portionen_skalieren_beide_komponenten(lab):
    rec = lab.rec
    m, app = geraet(lab)
    waehlen(app, 0, "G009")
    waehlen(app, 0, "G041", beilage=True)
    rec.schritt("Portionen 2 -> 5")
    for _ in range(3):
        app.t("day-0-plus").click()
    app.gespeichert()
    tag = app.tage()[0]
    rec.gleich("F26", tag["portionen"], 5, "5 Portionen eingestellt")
    rec.gleich("F26", tag["kcal_pro"], "850 kcal pro Portion", "kcal pro Portion bleibt gleich (Hauptgericht)")
    rec.gleich("F26", tag["kcal_gesamt"], "4.250 kcal gesamt", "Hauptgericht: 850 x 5")
    rec.pruefe("F26", "46,5" in tag["beilage_kcal_pro"], "Beilage: kcal pro Portion bleibt gleich")
    rec.gleich("F26", tag["beilage_kcal_gesamt"], "232,5 kcal gesamt", "Beilage: 46,5 x 5")


def test_f26_kcal_fehlt_bleibt_bei_nicht_zuordenbaren_zutaten_ohne_jede_zahl(lab):
    """G008 (Pfannkuchen) hat weder manuellen Wert noch zuordenbare Zutaten in profile_beilage.xlsx (bewusst
    frische Zutatennamen bei den neuen Beilagen, siehe make_testdata.py) - bleibt "kcal fehlt", nicht "ca."""
    rec = lab.rec
    m, app = geraet(lab)
    waehlen(app, 0, "G008")
    rec.gleich("F26", app.text("day-0-kcal-fehlt"), "kcal fehlt", "ohne jeden Treffer bleibt es bei 'kcal fehlt', nicht 'ca.'")
    rec.pruefe("F26", not app.da("day-0-kcal-gesamt"), "keine kcal-Summe ohne Angabe")


def test_f26_fixierter_tag_sperrt_beide_neu_wuerfeln_knoepfe(lab):
    rec = lab.rec
    m, app = geraet(lab)
    waehlen(app, 2, "G001")
    waehlen(app, 2, "G043", beilage=True)
    app.t("day-2-fix").click()
    rec.pruefe("F26", app.t("day-2-reroll").is_disabled(), "Hauptgericht neu würfeln gesperrt bei fixiertem Tag")
    rec.pruefe("F26", app.t("day-2-beilage-reroll").is_disabled(), "Beilage neu würfeln ebenfalls gesperrt bei fixiertem Tag")


def test_f26_beilagen_wuerfeln_fuellt_alle_tage_nur_aus_dem_beilage_pool(lab):
    rec = lab.rec
    m, app = geraet(lab)
    BEILAGEN = {"G041", "G042", "G043", "G044"}
    rec.schritt("zuerst Hauptgerichte wuerfeln (sonst wird ohne gericht_id nichts gespeichert)")
    app.wuerfeln()
    rec.schritt("Beilagen würfeln")
    app.t("btn-shuffle-beilage").click()
    app.gespeichert()
    plan = m.tab("Plan")
    rec.pruefe("F26", len(plan) == 7, "7 Tage gespeichert")
    rec.pruefe("F26", all(r["beilage_id"] in BEILAGEN for r in plan), "jede gespeicherte Beilage stammt aus dem Beilage-Pool: " + ", ".join(sorted({r["beilage_id"] for r in plan})))
    rec.pruefe("F26", all(r["gericht_id"] not in BEILAGEN for r in plan), "kein Hauptgericht ist zufaellig eine Beilage")


def test_f26_gemeinsamer_modus_schalter_gilt_fuer_den_als_naechstes_geklickten_wuerfel_knopf(lab):
    """D83: Ein gemeinsamer Modus-Schalter (Diät/Alle/Lecker) gilt fuer beide Wuerfel-Knoepfe (Hauptgerichte,
    Beilagen), aber jeder Knopf wird einzeln geklickt - so lassen sich Hauptgericht und Beilage mit
    unterschiedlichem Modus wuerfeln, wenn man den Schalter zwischen den beiden Klicks umstellt. Von G041-G044
    traegt nur G044 (Blattsalat) das Tag 'diät' - "Beilagen würfeln" im Modus Diät muss die Beilage deshalb an
    jedem Tag deterministisch auf G044 setzen, unabhaengig vom Hauptgericht-Modus."""
    rec = lab.rec
    m, app = geraet(lab)
    rec.schritt("Hauptgerichte im Modus 'Alle' wuerfeln (Standard-Modus, kein Umschalten noetig)")
    app.t("btn-shuffle-haupt").click()
    app.gespeichert()
    haupt_vorher = [r["gericht_id"] for r in m.tab("Plan")]
    rec.schritt("Modus auf 'Diät' umstellen, dann nur die Beilage wuerfeln")
    app.t("modus-diaet").click()
    app.t("btn-shuffle-beilage").click()
    app.gespeichert()
    plan = m.tab("Plan")
    rec.pruefe("F26", len(plan) == 7, "7 Tage gespeichert")
    rec.pruefe("F26", all(r.get("beilage_id") == "G044" for r in plan), "Beilagen würfeln im Modus Diät setzt ueberall die einzige diät-Beilage (G044): " + ", ".join(sorted({r.get("beilage_id") for r in plan})))
    rec.gleich("F26", [r["gericht_id"] for r in plan], haupt_vorher, "Hauptgerichte bleiben vom separaten Beilage-Wuerfeln unberuehrt")


def test_f27_wochenraster_tag_antippen_springt_zur_tageskachel(lab):
    rec = lab.rec
    m, app = geraet(lab)
    waehlen(app, 3, "G012")
    waehlen(app, 3, "G044", beilage=True)
    rec.schritt("Wochenraster zeigt Hauptgericht + Beilage kompakt, ohne Zusatzinfos")
    zelle = app.text("wochenraster-tag-3")
    rec.pruefe("F27", "Sa 21" in zelle, f"Wochentag-Kurzform und Tagesnummer stehen in der Zelle (Tag 4 ab Mi 18.11. = Sa 21.11.): {zelle!r}")
    rec.pruefe("F27", "Lachs mit Brokkoli" in zelle and "Blattsalat" in zelle, f"Kompakte Zeile zeigt beide Namen: {zelle!r}")
    rec.pruefe("F27", "kcal" not in zelle.lower() and "Portion" not in zelle, "keine Zusatzinfos (kcal/Portionen) im Kompaktraster")
    leer = app.text("wochenraster-tag-0")
    rec.pruefe("F27", "–" in leer, f"Tag ohne Gericht zeigt einen Platzhalter, keinen leeren Text: {leer!r}")
    rec.shot(app.page, "wochenraster")

    rec.schritt("Tag 4 (Index 3) im Raster antippen")
    app.t("wochenraster-tag-3").click()
    app.page.wait_for_function("document.activeElement?.dataset?.testid === 'day-3'")
    rec.pruefe("F27", True, "Fokus springt zur grossen Tageskachel von Tag 4 (Lachs mit Brokkoli)")
    rec.pruefe("F27", app.t("day-3-beilage-name").is_visible(), "die grosse Tageskachel mit allen Details ist sichtbar")


def test_f27_wochenraster_sieben_tage_ohne_seitliches_ueberlaufen(lab):
    """F18: Tippflaechen mindestens 44x44 px, nichts ragt seitlich heraus - auf iPhone und iPad."""
    rec = lab.rec
    for art in ("iphone", "ipad"):
        m, app = geraet(lab, art)
        waehlen(app, 0, "G001")
        zellen = app.page.locator('[data-testid^="wochenraster-tag-"]')
        rec.gleich("F18", zellen.count(), 7, f"{art}: 7 Tage im Wochenraster")
        for i in range(7):
            box = zellen.nth(i).bounding_box()
            rec.pruefe("F18", box["width"] >= 44 and box["height"] >= 44, f"{art} Tag {i}: Tippflaeche {box['width']:.0f}x{box['height']:.0f}px mindestens 44x44")
        ok = app.seite_ok()
        rec.pruefe("F18", ok["breit"], f"{art}: nichts ragt seitlich heraus (scrollWidth <= clientWidth)")
        rec.shot(app.page, f"wochenraster_{art}")
