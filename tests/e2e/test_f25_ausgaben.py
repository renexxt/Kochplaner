"""F25 Ausgaben erfassen: eigenstaendiger Einstiegspunkt, unabhaengig vom Einkaufszettel oder Plan.

Der Tab "Ausgaben" steht nicht in der geteilten Testdatei data/kochplaner_test.xlsx (die bleibt fuer dieses
Feature unangetastet, andere Agenten arbeiten parallel an deren Inhalt). Jeder Test hier bekommt stattdessen
eine eigene Kopie mit dem zusaetzlichen Tab (per openpyxl, in pytests tmp_path, automatisch aufgeraeumt).
"""
import re

import openpyxl
import pytest

import kp
from kp import DATA, PROFILE


def _mit_ausgaben_tab(tmp_path, basis="kochplaner_test.xlsx"):
    """Kopie der Testdatei mit zusaetzlichem, leerem Tab "Ausgaben" (Kopfzeile wie setup() sie anlegen wuerde)."""
    wb = openpyxl.load_workbook(DATA / basis)
    ws = wb.create_sheet("Ausgaben")
    ws.append(["datum", "betrag", "beschreibung", "angelegt_am"])
    pfad = tmp_path / "mit_ausgaben.xlsx"
    wb.save(pfad)
    return str(pfad)


