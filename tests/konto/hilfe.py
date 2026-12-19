# Testhilfe Konto Etappe 4 (Zweig konto-web): ersetzt im Browser die Serverfunktion „Konzerte“ (v22 nach SCHNITTSTELLE.md,
# wahlweise v21) und die Anmelde-Schnittstelle von Supabase (E-Mail-Code). Keine echten Daten, keine Schlüssel, kein Netz.
# Ablauf: Server `python3 -m http.server 8766` im Repo-Ordner getmopr.app, dann `python3 tests/konto/konto_tests.py`.
import base64, json, os, time, re

# Anschluss und Bilder-Ordner per Umgebung änderbar (z. B. zweite Sitzung parallel): KONTO_BASIS, KONTO_BILDER
BASIS = os.environ.get("KONTO_BASIS", "http://localhost:8766")
BILDER = os.environ.get("KONTO_BILDER", "/home/claude/test/bilder/konto-web/")
ALTE = "a1c0f7e2-4b1d-4c3e-9f00-6d6f70720001"
JUGEND = "b2c0f7e2-4b1d-4c3e-9f00-6d6f70720002"
OWLS = "c3c0f7e2-4b1d-4c3e-9f00-6d6f70720003"
SCHLUESSEL = "testschluesseltestschluessel"   # alter Gruppen-Schlüssel (#k=…), mind. 20 Zeichen
TOKEN_E = "einladungstokeneinladungstokeneinladungstoken12"   # 40–100 Zeichen wie auf dem Server
CODE = "123456"


def b64u(d):
    return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")


def jwt(uid, mail):
    kopf = b64u({"alg": "HS256", "typ": "JWT"})
    inhalt = b64u({"sub": uid, "role": "authenticated", "aud": "authenticated", "email": mail, "exp": int(time.time()) + 3600, "iat": int(time.time())})
    return kopf + "." + inhalt + ".testsignatur"


def P(k, st="fix", karten=1, **kw):
    d = {"kuerzel": k, "status": st, "karten": karten, "frei": 0, "karte": ""}
    d.update(kw)
    return d


def konzerte(gid):
    if gid == ALTE:
        return [
            {"id": "c1c1c1c1-0000-4000-8000-000000000001", "band": "The Dharma Chain", "datum": "2027-03-29", "beginn": "20:00", "doors": "19:00", "ort": "Milla", "preis": "20",
             "leute": [P("GW", karte="hab", karten=2), P("EB", karte="mit"), P("JL", "eventuell")], "notizen": [{"id": "n1", "kuerzel": "EB", "text": "Wer fährt?", "am": "2026-12-01T10:00:00Z"}], "bands": [], "posten": []},
            {"id": "c1c1c1c1-0000-4000-8000-000000000002", "band": "Fat Dog", "datum": "2026-10-03", "ort": "Strom", "leute": [P("GW", karte="hab"), P("EB", karte="hab")], "notizen": [], "bands": [], "posten": []},
        ]
    if gid == JUGEND:
        return [{"id": "c1c1c1c1-0000-4000-8000-000000000011", "band": "Provinz", "datum": "2027-02-14", "ort": "Tonhalle", "leute": [P("JB", karte="hab"), P("EB")], "notizen": [], "bands": [], "posten": []}]
    return [{"id": "c1c1c1c1-0000-4000-8000-000000000021", "band": "Wet Leg", "datum": "2027-04-02", "beginn": "20:00", "ort": "Muffathalle", "preis": "38",
             "leute": [P("EB", karte="hab", karten=2, frei=1), P("SK", "eventuell")], "notizen": [{"id": "n2", "kuerzel": "SK", "text": "Meet at 7?", "am": "2026-12-02T10:00:00Z"}], "bands": [{"id": "b9", "band": "Opener Band", "tag": "2027-04-02", "beginn": "19:00"}], "posten": []},
            {"id": "c1c1c1c1-0000-4000-8000-000000000022", "band": "Idles", "datum": "2026-09-12", "ort": "Zenith", "leute": [P("EB", karte="hab")], "notizen": [], "bands": [], "posten": []}]


GRUPPEN = {
    ALTE: {"id": ALTE, "name": "Konzerte in der großen Stadt", "heimatstadt": "München", "umkreis_km": 50, "sprache": "de", "kalender_schluessel": "k" * 32},
    JUGEND: {"id": JUGEND, "name": "Jugend", "heimatstadt": "Augsburg", "umkreis_km": 50, "sprache": "de", "kalender_schluessel": "j" * 32},
    OWLS: {"id": OWLS, "name": "Night Owls", "heimatstadt": "Munich", "umkreis_km": 50, "sprache": "en", "kalender_schluessel": "o" * 32},
}


