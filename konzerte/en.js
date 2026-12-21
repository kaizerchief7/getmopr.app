/* Konzerte – Englisch für Gruppen mit sprache = "en" (Konto Etappe 4, Zweig konto-web)
   Die Seite selbst bleibt deutsch geschrieben (deutsche Texte unverändert). Ist die Gruppe englisch, übersetzt diese Datei
   nach jedem Zeichnen die sichtbaren Texte (Text, Platzhalter, aria-label, title, Meldungen, Rückfragen).
   Szene-Wörter laut konzerte.md: On Tour · Been there (Waren wir) · Line-up · Support/Headliner · Doors · Guestlist ·
   Pinboard (Pinnwand) · Ticket. Gruppennamen, Bands, Orte und Kürzel werden nie übersetzt (Elemente mit translate="no").
   Stufe 1: Liste, Konzert, Mein Ticket, Bestellzettel, Kauf, Abrechnung, Meins, Formular, häufige Meldungen.
   Seltenes bleibt vorerst deutsch (PIN-Ansichten gibt es nur in der deutschen Bestandsgruppe). */
(function () {
  "use strict";
  var W = {
    // Liste
    "in der großen Stadt": "in the big city",
    "On Tour": "On Tour", "Waren wir": "Been there", "Nur meine": "Only mine", "Suchen": "Search",
    "Suchen: Band, Ort, Kürzel, Jahr": "Search: band, venue, initials, year",
    "Ticket": "Ticket", "Ja": "Yes", "Vielleicht": "Maybe", "Nein": "No", "+ Eintragen": "+ Add",
    "Konzert eintragen": "Add concert", "Freie Tickets": "Spare tickets", "Sammelbestellung": "Group order",
    "Neu:": "New:", "Alle gesehen": "All seen", "Heute": "Today", "Ausverkauft": "Sold out", "Verschoben": "Postponed",
    "Termin offen": "Date TBA", "Verschoben · Termin offen": "Postponed · date TBA", "Verschoben – neuer Termin offen": "Postponed – new date TBA",
    "Festival": "Festival", "Nur Tipp": "Just a tip", "Wer hat Lust?": "Who's in?", "Wer bestellt?": "Who's ordering?",
    "Bestellt": "Ordered", "Bestellt ✓": "Ordered ✓", "WAR DABEI": "WAS THERE", "NIEMAND": "NO ONE", "War dabei": "Was there", "War nicht dabei": "Wasn't there",
    "Wir zusammen": "All of us", "Ich": "Me", "Noch nichts hier.": "Nothing here yet.", "Nichts gefunden.": "Nothing found.",
    "Suche auch in älteren Konzerten …": "Also searching older concerts …", "Lädt ältere Konzerte …": "Loading older concerts …",
    "Link an Freunde schicken": "Send link to friends", "Aktualisieren": "Refresh", "Datenschutz": "Privacy", "powered by": "powered by",
    "Mein Bereich: Abrechnung und Statistik": "My area: settle-up and stats",
    "Wie sollen dich die anderen nennen?": "What should the others call you?", "Später": "Later", "Speichern": "Save",
    "Tipp:": "Tip:", "Teilen": "Share", "„Zum Home-Bildschirm“": "“Add to Home Screen”", "OK": "OK", "Lade …": "Loading …",
    // Konzert
    "‹ Alle": "‹ All", "Senden": "Send", "Bearbeiten": "Edit", "An die Gruppe senden": "Send to the group", "Mehr": "More",
    "Line-up": "Line-up", "Headliner": "Headliner", "Support": "Support", "Doors": "Doors", "Beginn": "Start",
    "Setlist": "Setlist", "Setlists: setlist.fm": "Setlists: setlist.fm", "Anfahrt ›": "Directions ›",
    "Mein Ticket": "My ticket", "Gehst du hin?": "Are you going?", "Warst du da?": "Were you there?", "Dein Ticket": "Your ticket", "Noch kein Ticket": "No ticket yet",
    "Ich bestell für alle": "I'll order for everyone", "Bestellt mir eins mit": "Order one for me", "Hol mir selbst eins": "I'll get my own",
    "Hab schon eins": "Got one already", "Ich bestell für alle ›": "I'll order for everyone ›", "Wer für alle bestellt, nimmt dich mit.": "Whoever orders for everyone takes you along.",
    "Dein Zeichen in der Guestlist": "Your sign in the guestlist", "Gehst du hin? und Ticket": "Are you going? and ticket",
    "Ticket zurücknehmen? Du bleibst dabei, nur ohne Ticket.": "Undo ticket? You stay in, just without a ticket.",
    "Übernommene Tickets gibst du unter „Meins“ zurück.": "Give back taken-over tickets under “Mine”.",
    "Du hast Tickets für andere eingetragen – erst unter „Tickets für andere gekauft …“ ändern.": "You entered tickets for others – change that first under “Bought tickets for others …”.",
    "Du hast für alle bestellt – zurücknehmen geht am Bestellzettel.": "You ordered for everyone – undo it on the order slip.", "Meine Tickets": "My tickets", "Wer kommt mit?": "Who's coming along?", "nur du": "only you",
    "Gekauft bei": "Bought at", "Preis je Ticket": "Price per ticket", "Fertig": "Done", "Ändern": "Change",
    "1 freigeben": "Release 1", "1 zurückholen": "Take 1 back", "Tickets ›": "Tickets ›", "Tickets": "Tickets",
    "Guestlist": "Guestlist", "Pinnwand": "Pinboard", "Reinhören": "Listen", "Kalender": "Calendar", "Austragen": "Remove me",
    "Nehm ich": "I'll take it", "Tickets für andere gekauft …": "Bought tickets for others …", "Bestellzettel": "Order slip",
    "Zu bestellen": "To order", "Noch offen": "Still open", "Fragen": "Ask", "Du bestellst für alle": "You're ordering for everyone",
    "Doch nicht bestellen": "Don't order after all", "Keine Tickets bekommen": "Didn't get tickets", "Bitte prüfen": "Please check",
    "Stimmt – Bestellt melden": "Correct – report ordered", "Versehen? „Bestellt“ zurücknehmen": "Mistake? Undo “Ordered”",
    "Gruppe Bescheid geben": "Tell the group", "Noch niemand will mitbestellen.": "Nobody wants to join the order yet.",
    "Noch niemand – bisher nur ein Tipp.": "Nobody yet – just a tip so far.", "Niemand eingetragen – wer da war, oben „War dabei“ wählen.": "No one's added themselves – if you went, pick “Was there” above.", "zu vergeben": "up for grabs", "Frei": "Spare",
    "+ Notiz – Treffpunkt, Idee …": "+ Note – meeting point, idea …", "Löschen": "Delete", "Konzert löschen": "Delete concert",
    "Zusatz": "Extra", "Begleitung (ohne App)": "Plus-one (no app)", "+ Begleitung": "+ plus-one",
    // Kauf
    "Tickets gekauft": "Tickets bought", "‹ Abbrechen": "‹ Cancel", "Abbrechen": "Cancel",
    "Für wen? (dich selbst mit antippen)": "For whom? (tap yourself too)", "Übrige Tickets (frei)": "Leftover tickets (spare)",
    "Preis pro Ticket in €": "Price per ticket in €", "Extra (werden „frei“)": "Extra (become “spare”)", "‹ Zurück zum Zettel": "‹ Back to the slip",
    // Formular
    "Neues Konzert": "New concert", "Band *": "Band *", "Datum *": "Date *", "Ort": "Venue", "Preis": "Price", "Link": "Link", "Foto": "Photo",
    "Ticket-Link (optional)": "Ticket link (optional)", "Vorverkauf ab": "Presale from", "Konzert speichern": "Save concert",
    "Festival anlegen": "Create festival", "Festival speichern": "Save festival", "Änderungen speichern": "Save changes",
    "+ Support": "+ Support", "Link hier einsetzen": "Paste link here", "Übernehmen": "Apply", "Suche ↗": "Search ↗",
    "Einfügen": "Paste", "Auslesen": "Read", "Link oder Text einfügen …": "Paste link or text …", "Einfügen: Link oder Text": "Paste: link or text",
    "Link, Text von der Ticketseite oder Bestätigungsmail einfügen.": "Paste a link, text from the ticket page or the confirmation e-mail.",
    "Der Shop lässt keine Vorschau zu.": "The shop doesn't allow a preview.", "Auf der Seite stehen keine lesbaren Termine.": "No readable dates on that page.",
    "Der Link bleibt als Ticket-Link. Datum und Ort: Text von der Ticketseite oben einfügen oder Screenshot wählen.": "The link stays as ticket link. Date and venue: paste text from the ticket page above or choose a screenshot.",
    "Screenshot wählen": "Choose screenshot",
    "Wie geht das? ›": "How does it work? ›", "Links zu Tickets, Anfahrt und Setlists entstehen automatisch.": "Links to tickets, directions and setlists are created automatically.",
    "Tippen – bekannte Orte erscheinen": "Type – known venues appear", "Tour, bestuhlt …": "Tour, seated …", "z. B. 34 €": "e.g. €34",
    "Vorschläge": "Suggestions", "Von *": "From *", "Bis": "To", "Tag": "Day", "Stage": "Stage", "Hinzufügen": "Add",
    "Alles als Festival übernehmen": "Take everything as a festival", "Mitbestellen bis (optional)": "Join order until (optional)",
    "Neuer Termin: Datum oben ändern und den Haken herausnehmen.": "New date: change the date above and untick the box.",
    // Meins
    "Kürzel wechseln": "Switch initials", "Dein Name für die anderen": "Your name for the others", "Vorname oder Spitzname": "First name or nickname",
    "Steht in Sätzen wie „Andi, bestell mir eins mit“. Dein Kürzel bleibt.": "Used in sentences like “Andi, get me one too”. Your initials stay.",
    "Abrechnung": "Settle-up", "Alles abgerechnet ✓": "All settled ✓", "Bezahlt · erhalten?": "Paid · received?", "Bezahlt · übergeben?": "Paid · handed over?",
    "✓ Bezahlt · erhalten": "✓ Paid · received", "✓ erledigt": "✓ done",
    "Geld erhalten?": "Money received?", "Bezahlt · Ticket erhalten?": "Paid · got the ticket?", "✓ Bezahlt · Ticket erhalten": "✓ Paid · got the ticket",
    "Wieder auf offen setzen?": "Set back to open?", "Erledigt – antippen, um wieder auf offen zu setzen": "Done – tap to set back to open", "zurücknehmen": "undo", "zurückgeben": "give back",
    "Betrag eintragen": "Enter amount", "Betrag ändern": "Change amount", "Betrag offen": "Amount open", "Betrag noch offen": "Amount still open",
    "Mitteilungen aufs Handy": "Notifications on your phone", "Mitteilungen einschalten": "Turn on notifications", "Alles": "Everything",
    "Nur Absagen & freie Tickets": "Only cancellations & spare tickets", "Test schicken": "Send test", "Ausschalten": "Turn off", "✓ An": "✓ On",
    "Mein Musikdienst zum Reinhören": "My music service for listening", "Gilt nur auf diesem Handy.": "Only on this phone.",
    "Statistik": "Stats", "Konzerte insgesamt": "concerts in total", "stehen noch an": "still to come", "für Tickets": "on tickets",
    "Lieblingsorte:": "Favourite venues:", "Am öftesten mit:": "Most often with:", "Gerade nicht erreichbar.": "Not reachable right now.",
    "Gerade nicht erreichbar – bitte später nochmal.": "Not reachable right now – please try again later.",
    "Dein Name auf setlist.fm": "Your name on setlist.fm", "Verbinden": "Connect", "✓ Verbunden": "✓ Connected", "Jetzt abgleichen": "Sync now", "Trennen": "Disconnect",
    "Bekomme eine Mitteilung, wenn jemand ein Konzert einträgt, absagt, ein Ticket abgibt oder eine Notiz schreibt – mit roter Zahl am Symbol. Deine eigenen Einträge meldet es dir nicht.":
      "Get a notification when someone adds a concert, cancels, gives away a ticket or writes a note – with a red badge on the icon. Your own entries aren't reported to you.",
    "Holt alle Konzerte, die du auf setlist.fm als besucht oder vorgemerkt hast. Danach schaut die Seite einmal am Tag nach neuen. Andersrum geht es nicht: setlist.fm lässt von außen nichts eintragen. Dafür führt bei jedem Konzert ein Link direkt zur Setlist.":
      "Fetches all concerts you marked as attended or planned on setlist.fm, then checks for new ones once a day. It doesn't work the other way round: setlist.fm doesn't allow outside entries. Instead every concert links straight to its setlist.",
    "Was du hier selbst änderst, bleibt so. Trennen lässt die geholten Konzerte stehen.": "What you change here yourself stays. Disconnecting keeps the fetched concerts.",
    // Meldungen (toast) und Rückfragen (confirm)
    "Aktuell.": "Up to date.", "Gespeichert.": "Saved.", "Gelöscht.": "Deleted.", "Zurückgenommen.": "Undone.", "Zurückgegeben.": "Given back.",
    "Gemerkt – sieht nur du.": "Noted – only you can see it.", "Text kopiert – jetzt in Signal einfügen.": "Text copied – now paste it into Signal.",
    "Gespeichert. Oben „Senden“ – dann wissen alle Bescheid.": "Saved. Tap “Send” at the top so everyone knows.",
    "Konzert wirklich löschen? Das gilt für alle.": "Really delete this concert? It's gone for everyone.", "Notiz löschen?": "Delete note?",
    "Eingaben verwerfen?": "Discard your input?", "Erst die Band eintippen.": "Type the band first.", "Bitte noch Band und Datum eintragen.": "Please enter band and date.",
    "Der Ticket-Link muss mit https:// beginnen.": "The ticket link must start with https://.", "Kauf zurückgenommen.": "Purchase undone.",
    "Bitte antippen, für wen du gekauft hast.": "Please tap who you bought for.", "Mitteilungen sind aus.": "Notifications are off.",
    "Gerade keine Verbindung – du siehst den letzten Stand.": "No connection right now – you're seeing the last state.",
    "Hat nicht geklappt": "That didn't work", "Bitte nochmal versuchen.": "Please try again.", "Lese das Bild …": "Reading the image …",
    "Zurückgenommen – der Bestellzettel ist wieder offen.": "Undone – the order slip is open again.",
    "Du bestellst. Die anderen bekommen Bescheid.": "You're ordering. The others will be told.",
    "Gerade keine Verbindung.": "No connection right now.", "Nochmal versuchen": "Try again"
    // „Konzerte“ als Titel/Marke bleibt (wie der Name auf dem Home-Bildschirm)
  };
  // Muster für zusammengesetzte Texte (Zahlen, Namen, Datum)
  var R = [
    [/^(\d+) Konzerte? ([▾▸])$/, function (m, n, p) { return n + (n === "1" ? " concert " : " concerts ") + p; }],
    [/^(\d+) Konzerte?$/, function (m, n) { return n + (n === "1" ? " concert" : " concerts"); }],
    [/^· (\d+) Konzerte? seit (\d{4})$/, function (m, n, y) { return "· " + n + (n === "1" ? " concert" : " concerts") + " since " + y; }],
    [/^Konzerte (\d{4})$/, "concerts in $1"],
    [/^(\d+) Tickets? frei$/, function (m, n) { return n + (n === "1" ? " spare ticket" : " spare tickets"); }],
    [/^(.+) hat (\d+) Tickets? frei$/, function (m, w, n) { return w + " has " + n + (n === "1" ? " spare ticket" : " spare tickets"); }],
    [/^(\d+) dabei · (\d+) Tickets?$/, function (m, a, n) { return a + " going · " + n + (n === "1" ? " ticket" : " tickets"); }],
    [/^(\d+) Tickets$/, "$1 tickets"],
    [/^(\d+) frei$/, "$1 spare"], [/^\+(\d+) Begleitung(en)?$/, "+$1 plus-one"],
    // Datum englisch: „29. Mar“ → „Mar 29“, „13. Dec 26“ → „Dec 13 26“, „· 3. Oct“ → „· Oct 3“ (Monatsnamen tauscht an() schon)
    [/^(· )?(\d{1,2})\. (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b(.*)$/, function (m, v, d, mo, rest) { return (v || "") + mo + " " + d + rest.replace(/^ (\d\d)\b/, " ’$1").replace(/ · du$/, " · you"); }],
    // Datumsspalte der Liste: „Apr 27“ = April 2027 → „Apr ’27“ (sonst liest man „27. April“)
    [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d\d)$/, "$1 ’$2"],
    [/^(\d+) dabei$/, "$1 going"], [/^(\d+) vielleicht$/, "$1 maybe"], [/^(\d+) von (\d+) Tickets$/, "$1 of $2 tickets"],
    [/^Meins \((.+)\)$/, "Mine ($1)"], [/^Heute · (.+)$/, "Today · $1"], [/^(.+) · du$/, "$1 · you"],
    [/^(\S{1,4}) bestellt$/, "$1 is ordering"], [/^(.+) bestellt · (.+)$/, "$1 is ordering · $2"],
    [/^Du überweist (\S+) (.+)$/, "You transfer $2 to $1"], [/^(\S+) überweist dir (.+)$/, "$1 transfers $2 to you"],
    [/^schuldest (.+)$/, "you owe $1"], [/^(.+), bestell mir eins mit$/, "$1, order one for me"], [/^(.+) hat dein Ticket gekauft – zurücknehmen kann nur (.+)\.$/, "$1 bought your ticket – only $2 can undo it."], [/^bekommst (.+)$/, "you get $1"],
    [/^Gezählt wird, wo du auf Fix oder Geplant standest(?: – seit (.+))?\.$/, function (m, s) { return "Counted where you were down as going" + (s ? " – since " + s : "") + "."; }],
    [/^(.+) Bitte nochmal versuchen\.$/, function (m, a) { return tr(a) + " Please try again."; }],
    [/^Hallo (.+)!$/, "Hi $1!"]
  ];
  var MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MON_DE = null, WD_DE = null;
  var TEIL = { "Ja": "Yes", "Vielleicht": "Maybe", "kann nicht": "can't", "Ticket": "Ticket", "braucht Ticket": "needs ticket", "war dabei": "was there", "Ja · Ticket": "Yes · Ticket" };

  function eins(k) {
    if (Object.prototype.hasOwnProperty.call(W, k)) return W[k];
    for (var i = 0; i < R.length; i++) if (R[i][0].test(k)) return k.replace(R[i][0], R[i][1]);
    return null;
  }
  function tr(s) {
    if (!s) return s;
    var k = String(s).trim(); if (!k) return s;
    var x = eins(k);
    // Guestlist & Co.: „Ja · Ticket · +2 · 1 frei“ – Teile einzeln
    if (x === null && k.indexOf(" · ") > 0) {
      var teile = k.split(" · "), neu = false;
      teile = teile.map(function (p) { var y = Object.prototype.hasOwnProperty.call(TEIL, p) ? TEIL[p] : eins(p); if (y !== null) { neu = true; return y; } return p; });
      if (neu) x = teile.join(" · ");
    }
    // mehrzeilige Meldungen
    if (x === null && k.indexOf("\n") > 0) { var z = k.split("\n").map(function (l) { var y = eins(l.trim()); return y === null ? l : y; }); x = z.join("\n"); }
    if (x === null) return s;
    var lead = String(s).match(/^\s*/)[0], trail = String(s).match(/\s*$/)[0];
    return lead + x + trail;
  }
  function frei(n) {
    var e = n.nodeType === 1 ? n : n.parentNode;
    return !(e && e.closest && e.closest('[translate="no"],script,style,textarea'));
  }
  var ATTR = ["placeholder", "aria-label", "title"];
  function knoten(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (frei(root)) { var v = tr(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; } return; }
    if (root.nodeType !== 1 || !frei(root)) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (n) {
        if (n.nodeType === 1) return n.getAttribute("translate") === "no" || /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var n = root;
    do {
      if (n.nodeType === 3) { var t = tr(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
      else ATTR.forEach(function (a) { var v = n.getAttribute(a); if (v) { var t2 = tr(v); if (t2 !== v) n.setAttribute(a, t2); } });
    } while ((n = w.nextNode()));
  }
  var mo = null, aktiv = false, conf = window.confirm;
  function an(ja) {
    ja = !!ja;
    if (ja === aktiv) return;
    aktiv = ja;
    if (MON_DE === null && window.MON) { MON_DE = window.MON.slice(); WD_DE = window.WD.slice(); }
    if (ja) {
      if (window.MON) { window.MON.splice(0, 12, ...MON_EN); window.WD.splice(0, 7, ...WD_EN); }
      mo = new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(knoten); }); });
      mo.observe(document.body, { childList: true, subtree: true });
      knoten(document.body);
      window.confirm = function (m) { return conf.call(window, tr(m)); };
    } else {
      if (mo) mo.disconnect(); mo = null;
      if (MON_DE) { window.MON.splice(0, 12, ...MON_DE); window.WD.splice(0, 7, ...WD_DE); }
      window.confirm = conf;
    }
  }
  window.KTEN = { an: an, tr: tr, get aktiv() { return aktiv; } };
})();