def test_f24_eigenstaendiger_einstiegspunkt_ueber_einstellungen(lab, tmp_path):
    """Erreichbar ueber die Einstellungen (jederzeit nutzbar, nicht an einen Plan gebunden), Formular, Validierung, Liste."""
    rec = lab.rec
    m = lab.mock(_mit_ausgaben_tab(tmp_path))
    app = lab.geraet(m, "iphone", jetzt="2026-11-20T18:00:00Z")
    rec.schritt("Ueber die Einstellungen zu Ausgaben, ohne vorher einen Plan zu brauchen")
    app.tab("einstellungen")
    app.t("btn-ausgaben-oeffnen").click()
    app.page.wait_for_function("location.hash === '#/ausgaben'")
    rec.pruefe("F25", app.da("ausgaben-leer"), "Leere Liste zeigt einen Hinweis statt einer weissen Seite")
    rec.shot(app.page, "leer")

    rec.schritt("Ungueltige Eingaben werden abgewiesen, nichts wird gespeichert")
    app.t("ausgabe-datum").fill("2026-11-20")
    app.t("ausgabe-betrag").fill("0")
    app.t("ausgabe-beschreibung").fill("Test")
    app.t("btn-ausgabe-speichern").click()
    app.page.wait_for_selector('[data-testid="ausgabe-meldung"] .note.fehler')
    rec.pruefe("F25", "größer als 0" in app.text("ausgabe-meldung"), "Deutsche Fehlermeldung zum Betrag: " + (app.text("ausgabe-meldung") or ""))
    rec.pruefe("F25", app.da("ausgaben-leer"), "weiterhin keine Ausgabe gespeichert")
    rec.pruefe("F25", len(m.tab("Ausgaben")) == 0, "auch im Sheet nichts geschrieben")

    rec.schritt("Gueltige Ausgabe eintragen, unabhaengig vom Einkaufszettel (Sonderfall)")
    app.t("ausgabe-datum").fill("2026-10-05")
    app.t("ausgabe-betrag").fill("45,90")
    app.t("ausgabe-beschreibung").fill("10 kg Mehl, Mühle")
    app.t("btn-ausgabe-speichern").click()
    app.page.wait_for_selector('[data-testid="ausgabe-eintrag"]')
    rec.pruefe("F25", "gespeichert" in (app.text("ausgabe-meldung") or ""), "Erfolgsmeldung nach dem Speichern")
    eintraege = app.t("ausgabe-eintrag")
    rec.pruefe("F25", eintraege.count() == 1, f"ein Eintrag in der Liste ({eintraege.count()})")
    text = eintraege.nth(0).inner_text()
    rec.pruefe("F25", "05.10.2026" in text, "Datum als TT.MM.JJJJ: " + text)
    rec.pruefe("F25", "10 kg Mehl, Mühle" in text, "Beschreibung sichtbar: " + text)
    rec.pruefe("F25", "45,9" in text and "€" in text, "Betrag mit Dezimalkomma und Euro-Zeichen: " + text)
    rec.shot(app.page, "eingetragen")

    rec.schritt("Zeile im Sheet: eigener Tab, angelegt_am gesetzt, unabhaengig von 'lesen'")
    zeilen = m.tab("Ausgaben")
    rec.pruefe("F25", len(zeilen) == 1, "genau eine Zeile im Tab Ausgaben")
    rec.gleich("F25", zeilen[0]["beschreibung"], "10 kg Mehl, Mühle", "Beschreibung im Sheet")
    rec.pruefe("F25", re.match(r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$", str(zeilen[0]["angelegt_am"])), "angelegt_am ist ein Zeitstempel, von der Schnittstelle gesetzt")

    rec.schritt("Neu laden: die Ausgabe bleibt sichtbar (vom Server), eine zweite Ausgabe kommt dazu")
    app.neu_laden()
    app.tab("einstellungen")
    app.t("btn-ausgaben-oeffnen").click()
    app.page.wait_for_function("location.hash === '#/ausgaben'")
    app.page.wait_for_selector('[data-testid="ausgabe-eintrag"]')
    rec.pruefe("F25", app.t("ausgabe-eintrag").count() == 1, "nach Neuladen weiterhin ein Eintrag")
    app.t("ausgabe-datum").fill("2026-11-20")
    app.t("ausgabe-betrag").fill("12,30")
    app.t("ausgabe-beschreibung").fill("Wocheneinkauf")
    app.t("btn-ausgabe-speichern").click()
    app.page.wait_for_function("document.querySelectorAll('[data-testid=\"ausgabe-eintrag\"]').length === 2")
    neueste = app.t("ausgabe-eintrag").nth(0).inner_text()
    rec.pruefe("F25", "Wocheneinkauf" in neueste, "die zuletzt erfasste Ausgabe steht oben: " + neueste)
    rec.pruefe("F25", len(m.tab("Ausgaben")) == 2, "zwei unabhaengige Zeilen im Sheet, kein Upsert")


def test_f24_button_auf_dem_einkaufszettel(lab, tmp_path):
    """Direkt vom Einkaufszettel-Bildschirm aus erreichbar (nach dem Einkaufen), nicht an die aktuelle Liste gebunden."""
    rec = lab.rec
    p = PROFILE["ben_clara"]
    m = lab.mock(_mit_ausgaben_tab(tmp_path, basis=p["datei"]))
    app = lab.geraet(m, "iphone", jetzt=p["start"] + "T07:00:00Z")
    app.start_setzen(p["start"])
    app.wuerfeln()
    rec.schritt("Vom Einkaufszettel aus eine Ausgabe eintragen")
    app.tab("einkauf")
    app.t("btn-ausgabe-eintragen").click()
    app.page.wait_for_function("location.hash === '#/ausgaben'")
    rec.pruefe("F25", app.da("ausgabe-datum"), "Formular ist offen, unabhaengig vom aktuellen Einkaufszettel")
    app.t("ausgabe-datum").fill(p["start"])
    app.t("ausgabe-betrag").fill("8,20")
    app.t("ausgabe-beschreibung").fill("Kleinigkeit zwischendurch")
    app.t("btn-ausgabe-speichern").click()
    app.page.wait_for_selector('[data-testid="ausgabe-eintrag"]')
    rec.pruefe("F25", len(m.tab("Ausgaben")) == 1, "Ausgabe im Sheet angekommen")
    rec.schritt("Zurueck zum Einkaufszettel, die Liste selbst ist unveraendert")
    app.t("btn-zurueck").click()
    app.page.wait_for_function("location.hash === '#/einkauf'")
    rec.pruefe("F25", app.da("einkauf-eintrag") or app.da("einkauf-leer"), "Einkaufszettel ist weiterhin da, unbeeinflusst von der Ausgabe")
    rec.shot(app.page, "zurueck_zum_einkaufszettel")


def test_f25_uebersicht_zeigt_kennzahlen(lab, tmp_path):
    """Uebersicht-Karte (Gesamtsumme, Anzahl, Durchschnitt pro Woche, hoechste Einzelausgabe): freundlicher
    Hinweis statt leerer/NaN-Werte ohne Eintraege, danach korrekt berechnete Kennzahlen. Siehe
    ausgabenStatistik() in app/js/core/expenses.js fuer die Rechenregel hinter "pro Woche"."""
    rec = lab.rec
    m = lab.mock(_mit_ausgaben_tab(tmp_path))
    app = lab.geraet(m, "iphone", jetzt="2026-11-20T18:00:00Z")
    rec.schritt("Ueber die Einstellungen zu Ausgaben, noch ohne Eintraege (0 Ausgaben direkt nach dem Verbinden)")
    app.tab("einstellungen")
    app.t("btn-ausgaben-oeffnen").click()
    app.page.wait_for_function("location.hash === '#/ausgaben'")
    # wait_for_function statt einmaligem app.text(): kurz nach dem Oeffnen kann die Karte (wie die Liste
    # darunter) kurz "Laedt ..." zeigen, bevor ausgabenLesen() zurueck ist (S.ausgabenLoading).
    app.page.wait_for_function(
        "() => (document.querySelector('[data-testid=\"ausgaben-uebersicht-leer\"]')||{}).innerText === 'Noch keine Ausgaben erfasst.'")
    rec.pruefe("F25", True, "0 Ausgaben: freundlicher Hinweis statt leerer/NaN-Werte in der Uebersicht")
    rec.pruefe("F25", not app.da("ausgaben-uebersicht-gesamt"), "ohne Eintraege wird keine (NaN-)Gesamtsumme angezeigt")
    rec.shot(app.page, "uebersicht_leer")

    rec.schritt("Drei Ausgaben ueber drei Kalenderwochen eintragen (01., 08., 15.11.)")
    eintraege = [
        ("2026-11-01", "70", "Woche 1"),
        ("2026-11-08", "50", "Woche 2"),
        ("2026-11-15", "100", "Teuerste Woche"),
    ]
    for i, (datum, betrag, beschreibung) in enumerate(eintraege, start=1):
        app.t("ausgabe-datum").fill(datum)
        app.t("ausgabe-betrag").fill(betrag)
        app.t("ausgabe-beschreibung").fill(beschreibung)
        app.t("btn-ausgabe-speichern").click()
        app.page.wait_for_function(
            "(n) => document.querySelectorAll('[data-testid=\"ausgabe-eintrag\"]').length === n", arg=i)

    rec.schritt("Uebersicht-Karte zeigt die berechneten Kennzahlen")
    rec.pruefe("F25", not app.da("ausgaben-uebersicht-leer"), "Hinweistext verschwindet, sobald Eintraege da sind")
    gesamt = app.text("ausgaben-uebersicht-gesamt") or ""
    anzahl = app.text("ausgaben-uebersicht-anzahl") or ""
    pro_woche = app.text("ausgaben-uebersicht-pro-woche") or ""
    hoechste = app.text("ausgaben-uebersicht-hoechste") or ""
    rec.pruefe("F25", "220" in gesamt and "€" in gesamt, "Gesamtsumme 70+50+100=220: " + gesamt)
    rec.gleich("F25", anzahl, "3", "Anzahl Eintraege")
    # Spanne 01. bis 15.11. = 15 Tage (beide Tage eingeschlossen) -> Math.ceil(15/7) = 3 Wochen; 220 / 3 = 73,33.
    rec.pruefe("F25", "73,33" in pro_woche and "€" in pro_woche, "Durchschnitt pro Woche 220 / 3 Wochen = 73,33: " + pro_woche)
    rec.pruefe("F25", "100" in hoechste and "Teuerste Woche" in hoechste, "Hoechste Einzelausgabe mit Betrag UND Beschreibung: " + hoechste)
    rec.shot(app.page, "uebersicht_mit_eintraegen")

    rec.schritt("Neu laden: die Uebersicht bleibt (vom Server geladen) korrekt, kein einmaliger Lokal-Zustand")
    app.neu_laden()
    app.tab("einstellungen")
    app.t("btn-ausgaben-oeffnen").click()
    app.page.wait_for_function("location.hash === '#/ausgaben'")
    app.page.wait_for_function("document.querySelectorAll('[data-testid=\"ausgabe-eintrag\"]').length === 3")
    rec.gleich("F25", app.text("ausgaben-uebersicht-anzahl") or "", "3", "Anzahl nach Neuladen weiterhin 3")
