# #389 „Bestellt mit Teilmenge“ + Befund „Preis dreimal“ – Konzept

Stand 21.12.2026 · Hilfs-Agent · **nur Entwurf, nichts live, keine Daten geändert**
Bilder: `/home/claude/entwurf-389/*.png` · Entwurfsseite: getmopr.app, Zweig `entwurf-teilbestellung`, `docs/entwuerfe/389/`
Code-Stand: Web `konzerte/index.html` auf main 3e20eed · Serverfunktion `Konzerte` v24 (mopr main) · App MOPR Live Zweig `konzerte-app` 7a5d909

---

## 1 · Befund „Preis dreimal eingeben“ (The Brian Jonestown Massacre, 21.12.)

### Was wirklich passiert ist (Server-Logs, nur gelesen)
Georges hat die **App** benutzt (alle Aufrufe mit Kennung `Konzerte/10` = MOPR Live 1.2 Build 10). Ablauf laut Log (UTC):

| Zeit | Aufruf | Was gespeichert wurde |
|---|---|---|
| 21:00:56 | `gekauft` (Kauf-Fenster „Tickets für andere gekauft …“, nur für sich, 3 frei) | 4 Tickets, 3 frei – **der Preis aus dem Fenster wird für das eigene Ticket nirgends gespeichert** |
| 21:01:23 | `mein_preis` (Feld „Preis je Ticket“ auf der Konzertseite) | `preis_je` = 41,25 – nur für GW |
| 21:09:34 | `konzert_speichern` („Bearbeiten“) | `konzerte.preis` = 41,25 – erst jetzt sehen alle den neuen Preis |

Das sind genau die drei Eingaben. Ursache (a) aus dem Nachtrag ist bestätigt, dazu kommt eine zweite:

1. **Zwei getrennte Preise:** `konzert_leute.preis_je` (mein Preis, nur ich sehe ihn) und `konzerte.preis` (Listenpreis). Alles außer dem Feld „Preis je Ticket“ liest den Listenpreis (45).
2. **Der Server wirft den Preis beim eigenen Kauf weg:** `gekauft` und `bestellt` schreiben den Preis nur in die Beträge der anderen, nie in `preis_je` des Käufers selbst. Darum ist das Feld „Preis je Ticket“ danach leer und zeigt grau die 45 als Platzhalter – sieht aus wie „nicht gespeichert“.

### Alle Stellen, an denen ein Preis abgefragt oder gezeigt wird (Ablauf: selbst gekauft · Tickets dazu · freigeben · für andere gekauft)

