# Kürzel-Etiketten: Varianten mit Testdaten zeigen (Kreativ-Team, 13.12.2026)
# Aufruf: python3 zeigen.py <port> [vorher a b c d]
# Hinweis: "vorher" zeigt die index.html, wie sie im Worktree liegt – die Vorher-Bilder stammen vom Stand origin/main (c37858b).
# Serverfunktion im Browser gestubbt (wie k10), keine echten Daten, keine Schlüssel.
import asyncio, json, datetime, sys, os
from playwright.async_api import async_playwright

HIER = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8793
PLUS = os.environ.get("PLUS", "hoch")      # +1-Darstellung in den Hauptbildern: weg | plus | hoch
VARS = sys.argv[2:] or ["vorher", "a", "b", "c", "d"]
OUT = ["/home/claude/test/bilder/kuerzel", HIER]

def P(k, st="fix", karten=1, **kw):
    d = {"kuerzel": k, "status": st, "karten": karten, "frei": 0, "karte": ""}; d.update(kw); return d
T = lambda k, **kw: P(k, karte="hab", **kw)          # Ja mit Ticket
J = lambda k, **kw: P(k, **kw)                        # Ja ohne Ticket
V = lambda k: P(k, "eventuell")                       # Vielleicht
heute = datetime.date.today()
def tag(n): return (heute + datetime.timedelta(days=n)).isoformat()
FREUNDE = [{"kuerzel": k, "name": n} for k, n in (("GW","Georges"),("EB","Ebi"),("AH","Andi"),("ANKE","Anke"),("PW","Peter"),("KL","Klaus"),("JUL","Jule"),("MS","Mira"))]
def K(i, band, d, ort, beginn, leute, **kw):
    c = {"id": "c1c1c1c1-0000-4000-8000-%012d" % i, "band": band, "datum": d, "beginn": beginn, "ort": ort, "notiz": "", "leute": leute, "notizen": [], "bands": []}
    c.update(kw); return c
KONZERTE = [
    K(1, "Die Nerven", tag(0), "Strom", "20:00", [T("GW"), T("EB"), J("ANKE", karten=2), V("PW")]),
    K(2, "Fontaines D.C.", tag(5), "Zenith", "20:00", [T("GW", karten=2), T("EB"), T("AH"), J("JUL"), V("KL")]),
    K(3, "Viagra Boys", tag(40), "Tonhalle", "20:30", [T("EB", karten=3, frei=1), J("GW"), V("ANKE"), V("PW")]),
    K(4, "Idles", tag(63), "Zenith", "20:00", [T("AH"), T("KL"), T("MS"), T("GW"), J("EB"), J("PW"), V("JUL")],
      notizen=[{"id": "n1", "kuerzel": "KL", "text": "Treffpunkt 19:15 vorm Eingang", "am": tag(-1) + "T18:20:00"}]),
    K(5, "The Notwist", tag(82), "Muffathalle", "20:00", [V("GW"), V("EB")]),
    K(6, "Wet Leg", tag(96), "Backstage Werk", "19:30", [T("KL"), J("MS"), V("AH")]),
    K(7, "Black Country, New Road", tag(118), "Tonhalle", "20:00", [T("PW"), T("JUL"), J("GW"), V("EB"), V("ANKE")]),
    K(8, "Kraftklub", tag(140), "Olympiahalle", "19:00", [J("ANKE"), J("MS"), V("KL")]),
    K(9, "The Smashing Pumpkins", tag(177), "Olympiahalle", "20:00", [T("GW", karten=3), T("AH"), J("EB"), J("KL"), V("PW"), V("MS")]),
    K(10, "Fat Dog", tag(-30), "Strom", "20:00", [J("GW"), J("EB")]),
]

fehler = []
def varcss(var, plus):
    if var == "vorher": return ""
    css = open(os.path.join(HIER, f"var-{var}.css")).read()
    if plus: css += open(os.path.join(HIER, f"plus-{plus}.css")).read()
    if plus in ("plus", "hoch") and var in ("d","e"): css += open(os.path.join(HIER, "plus-d.css")).read()
    return css

