# Bilder für Zweig konto-web-2 (iPhone 390×844) – Server gestubbt wie konto_tests.py (hilfe.py), keine echten Aufrufe.
# Start:  python3 -m http.server 8766 im Repo-Ordner (im Hintergrund), dann  python3 tests/konto/bilder_web2.py [Zielordner]
# Ziel standardmäßig docs/screens/konto-web-2/ im Repo. Prüft nebenbei: nichts läuft seitlich raus, Kürzel rund, keine Skriptfehler.
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hilfe import *
from playwright.async_api import async_playwright

ZIEL = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "docs", "screens", "konto-web-2")
FEHLER, CSP, BEFUND = [], [], []


async def foto(pg, name, ganz=False):
    os.makedirs(ZIEL, exist_ok=True)
    try: await pg.wait_for_selector("#toast", state="hidden", timeout=6000)   # kurzer Hinweis unten soll nichts verdecken
    except Exception: pass
    raus = await ueberlauf(pg)
    if raus: BEFUND.append((name, "läuft raus", raus))
    await pg.screenshot(path=os.path.join(ZIEL, name + ".png"), full_page=ganz)
    print("Bild", name, "· läuft raus:", raus or "nichts")


async def rund(pg, name):
    """Kürzel in Liste/Guestlist: Monogramm = Höhe 36–40 px, Ecken mindestens halbe Höhe (Kreis bzw. kurze Pille)."""
    r = await pg.evaluate("""() => [...document.querySelectorAll('#app .chips.leute .chip, #app .person .chip')].map(e => {
        const s = getComputedStyle(e), b = e.getBoundingClientRect();
        return [e.textContent.trim(), Math.round(b.width), Math.round(b.height), parseFloat(s.borderTopLeftRadius)]; })""")
    schlecht = [x for x in r if x[3] < x[2] / 2 - 1]
    if not r or schlecht: BEFUND.append((name, "Kürzel nicht rund", schlecht or "keine Kürzel"))
    print("  Kürzel", name, r)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--host-resolver-rules=MAP *.supabase.co 127.0.0.1:9"])
        # 1–2 Liste + Konzert (Konto, Stadt-Gruppe, ich = EB; GW mit Begleitung → +1-Punkt; eigenes Kürzel mit Senf-Ring)
        st = Stub("v22", konto_gruppen={ALTE: ("EB", "mitglied"), JUGEND: ("EB", "mitglied"), OWLS: ("EB", "mitglied")})
        pg = await seite(b, st, "/konzerte/", init=konto_init(st, ALTE), fehler=FEHLER, csp=CSP)
        await pg.wait_for_selector(".row"); await pg.wait_for_timeout(700)
        await rund(pg, "01-liste"); await foto(pg, "01-liste")
        await pg.locator(".row").first.click(); await pg.wait_for_timeout(700)
        await rund(pg, "02-konzert"); await foto(pg, "02-konzert"); await foto(pg, "02b-konzert-ganz", ganz=True)
        # 5 Gruppen-Ansicht (Gruppenname oben antippen)
        await pg.click('[data-act="liste"]'); await pg.wait_for_timeout(300)
        await pg.click("header .gwahl"); await pg.wait_for_timeout(500)
        await foto(pg, "06-gruppen")
        # 6 Englisch: Gruppe Night Owls
        await pg.click('[data-act="gwahl"][data-g="%s"]' % OWLS); await pg.wait_for_timeout(1200)
        await rund(pg, "07-englisch-liste"); await foto(pg, "07-englisch-liste")
        await pg.locator(".row").first.click(); await pg.wait_for_timeout(700)
        await foto(pg, "08-englisch-konzert")
        await pg.context.close()
        # 3–4 Anmelden: Schritt 1 Mail, Schritt 2 Code mit Fehlermeldung, nach erneutem Tippen
        st = Stub("v22", konto_gruppen={ALTE: ("EB", "mitglied")})
        pg = await seite(b, st, "/konzerte/", fehler=FEHLER, csp=CSP)
        await pg.wait_for_selector('[data-act="anmelden"]', timeout=4000); await pg.click('[data-act="anmelden"]'); await pg.wait_for_timeout(300)
        await pg.fill("#kmail", "ebi@example.org")
        await foto(pg, "03-anmelden-mail")
        await pg.click('[data-act="kcode"]'); await pg.wait_for_timeout(900)
        await pg.fill("#kcode", "999999"); await pg.click('[data-act="klogin"]'); await pg.wait_for_timeout(900)
        if await pg.locator("#app .kfehler").count() != 1: BEFUND.append(("04", "keine Fehlermeldung", await pg.inner_text("#app")))
        await pg.focus("#kcode")
        await foto(pg, "04-code-fehler")
        await pg.keyboard.type("12")
        if await pg.locator("#app .kfehler").count() != 0: BEFUND.append(("05", "Meldung bleibt stehen", ""))
        await foto(pg, "05-code-nach-tippen")
        await pg.context.close()
        # Beitreten (/live): vergebenes Kürzel → Meldung, nach Tippen weg (Gegenstück zu Bild 11)
        st = Stub("v22", konto_gruppen={})
        pg = await seite(b, st, "/live/#e=" + TOKEN_E, init=konto_init(st), fehler=FEHLER, csp=CSP)
        await pg.wait_for_selector("#kuerzel"); await pg.fill("#kuerzel", "GW"); await pg.fill("#name", "Nele")
        await pg.click('[data-act="beitreten"]'); await pg.wait_for_timeout(300)
        await foto(pg, "09-beitreten-fehler")
        await pg.click("#kuerzel"); await pg.keyboard.press("End"); await pg.keyboard.press("Backspace"); await pg.keyboard.press("Backspace"); await pg.keyboard.type("NE")
        if await pg.locator("#app .kfehler").count() != 0: BEFUND.append(("10", "Meldung bleibt stehen", ""))
        await foto(pg, "10-beitreten-nach-tippen")
        await pg.context.close()
        await b.close()
    print("Skriptfehler:", FEHLER, "· CSP:", CSP, "· Befund:", BEFUND)
    sys.exit(1 if FEHLER or CSP or BEFUND else 0)

asyncio.run(main())