| # | Datei · Zeile | Was | Vorbelegt aus | Lösung |
|---|---|---|---|---|
| W1 | `konzerte/index.html` 1497–1506 `preisZeile` | Feld „Preis je Ticket“ (eigenes Ticket) | Wert `preis_je` ✓, Platzhalter grau `konzerte.preis` | bleibt; Platzhalter nur zeigen, wenn kein eigener Preis da ist – sonst sieht leer wie 45 aus |
| W2 | `index.html` 1718–1719 Kauf-Fenster `view.kauf.preis` | „Preis pro Ticket in €“ (1742) | nur `konzerte.preis` ✗ | **`preis_je` ?? Listenpreis** (= bekannter Rest) |
| W3 | `index.html` 1294 `preisVorschlag` · Feld 1314 | Bestellzettel „Preis je Ticket“ | `konzerte.preis` ✗ | `preis_je` des Bestellers ?? Listenpreis |
| W4 | `index.html` 1526 | Zeile unter „Hol mir selbst eins“ | `konzerte.preis` | richtig (noch nichts gekauft) |
| W5 | `index.html` 1801 | Bearbeiten · „Preis“ | `konzerte.preis` | richtig (Listenpreis) |
| W6 | `index.html` 1605 `data-chg=preisje` | Speichern von W1 | – | läuft „still“ neben anderen Aufrufen; kommt eine ältere Antwort später an, überschreibt sie die Anzeige → nur die neueste Antwort zeichnen (Zähler) |
| A1 | `ios/Konzerte/Ansichten/MeinTicketView.swift` 460–518 `PreisZeile` | „Preis je Ticket“ | Wert `preisJe` ✓, Platzhalter `konzert.preis` | wie W1; dazu: speichert **nur, wenn das Feld den Fokus verliert** (Z. 486) – „‹ Alle“ oder Wischen zurück verliert die Eingabe; Text wird nur `onAppear` gesetzt (Z. 500) → auch bei „Fertig“, Verlassen und `onChange(person.preisJe)` abgleichen |
| A2 | `Ansichten/BestellzettelView.swift` 514 `KaufView.vorbelegen` · Feld 483 | Kauf-Fenster | nur `konzert.preis` ✗ | `preisJe` ?? Listenpreis |
| A3 | `BestellzettelView.swift` 143–145 `preisVorschlag` · Feld 166 | Bestellzettel | `konzert.preis` ✗ | `preisJe` ?? Listenpreis |
| A4 | `MeinTicketView.swift` 239 | „Hol mir selbst eins“ | `konzert.preis` | richtig |
| A5 | `Ansichten/NeuView.swift` 500 · `Daten/Entwurf.swift` 47–51 | Neues Konzert mit „Hab schon ein Ticket“ | Preis wird nicht weitergegeben | Formular-Preis als `preis` in den `gekauft`-Aufruf mitgeben |
| A6 | `Daten/Aktionen.swift` 38 `guard laeuft == nil else { return nil }` | jede Aktion | – | läuft gerade etwas, wird `mein_preis` **still verworfen** → warten statt verwerfen |
| S1 | `supabase/functions/konzerte/index.ts` 433–492 `gekauft` | Preis aus dem Kauf-Fenster | – | ist der Käufer dabei (eigenes Ticket oder frei): **`preis_je` des Käufers = Preis** |
| S2 | `index.ts` 557–588 `bestellt` | Preis beim „Bestellt“ | – | ebenso `preis_je` des Bestellers setzen (im Entwurf in `konzert_bestellt` enthalten) |
| S3 | `index.ts` 1018–1027 `mein_preis` | nur `preis_je` | – | optional `listenpreis: true` → auch `konzerte.preis` |

Freigeben (`1 freigeben`) fragt keinen Preis ab und braucht keinen: wer ein freies Ticket nimmt, zahlt `preis_je` des Abgebers (DB-Funktion `konzert_tickets_nehmen`). Mit S1 klappt das ab jetzt auch nach dem Kauf-Fenster.

### Empfehlung (eine Regel, Bild d)
- **Preis wird einmal abgefragt – dort, wo gekauft wird** (Kauf-Fenster oder „Bestellt“). Danach steht er als „Preis je Ticket“ auf der Konzertseite, vorbelegt und änderbar. Freigeben und Weitergeben fragen nie.
- **Wer einen eigenen Preis hat, sieht überall seinen Preis**; den Listenpreis sehen alle anderen und man selbst nur, solange man keinen eigenen hat.
- **Haken „Auch als Konzertpreis für alle“** direkt unter dem Preisfeld. Vorausgewählt, wenn noch kein Listenpreis da ist oder wenn der Besteller bzw. der Ersteller kauft; sonst angeboten, aber nicht angehakt. Damit entfällt der Umweg über „Bearbeiten“.
- Warum nicht einfach den Konzertpreis überschreiben? Gebühren und Rabatte unterscheiden sich je Kauf (Dice vs. Kasse). Der eigene Preis gehört in die Abrechnung. Den Listenpreis stellt man bewusst um, mit dem Haken.
- Aufwand: Server S1–S3 klein · Web W1–W3, W6 klein · App A1–A3, A5, A6 klein bis mittel. Kann vor #389 als eigenes kleines Paket raus.

---

## 2 · Konzept „Bestellt mit Teilmenge“ (#389)