class Stub:
    """Zustand einer gestubbten Welt. version = 'v22' oder 'v21'."""

    def __init__(self, version="v22", konto_gruppen=None, rolle=None, verknuepft=False, eb_kuerzel="EB", einladung=None):
        self.version = version
        self.uid = "u-ebi-0001"
        self.mail = "ebi@example.org"
        self.angemeldet_mail = None
        # Mitgliedschaften des Kontos: {gruppe_id: (kuerzel, rolle)}
        self.mitglied = dict(konto_gruppen or {})
        self.rolle = rolle or {}
        self.verknuepft = verknuepft   # EB in der alten Gruppe schon mit Konto verknüpft?
        self.eb = eb_kuerzel
        self.calls = []        # (funktion, action, headers, body)
        self.auth = []         # (pfad, body)
        self.einladungen = [{"id": "e-0001", "kuerzel": None, "gueltig_bis": "2027-01-12T10:00:00Z", "max_nutzungen": 50, "genutzt": 2, "erstellt_am": "2026-12-13T10:00:00Z"}]
        self.einladung = einladung or {"gruppe": JUGEND, "kuerzel_reserviert": None, "fehler": None}
        self.antwort_override = {}   # action → (status, body) einmalig
        self.otp_fehler = None
        self.laden_401 = 0           # so oft antwortet laden mit 401 konto_ungueltig

    # ---------------- Hilfen
    def freunde(self, gid, konto):
        if gid == ALTE:
            f = [{"kuerzel": "GW", "name": "Georges", "hat_pin": True, "setlistfm": None, "setlistfm_abgleich": None, "verknuepft": True, "rolle": "admin"},
                 {"kuerzel": "EB", "name": "Ebi", "hat_pin": True, "setlistfm": None, "setlistfm_abgleich": None, "verknuepft": self.verknuepft, "rolle": self.rolle.get(ALTE, "mitglied")},
                 {"kuerzel": "JL", "name": "Jens", "hat_pin": True, "setlistfm": None, "setlistfm_abgleich": None, "verknuepft": False, "rolle": "mitglied"},
                 {"kuerzel": "AF", "name": None, "hat_pin": False, "setlistfm": None, "setlistfm_abgleich": None, "verknuepft": False, "rolle": "mitglied"},
                 {"kuerzel": "XX", "name": None, "hat_pin": False, "setlistfm": None, "setlistfm_abgleich": None, "verknuepft": False, "rolle": "mitglied", "verlassen": True}]
        elif gid == JUGEND:
            f = [{"kuerzel": "JB", "name": "Jonas", "hat_pin": False, "verknuepft": True, "rolle": "admin"},
                 {"kuerzel": "EB", "name": "Ebi", "hat_pin": False, "verknuepft": True, "rolle": self.rolle.get(JUGEND, "mitglied")}]
        else:
            f = [{"kuerzel": "EB", "name": "Ebi", "hat_pin": False, "verknuepft": True, "rolle": self.rolle.get(OWLS, "mitglied")},
                 {"kuerzel": "SK", "name": "Sam", "hat_pin": False, "verknuepft": True, "rolle": "mitglied"}]
        if self.version == "v21":
            f = [{k: v for k, v in x.items() if k in ("kuerzel", "name", "hat_pin", "setlistfm", "setlistfm_abgleich")} for x in f if not x.get("verlassen")]
        elif not konto:
            f = [{k: v for k, v in x.items() if k not in ("rolle", "verlassen")} for x in f if not x.get("verlassen")]
        return f

    def stand(self, gid, ich, konto):
        d = {"ab": "2026-01-01", "aeltere": 0, "jahre": {}, "konzerte": konzerte(gid), "freunde": self.freunde(gid, konto), "ich": ich}
        if konto:
            d["rolle"] = self.mitglied[gid][1]
            d["gruppe"] = GRUPPEN[gid]
        return d

    def konto_aus(self, h):
        a = h.get("authorization", "")
        m = re.match(r"Bearer (\S+)$", a)
        if not m or m.group(1).count(".") != 2:
            return None
        try:
            p = json.loads(base64.urlsafe_b64decode(m.group(1).split(".")[1] + "==="))
        except Exception:
            return None
        return p if p.get("role") == "authenticated" else None

    def fehler(self, status, code, text, **extra):
        b = {"code": code, "text": text, "fehler": text, "grund": code}
        b.update(extra)
        return status, b

    # ---------------- Serverfunktion „Konzerte“
    def konzerte_fn(self, h, b):
        a = b.get("action")
        if a in self.antwort_override:
            return self.antwort_override.pop(a)
        if self.version == "v21":
            if h.get("x-gruppe") != SCHLUESSEL:
                return 401, {"fehler": "Link unvollständig", "code": ""}
            pin_ok = h.get("x-wer") and h.get("x-pin") == "1234"
            if a in ("laden",):
                return 200, self.stand(ALTE, h.get("x-wer") if pin_ok else None, False)
            if not pin_ok:
                return 403, {"fehler": "Bitte Kürzel antippen und PIN eingeben", "code": "pin"}
            if a in ("statistik",):
                return 200, {"statistik": {"waren": 1}}
            return 400, {"fehler": "Unbekannte Aktion", "code": ""}
        k = self.konto_aus(h)
        if a == "meine_gruppen":
            if not k:
                return self.fehler(401, "nur_konto", "Dafür bitte mit deinem MOPR-Konto anmelden")
            return 200, {"gruppen": [dict(gruppe_id=g, name=GRUPPEN[g]["name"], heimatstadt=GRUPPEN[g]["heimatstadt"], umkreis_km=50, sprache=GRUPPEN[g]["sprache"], kuerzel=v[0], rolle=v[1]) for g, v in sorted(self.mitglied.items(), key=lambda x: GRUPPEN[x[0]]["name"])], "papierkorb": []}
        if a == "einladung_ansehen":
            e = self.einladung
            if e.get("fehler"):
                return self.fehler(410 if e["fehler"] != "einladung_ungueltig" else 404, e["fehler"], "Diese Einladung ist abgelaufen")
            if b.get("token") != TOKEN_E:
                return self.fehler(404, "einladung_ungueltig", "Diese Einladung gibt es nicht")
            return 200, {"gruppe": {"name": GRUPPEN[e["gruppe"]]["name"], "heimatstadt": GRUPPEN[e["gruppe"]]["heimatstadt"]}, "kuerzel_reserviert": e["kuerzel_reserviert"],
                         "vergeben": [] if e["kuerzel_reserviert"] else ["EB", "GW", "JB"], "schon_mitglied": bool(k) and e["gruppe"] in self.mitglied, "gueltig_bis": "2027-01-12T10:00:00Z"}
        if a == "einladung_mail":
            if b.get("token") != TOKEN_E:
                return self.fehler(404, "einladung_ungueltig", "Diese Einladung gibt es nicht")
            return 200, {"ok": True}
        if a == "beitreten":
            if not k:
                return self.fehler(401, "nur_konto", "Dafür bitte mit deinem MOPR-Konto anmelden")
            g = self.einladung["gruppe"]
            if g in self.mitglied:
                return self.fehler(409, "schon_mitglied", "Du bist schon in dieser Gruppe", gruppe_id=g, kuerzel=self.mitglied[g][0])
            kz = self.einladung["kuerzel_reserviert"] or b.get("kuerzel")
            if kz in ("EB", "GW", "JB") and not self.einladung["kuerzel_reserviert"]:
                return self.fehler(409, "kuerzel_vergeben", "Dieses Kürzel ist schon vergeben – bitte ein anderes")
            self.mitglied[g] = (kz, "mitglied")
            return 200, {"gruppe": {k2: GRUPPEN[g][k2] for k2 in ("id", "name", "heimatstadt", "umkreis_km", "sprache")}, "kuerzel": kz, "rolle": "mitglied"}
        if a == "konto_verknuepfen":
            if not k:
                return self.fehler(401, "nur_konto", "Dafür bitte mit deinem MOPR-Konto anmelden")
            if h.get("x-gruppe") != SCHLUESSEL:
                return self.fehler(401, "link_ungueltig", "Link ungültig")
            if b.get("pin") != "1234":
                return self.fehler(403, "pin_falsch", "PIN falsch")
            self.verknuepft = True
            self.mitglied[ALTE] = (b.get("kuerzel"), self.rolle.get(ALTE, "mitglied"))
            return 200, {"gruppe": {k2: GRUPPEN[ALTE][k2] for k2 in ("id", "name", "heimatstadt", "umkreis_km", "sprache")}, "kuerzel": b.get("kuerzel"), "rolle": self.mitglied[ALTE][1]}
        # ab hier: wer bin ich?
        if k:
            gid = h.get("x-gruppe-id")
            if a == "laden" and self.laden_401 > 0:
                self.laden_401 -= 1
                return self.fehler(401, "konto_ungueltig", "Anmeldung abgelaufen – bitte neu anmelden")
            if not gid:
                return self.fehler(400, "gruppe_fehlt", "Gruppe fehlt (Header x-gruppe-id)")
            if gid not in self.mitglied:
                return self.fehler(403, "kein_mitglied", "Du bist nicht Mitglied dieser Gruppe")
            ich, rolle = self.mitglied[gid]
            if a in ("einladung_neu", "einladungen", "einladung_widerrufen", "admin_setzen") and rolle != "admin":
                return self.fehler(403, "nur_admin", "Das dürfen nur Admins der Gruppe")
            if a == "einladungen":
                return 200, {"einladungen": self.einladungen}
            if a == "einladung_neu":
                e = {"id": "e-%04d" % (len(self.einladungen) + 2), "kuerzel": b.get("kuerzel"), "gueltig_bis": "2027-01-12T10:00:00Z", "max_nutzungen": 1 if b.get("kuerzel") else 50, "genutzt": 0, "erstellt_am": "2026-12-13T11:00:00Z"}
                self.einladungen.insert(0, e)
                return 200, {"einladung": e, "token": "neu" + "x" * 40, "link": "https://getmopr.app/live/#e=neu" + "x" * 40}
            if a == "einladung_widerrufen":
                self.einladungen = [e for e in self.einladungen if e["id"] != b.get("id")]
                return 200, {"ok": True}
            if a == "admin_setzen":
                return 200, {"ok": True, "kuerzel": b.get("kuerzel"), "rolle": "admin"}
            if a == "mail_freigeben":
                return self.fehler(400, "nur_alter_weg", "Nur im Übergang mit Kürzel + PIN")
            if a == "statistik":
                return 200, {"statistik": {"waren": 3, "dies_jahr": 1, "kommend": 1, "erstes": "2024-01-01", "ausgaben": 40, "orte": [], "mit": []}}
            return 200, self.stand(gid, ich, True)
        # alter Weg
        if h.get("x-gruppe") != SCHLUESSEL:
            return self.fehler(401, "link_unvollstaendig", "Link unvollständig")
        wer = h.get("x-wer")
        pin_ok = wer and h.get("x-pin") == "1234" and not (wer == "EB" and self.verknuepft)
        if a == "laden":
            return 200, self.stand(ALTE, wer if pin_ok else None, False)
        if not pin_ok:
            grund = "kuerzel_verknuepft" if (wer == "EB" and self.verknuepft) else "pin_falsch"
            return 403, {"code": "pin", "grund": grund, "text": "PIN falsch", "fehler": "PIN falsch" if grund == "pin_falsch" else "Dieses Kürzel ist mit einem MOPR-Konto gesichert – bitte anmelden"}
        if a == "mail_freigeben":
            if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$", b.get("email", "")):
                return 400, {"code": "mail_ungueltig", "grund": "mail_ungueltig", "fehler": "Bitte eine gültige E-Mail-Adresse eingeben", "text": "Bitte eine gültige E-Mail-Adresse eingeben"}
            return 200, {"ok": True, "schon_freigegeben": False}
        if a == "statistik":
            return 200, {"statistik": {"waren": 3}}
        return 200, self.stand(ALTE, wer, False)

    # ---------------- Supabase Auth
    def sitzung(self):
        return {"access_token": jwt(self.uid, self.angemeldet_mail or self.mail), "token_type": "bearer", "expires_in": 3600, "expires_at": int(time.time()) + 3600,
                "refresh_token": "refresh-test", "user": {"id": self.uid, "aud": "authenticated", "role": "authenticated", "email": self.angemeldet_mail or self.mail,
                                                         "app_metadata": {"provider": "email"}, "user_metadata": {}, "created_at": "2026-12-13T10:00:00Z"}}

    async def route(self, route):
        req = route.request
        url = req.url
        h = {k.lower(): v for k, v in (await req.all_headers()).items()}
        try:
            b = json.loads(req.post_data or "{}")
        except Exception:
            b = {}
        if "/auth/v1/" in url:
            pfad = url.split("/auth/v1/")[1]
            self.auth.append((pfad, b))
            if pfad.startswith("otp"):
                if self.otp_fehler:
                    st, body = self.otp_fehler
                    self.otp_fehler = None
                    await route.fulfill(status=st, content_type="application/json", body=json.dumps(body)); return
                self.angemeldet_mail = b.get("email")
                await route.fulfill(status=200, content_type="application/json", body="{}"); return
            if pfad.startswith("verify"):
                if b.get("token") != CODE:
                    await route.fulfill(status=403, content_type="application/json", body=json.dumps({"code": "otp_expired", "error_code": "otp_expired", "msg": "Token has expired or is invalid"})); return
                await route.fulfill(status=200, content_type="application/json", body=json.dumps(self.sitzung())); return
            if pfad.startswith("token"):
                await route.fulfill(status=200, content_type="application/json", body=json.dumps(self.sitzung())); return
            if pfad.startswith("user"):
                await route.fulfill(status=200, content_type="application/json", body=json.dumps(self.sitzung()["user"])); return
            if pfad.startswith("logout"):
                await route.fulfill(status=204, body=""); return
            await route.fulfill(status=404, body="{}"); return
        if "/functions/v1/konzert-push" in url:
            self.calls.append(("push", b.get("action"), h, b))
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"aktiv": False, "gesendet": 0})); return
        if "/functions/v1/konzert-link" in url:
            self.calls.append(("link", None, h, b))
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"events": []})); return
        if "/functions/v1/Konzerte" in url:
            st, body = self.konzerte_fn(h, b)
            self.calls.append(("Konzerte", b.get("action"), h, b))
            await route.fulfill(status=st, content_type="application/json", body=json.dumps(body)); return
        await route.continue_()

    def aktionen(self, fn="Konzerte"):
        return [c[1] for c in self.calls if c[0] == fn]

    def letzter(self, action):
        for c in reversed(self.calls):
            if c[1] == action:
                return c
        return None


