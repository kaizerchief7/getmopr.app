# Konto Etappe 4 – Tests der Konzerte-Webseite mit Anmeldung (Zweig konto-web). Gleiche Technik wie mopr/tools/konzerte-tests:
# Python Playwright + Chrome, Serverfunktion und Supabase-Anmeldung im Browser ersetzt (hilfe.py), keine echten Daten.
# Start:  cd /home/claude/getmopr.app && python3 -m http.server 8766   (im Hintergrund)
#         python3 tests/konto/konto_tests.py        → je Prüfung GRÜN/ROT, am Ende Summe; Bilder in /home/claude/test/bilder/konto-web/
import asyncio, os, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hilfe import *
from playwright.async_api import async_playwright

ERG = []          # (name, ok, info)
CSP = []          # alle CSP-Meldungen aller Seiten
FEHLER = []       # Skriptfehler aller Seiten


def pruef(name, ok, info=""):
    ERG.append((name, bool(ok), info))
    print(("GRÜN " if ok else "ROT  ") + name + ("" if ok else "  → " + str(info)))


async def bild(pg, name, ganz=False):
    os.makedirs(BILDER, exist_ok=True)
    await pg.screenshot(path=BILDER + name + ".png", full_page=ganz)


async def text(pg, sel="#app"):
    return await pg.inner_text(sel)