### Ablauf aus Nutzersicht
1. **GW** bestellt für alle, 8 brauchen ein Ticket, der Anbieter gibt nur 4 je Bestellung.
2. GW tippt wie heute „Bestellt – prüfen …“. Neu im Prüfen-Kasten: **„Wie viele hast du bekommen? − 4 + von 8“** (vorbelegt mit allen, also 8 → heutiger Ablauf bleibt gleich, wenn alles klappt).
3. Darunter die **Vorschau** als Monogramme: **Bekommen** (Tinte gefüllt) · **Noch offen** (Tinte-Ring). Vergabe: GW zuerst, dann in der Reihenfolge der Meldung. Wer Begleitung hat, bekommt seine Tickets nur zusammen; passt die Person nicht mehr hinein, kommt der Nächste, der noch passt (MI ×2 passt nicht mehr → JK). **Tauschen:** eins oben antippen (wird Petrol), dann eins unten antippen. (Bild a)
4. „Stimmt – 4 bestellt melden“. Der Zettel bekommt den Stempel **„4 bestellt“**, darunter ein gestrichelter Zettel **„Noch offen · 4 Tickets“** mit **„Ich bestell den Rest ›“**. (Bild b)
5. Die Offenen bekommen eine Mitteilung: **„GW hat 4 von 8 bestellt – du bist noch offen.“** Auf der Startseite steht oben der Streifen **„Noch offen“**, in der Liste der Sticker **„Wer bestellt den Rest?“**. (Bilder c, c2)
6. Irgendwer aus der Gruppe (auch ein Offener) tippt **„Ich bestell den Rest ›“**. Er wird Besteller der Offenen, mit eigenem Kauf-Link, eigenem „Bestellt“ (wieder mit Teilmenge möglich) und eigenem „Keine Tickets bekommen“. Die Abrechnung geht an den, der gekauft hat.
7. Ist niemand mehr offen, ist der Stand „Bestellt“ wie heute.

Personalisierte Tickets: kein Namensfeld. Höchstens der vorhandene Satz „Personalisiertes Ticket? Namensänderung beim Ticketanbieter prüfen.“ beim Rest-Besteller, falls Georges ihn dort will (sonst weglassen).

### Datenmodell (so klein wie möglich) – Datei `schema-entwurf.sql`
- **Neu: `konzert_leute.gemeldet_am`** (Zeitpunkt). Gesetzt, wenn jemand zum ersten Mal „Bestellt mir eins mit“ wählt. Gelöscht, wenn er sich selbst zurückzieht (Nein, Vielleicht, Ticket-Angabe leer oder „selbst“) oder selbst kauft. Bleibt, wenn der Besteller ihm ein Ticket gibt, damit ein „Bestellt zurücknehmen“ die alte Reihenfolge wiederherstellt. Gepflegt von einem **Trigger**, also gleich für Web, App und Server.
- **Altfälle:** Wer heute schon auf einem Zettel steht, wird nach `geaendert_am` eingereiht (beste vorhandene Näherung), bei Gleichstand nach Kürzel. Der Besteller kann in der Vorschau tauschen.
- **`bestell_stand` bekommt den Wert `teilweise`.** Keine neue Tabelle: `besteller` = wer gerade dran ist (bzw. zuletzt), `gekauft_von` + `von` bleiben je Person stehen. Zettel je Besteller = seine eigene Zeile + alle mit `von = gekauft_von = er`.
- **Zustände:** offen → (Bestellt, alle) → bestellt · offen → (Bestellt mit Teilmenge) → teilweise → (Ich bestell den Rest) → offen (neuer Besteller) → … · Rest-Runde „Keine bekommen“ → teilweise.
- Im lokalen Test-Postgres durchgespielt (8 Leute, 4 bekommen, Rest scheitert, Rest klappt mit 1 frei, Rücknahme): Ergebnis wie oben. Auf Supabase ist **nichts** eingespielt.

