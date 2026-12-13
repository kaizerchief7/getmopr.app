# Baut vergleich.html (Vorher + A–D nebeneinander, Bilder als JPEG eingebettet). Aufruf: python3 vergleich.py
import base64, io, os
from PIL import Image
HIER = os.path.dirname(os.path.abspath(__file__))

def bild(name):
    im = Image.open(os.path.join(HIER, name + ".png")).convert("RGB")
    b = io.BytesIO(); im.save(b, "JPEG", quality=80, optimize=True, progressive=True)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()

V = [
 ("vorher", "Heute", "Senf gefüllt / Senf-Rahmen / gestrichelt",
  "Funktioniert, aber das Gelb summiert sich mit Reiter, Auswahl und Ring oben rechts. Der Senf-Rahmen („Ja“) ist auf Creme kaum zu sehen (1,85:1); „×2“ belegt zwei Plätze.", ""),
 ("a", "A · Tinte", "Tinte gefüllt / Tinten-Rahmen / gestrichelt · Senf nur für mich",
  "Sehr klar und ruhig, beste Lesbarkeit (14:1), kürzeste Liste, 4 Buchstaben kein Problem. Wirkt wie Dymo-/Schreibmaschinen-Etiketten – aber die dunklen Blöcke sind schwer und ähneln den schwarzen Handeln-Stickern („1 Ticket frei“).", "Favorit Coordinator"),
 ("b", "B · Ticket-Abriss", "Coupon mit Kerben / Rahmen ohne Kerben / gestrichelt",
  "Schöne Idee: Nur wer ein Ticket hat, hat einen Coupon. „Vielleicht“ jetzt kräftiger (6,5:1). Bleibt aber beige-flau, die Coupon-Fläche hebt sich kaum ab (2,3:1), und es ist ein Ticket im Ticket (Zeile und freie Tickets sind schon Abrisse).", ""),
 ("c", "C · Siebdruck-Stempel", "gedruckt voll / gedruckter Rahmen / ungestempelt · max. ±1°",
  "Neu nach Georges: kaum schräg, dafür raue Kanten, Tintenfehlstellen und leicht versetzter zweiter Druck – Schrift bleibt scharf (8:1). Am meisten Plakat-Charakter, in der Masse aber körnig-unruhig, und der volle Petrol-Druck erinnert an den NEU-Sticker.", ""),
 ("d", "D · Monogramm", "Petrol gefüllt / Petrol-Ring / gestrichelter Ring · Senf-Ring nur für mich",
  "Ruhig, edel, wie Plattenlabels oder Ansteck-Buttons. Rund trennt die Kürzel klar von den eckigen Stickern, das eigene Kürzel sieht aus wie das GW oben rechts. 4 Buchstaben (ANKE): Kreis wird zur kurzen Pille, Kürzel fließen statt festem Raster.", "Empfehlung Team"),
]
ZEILEN = [("liste-390", "Liste · 390 px"), ("guestlist-390", "Konzert „Idles“ · Guestlist · 390 px"), ("liste-320-gross", "320 px + Schrift 125 %"), ("grau-390", "Ohne Farbe (Graustufen)")]