# ------------------------------------------------------------------ 1. v21 läuft noch: neue Knöpfe aus
async def t_v21(b):
    st = Stub("v21")
    pg = await seite(b, st, "/konzerte/#k=" + SCHLUESSEL, init=pin_init("EB"), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".row"); await pg.wait_for_timeout(300)
    pruef("v21: kein Sichern-Streifen", await pg.locator(".ksichern").count() == 0)
    await pg.click('[data-act="meins"]'); await pg.wait_for_timeout(400)
    pruef("v21: Meins ohne MOPR-Konto-Abschnitt", "MOPR-Konto" not in await text(pg))
    await pg.click('[data-act="wer"]'); await pg.wait_for_timeout(300)
    pruef("v21: „Wer bist du?“ ohne Anmelden", await pg.locator('[data-act="anmelden"]').count() == 0)
    await pg.context.close()
    # ohne Link und ohne Anmeldung: Probe erkennt v21 → kein Anmelden-Knopf
    pg = await seite(b, st, "/konzerte/", fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector("#linkein"); await pg.wait_for_timeout(800)
    pruef("v21: ohne Link kein Anmelden-Knopf", await pg.locator('[data-act="anmelden"]').count() == 0)
    await bild(pg, "01-v21-ohne-link")
    await pg.context.close()
    # Beitreten-Seite mit v21: „kommt bald“
    pg = await seite(b, st, "/live/#e=" + TOKEN_E, fehler=FEHLER, csp=CSP)
    await pg.wait_for_timeout(900)
    pruef("v21: Beitreten zeigt „Kommt bald“", "Kommt bald" in await text(pg), await text(pg))
    await pg.context.close()


# ------------------------------------------------------------------ 2. Mit E-Mail sichern
async def t_sichern(b):
    st = Stub("v22")
    pg = await seite(b, st, "/konzerte/#k=" + SCHLUESSEL, init=pin_init("EB"), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".row"); await pg.wait_for_timeout(300)
    pruef("Sichern: Streifen sichtbar (PIN, noch nicht verknüpft)", await pg.locator(".ksichern").count() == 1)
    await bild(pg, "02-sichern-streifen")
    # alter Weg: Kopfzeilen genau wie bisher (konzert-link v7 erlaubt nur content-type + x-gruppe)
    await pg.evaluate("holen(LINK_FN, JSON.stringify({ url: 'https://example.org' })); pushApi('status', { endpoint: 'x' })"); await pg.wait_for_timeout(400)
    lk = [c for c in st.calls if c[0] == "link"][-1][2]; pu = [c for c in st.calls if c[0] == "push"][-1][2]
    pruef("Alter Weg: konzert-link ohne Kürzel/PIN, konzert-push mit (wie bisher)", "x-pin" not in lk and lk.get("x-gruppe") == SCHLUESSEL and pu.get("x-pin") == "1234" and "authorization" not in pu, (lk, pu))
    await pg.click(".ksichern"); await pg.wait_for_timeout(300)
    pruef("Sichern: Formular mit Kürzel + Mail-Hinweis", "dieselbe E-Mail wie bei MOPR bzw. TestFlight" in await text(pg) and await pg.locator("#kmail").count() == 1)
    await pg.fill("#kmail", "keine-mail"); await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(200)
    pruef("Sichern: ungültige Mail → deutscher Fehlertext", "gültige E-Mail" in await text(pg))
    await pg.fill("#kmail", "Ebi@Example.org")
    await bild(pg, "03-sichern-mail")
    await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(1200)
    c = st.letzter("mail_freigeben")
    pruef("Sichern: mail_freigeben mit Kürzel + PIN (alter Weg)", c and c[2].get("x-wer") == "EB" and c[2].get("x-pin") == "1234" and c[3].get("email") == "ebi@example.org" and "authorization" not in c[2], c and c[2])
    otp = [a for a in st.auth if a[0].startswith("otp")]
    pruef("Sichern: Code angefordert, Konto darf entstehen", otp and otp[-1][1].get("create_user") is True)
    await bild(pg, "04-sichern-code")
    await pg.fill("#kcode", "999999"); await pg.click('[data-act="klogin"]'); await pg.wait_for_timeout(800)
    pruef("Sichern: falscher Code → klarer Text", "Der Code stimmt nicht oder ist abgelaufen" in await text(pg))
    await pg.fill("#kcode", CODE); await pg.click('[data-act="klogin"]'); await pg.wait_for_timeout(1500)
    c = st.letzter("konto_verknuepfen")
    pruef("Sichern: konto_verknuepfen mit Konto + Gruppen-Schlüssel + Kürzel/PIN", c and c[2].get("authorization", "").startswith("Bearer ey") and c[2].get("x-gruppe") == SCHLUESSEL and c[3] == {"action": "konto_verknuepfen", "kuerzel": "EB", "pin": "1234"}, c and c[3])
    pruef("Sichern: „Gesichert ✓“", "Gesichert" in await text(pg))
    await bild(pg, "05-gesichert")
    await pg.click('[data-act="kfertig"]'); await pg.wait_for_timeout(1200)
    c = st.letzter("laden")
    pruef("Sichern: danach laden im Konto-Weg ohne PIN", c[2].get("x-gruppe-id") == ALTE and "x-pin" not in c[2] and c[2].get("authorization", "").startswith("Bearer "), {k: v for k, v in c[2].items() if k.startswith("x-")})
    pruef("Sichern: PIN im Gerät gelöscht, Sitzung nur im Browser-Speicher", await pg.evaluate("localStorage.getItem('konzerte.pin')") is None and await pg.evaluate("!!localStorage.getItem('mopr.auth') && !localStorage.getItem('mopr.konzerte.auth')"))   # 19.12.: eine Sitzung „mopr.auth“ für Desktop/Konzerte/Live
    await pg.evaluate("holen(LINK_FN, JSON.stringify({ url: 'https://example.org' })); pushApi('status', { endpoint: 'x' })"); await pg.wait_for_timeout(600)
    lk = [c for c in st.calls if c[0] == "link"][-1][2]; pu = [c for c in st.calls if c[0] == "push"][-1][2]
    pruef("Konto-Weg: konzert-link + konzert-push mit Konto + x-gruppe-id", all(x.get("authorization", "").startswith("Bearer ") and x.get("x-gruppe-id") == ALTE and "x-pin" not in x for x in (lk, pu)), (lk, pu))
    pruef("Sichern: kein Token in der Adresse", "ey" not in pg.url and "access_token" not in pg.url, pg.url)
    pruef("Sichern: kein Streifen mehr, Liste da", await pg.locator(".ksichern").count() == 0 and await pg.locator(".row").count() >= 1)
    await pg.click('[data-act="meins"]'); await pg.wait_for_timeout(500)
    t = await text(pg)
    pruef("Konto: Meins zeigt Gruppe + Abmelden, kein „Kürzel wechseln“", "Abmelden" in t and "Kürzel wechseln" not in t and "Angemeldet als ebi@example.org" in t, t[-400:])
    await bild(pg, "06-meins-konto", ganz=True)
    await pg.context.close()
    # Fehlerfall: zu viele Freigaben
    st2 = Stub("v22")
    st2.antwort_override["mail_freigeben"] = (429, {"code": "zu_viele_freigaben", "grund": "zu_viele_freigaben", "fehler": "Für dein Kürzel sind schon genug Adressen freigegeben – bitte Georges fragen", "text": "…"})
    pg = await seite(b, st2, "/konzerte/#k=" + SCHLUESSEL, init=pin_init("EB"), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".row"); await pg.click(".ksichern"); await pg.fill("#kmail", "ebi@example.org"); await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(800)
    pruef("Sichern: zu viele Freigaben → Text, kein Code", "genug E-Mail-Adressen" in await text(pg) and not [a for a in st2.auth if a[0].startswith("otp")], await text(pg))
    await pg.context.close()
    # „Später“ blendet den Streifen für die Sitzung aus
    st3 = Stub("v22")
    pg = await seite(b, st3, "/konzerte/#k=" + SCHLUESSEL, init=pin_init("EB"), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".row"); await pg.click('[data-act="sichernspaeter"]'); await pg.wait_for_timeout(200)
    pruef("Sichern: „Später“ blendet den Streifen aus", await pg.locator(".ksichern").count() == 0)
    await pg.context.close()
    # Kürzel ist schon gesichert (z. B. am anderen Gerät): Antippen in „Wer bist du?“ führt zum Anmelden
    st4 = Stub("v22", verknuepft=True)
    pg = await seite(b, st4, "/konzerte/#k=" + SCHLUESSEL, init=pin_init("EB"), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".whogrid"); await pg.wait_for_timeout(300)
    await pg.click('[data-act="setme"][data-k="EB"]'); await pg.wait_for_timeout(300)
    pruef("Gesichertes Kürzel → Anmelden statt PIN", "EB ist mit einem MOPR-Konto gesichert" in await text(pg) and await pg.locator("#kmail").count() == 1, await text(pg))
    await pg.context.close()


# ------------------------------------------------------------------ 3. Anmelden auf neuem Gerät + Gruppenwahl
async def t_anmelden(b):
    st = Stub("v22", konto_gruppen={ALTE: ("EB", "mitglied"), JUGEND: ("EB", "mitglied")})
    pg = await seite(b, st, "/konzerte/", fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector('[data-act="anmelden"]', timeout=4000)
    pruef("Anmelden: ohne Link Knopf „Anmelden“ (v22 erkannt)", True)
    await pg.click('[data-act="anmelden"]'); await pg.wait_for_timeout(300)
    await bild(pg, "07-anmelden-mail")
    st.otp_fehler = (422, {"code": "otp_disabled", "error_code": "otp_disabled", "msg": "Signups not allowed for otp"})
    await pg.fill("#kmail", "fremd@example.org"); await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(900)
    pruef("Anmelden: unbekannte Mail → „noch kein MOPR-Konto“ + Weg", "noch kein MOPR-Konto" in await text(pg) and "Einladungslink" in await text(pg), await text(pg))
    await pg.fill("#kmail", "ebi@example.org"); await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(900)
    otp = [a for a in st.auth if a[0].startswith("otp")]
    pruef("Anmelden: Code ohne Konto-Anlage (shouldCreateUser false)", otp and otp[-1][1].get("create_user") is False, otp and otp[-1][1])
    await pg.fill("#kcode", CODE); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(1500)
    pruef("Anmelden: zwei Gruppen → Auswahl", "Deine Gruppen" in await text(pg) and await pg.locator('[data-act="gwahl"]').count() == 2, await text(pg))
    await bild(pg, "08-gruppen-auswahl")
    await pg.click('[data-act="gwahl"][data-g="%s"]' % JUGEND); await pg.wait_for_timeout(1200)
    c = st.letzter("laden")
    pruef("Anmelden: Gruppe Jugend geladen (x-gruppe-id)", c[2].get("x-gruppe-id") == JUGEND and "Provinz" in await text(pg))
    pruef("Anmelden: zuletzt genutzte Gruppe gemerkt", await pg.evaluate("localStorage.getItem('konzerte.gruppe')") == JUGEND)
    pruef("Gruppenwechsel: Gruppenname oben antippbar (▾)", await pg.locator("header .gwahl").count() == 1 and "Jugend" in await pg.inner_text("header .gwahl"))
    await bild(pg, "09-liste-gruppenname")
    await pg.click("header .gwahl"); await pg.wait_for_timeout(300)
    await pg.click('[data-act="gwahl"][data-g="%s"]' % ALTE); await pg.wait_for_timeout(1200)
    c = st.letzter("laden")
    pruef("Gruppenwechsel: zurück zur Stadt-Gruppe", c[2].get("x-gruppe-id") == ALTE and "The Dharma Chain" in await text(pg) and "in der großen Stadt" in await pg.inner_text("header"))
    await pg.context.close()
    # Neustart: merkt sich die Gruppe, startet direkt (ohne Auswahl)
    st2 = Stub("v22", konto_gruppen={ALTE: ("EB", "mitglied"), JUGEND: ("EB", "mitglied")})
    pg = await seite(b, st2, "/konzerte/", init=konto_init(st2, JUGEND), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".row"); await pg.wait_for_timeout(600)
    pruef("Neustart: zuletzt genutzte Gruppe direkt", "Provinz" in await text(pg) and st2.aktionen()[:2] == ["meine_gruppen", "laden"], st2.aktionen())
    await pg.context.close()
    # nur eine Gruppe: kein Wechsel-Knopf
    st3 = Stub("v22", konto_gruppen={ALTE: ("EB", "mitglied")})
    pg = await seite(b, st3, "/konzerte/", init=konto_init(st3), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".row"); await pg.wait_for_timeout(500)
    pruef("Eine Gruppe: kein Wechsel-Knopf, Name ohne ▾", await pg.locator(".gwahl").count() == 0 and "in der großen Stadt" in await pg.inner_text("header"))
    pruef("Mitglied: kein „Link an Freunde schicken“ (E3: nur Admins)", await pg.locator('.foot [data-act="einladen"]').count() == 0)
    await pg.context.close()
    # Sitzung abgelaufen: laden 401 konto_ungueltig (auch nach Erneuern) → Anmelden mit Hinweis
    st4 = Stub("v22", konto_gruppen={ALTE: ("EB", "mitglied")})
    st4.laden_401 = 2
    pg = await seite(b, st4, "/konzerte/", init=konto_init(st4, ALTE), fehler=FEHLER, csp=CSP)
    await pg.wait_for_timeout(1800)
    pruef("Abgelaufen: Anmelden mit Hinweis", "Anmeldung abgelaufen" in await text(pg) and await pg.locator("#kmail").count() == 1, await text(pg))
    await pg.context.close()
    # nicht mehr Mitglied: Gruppe fällt raus, andere wird geöffnet
    st5 = Stub("v22", konto_gruppen={JUGEND: ("EB", "mitglied")})
    pg = await seite(b, st5, "/konzerte/", init=konto_init(st5, ALTE, [{"gruppe_id": ALTE, "name": "Konzerte in der großen Stadt", "sprache": "de", "kuerzel": "EB", "rolle": "mitglied"}, {"gruppe_id": JUGEND, "name": "Jugend", "sprache": "de", "kuerzel": "EB", "rolle": "mitglied"}]), fehler=FEHLER, csp=CSP)
    await pg.wait_for_timeout(1800)
    pruef("Nicht mehr Mitglied: verbleibende Gruppe geöffnet", "Provinz" in await text(pg), await text(pg))
    await pg.context.close()


# ------------------------------------------------------------------ 4. Beitreten mit Einladungslink
async def t_beitreten(b):
    st = Stub("v22", konto_gruppen={})
    pg = await seite(b, st, "/live/#e=" + TOKEN_E, fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector("#mail"); await pg.wait_for_timeout(200)
    pruef("Beitreten: Gruppenname + Gültigkeit", "Jugend" in await text(pg) and "gültig bis 12. Jan" in await text(pg), await text(pg))
    await bild(pg, "10-beitreten-mail")
    await pg.fill("#mail", "nele@example.org"); await pg.click('[data-act="code"]'); await pg.wait_for_timeout(1000)
    c = st.letzter("einladung_mail")
    pruef("Beitreten: einladung_mail vor dem Code (Freigabeliste)", c and c[3] == {"action": "einladung_mail", "token": TOKEN_E, "email": "nele@example.org"} and "authorization" not in c[2])
    otp = [a for a in st.auth if a[0].startswith("otp")]
    pruef("Beitreten: Code mit Konto-Anlage", otp and otp[-1][1].get("create_user") is True)
    await pg.fill("#code", CODE); await pg.click('[data-act="login"]'); await pg.wait_for_timeout(1500)
    pruef("Beitreten: nach Anmelden Kürzel-Schritt mit vergebenen Kürzeln", await pg.locator("#kuerzel").count() == 1 and "Schon vergeben: EB, GW, JB" in await text(pg), await text(pg))
    await pg.fill("#kuerzel", "gw"); await pg.fill("#name", "Nele")
    pruef("Beitreten: Kürzel wird groß geschrieben", await pg.input_value("#kuerzel") == "GW")
    await pg.click('[data-act="beitreten"]'); await pg.wait_for_timeout(300)
    pruef("Beitreten: vergebenes Kürzel → Hinweis, kein Aufruf", "GW ist schon vergeben" in await text(pg) and not st.letzter("beitreten"))
    await pg.fill("#kuerzel", "NE")
    await bild(pg, "11-beitreten-kuerzel")
    await pg.click('[data-act="beitreten"]'); await pg.wait_for_timeout(2000)
    c = st.letzter("beitreten")
    pruef("Beitreten: beitreten mit Token, Kürzel, Name", c and c[3] == {"action": "beitreten", "token": TOKEN_E, "kuerzel": "NE", "mein_name": "Nele"} and c[2].get("authorization", "").startswith("Bearer "), c and c[3])
    pruef("Beitreten: weiter zur Konzerte-Seite der Gruppe", "/konzerte/" in pg.url and "Provinz" in await text(pg), pg.url)
    pruef("Beitreten: Kein Token in der Adresse", "#e=" not in pg.url and "ey" not in pg.url.split("/konzerte/")[1], pg.url)
    await pg.context.close()
    # reservierte Einladung (Nachzügler) + schon angemeldet
    st2 = Stub("v22", konto_gruppen={}, einladung={"gruppe": ALTE, "kuerzel_reserviert": "AF", "fehler": None})
    pg = await seite(b, st2, "/live/#e=" + TOKEN_E, init=konto_init(st2), fehler=FEHLER, csp=CSP)
    await pg.wait_for_timeout(1200)
    pruef("Beitreten (reserviert): Kürzel fest, kein Eingabefeld", "Für dich reserviert: AF" in await text(pg) and await pg.locator("#kuerzel").count() == 0, await text(pg))
    await pg.click('[data-act="beitreten"]'); await pg.wait_for_timeout(1500)
    c = st2.letzter("beitreten")
    pruef("Beitreten (reserviert): ohne Kürzel im Aufruf", c and "kuerzel" not in c[3])
    await pg.context.close()
    # schon Mitglied
    st3 = Stub("v22", konto_gruppen={JUGEND: ("EB", "mitglied")})
    pg = await seite(b, st3, "/live/#e=" + TOKEN_E, init=konto_init(st3), fehler=FEHLER, csp=CSP)
    await pg.wait_for_timeout(1200)
    pruef("Beitreten: schon Mitglied → „Zur Konzertliste“", "schon in dieser Gruppe" in await text(pg))
    await pg.click('[data-act="zurliste"]'); await pg.wait_for_timeout(1500)
    pruef("Beitreten: schon Mitglied → Gruppe geöffnet", "Provinz" in await text(pg) and await pg.evaluate("localStorage.getItem('konzerte.gruppe')") == JUGEND)
    await pg.context.close()
    # abgelaufen / kaputter Link
    st4 = Stub("v22", einladung={"gruppe": JUGEND, "kuerzel_reserviert": None, "fehler": "einladung_abgelaufen"})
    pg = await seite(b, st4, "/live/#e=" + TOKEN_E, fehler=FEHLER, csp=CSP)
    await pg.wait_for_timeout(900)
    pruef("Beitreten: abgelaufene Einladung → klarer Text", "abgelaufen" in await text(pg) and await pg.locator("#mail").count() == 0)
    await pg.context.close()
    pg = await seite(b, st4, "/live/", fehler=FEHLER, csp=CSP)
    await pg.wait_for_timeout(500)
    pruef("Beitreten: Link ohne Token → „unvollständig“", "unvollständig" in await text(pg))
    await pg.context.close()


# ------------------------------------------------------------------ 5. Admin
async def t_admin(b):
    st = Stub("v22", konto_gruppen={ALTE: ("GW", "admin")})
    pg = await seite(b, st, "/konzerte/", init=konto_init(st, ALTE), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".row"); await pg.wait_for_timeout(400)
    pruef("Admin: Footer „Link an Freunde schicken“ da", await pg.locator('.foot [data-act="einladen"]').count() == 1)
    await pg.click('[data-act="meins"]'); await pg.wait_for_timeout(400)
    pruef("Admin: Meins hat „Mitglieder & Einladungen ›“", await pg.locator('[data-act="admin"]').count() == 1)
    await pg.click('[data-act="admin"]'); await pg.wait_for_timeout(800)
    t = await text(pg)
    pruef("Admin: Einladungen geladen + Mitglieder mit Status", "Link vom 13. Dez" in t and "2 von 50 genutzt" in t and "noch mit PIN" in t and "ohne Konto" in t and "XX" not in t, t)
    pruef("Admin: Hinweis Gründen/Löschen nur in der App", "MOPR Live" in t)
    await bild(pg, "12-admin", ganz=True)
    await pg.click('[data-act="adneu"]'); await pg.wait_for_timeout(800)
    pruef("Admin: Einladungslink erstellt, Teilen-Knopf", await pg.locator(".klink code").count() == 1 and "getmopr.app/live/#e=" in await pg.inner_text(".klink code") and st.letzter("einladung_neu")[2].get("x-gruppe-id") == ALTE)
    await bild(pg, "13-admin-link")
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    n0 = await pg.locator('[data-act="adweg"]').count()
    await pg.locator('[data-act="adweg"]').last.click(); await pg.wait_for_timeout(800)
    pruef("Admin: Zurückziehen", st.letzter("einladung_widerrufen") and await pg.locator('[data-act="adweg"]').count() == n0 - 1, n0)
    await pg.click('[data-act="adpers"][data-k="AF"]'); await pg.wait_for_timeout(800)
    pruef("Admin: persönliche Einladung für AF", st.letzter("einladung_neu")[3].get("kuerzel") == "AF" and "Persönlich für AF" in await text(pg))
    st.verknuepft = True
    await pg.evaluate("api('laden', null, true).then(render)"); await pg.wait_for_timeout(500)
    await pg.click('[data-act="adadmin"][data-k="EB"]'); await pg.wait_for_timeout(900)
    c = st.letzter("admin_setzen")
    pruef("Admin: EB zum Admin machen", c and c[3] == {"action": "admin_setzen", "kuerzel": "EB", "admin": True})
    await pg.context.close()
    # Mitglied sieht keine Verwaltung
    st2 = Stub("v22", konto_gruppen={ALTE: ("EB", "mitglied")})
    pg = await seite(b, st2, "/konzerte/", init=konto_init(st2, ALTE), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".row"); await pg.click('[data-act="meins"]'); await pg.wait_for_timeout(400)
    pruef("Mitglied: keine Verwaltung in Meins", await pg.locator('[data-act="admin"]').count() == 0)
    await pg.context.close()


# ------------------------------------------------------------------ 6. Englisch
async def t_englisch(b):
    st = Stub("v22", konto_gruppen={OWLS: ("EB", "admin"), ALTE: ("EB", "mitglied")})
    pg = await seite(b, st, "/konzerte/", init=konto_init(st, OWLS), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".row"); await pg.wait_for_timeout(600)
    t = await text(pg)
    pruef("Englisch: Liste (On Tour, Been there, Only mine, Yes/Maybe)", "BEEN THERE" in t.upper() and "Only mine" in t and "Maybe" in t and "Waren wir" not in t, t[:400])
    pruef("Englisch: Gruppenname unübersetzt", "Night Owls" in await pg.inner_text("header"))
    pruef("Englisch: <html lang=en>", await pg.evaluate("document.documentElement.lang") == "en")
    await bild(pg, "14-englisch-liste")
    await pg.locator(".row").first.click(); await pg.wait_for_timeout(600)
    t = await text(pg)
    pruef("Englisch: Konzert (Line-up, My ticket, Guestlist, Pinboard, Apr)", all(x in t.upper() for x in ["LINE-UP", "GUESTLIST", "PINBOARD"]) and "Apr" in t and "Pinnwand" not in t, t[:600])
    await bild(pg, "15-englisch-konzert", ganz=True)
    await pg.click('[data-act="liste"]'); await pg.wait_for_timeout(300)
    await pg.click('[data-act="meins"]'); await pg.wait_for_timeout(600)
    t = await text(pg)
    pruef("Englisch: Meins (Settle-up, MOPR account, Members & invites)", "MOPR ACCOUNT" in t.upper() and "Members & invites" in t and "SETTLE-UP" in t.upper(), t[-600:])
    await pg.click('[data-act="admin"]'); await pg.wait_for_timeout(700)
    t = await text(pg)
    pruef("Englisch: Verwalten (Manage group, Create invite link)", "Manage group" in t and "Create invite link" in t and "1 of 50" not in t and "2 of 50 used" in t, t[:500])
    await pg.click('[data-act="meins"]'); await pg.wait_for_timeout(300)
    await pg.click('[data-act="gruppen"]'); await pg.wait_for_timeout(300)
    await pg.click('[data-act="gwahl"][data-g="%s"]' % ALTE); await pg.wait_for_timeout(1200)
    t = await text(pg)
    pruef("Sprache folgt der Gruppe: zurück auf Deutsch", "Waren wir".upper() in t.upper() and "Only mine" not in t and await pg.evaluate("document.documentElement.lang") == "de", t[:300])
    await pg.context.close()
    # Beitreten mit englischem Browser
    st2 = Stub("v22", konto_gruppen={})
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-US")
    pg = await ctx.new_page(); pg.on("pageerror", lambda e: FEHLER.append(str(e)))
    pg.on("console", lambda m: CSP.append(m.text) if ("Content Security Policy" in m.text or "Refused to" in m.text) else None)
    await ctx.route("**/nazewbepsrjmvpkycymg.supabase.co/**", st2.route)
    await pg.goto(BASIS + "/live/#e=" + TOKEN_E); await pg.wait_for_timeout(900)
    t = await text(pg)
    pruef("Englisch: Beitreten nach Browser-Sprache", "YOU'RE INVITED TO" in t.upper() and "Send code" in t and "Jugend" in t and "valid until Jan 12" in t, t)
    await bild(pg, "16-englisch-beitreten")
    await ctx.close()


# ------------------------------------------------------------------ 6b. Befund 13.12. (Bilder 03/11): Fehlermeldung verschwindet beim Tippen
async def fehler_da(pg):
    return await pg.locator("#app .kfehler").count()


async def fokus_id(pg):
    return await pg.evaluate("document.activeElement && document.activeElement.id")


async def t_fehler_tippen(b):
    # a) Sichern: ungültige Mail → Meldung; ein Zeichen tippen → weg, Fokus + Text bleiben, nichts neu gezeichnet, kein Aufruf
    st = Stub("v22")
    pg = await seite(b, st, "/konzerte/#k=" + SCHLUESSEL, init=pin_init("EB"), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector(".row"); await pg.click(".ksichern"); await pg.wait_for_timeout(200)
    await pg.fill("#kmail", "keine-mail"); await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(200)
    pruef("Tippen a: ungültige Mail → Meldung da", await fehler_da(pg) == 1)
    await pg.evaluate("document.getElementById('kmail').dataset.alt = '1'")   # Merker: wird das Feld neu gezeichnet, ist er weg
    await pg.click("#kmail"); await pg.keyboard.press("End"); await pg.keyboard.type("@")
    n = len(st.calls)
    pruef("Tippen a: Meldung nach einem Zeichen weg", await fehler_da(pg) == 0)
    pruef("Tippen a: Fokus + Eingabe bleiben, Feld nicht neu gezeichnet", await fokus_id(pg) == "kmail" and await pg.input_value("#kmail") == "keine-mail@" and await pg.evaluate("document.getElementById('kmail').dataset.alt") == "1")
    pruef("Tippen a: Zustand LOGIN.fehler leer (kommt beim nächsten Zeichnen nicht zurück)", await pg.evaluate("LOGIN.fehler") == "")
    await pg.keyboard.type("x"); await pg.wait_for_timeout(100)
    pruef("Tippen a: Tippen löst keinen Server-Aufruf aus", len(st.calls) == n)
    await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(200)
    pruef("Tippen a: erneut ungültig → Meldung wieder da (genau einmal)", await fehler_da(pg) == 1 and "gültige E-Mail" in await text(pg))
    await pg.fill("#kmail", "Ebi@Example.org")
    pruef("Tippen a: gültige Mail eingesetzt → keine alte Meldung (Bild 03)", await fehler_da(pg) == 0)
    await bild(pg, "03b-sichern-mail-nach-tippen")
    await pg.context.close()
    # b) Anmelden: Server-Fehler (noch kein Konto) + falscher Code → beim Tippen weg
    st = Stub("v22", konto_gruppen={ALTE: ("EB", "mitglied")})
    pg = await seite(b, st, "/konzerte/", fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector('[data-act="anmelden"]', timeout=4000); await pg.click('[data-act="anmelden"]'); await pg.wait_for_timeout(200)
    st.otp_fehler = (422, {"code": "otp_disabled", "error_code": "otp_disabled", "msg": "Signups not allowed for otp"})
    await pg.fill("#kmail", "fremd@example.org"); await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(900)
    pruef("Tippen b: Server-Meldung „noch kein MOPR-Konto“ da", await fehler_da(pg) == 1 and "noch kein MOPR-Konto" in await text(pg))
    await pg.click("#kmail"); await pg.keyboard.press("Backspace")
    pruef("Tippen b: Server-Meldung beim Löschen eines Zeichens weg", await fehler_da(pg) == 0 and await fokus_id(pg) == "kmail")
    await pg.fill("#kmail", "ebi@example.org"); await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(900)
    await pg.fill("#kcode", "999999"); await pg.click('[data-act="klogin"]'); await pg.wait_for_timeout(800)
    pruef("Tippen b: falscher Code → Meldung da", await fehler_da(pg) == 1 and "Der Code stimmt nicht" in await text(pg))
    await pg.click("#kcode"); await pg.keyboard.type("1")
    pruef("Tippen b: im Code-Feld getippt → Meldung weg, Fokus bleibt", await fehler_da(pg) == 0 and await fokus_id(pg) == "kcode" and await pg.input_value("#kcode") == "1")
    await pg.keyboard.type("23"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(300)
    pruef("Tippen b: zu kurzer Code → neue Meldung erscheint", await fehler_da(pg) == 1)
    await pg.context.close()
    # c) Beitreten (/live): vergebenes Kürzel → Meldung; im Kürzel tippen → weg (Bild 11); Name tippen räumt ebenso
    st = Stub("v22", konto_gruppen={})
    pg = await seite(b, st, "/live/#e=" + TOKEN_E, init=konto_init(st), fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector("#kuerzel"); await pg.fill("#kuerzel", "gw"); await pg.fill("#name", "Nele")
    await pg.click('[data-act="beitreten"]'); await pg.wait_for_timeout(300)
    pruef("Tippen c: „GW ist schon vergeben“ da", await fehler_da(pg) == 1 and "GW ist schon vergeben" in await text(pg))
    await pg.click("#kuerzel"); await pg.keyboard.press("End"); await pg.keyboard.press("Backspace"); await pg.keyboard.type("e")
    pruef("Tippen c: im Kürzel getippt → Meldung weg, groß geschrieben, Fokus bleibt", await fehler_da(pg) == 0 and await pg.input_value("#kuerzel") == "GE" and await fokus_id(pg) == "kuerzel", await pg.input_value("#kuerzel"))
    await pg.fill("#kuerzel", "JB"); await pg.click('[data-act="beitreten"]'); await pg.wait_for_timeout(300)
    await pg.click("#name"); await pg.keyboard.press("End"); await pg.keyboard.type("a")
    pruef("Tippen c: im Namen getippt → Meldung ebenso weg", await fehler_da(pg) == 0 and await fokus_id(pg) == "name")
    await pg.fill("#kuerzel", "NE")
    await bild(pg, "11b-beitreten-nach-tippen")
    await pg.click('[data-act="beitreten"]'); await pg.wait_for_timeout(1500)
    c = st.letzter("beitreten")
    pruef("Tippen c: danach Beitreten wie gewohnt", c and c[3].get("kuerzel") == "NE", c and c[3])
    await pg.context.close()
    # d) Beitreten ohne Konto: ungültige Mail → Meldung; Tippen → weg
    st = Stub("v22", konto_gruppen={})
    pg = await seite(b, st, "/live/#e=" + TOKEN_E, fehler=FEHLER, csp=CSP)
    await pg.wait_for_selector("#mail"); await pg.fill("#mail", "nele"); await pg.click('[data-act="code"]'); await pg.wait_for_timeout(200)
    pruef("Tippen d: Beitreten ungültige Mail → Meldung da", await fehler_da(pg) == 1)
    await pg.click("#mail"); await pg.keyboard.type("@")
    pruef("Tippen d: Tippen → Meldung weg", await fehler_da(pg) == 0 and await fokus_id(pg) == "mail")
    await pg.context.close()
    # e) Kaputter Link: Meldung bleibt (dort gibt es nichts zu tippen)
    pg = await seite(b, st, "/live/", fehler=FEHLER, csp=CSP)
    await pg.wait_for_timeout(400)
    await pg.keyboard.type("abc")
    pruef("Tippen e: kaputter Link → Meldung bleibt stehen", await fehler_da(pg) == 1 and "unvollständig" in await text(pg))
    await pg.context.close()


# ------------------------------------------------------------------ 7. Nichts läuft seitlich raus (390, 320 + große Schrift)
async def t_layout(b):
    faelle = []
    for w, schrift in [(390, None), (320, 125), (320, 130)]:
        st = Stub("v22")
        pg = await seite(b, st, "/konzerte/#k=" + SCHLUESSEL, w=w, init=pin_init("EB"), schrift=schrift, fehler=FEHLER, csp=CSP)
        await pg.wait_for_selector(".row"); await pg.wait_for_timeout(300)
        faelle.append(("Liste+Streifen", w, schrift, await ueberlauf(pg)))
        await pg.click(".ksichern"); await pg.wait_for_timeout(200)
        faelle.append(("Sichern", w, schrift, await ueberlauf(pg)))
        await pg.fill("#kmail", "ebi@example.org"); await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(900)
        faelle.append(("Code", w, schrift, await ueberlauf(pg)))
        if w == 320 and schrift == 130: await bild(pg, "17-code-320-130")
        await pg.context.close()
        st = Stub("v22", konto_gruppen={ALTE: ("GW", "admin"), JUGEND: ("GW", "admin"), OWLS: ("GW", "admin")})
        pg = await seite(b, st, "/konzerte/", w=w, init=konto_init(st, ALTE), schrift=schrift, fehler=FEHLER, csp=CSP)
        await pg.wait_for_selector(".row"); await pg.wait_for_timeout(500)
        faelle.append(("Liste Konto+Wechsel", w, schrift, await ueberlauf(pg)))
        if w == 320 and schrift == 130: await bild(pg, "18-liste-320-130")
        await pg.click("header .gwahl"); await pg.wait_for_timeout(500)
        faelle.append(("Gruppen", w, schrift, await ueberlauf(pg)))
        await pg.click('[data-act="liste"]'); await pg.wait_for_timeout(200)
        await pg.click('[data-act="meins"]'); await pg.wait_for_timeout(500)
        faelle.append(("Meins Konto", w, schrift, await ueberlauf(pg)))
        await pg.click('[data-act="admin"]'); await pg.wait_for_timeout(700)
        await pg.click('[data-act="adneu"]'); await pg.wait_for_timeout(700)
        faelle.append(("Verwalten+Link", w, schrift, await ueberlauf(pg)))
        if w == 320 and schrift == 130: await bild(pg, "19-verwalten-320-130", ganz=True)
        await pg.context.close()
        st = Stub("v22", konto_gruppen={})
        pg = await seite(b, st, "/live/#e=" + TOKEN_E, w=w, init=konto_init(st), schrift=schrift, fehler=FEHLER, csp=CSP)
        await pg.wait_for_timeout(1200)
        faelle.append(("Beitreten Kürzel", w, schrift, await ueberlauf(pg)))
        await pg.context.close()
    schlecht = [f for f in faelle if f[3]]
    pruef("Layout: nichts läuft seitlich raus (%d Ansichten × 390/320+125 %%/320+130 %%)" % (len(faelle) // 3), not schlecht, schlecht)


async def main():
    async with async_playwright() as p:
        # Supabase-Adressen ins Leere: was nicht gestubbt ist, kann nie den echten Server erreichen
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--host-resolver-rules=MAP *.supabase.co 127.0.0.1:9"])
        for t in [t_v21, t_sichern, t_anmelden, t_beitreten, t_admin, t_englisch, t_fehler_tippen, t_layout]:
            try:
                await t(b)
            except Exception as e:
                pruef(t.__name__ + " (Abbruch)", False, traceback.format_exc()[-800:])
        await b.close()
    pruef("CSP-Verstöße in der Konsole = 0", not CSP, CSP[:5])
    pruef("Skriptfehler = 0", not FEHLER, FEHLER[:5])
    g = sum(1 for e in ERG if e[1]); r = len(ERG) - g
    print("Ergebnis: %d grün, %d rot" % (g, r))
    sys.exit(1 if r else 0)

asyncio.run(main())