### Serverfunktion `Konzerte` (Änderungen)
| Aktion | Neu | atomar |
|---|---|---|
| `bestellt` | zusätzlich `bekommen`, `fuer` (getauschte Liste), `listenpreis`; ruft DB-Funktion `konzert_bestellt` → Antwort `info: { stand, bekommen, offen, frei }`. Ohne `bekommen` = alle (alte App-/Web-Stände laufen weiter) | ja, eine DB-Funktion mit Sperre auf Konzert + Zettel |
| `rest_uebernehmen` **(neu)** | `{ konzert_id, frist? }` → `besteller = ich`, Stand `offen`; nur wenn Stand `teilweise` | ja, ein bedingter Befehl – zwei gleichzeitig: einer bekommt 409 `rest_schon_vergeben` |
| `nicht_bekommen` | DB-Funktion `konzert_nicht_bekommen`: erste Runde wie heute, Rest-Runde nur zurück auf `teilweise` | ja |
| `bestellt_zurueck` | DB-Funktion `konzert_bestellt_zurueck`: auch bei `teilweise`, nur eigene Runde, solange niemand bezahlt hat und niemand den Rest übernommen hat | ja |
| `bestellen_weg` | in der Rest-Runde zurück auf `teilweise` statt leer | bedingter Befehl |
| `teilnahme` | „mit“ auch bei `teilweise` erlaubt (stellt sich hinten an); bei `bestellt` weiter 409 `bestellung_raus` | – |
| `gekauft` / `mein_preis` | Preis-Befund S1/S3 | – |
| `laden` | `gemeldet_am` für Zeilen mit „mit“ mitschicken | – |
Neue Fehlercodes: `rest_schon_vergeben`, `zu_wenig_fuer_dich`, `zu_viele`, `fuer_ungueltig`, `fuer_passt_nicht`, `frei_nicht_moeglich` (Web `en.js`, App `LiveModelle.swift` 125 + Texte).

### Mitteilungen (`konzert-push`, kein neuer Typ – die Funktion liest die Fakten wie heute aus der DB)
- `bestellt` bei Stand `teilweise`: an die **Offenen**: „Noch offen: ‹Band›“ / „GW hat 4 von 8 bestellt – du bist noch offen.“ · an die **Bekommenen**: „Tickets da: ‹Band›“ / „GW hat dein Ticket.“ Bei `bestellt` (alle) wie heute.
- `bestellung` nach `rest_uebernehmen` (Server erkennt die frühere Runde): an die Offenen: „TS bestellt den Rest: ‹Band›“ / „Du stehst drauf – TS meldet sich.“
- `nicht` in der Rest-Runde: an die Offenen: „Keine Tickets: ‹Band›“ / „TS hat keine bekommen – du bist weiter offen.“
- Web `meldePush` (index.html 533–545) und App `ereignisTyp` (Aktionen.swift 101–115): `rest_uebernehmen` → `bestellung`.

### Randfälle
- **Besteller hat schon Tickets:** braucht selbst keins; seine Plätze zählen nicht. Mehr bekommen als nötig → frei auf seiner eigenen Zeile; hat ein anderer sein Ticket gekauft, geht „frei“ nicht (`frei_nicht_moeglich`, er trägt die übrigen dann über „Tickets für andere gekauft …“ ein).
- **Absage nach Teil-Bestellt:** Wer schon ein Ticket hat und absagt: wie heute, das Ticket wird frei, Geld an den Eigentümer. Die Offenen sehen das freie Ticket oben und können es nehmen. Wer noch offen ist und absagt, fällt aus der Reihe und vom Rest-Zettel.
- **„Nicht bekommen“ beim zweiten Besteller:** nur seine Runde scheitert, Stand zurück auf `teilweise`, die Offenen behalten ihren Platz, „Ich bestell den Rest“ erscheint wieder.
- **Mehr bekommen als nötig:** Übrige → frei beim Besteller, wie heute „Extra“. Passt am Ende nur eine Begleitung nicht, bleibt ein einzelnes Ticket frei beim Besteller.
- **Zettel-Summe je Besteller:** Jeder Zettel zählt nur seine Runde (eigene Plätze + seine Leute + seine freien). Die Summe bleibt beim Weitergeben wie heute.
- **Frist:** gilt für die laufende Runde. Bei Teil-Bestellt wird sie geleert, der Rest-Besteller kann eine neue setzen.
- **Vielleicht-Leute:** stehen nicht auf dem Zettel und haben keinen Platz in der Reihe; erst „Ja“ + „Bestellt mir eins mit“ reiht sie ein.
- **Neue Anmeldung nach Teil-Bestellt:** geht (stellt sich hinten an, landet auf dem Rest-Zettel). Nach vollem „Bestellt“ bleibt es wie heute („frag nach einem freien Ticket“), siehe Frage 1.
- **Rücknahme:** GW kann „Bestellt“ zurücknehmen, solange niemand bezahlt hat und der Rest noch nicht übernommen ist; danach einzeln in der Abrechnung (wie heute).
- **Alte App-Stände (1.2):** kennen `teilweise` nicht und zeigen dann den offenen Zettel. Darum Web + App 1.3 gleichzeitig ausliefern; der Server erzeugt `teilweise` nur, wenn `bekommen` mitkommt.