async def seite(b, var, w, zoom=1.0, grau=False, plus=None):
    ctx = await b.new_context(viewport={"width": w, "height": 900}, device_scale_factor=2, service_workers="block")
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: fehler.append(f"{var}: {e}"))
    async def fn(route):
        await route.fulfill(status=200, content_type="application/json", body=json.dumps({"ab": "2026-01-01", "konzerte": KONZERTE, "freunde": FREUNDE, "ich": "GW"}))
    await pg.route("**/functions/v1/**", fn)
    css = varcss(var, PLUS if plus is None else plus)
    extra = "html{font-size:%d%%!important}" % round(zoom * 100) if zoom != 1 else ""
    if grau: extra += "html{filter:grayscale(1)}"
    await pg.add_init_script("localStorage.setItem('konzerte.k','test');localStorage.setItem('konzerte.me','GW');localStorage.setItem('konzerte.pin','1234');sessionStorage.setItem('konzerte.namespaeter','1');"
        + "document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=%s;document.head.appendChild(s);});" % json.dumps(css + extra))
    await pg.goto(f"http://localhost:{PORT}/konzerte/#k=test"); await pg.wait_for_timeout(900)
    return ctx, pg

async def pruef(pg, wo):
    if await pg.evaluate("document.documentElement.scrollWidth > innerWidth+1"): fehler.append(wo + ": läuft seitlich raus")
    r = await pg.evaluate("""[...document.querySelectorAll('.chips.leute .chip,.person .chip')].filter(e=>{const b=e.getBoundingClientRect();
        return b.right>innerWidth-2 || (e.scrollWidth>e.clientWidth+1 && !e.querySelector(".pl")) || e.getClientRects().length>1 || b.height>e.offsetHeight*1.6}).map(e=>e.textContent)""")
    if r: fehler.append(f"{wo}: Kürzel ragt/bricht {r}")
    r = await pg.evaluate("""[...document.querySelectorAll('.row')].filter(row=>[...row.querySelectorAll('.chip')].some(c=>c.getBoundingClientRect().right>row.getBoundingClientRect().right+1)).length""")
    if r: fehler.append(f"{wo}: Kürzel ragt aus {r} Zeilen")

async def shot(pg, name, **kw):
    for o in OUT: await pg.screenshot(path=f"{o}/{name}.png", **kw)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        if VARS == ["plus"]:
            # +1-Vergleich: je Variante drei Möglichkeiten, Ausschnitt der ersten drei Konzerte (390 px)
            for v in ["vorher", "a", "b", "c", "d"]:
                for pl in (["heute"] if v == "vorher" else ["weg", "plus", "hoch"]):
                    ctx, pg = await seite(b, v, 390, plus=None if v == "vorher" else pl); await pruef(pg, f"{v}/plus-{pl}")
                    r = await pg.evaluate("(()=>{const r=[...document.querySelectorAll('.row')];const a=r[0].getBoundingClientRect(),z=r[2].getBoundingClientRect();return [a.top+scrollY,z.bottom+scrollY]})()")
                    await shot(pg, f"plus-{v}-{pl}", clip={"x": 0, "y": r[0] - 8, "width": 390, "height": r[1] - r[0] + 16}, full_page=True)
                    await ctx.close()
            await b.close(); print("Fehler", fehler); return
        for v in VARS:
            # Liste 390
            ctx, pg = await seite(b, v, 390); await pruef(pg, f"{v}/liste390")
            await shot(pg, f"{v}-liste-390", full_page=True)
            # Konzert (Idles) mit Guestlist
            await pg.locator(".row", has_text="Idles").click(); await pg.wait_for_timeout(500)
            await pruef(pg, f"{v}/konzert390")
            sek = pg.locator("section", has=pg.locator(".person")).first
            await sek.scroll_into_view_if_needed(); bb = await sek.bounding_box()
            y = max(0, bb["y"] - 70)
            await shot(pg, f"{v}-guestlist-390", clip={"x": 0, "y": y, "width": 390, "height": bb["height"] + 230})
            await shot(pg, f"{v}-konzert-390", full_page=True)
            await ctx.close()
            # 320 + große Schrift
            ctx, pg = await seite(b, v, 320, 1.25); await pruef(pg, f"{v}/liste320+125")
            await shot(pg, f"{v}-liste-320-gross", clip={"x": 0, "y": 0, "width": 320, "height": 1500})
            await pg.locator(".row", has_text="Idles").click(); await pg.wait_for_timeout(500)
            await pruef(pg, f"{v}/konzert320+125")
            await ctx.close()
            # ohne Farbe (Graustufen)
            ctx, pg = await seite(b, v, 390, grau=True)
            await shot(pg, f"{v}-grau-390", clip={"x": 0, "y": 0, "width": 390, "height": 1300})
            await ctx.close()
            print(v, "fertig")
        await b.close()
    print("Fehler", fehler)
asyncio.run(main())