async def seite(browser, stub, url, w=390, h=844, init="", schrift=None, fehler=None, csp=None):
    """Neue Seite mit gestubbtem Netz. init = JS vor dem Laden (localStorage). schrift = Prozent für große Schrift."""
    ctx = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, locale="de-DE")
    pg = await ctx.new_page()
    if fehler is not None:
        pg.on("pageerror", lambda e: fehler.append(str(e)))
    if csp is not None:
        pg.on("console", lambda m: csp.append(m.text) if ("Content Security Policy" in m.text or "Refused to" in m.text) else None)
    await ctx.route("**/nazewbepsrjmvpkycymg.supabase.co/**", stub.route)
    if schrift:
        init += "document.addEventListener('DOMContentLoaded',function(){document.documentElement.style.fontSize='%d%%';});" % schrift
    if init:
        await pg.add_init_script(init)
    await pg.goto(BASIS + url)
    return pg


def pin_init(ich="EB"):
    return "localStorage.setItem('konzerte.k','%s');localStorage.setItem('konzerte.me','%s');localStorage.setItem('konzerte.pin','1234');sessionStorage.setItem('konzerte.namespaeter','1');" % (SCHLUESSEL, ich)


def konto_init(stub, gid=None, gruppen=None):
    """Angemeldet (Sitzung wie supabase-js sie speichert) + optional zuletzt genutzte Gruppe.
    Absichtlich noch unter dem alten Schlüssel „mopr.konzerte.auth“: prüft so nebenbei die Übernahme nach „mopr.auth“ (sitzung.js, 19.12.)."""
    s = json.dumps(stub.sitzung())
    js = "localStorage.setItem('mopr.konzerte.auth', %s);sessionStorage.setItem('konzerte.namespaeter','1');" % json.dumps(s)
    if gid:
        js += "localStorage.setItem('konzerte.gruppe','%s');" % gid
    if gruppen is not None:
        js += "localStorage.setItem('konzerte.gruppen', %s);" % json.dumps(json.dumps(gruppen))
    return js


async def ueberlauf(pg):
    """Läuft etwas seitlich raus? Liefert Liste der Übeltäter (Tag.Klasse: rechte Kante)."""
    return await pg.evaluate("""() => {
      const W = document.documentElement.clientWidth, out = [];
      if (document.documentElement.scrollWidth > W + 1) out.push('seite:' + document.documentElement.scrollWidth + '>' + W);
      document.querySelectorAll('#app *').forEach(e => { const r = e.getBoundingClientRect();
        if (r.width && r.right > W + 1 && getComputedStyle(e).position !== 'fixed') out.push(e.tagName + '.' + (e.className || '') + ':' + Math.round(r.right)); });
      return out.slice(0, 8); }""")