### App und Web gleich – betroffene Stellen
**Web** `konzerte/index.html`: `bestellListe`/`bestellOffen` 1233–1234 (Reihenfolge), `bestellBlock` 1253–1333 (Prüfen mit Teilmenge + Vorschau + Tauschen, Stempel „n bestellt“, Rest-Zettel), `rowHtml` 1218–1219 (Sticker „Wer bestellt den Rest?“), `viewListe` 1176–1183 (Streifen „Noch offen“), `ticketGross` 1516–1527 (Optionen bei `teilweise`), Handler `bestellpruef`/`bestelltok`/`bestellzurueck`/`nichtbekommen` ~2081–2100 + neu `restuebernehmen`, `meldePush` 533–545, Preis W1–W3, W6; `konzerte/en.js` (Texte EN). Tests: `tests/` + `mopr/tools/konzerte-tests/` (neu k21).
**App** `ios/Konzerte`: `Daten/Modelle.swift` (Person `gemeldetAm`), `Daten/Rechnen.swift` 6–61 (Liste, Zettel je Besteller, Vergabe-Vorschau), `Daten/Neues.swift` 114–135 (Streifen, Sticker), `Daten/Aktionen.swift` 101–115, 271–300 (`bestellt(bekommen:fuer:listenpreis:)`, `restUebernehmen`, Fehler), `Daten/LiveModelle.swift` 125, `Ansichten/BestellzettelView.swift` (Prüfen, Vorschau, Rest-Zettel, Kauf-Fenster A2/A3), `Ansichten/MeinTicketView.swift` 32–34, 151, 335 (Stand `teilweise`), PreisZeile A1, `Ansichten/ListeView.swift` 584, `Ansichten/ListeHinweise.swift`, `Daten/StubKonzerte.swift` + `StubServer.swift` (Tests), `Resources/Localizable.xcstrings` (DE/EN).

### Umfang (grob)
| Teil | Aufwand |
|---|---|
| SQL (Spalte, Trigger, 3 Funktionen) | 0,5 Tag inkl. Test |
| Serverfunktion + Push | 0,5–1 Tag |
| Web | 1–1,5 Tage |
| App (inkl. Stub-Server, Tests, Texte DE/EN) | 1,5–2 Tage |
| Preis-Paket (vorab möglich) | 0,5–1 Tag Web + App + Server |
Zusammen etwa **4–5 Arbeitstage** für Hilfs-Agenten, plus Test durch Georges. Kosten: keine neuen Dienste.

### Offene Fragen an Georges (max. 3)
1. **Spät-Anmelder nach vollem „Bestellt“:** Sollen sie sich auch dann mit „Bestellt mir eins mit“ melden können? Dann entsteht ein neuer Rest mit „Ich bestell den Rest“. Empfehlung: ja, dann gibt es nur noch einen Weg. Bisher: „frag nach einem freien Ticket“.
2. **Wer darf „Ich bestell den Rest“?** Empfehlung: alle mit „Ja“ (auch die Offenen und GW selbst für eine zweite Bestellung). Alternative: nur die Offenen.
3. **Preis-Haken:** Soll der Haken „Auch als Konzertpreis für alle“ für Käufer, die weder Besteller noch Ersteller sind, überhaupt erscheinen (nicht angehakt)? Oder nur, wenn noch kein Listenpreis da ist? Empfehlung: anzeigen, nicht angehakt.