h = ["""<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kürzel-Etiketten · Vergleich</title><style>
body{margin:0;background:#F4EBD6;color:#2B1A12;font:15px/1.45 system-ui,-apple-system,sans-serif}
header{padding:20px 22px 8px;max-width:1100px}h1{margin:0 0 6px;font-size:26px}p{margin:4px 0}
.emp{margin:10px 0 0;padding:12px 14px;background:#FFFAF0;border-left:5px solid #1F4A4D;border-radius:8px}
.wrap{overflow-x:auto;padding:12px 22px 30px}
table{border-collapse:separate;border-spacing:14px 0}th,td{vertical-align:top;width:300px;min-width:300px}
th{text-align:left;font-weight:600;padding-bottom:6px}th b{display:block;font-size:19px}th small{display:block;color:#6A5848;font-weight:600}
th p{font-weight:400;font-size:14px}.tag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:4px;background:#1F4A4D;color:#F4EBD6;font-size:12px;vertical-align:middle}
td.z{width:auto;min-width:0;font-weight:700;color:#6A5848;writing-mode:vertical-rl;transform:rotate(180deg);padding:0 0 0 2px;font-size:13px}
td img{width:100%;display:block;border-radius:6px;box-shadow:0 1px 4px rgba(43,26,18,.25);margin:10px 0 18px}
th.d,td.d{background:rgba(31,74,77,.08);border-radius:10px}
</style></head><body><header><h1>Kürzel-Etiketten – Vorher + 4 Varianten</h1>
<p>Kreativ-Team 13.12.2026 · Testdaten (9 Konzerte, eins heute, eins mit freiem Ticket) · nur CSS, Funktion unverändert · Zweig <code>design-kuerzel</code>, nichts live.</p>
<p>Gefüllt = Ticket · Rahmen = Ja ohne Ticket · gestrichelt = Vielleicht – in allen Varianten auch ohne Farbe unterscheidbar.</p>
<p class="emp"><b>Empfehlung Kreativ-Team: D · Monogramm, „+1“ hochgestellt.</b> Das Gelb in der Liste fällt weg; Senf nur noch fürs eigene Kürzel (und Reiter). Kontrast Ticket 8,3:1, Ring 9,4:1 (heute Senf-Rahmen 1,85:1). Guestlist mit bündigem Text. Starke Alternative: <b>A · Tinte</b> (Favorit Coordinator: am ruhigsten und am besten lesbar, aber schwer und nah an den schwarzen Handeln-Stickern). C als Charakter-Variante, B eher nicht.<br><b>„+1“:</b> hochgestellt „+1“ empfohlen (gleiche Schreibweise wie in der Guestlist, nur ein Platz); „+“ allein sagt nicht wie viele; weglassen verliert Info für den Besteller. Alle Bilder Liste/Guestlist/320 px mit „+1“ hochgestellt.</p>
</header><div class="wrap"><table><tr><td class="z"></td>"""]
for k, t, s, d, tag in V:
    h.append(f'<th class="{k}"><b>{t}{f"<span class=tag>{tag}</span>" if tag else ""}</b><small>{s}</small><p>{d}</p></th>')
h.append("</tr>")
for z, zt in ZEILEN:
    h.append(f'<tr><td class="z">{zt}</td>')
    for k, *_ in V:
        h.append(f'<td class="{k}"><img loading="lazy" alt="{k} {zt}" src="{bild(k + "-" + z)}"></td>')
    h.append("</tr>")
h.append("</table>")
# +1-Vergleich
h.append('<h2 style="margin:26px 0 4px 14px">„+1“ (Begleitung) – drei Möglichkeiten je Variante</h2><p style="margin-left:14px">Weglassen (nur in der Guestlist) · kleines „+“ · Zahl hochgestellt „+1“. Ausschnitt der ersten drei Konzerte, 390 px. Bei D sitzt das Zeichen als Kraftkarton-Punkt (= Info) am Monogramm.</p>')
h.append('<table><tr><td class="z"></td><th>Weglassen</th><th>Kleines „+“</th><th>Hochgestellt „+1“</th><th>Heute zum Vergleich</th></tr>')
for k, t, *_ in V[1:]:
    h.append(f'<tr><td class="z">{t}</td>')
    for pl in ("weg", "plus", "hoch"):
        h.append(f'<td class="{k}"><img loading="lazy" alt="{t} {pl}" src="{bild("plus-" + k + "-" + pl)}"></td>')
    h.append(f'<td><img loading="lazy" alt="heute" src="{bild("plus-vorher-heute")}"></td></tr>')
h.append("</table></div></body></html>")
open(os.path.join(HIER, "vergleich.html"), "w").write("".join(h))
print("ok", os.path.getsize(os.path.join(HIER, "vergleich.html")) // 1024, "KB")
