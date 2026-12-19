/* MOPR Desktop (Konzept 01.12.2026, Etappe D1; seit 19.12.2026 „Ein Desktop“ unter getmopr.app/app/, /werkstatt leitet hierher)
   SAMMLUNG · LAGER · EINRÄUMEN · WERKSTATT · KONZERTE – eine Anmeldung für Desktop, Konzerte und Beitreten (../sitzung.js, „mopr.auth“).
   KONZERTE: die Konzerte-Web-App (/konzerte/?rahmen=desktop) im Desktop-Rahmen, gleiche Sitzung, kein zweites Anmelden.
   LAGER: ganzer Raum mit allen Regalen (ein Zeichner), links Neuzugänge · Stapel · Fach · Suche („Wo steht sie?“).
   WERKSTATT: Räume, Regale, Kisten/Taschen/Koffer anlegen und einrichten; Aufbau aus Foto (bestehende Regal-Werkstatt).
   Gleiche Datenbank und Regeln wie die iPhone-App. Geschützt über die Zeilenregeln (jede Person sieht nur ihre Daten). */
(function () {
  "use strict";
  var SUPABASE_URL = "https://nazewbepsrjmvpkycymg.supabase.co";
  var SUPABASE_KEY = "sb_publishable_LmplLiX7PI3s5lvzhEL0xw_jw5P-pjt";
  var COLUMNS = "id, discogs_release_id, discogs_instance_id, artist, title, label, catno, year, country, format, cover_url, location_id, position, " +
    "condition_media, condition_sleeve, notes, created_at, genres, styles, favorite, tag_ids, matrix, purchased_at, purchase_price, " +
    "purchased_from, last_played_at, is_new, size_override, sort_genre";
  var VERSION = "Desktop-Testversion 19.12.2026";
  // Platten verschieben schreibt nur copies.location_id (+ is_new laut Neu-Regel); Heimatplatz setzt die Datenbank (copies_home_before)
  var LOC = "id, parent_id, name, kind, sort_order, grid_row, grid_col, grid_rows, grid_cols, capacity, kuerzel, aufbau, oberflaeche";
  // Eine Anmeldung (19.12.): gemeinsamer Sitzungsschlüssel mit Konzerte/Live; alte Sitzungen übernimmt ../sitzung.js beim Laden
  var SITZUNG = window.MOPRSitzung || { KEY: "mopr.auth", aufraeumen: function () {}, beobachten: function () {} };
  var sb = window.MOPR_SB || supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, storageKey: SITZUNG.KEY, autoRefreshToken: true }
  });
  var app = document.getElementById("app");
  var collator = new Intl.Collator("de", { numeric: true, sensitivity: "base" });
  var Z = window.MOPRZeichner, esc = Z.esc;
  // iPad & Co. (19.12.): Finger statt Maus → Zoom-Knöpfe/zwei Finger statt Mausrad, „Bereich bis hier“ statt Shift-Klick
  var FINGER = !!(window.matchMedia && matchMedia("(any-pointer: coarse)").matches);

  var W = {
    user: null, items: [], locations: {}, inbox: "Neuzugänge",
    bereich: load("bereich") || "sammlung", raum: load("raum") || null, quelle: load("quelle") || "neu", q: "", licht: null,
    sel: ladeJson("sel"), vb: null, meldung: "", busy: false, wahl: {}, ziel: null, undo: [], tags: {},
    login: { step: "mail", email: "", busy: false, error: "" }
  };

  function store(k, v) { try { localStorage.setItem("mopr.werk." + k, v); } catch (e) {} }
  function ladeJson(k) { try { return JSON.parse(localStorage.getItem("mopr.werk." + k) || "null"); } catch (e) { return null; } }
  function load(k) { try { return localStorage.getItem("mopr.werk." + k); } catch (e) { return null; } }
  function $(s) { return app.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(app.querySelectorAll(s)); }
  function cleanArtist(a) { return String(a || "").replace(/\s*\(\d+\)/g, ""); }
  // „bei den Neuzugängen“ – bei eigenem Namen in Anführungszeichen
  // Bestand ohne Fach (Go Georges 02.12. 14:34): Platten ohne Ort, die NICHT neu sind (z. B. Discogs-Import) – stehen irgendwo, Fach unbekannt.
  // Neuzugänge = ohne Ort UND neu. Keine Datenbank-Änderung: location_id = null bleibt, unterschieden wird über is_new (Neu-Regel #208).
  var BESTAND = "Bestand ohne Fach";
  function ohneFachText(i) { return i.is_new ? W.inbox : BESTAND; }
  function beiInbox() { return W.inbox === "Neuzugänge" ? "den Neuzugängen" : "„" + W.inbox + "“"; }
  function zahl(n) { return Number(n || 0).toLocaleString("de-DE"); }

  // ---------- Orte ----------
  function kinder(id) {
    return Object.values(W.locations).filter(function (l) { return (l.parent_id || null) === (id || null); })
      .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0) || collator.compare(a.name, b.name); });
  }
  function raeume() { return kinder(null).filter(function (l) { return l.kind === "room"; }); }
  function zeigtKuerzel() { return Object.values(W.locations).filter(function (l) { return l.kind === "shelf" || l.kind === "case"; }).length > 1; }
  function fachKurz(id) {
    var l = W.locations[id]; if (!l) return W.inbox;
    var p = W.locations[l.parent_id];
    if (l.kind === "compartment" && p && p.kuerzel && zeigtKuerzel()) return p.kuerzel + "·" + l.name;
    if (l.kind === "stack") return l.name + (p ? " · " + p.name : "");
    return l.name;
  }
  function raumVon(id) {
    var l = W.locations[id], n = 0;
    while (l && l.kind !== "room" && n++ < 10) l = W.locations[l.parent_id];
    return l && l.kind === "room" ? l.id : null;
  }
  function inhalt() {
    var m = {}; W.items.forEach(function (i) { var k = i.location_id || (i.is_new ? "neu" : "bestand"); (m[k] = m[k] || []).push(i); });
    Object.keys(m).forEach(function (k) { m[k].sort(function (a, b) { return collator.compare(sortName(a.artist), sortName(b.artist)) || collator.compare(a.title, b.title); }); });
    return m;
  }
  function sortName(a) { return String(a || "").replace(/\s*\(\d+\)$/, "").replace(/^(the|die|der|das)\s+/i, ""); }
  function unterbaum(id) { var out = [id]; kinder(id).forEach(function (k) { out = out.concat(unterbaum(k.id)); }); return out; }
  function plattenIn(id) { var ids = {}; unterbaum(id).forEach(function (x) { ids[x] = 1; }); return W.items.filter(function (i) { return ids[i.location_id]; }).length; }

  // ---------- Anmeldung (wie /app, gleiche Sitzung) ----------
  function renderLogin() {
    var L = W.login, body;
    if (L.step === "code") body = '<label for="code">Code aus der Mail an ' + esc(L.email) + '</label><input id="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456">' +
      '<button class="btn primary" id="go">Anmelden</button><p class="note"><button class="link" id="back">Andere E-Mail</button></p>';
    else body = '<label for="mail">E-Mail deines MOPR-Kontos</label><input id="mail" type="email" autocomplete="email" placeholder="du@beispiel.de" value="' + esc(L.email) + '">' +
      '<button class="btn primary" id="go">Code schicken</button><p class="note">Dieselbe Anmeldung wie in der iPhone-App – gilt auch für die Konzerte.</p>';
    app.innerHTML = '<div class="login"><div class="logo">M<span class="o"></span>PR</div><div class="claim">Von Vinyl-Sammlern für Vinyl-Sammler.</div><div class="card">' + body +
      (L.error ? '<p class="error">' + esc(L.error) + "</p>" : "") + '</div><p class="note">Testversion Desktop · <a href="../datenschutz.html">Datenschutz</a></p></div>';
    var input = $("#code") || $("#mail"); if (input) input.focus();
    $("#go").onclick = submitLogin;
    $$("input").forEach(function (el) { el.onkeydown = function (e) { if (e.key === "Enter") submitLogin(); }; });
    if ($("#back")) $("#back").onclick = function () { L.step = "mail"; L.error = ""; renderLogin(); };
  }
  async function submitLogin() {
    var L = W.login; L.error = "";
    try {
      if (L.step === "mail") {
        L.email = $("#mail").value.trim(); if (!L.email) throw new Error("Bitte E-Mail eingeben.");
        var r = await sb.auth.signInWithOtp({ email: L.email, options: { shouldCreateUser: false } }); if (r.error) throw r.error;
        L.step = "code";
      } else {
        var v = await sb.auth.verifyOtp({ email: L.email, token: $("#code").value.replace(/\s/g, ""), type: "email" }); if (v.error) throw v.error;
      }
    } catch (e) {
      var m = (e && e.message) || "";
      L.error = /not allowed|signup|not found/i.test(m) ? "Zu dieser E-Mail gibt es kein MOPR-Konto." : /expired|invalid/i.test(m) ? "Der Code stimmt nicht oder ist abgelaufen." : "Das hat nicht geklappt: " + m;
    }
    if (!W.user) renderLogin();
  }

  // ---------- Laden ----------
  async function loadAll(still) {
    if (!still) app.innerHTML = '<div class="boot"><span class="logo">M<span class="o"></span>PR</span></div>';
    var items = [], from = 0;
    for (;;) {
      var r = await sb.from("collection").select(COLUMNS).order("created_at", { ascending: true }).range(from, from + 999);
      if (r.error) { app.innerHTML = '<div class="login"><div class="card"><p>Die Sammlung konnte nicht geladen werden.</p><p class="muted">' + esc(r.error.message) + "</p></div></div>"; return; }
      items = items.concat(r.data); if (r.data.length < 1000) break; from += 1000;
    }
    W.items = items;
    await ladeOrte();
    var ein = await sb.from("nutzer_einstellungen").select("eingang_name").maybeSingle();
    W.inbox = (ein.data && ein.data.eingang_name) || "Neuzugänge";
    var so = await sb.from("artist_sort").select("artist, sort_as");   // „Sortiert unter“ wie in der App
    W.sortAs = {}; (so.data || []).forEach(function (x) { W.sortAs[String(x.artist).toLowerCase()] = x.sort_as; });
    if (!W.raum || !W.locations[W.raum]) W.raum = (raeume()[0] || {}).id || "unterwegs";
    var tg = await sb.from("tags").select("id, name, sort_order").order("sort_order");
    W.tags = {}; (tg.data || []).forEach(function (t) { W.tags[t.id] = t; });
    if (!still) {
      // Stand von vorher (02.12.: „sobald ich die Werkstatt verlasse, ist sie weg“) – nur übernehmen, was es noch gibt
      if (W.sel && W.sel.id && !W.locations[W.sel.id]) W.sel = null;
      if (W.sel && W.sel.parent && !W.locations[W.sel.parent]) W.sel = null;
      if (W.sel && W.sel.typ === "einraeumen") { W.sel = null; if (W.bereich === "werkstatt") W.bereich = "einraeumen"; }   // #310: Einräumen ist jetzt ein eigener Bereich
      if (["neu", "bestand"].indexOf(W.quelle) < 0 && String(W.quelle).slice(0, 3) !== "or:" && !W.locations[W.quelle]) W.quelle = "neu";
      try { var u = JSON.parse(sessionStorage.getItem("mopr.werk.undo." + W.user.id) || "[]"); if (Array.isArray(u)) W.undo = u; } catch (e) {}
      if (S.selected && !W.items.some(function (i) { return i.id === S.selected; })) S.selected = null;
    }
    await ladeDiscogs();
    await discogsRueckkehr();
    if (!still && !load("intro")) W.intro = true;
    render();
  }
  async function ladeOrte() {
    var l = await sb.from("locations").select(LOC);
    if (l.error) throw l.error;
    W.locations = {}; l.data.forEach(function (x) { W.locations[x.id] = x; });
    // Trennkarten wie in der App (sort_system je Regal, divider_group/divider_from je Fach) – getrennt, damit ein Fehler hier nichts blockiert
    var t = await sb.from("locations").select("id, sort_system, divider_group, divider_from");
    W.trennOk = !t.error;
    if (!t.error) t.data.forEach(function (x) { var o = W.locations[x.id]; if (o) { o.sort_system = x.sort_system; o.divider_group = x.divider_group; o.divider_from = x.divider_from; } });
  }

  // ---------- Rahmen ----------
  function render() {
    document.onkeydown = null;
    var fb = "mailto:hello@getmopr.app?subject=" + encodeURIComponent("MOPR Desktop – Feedback") + "&body=" + encodeURIComponent("\n\n\n—\n" + VERSION + " · Bereich: " + W.bereich + " · " + navigator.userAgent);
    app.innerHTML = '<div class="wk-shell">' +
      '<header class="top"><span class="logo">M<span class="o"></span>PR</span><nav class="tabs">' +
      tab("sammlung", "Sammlung") + tab("lager", "Lager") + tab("einraeumen", "Einräumen") + tab("werkstatt", "Werkstatt") + tab("konzerte", "Konzerte") + "</nav>" +
      '<div class="who"><span class="test">Testversion</span><button class="link" id="hilfe">Hilfe</button><a class="link" href="' + esc(fb) + '">Feedback</a>' +
      '<span class="mail" title="' + esc(W.user.email || "") + '">' + esc(W.user.email || "") + '</span><button class="btn" id="logout">Abmelden</button></div></header>' +
      '<div class="wk-main" id="main"></div>' +
      // Pflichtsatz Discogs (#173) – Cover kommen von Discogs
      '<footer class="legal">This application uses Discogs\' API but is not affiliated with, sponsored or endorsed by Discogs. \'Discogs\' is a trademark of Zink Media, LLC. · <a href="../datenschutz.html" target="_blank" rel="noopener">Datenschutz</a></footer>' +
      (W.meldung ? '<div class="wk-meldung" id="meldung">' + esc(W.meldung) + "</div>" : "") + (W.intro ? einfuehrung() : "") + "</div>";
    $("#logout").onclick = abmelden;
    $("#hilfe").onclick = function () { W.intro = true; render(); };
    $$("[data-bereich]").forEach(function (b) { b.onclick = function () { W.bereich = b.dataset.bereich; store("bereich", W.bereich); W.meldung = ""; render(); }; });
    if (W.bereich === "werkstatt") renderWerkstatt(); else if (W.bereich === "sammlung") renderSammlung(); else if (W.bereich === "einraeumen") renderEinraeumen();
    else if (W.bereich === "konzerte") renderKonzerte(); else renderLager();
    konzerteRahmen();
    // Stand merken: Auswahl in der Werkstatt, Quelle im Lager, Rückgängig der Sitzung (überlebt Neuladen im selben Tab)
    store("sel", JSON.stringify(W.sel || null)); store("quelle", W.quelle === "suche" ? "neu" : W.quelle);
    try { sessionStorage.setItem("mopr.werk.undo." + W.user.id, JSON.stringify(W.undo.slice(-20))); } catch (e) {}
    if (W.intro) introBinden();
    if (W.meldung) setTimeout(function () { var m = $("#meldung"); if (m) m.classList.add("weg"); }, 3500);
  }
  // ---------- KONZERTE (19.12., Stufe 1): die Konzerte-Web-App im Desktop-Rahmen ----------
  // Ein eigenes Fenster (iframe, gleiche Adresse getmopr.app) außerhalb von #app: bleibt beim Neuzeichnen und beim Reiterwechsel
  // erhalten (nur versteckt), damit Konzerte nicht jedes Mal neu lädt. Gleiche Sitzung „mopr.auth“ → kein zweites Anmelden.
  // Ohne Konzert-Gruppe zeigt die Konzerte-Seite selbst den Weg (Einladungslink bzw. „Einmal sichern“ am Handy).
  var KRAHMEN = null;
  function renderKonzerte() {
    $("#main").innerHTML = '<div class="kz-platz" id="kz-platz"><p class="muted">Konzerte werden geladen …</p></div>';
  }
  function konzerteRahmen() {
    var platz = W.bereich === "konzerte" && W.user ? $("#kz-platz") : null;
    if (!platz) { if (KRAHMEN) KRAHMEN.hidden = true; return; }
    if (!KRAHMEN) {
      KRAHMEN = document.createElement("iframe");
      KRAHMEN.className = "kz-rahmen"; KRAHMEN.title = "Konzerte";
      KRAHMEN.src = "../konzerte/?rahmen=desktop";
      document.body.appendChild(KRAHMEN);
    }
    KRAHMEN.hidden = false;
    konzerteLage();
  }
  function konzerteLage() {
    var platz = KRAHMEN && !KRAHMEN.hidden ? $("#kz-platz") : null; if (!platz) return;
    var r = platz.getBoundingClientRect();
    KRAHMEN.style.top = r.top + "px"; KRAHMEN.style.left = r.left + "px"; KRAHMEN.style.width = r.width + "px"; KRAHMEN.style.height = r.height + "px";
  }
  window.addEventListener("resize", konzerteLage);
  function konzerteWeg() { if (KRAHMEN) { KRAHMEN.remove(); KRAHMEN = null; } }

  // ---------- Abmelden: überall (Desktop, Konzerte, Beitreten teilen die Sitzung) – nur auf diesem Gerät ----------
  async function abmelden() {
    konzerteWeg();
    try { await sb.auth.signOut({ scope: "local" }); } catch (e) {}
    SITZUNG.aufraeumen(true);
    if (W.user) { W.user = null; W.items = []; W.login = { step: "mail", email: "", busy: false, error: "" }; renderLogin(); }
  }
  // In einem anderen Reiter oder im Konzerte-Rahmen ab- bzw. angemeldet → hier nachziehen
  SITZUNG.beobachten(function () {
    if (!W.user) return;
    konzerteWeg();
    W.user = null; W.items = []; W.login = { step: "mail", email: "", busy: false, error: "" };
    sb.auth.signOut({ scope: "local" }).catch(function () {});
    renderLogin();
  }, function () { if (!W.user) location.reload(); });

  function zuBereich(b) { W.bereich = b; store("bereich", b); W.meldung = W.meldung || ""; render(); }
  function tab(k, t) { return '<button class="tab' + (W.bereich === k ? " on" : "") + '" data-bereich="' + k + '">' + t + "</button>"; }
  function melden(t) { W.meldung = t; }

  // ---------- Einführung beim ersten Mal / Hilfe ----------
  function einfuehrung() {
    return '<div class="intro" id="intro"><div class="introkarte"><h2>So funktioniert der Desktop</h2>' +
      '<p class="muted">Am Schreibtisch richtest du ein, am iPhone hast du danach alles dabei. Gleiche Daten, gleiche Regeln.</p><ol class="introliste">' +
      "<li><b>Sammlung</b> – suchen, filtern, Tabelle oder Cover-Wand. „Im Lager zeigen“ zeigt das Fach.</li>" +
      "<li><b>Lager</b> – der Alltag: Platten links wählen (aus jedem Ort), rechts ein Fach anklicken, bestätigen. Oder hinziehen. Alles hat Rückgängig.</li>" +
      "<li><b>Einräumen</b> – einmal am Anfang: mit oder ohne Discogs bekommt jede Platte ihr Fach. Schritt für Schritt.</li>" +
      "<li><b>Werkstatt</b> – Räume, Regale, Kisten und Taschen anlegen, so wie sie bei dir stehen. Discogs verbinden.</li>" +
      "<li><b>Konzerte</b> – deine Konzertliste mit den Freunden, gleiche Anmeldung.</li></ol>" +
      '<p class="muted klein">Fehler oder Ideen: oben „Feedback“. Diese Hilfe findest du jederzeit oben unter „Hilfe“.</p>' +
      '<div class="reihe"><button class="btn primary" id="intro-ok">' + (raeume().length ? "Verstanden" : "Los geht’s: ersten Raum anlegen") + "</button></div></div></div>";
  }
  function introBinden() {
    $("#intro-ok").onclick = function () {
      W.intro = false; store("intro", "1");
      if (!raeume().length) { W.bereich = "werkstatt"; store("bereich", "werkstatt"); W.sel = { typ: "neuRaum" }; }
      render();
    };
    $("#intro").onclick = function (e) { if (e.target.id === "intro") { W.intro = false; store("intro", "1"); render(); } };
  }

  // =====================================================================
  // SAMMLUNG (02.12.: aus /app übernommen – ein Desktop statt zwei Seiten)
  // =====================================================================
  var S = ladeJson("samm") || {};
  S = { view: S.view === "wall" ? "wall" : "table", breiten: S.breiten || null, q: S.q || "", sort: S.sort || { key: "artist", dir: 1 },
    filter: Object.assign({ place: "", genre: "", style: "", size: "", tag: "" }, S.filter || {}), selected: S.selected || null };
  var TRACKS = {};
  function sMerken() { store("samm", JSON.stringify(S)); }
  function sGroesse(i) { var g = groesse(i); return g ? (g === "12" ? "LP" : FORMATNAME[g]) : ((i.format || "").split(",")[0] || "–"); }
  function sGenre(i) { var g = i.genres || []; return i.sort_genre && g.indexOf(i.sort_genre) >= 0 ? i.sort_genre : g[0] || ""; }
  function sStil(i) { return i.sort_genre || (i.styles || [])[0] || sGenre(i); }
  function sPfad(id) { var p = [], l = W.locations[id], n = 0; while (l && n++ < 10) { p.unshift(l.name); l = W.locations[l.parent_id]; } return p.join(" › "); }
  function sOrt(i) {
    if (!i.location_id) return ohneFachText(i);
    var top = W.locations[i.location_id], n = 0;
    while (top && top.parent_id && W.locations[top.parent_id] && n++ < 10) top = W.locations[top.parent_id];
    if (!top) return ohneFachText(i);
    return top.kind === "loan" ? "Verliehen" : top.kind === "room" ? top.name : "Taschen & Koffer";
  }
  function sDatum(d) { if (!d) return ""; var x = new Date(d); return isNaN(x) ? d : x.toLocaleDateString("de-DE"); }
  function sEuro(n) { return n == null ? "" : Number(n).toLocaleString("de-DE", { style: "currency", currency: "EUR" }); }
  var SCOLS = [
    { key: "cover", label: "" },
    { key: "artist", label: "Künstler", sort: function (i) { return sortName(i.artist); } },
    { key: "title", label: "Titel", sort: function (i) { return i.title; } },
    { key: "label", label: "Label", sort: function (i) { return i.label || "~"; } },
    { key: "catno", label: "Kat.-Nr.", sort: function (i) { return i.catno || "~"; } },
    { key: "year", label: "Jahr", sort: function (i) { return i.year || 9999; } },
    { key: "size", label: "Format", sort: sGroesse },
    { key: "genre", label: "Genre · Stil", sort: function (i) { return sGenre(i) + " " + sStil(i); } },
    { key: "place", label: "Fach", sort: function (i) { return i.location_id ? sPfad(i.location_id) : "~"; } },
    { key: "cond", label: "Zustand", sort: function (i) { return i.condition_media || "~"; } },
    { key: "added", label: "Erfasst", sort: function (i) { return i.created_at; } }
  ];
  function renderSammlung() {
    var orte = {}, genres = {}, groessen = {};
    W.items.forEach(function (i) { orte[sOrt(i)] = 1; var g = sGenre(i); if (g) genres[g] = 1; groessen[sGroesse(i)] = 1; });
    function opts(o, erst) { return '<option value="">' + erst + "</option>" + Object.keys(o).sort(collator.compare).map(function (k) { return '<option value="' + esc(k) + '">' + esc(k) + "</option>"; }).join(""); }
    var tagOpts = '<option value="">Alle Tags</option>' + Object.values(W.tags).map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + "</option>"; }).join("");
    $("#main").innerHTML = '<div class="samm"><div class="toolbar">' +
      '<input type="search" id="sq" placeholder="Suchen: Künstler, Titel, Label, Kat.-Nr., Notiz" value="' + esc(S.q) + '">' +
      '<select id="f-place" aria-label="Ort">' + opts(orte, "Alle Orte") + "</select>" +
      '<select id="f-genre" aria-label="Genre">' + opts(genres, "Alle Genres") + "</select>" +
      '<select id="f-style" aria-label="Stil"></select>' +
      '<select id="f-size" aria-label="Format">' + opts(groessen, "Alle Formate") + "</select>" +
      (Object.keys(W.tags).length ? '<select id="f-tag" aria-label="Tag">' + tagOpts + "</select>" : "") +
      ((S.q || Object.keys(S.filter).some(function (k) { return S.filter[k]; })) ? '<button class="link" id="f-weg">Filter zurücksetzen</button>' : "") +
      '<div class="seg"><button data-view="table">Tabelle</button><button data-view="wall">Cover-Wand</button></div>' +
      '<span class="count" id="count"></span></div>' +
      '<div class="main' + (S.selected ? "" : " nodetail") + '" id="smain"><div class="list" id="list"></div><aside class="detail" id="detail"' + (S.selected ? "" : " hidden") + "></aside></div></div>";
    ["place", "genre", "size", "tag"].forEach(function (k) { var el = $("#f-" + k); if (el) { el.value = S.filter[k]; if (el.value !== S.filter[k]) S.filter[k] = ""; } });
    function stile() {
      var st = {}; W.items.forEach(function (i) { if (!S.filter.genre || sGenre(i) === S.filter.genre) { var v = sStil(i); if (v) st[v] = 1; } });
      if (S.filter.style && !st[S.filter.style]) S.filter.style = "";
      $("#f-style").innerHTML = opts(st, "Alle Stile"); $("#f-style").value = S.filter.style;
    }
    stile();
    var t;
    $("#sq").oninput = function (e) { clearTimeout(t); t = setTimeout(function () { S.q = e.target.value; sMerken(); sListe(); }, 150); };
    ["place", "genre", "style", "size", "tag"].forEach(function (k) {
      var el = $("#f-" + k); if (el) el.onchange = function () { S.filter[k] = el.value; if (k === "genre") stile(); sMerken(); renderSammlung(); };
    });
    if ($("#f-weg")) $("#f-weg").onclick = function () { S.q = ""; S.filter = { place: "", genre: "", style: "", size: "", tag: "" }; sMerken(); renderSammlung(); };
    $$(".seg button").forEach(function (b) { b.onclick = function () { S.view = b.dataset.view; sMerken(); sListe(); }; });
    document.onkeydown = function (e) {
      if (e.key === "Escape" && S.selected) { sWaehle(null); return; }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && S.selected && document.activeElement.tagName !== "INPUT") {
        var l = sSichtbar(), k = l.findIndex(function (x) { return x.id === S.selected; }), n = l[k + (e.key === "ArrowDown" ? 1 : -1)];
        if (n) { e.preventDefault(); sWaehle(n.id, true); }
      }
    };
    sListe();
    if (S.selected) sDetail();
  }
  function sSichtbar() {
    var q = S.q.trim().toLowerCase(), F = S.filter;
    var l = W.items.filter(function (i) {
      if (F.place && sOrt(i) !== F.place) return false;
      if (F.genre && sGenre(i) !== F.genre) return false;
      if (F.style && sStil(i) !== F.style) return false;
      if (F.size && sGroesse(i) !== F.size) return false;
      if (F.tag && (i.tag_ids || []).indexOf(F.tag) < 0) return false;
      if (!q) return true;
      return [i.artist, i.title, i.label, i.catno, i.notes].some(function (v) { return v && String(v).toLowerCase().indexOf(q) >= 0; });
    });
    var col = SCOLS.find(function (c) { return c.key === S.sort.key && c.sort; }) || SCOLS[1], dir = S.sort.dir;
    l.sort(function (a, b) {
      var x = col.sort(a), y = col.sort(b), c = typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y));
      return (c || collator.compare(sortName(a.artist), sortName(b.artist)) || collator.compare(a.title, b.title)) * dir;
    });
    return l;
  }
  function sListe() {
    var l = sSichtbar(), box = $("#list");
    $("#count").textContent = l.length === W.items.length ? zahl(l.length) + " Platten" : zahl(l.length) + " von " + zahl(W.items.length) + " Platten";
    $$(".seg button").forEach(function (b) { b.classList.toggle("on", b.dataset.view === S.view); });
    if (!l.length) { box.innerHTML = '<div class="empty">' + (W.items.length ? "Keine Platte passt zu Suche und Filter." : "Noch keine Platten. In der Werkstatt Discogs verbinden und importieren – oder am iPhone scannen.") + "</div>"; return; }
    if (S.view === "wall") {
      box.innerHTML = '<div class="wall">' + l.map(function (i) {
        return '<div class="tile' + (i.id === S.selected ? " sel" : "") + '" data-id="' + esc(i.id) + '"><div class="img">' + (i.cover_url ? '<img loading="lazy" alt="" src="' + esc(i.cover_url) + '">' : '<span class="ph">' + esc(cleanArtist(i.artist).slice(0, 24)) + "</span>") + "</div>" +
          '<div class="t">' + esc(i.title) + '</div><div class="a">' + esc(cleanArtist(i.artist)) + "</div></div>";
      }).join("") + "</div>";
    } else {
      var B = S.breiten;
      box.innerHTML = '<table class="stab' + (B ? " fest" : "") + '">' + (B ? "<colgroup>" + SCOLS.map(function (c) { return '<col style="width:' + (B[c.key] || 120) + 'px">'; }).join("") + "</colgroup>" : "") + "<thead><tr>" + SCOLS.map(function (c) {
        return "<th" + (c.sort ? ' data-sort="' + c.key + '"' : "") + (S.sort.key === c.key ? ' class="sorted"' : "") + ' data-col="' + c.key + '">' + esc(c.label) + (S.sort.key === c.key ? (S.sort.dir > 0 ? " ▴" : " ▾") : "") +
          (c.key !== "cover" ? '<span class="griff" title="Breite ziehen · Doppelklick = alle Spalten zurücksetzen"></span>' : "") + "</th>";
      }).join("") + "</tr></thead><tbody>" + l.map(sZeile).join("") + "</tbody></table>";
      $$("th[data-sort]").forEach(function (th) { th.onclick = function (e) { if (e.target.classList.contains("griff") || W.spGezogen) return; var k = th.dataset.sort; S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : 1 }; sMerken(); sListe(); }; });
      spaltenZiehen();
    }
    $$("#list [data-id]").forEach(function (el) { el.onclick = function () { sWaehle(el.dataset.id); }; });
    if (S.selected) { var sel = app.querySelector('#list [data-id="' + S.selected + '"]'); if (sel && !sel.dataset.gesehen) { sel.scrollIntoView({ block: "center" }); } }
  }
  // #312 Spaltenbreite mit der Maus ziehen (gemerkt); Doppelklick auf einen Griff = zurück auf automatisch
  function spaltenZiehen() {
    $$("th .griff").forEach(function (g) {
      g.ondblclick = function (e) { e.stopPropagation(); S.breiten = null; sMerken(); sListe(); };
      g.onpointerdown = function (e) {
        e.preventDefault(); e.stopPropagation();
        var tab = g.closest("table"), ths = Array.prototype.slice.call(tab.querySelectorAll("thead th"));
        if (!S.breiten) {   // erstes Ziehen: heutige Breiten übernehmen, ab jetzt feste Spalten
          S.breiten = {}; ths.forEach(function (th) { S.breiten[th.dataset.col] = Math.round(th.getBoundingClientRect().width); });
          var cg = document.createElement("colgroup");
          ths.forEach(function (th) { var c = document.createElement("col"); c.style.width = S.breiten[th.dataset.col] + "px"; cg.appendChild(c); });
          tab.insertBefore(cg, tab.firstChild); tab.classList.add("fest");
        }
        var key = g.parentNode.dataset.col, x0 = e.clientX, w0 = S.breiten[key] || 120, col = tab.querySelectorAll("col")[ths.indexOf(g.parentNode)];
        W.spGezogen = false;
        function mv(ev) { var w = Math.max(40, Math.min(700, w0 + ev.clientX - x0)); S.breiten[key] = w; if (col) col.style.width = w + "px"; W.spGezogen = true; }
        function up() { document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); sMerken(); setTimeout(function () { W.spGezogen = false; }, 0); }
        document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
      };
    });
  }
  function sZeile(i) {
    var g = sGenre(i), st = sStil(i);
    return '<tr data-id="' + esc(i.id) + '"' + (i.id === S.selected ? ' class="sel"' : "") + ">" +
      '<td class="cover">' + (i.cover_url ? '<img loading="lazy" alt="" src="' + esc(i.cover_url) + '">' : '<span class="ph"></span>') + "</td>" +
      '<td class="artist">' + esc(cleanArtist(i.artist)) + "</td><td>" + esc(i.title) + (i.is_new ? ' <span class="pill new">neu</span>' : "") + "</td>" +
      '<td class="muted">' + esc(i.label || "") + '</td><td class="muted num">' + esc(i.catno || "") + '</td><td class="num">' + esc(i.year || "") + "</td>" +
      '<td><span class="pill">' + esc(sGroesse(i)) + '</span></td><td class="muted">' + esc(g) + (st && st !== g ? " · " + esc(st) : "") + "</td>" +
      "<td>" + (i.location_id ? '<span class="fachschild">' + esc(fachKurz(i.location_id)) + "</span>" : '<span class="muted">' + esc(ohneFachText(i)) + "</span>") + "</td>" +
      '<td class="muted">' + esc(i.condition_media || "") + '</td><td class="muted num">' + esc(sDatum(i.created_at)) + "</td></tr>";
  }
  function sWaehle(id, scroll) {
    S.selected = id; sMerken();
    $$("#list [data-id]").forEach(function (el) { el.classList.toggle("sel", el.dataset.id === id); });
    $("#smain").classList.toggle("nodetail", !id); $("#detail").hidden = !id;
    if (!id) return;
    if (scroll) { var el = app.querySelector('#list [data-id="' + id + '"]'); if (el) el.scrollIntoView({ block: "nearest" }); }
    sDetail();
  }
  async function sDetail() {
    var i = W.items.find(function (x) { return x.id === S.selected; }); if (!i) return;
    var box = $("#detail"), tags = (i.tag_ids || []).map(function (t) { return W.tags[t] && W.tags[t].name; }).filter(Boolean);
    function z(k, v) { return v ? "<dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd>" : ""; }
    box.innerHTML = '<button class="btn close" id="close" aria-label="Schließen">✕</button>' +
      (i.cover_url ? '<img class="big" alt="" src="' + esc(i.cover_url) + '">' : '<div class="big"></div>') +
      "<h2>" + esc(i.title) + '</h2><div class="by">' + esc(cleanArtist(i.artist)) + "</div>" +
      '<div class="dortzeile"><span class="fachschild gross">' + esc(i.location_id ? fachKurz(i.location_id) : ohneFachText(i)) + "</span>" +
      '<span class="muted klein">' + esc(i.location_id ? sPfad(i.location_id) + (i.position ? " · " + i.position : "") : i.is_new ? "noch nicht eingeräumt" : "steht irgendwo, Fach unbekannt") + "</span></div>" +
      '<div class="reihe dk"><button class="btn primary" id="d-wo">' + (i.location_id ? "Im Lager zeigen" : "Im Lager zeigen") + '</button><button class="btn" id="d-um">' + (i.location_id ? "Umräumen" : "Einräumen") + "</button></div>" +
      '<div class="chips">' + (i.condition_media ? '<span class="chip">' + esc(i.condition_media) + "</span>" : "") + '<span class="chip">' + esc(sGroesse(i)) + "</span>" +
      (i.is_new ? '<span class="chip">Neu</span>' : "") + (i.favorite ? '<span class="chip">★ Liebling</span>' : "") + tags.map(function (t) { return '<span class="chip">' + esc(t) + "</span>"; }).join("") + "</div>" +
      "<h3>Meine Platte</h3><dl>" + z("Sortiert unter", i.sort_genre) + z("Zustand Platte", i.condition_media) + z("Zustand Hülle", i.condition_sleeve) +
      z("Gekauft", [sDatum(i.purchased_at), sEuro(i.purchase_price), i.purchased_from].filter(Boolean).join(" · ")) + z("Zuletzt gehört", sDatum(i.last_played_at)) +
      z("Erfasst", sDatum(i.created_at)) + z("Notiz", i.notes) + "</dl>" +
      "<h3>Pressung</h3><dl>" + z("Label", i.label) + z("Kat.-Nr.", i.catno) + z("Jahr", i.year) + z("Land", i.country) + z("Format", i.format) +
      z("Genre", (i.genres || []).join(", ")) + z("Stil", (i.styles || []).join(", ")) + z("Matrix", i.matrix) + "</dl>" +
      '<h3>Tracks</h3><div id="tracks" class="muted">Lade …</div>' +
      '<p class="attr">Data provided by <a target="_blank" rel="noopener" href="https://www.discogs.com/release/' + encodeURIComponent(i.discogs_release_id) + '">Discogs</a>.</p>' +
      '<p class="muted klein">Zustand, Notiz, Tags und Gehört änderst du am iPhone.</p>';
    $("#close").onclick = function () { sWaehle(null); };
    $("#d-wo").onclick = function () { W.bereich = "lager"; store("bereich", "lager"); wo(i.id); };
    $("#d-um").onclick = function () { W.bereich = "lager"; store("bereich", "lager"); wo(i.id, true); };
    var rid = i.discogs_release_id;
    if (!(rid in TRACKS)) { var r = await sb.from("releases").select("tracklist").eq("discogs_id", rid).maybeSingle(); TRACKS[rid] = (r && r.data && r.data.tracklist) || []; }
    if (S.selected !== i.id || !$("#tracks")) return;
    var tr = TRACKS[rid], tb = $("#tracks"); tb.className = "";
    tb.innerHTML = tr.length ? '<ul class="tracks">' + tr.map(function (t) {
      return t.heading ? '<li class="kopf"><b>' + esc(t.title || "") + "</b></li>" : '<li><span class="pos">' + esc(t.position || "") + "</span><span>" + esc(t.title || "") + (t.artist ? ' <span class="muted">– ' + esc(cleanArtist(t.artist)) + "</span>" : "") + '</span><span class="dur">' + esc(t.duration || "") + "</span></li>";
    }).join("") + "</ul>" : '<span class="muted">Keine Trackliste gespeichert.</span>';
  }

  // =====================================================================
  // LAGER
  // =====================================================================
  function renderLager() {
    var m = inhalt(), unterwegs = kinder(null).filter(function (l) { return l.kind === "case"; });
    var raumTabs = raeume().map(function (r) { return [r.id, r.name]; }).concat(unterwegs.length ? [["unterwegs", "Unterwegs"]] : []).map(function (x) {
      return '<button class="raumtab' + (x[0] === W.raum ? " on" : "") + '" data-raum="' + esc(x[0]) + '">' + esc(String(x[1]).toUpperCase()) + "</button>"; }).join("");
    var moebel = W.raum === "unterwegs" ? unterwegs : kinder(W.raum).filter(function (l) { return l.kind === "shelf" || l.kind === "case"; });
    var nRegal = moebel.filter(function (l) { return l.kind === "shelf"; }).length, nKiste = moebel.length - nRegal;
    var nPl = W.raum === "unterwegs" ? unterwegs.reduce(function (s, l) { return s + plattenIn(l.id); }, 0) : plattenIn(W.raum);
    $("#main").innerHTML = '<div class="lager">' +
      '<aside class="quelle" id="quelle"></aside>' +
      '<section class="buehne"><div class="raumkopf"><div class="raumtabs" role="tablist" aria-label="Raum">' + raumTabs + "</div>" +
      '<div class="raumzeile">' + [nRegal ? nRegal + (nRegal === 1 ? " REGAL" : " REGALE") : "", nKiste ? nKiste + (nKiste === 1 ? " KISTE/TASCHE" : " KISTEN & TASCHEN") : "", zahl(nPl) + " PLATTEN"].filter(Boolean).join(" · ") + "</div></div>" +
      (W.ordnerWahl && W.quelle === "ordner" ? '<div class="streifen">ORDNER EINRÄUMEN · ' + (W.ziel ? "AB " + esc(fachKurz(W.ziel)) + " – LINKS BESTÄTIGEN" : "FACH WÄHLEN ODER HINZIEHEN") + "</div>" : "") +
      (Object.keys(W.wahl).length ? '<div class="streifen">' + Object.keys(W.wahl).length + (Object.keys(W.wahl).length === 1 ? " PLATTE" : " PLATTEN") + " EINRÄUMEN · " +
        (W.ziel ? "ZIEL " + esc(fachKurz(W.ziel)) + " – LINKS BESTÄTIGEN" : "FACH WÄHLEN ODER HINZIEHEN") + "</div>" : "") +
      '<div class="raum" id="raumbild"></div>' +
      '<div class="raumhilfe">' + (FINGER ? "Zwei Finger oder + / − = Zoom · Ziehen = verschieben · Fach antippen = Inhalt links" : "Mausrad = Zoom · Ziehen = verschieben · Doppelklick = ganzes Zimmer · Fach anklicken = Inhalt links") + "</div></section></div>";
    $$("[data-raum]").forEach(function (b) { b.onclick = function () { if (W.raum === b.dataset.raum) return; W.raum = b.dataset.raum; store("raum", W.raum); W.vb = null; W.licht = null; W.ziel = null; render(); }; });
    zeichneRaum(moebel, m);
    renderQuelle(m);
  }

  function zeichneRaum(moebel, m) {
    var box = $("#raumbild");
    if (!moebel.length) {
      box.innerHTML = '<div class="leer"><p>In diesem Raum steht noch nichts.</p><button class="btn" id="zurwerk">In der Werkstatt ein Regal anlegen</button></div>';
      $("#zurwerk").onclick = function () { W.bereich = "werkstatt"; W.sel = { typ: "raum", id: W.raum }; store("bereich", "werkstatt"); render(); };
      return;
    }
    // Aufstellung (19.12., iPad hoch): Möbel nebeneinander wie bisher – ist die Fläche hoch und schmal, in mehrere Reihen
    // umbrechen, wenn die Regale dadurch deutlich größer werden (≥ 15 %). Quer/Desktop bleibt eine Reihe wie bisher.
    var kuerzel = zeigtKuerzel(), s = "", teile = [];
    function zeichne(l, x, boden) {
      if (l.kind === "shelf") {
        var orte = {}; kinder(l.id).forEach(function (k) { orte[String(k.name).toUpperCase()] = k; });
        return Z.regal(l, x, boden, { orte: orte, inhalt: m, licht: W.licht });
      }
      return Z.kiste(l, x, boden, (m[l.id] || []).length + kinder(l.id).reduce(function (s2, k) { return s2 + (m[k.id] || []).length; }, 0), l.id === W.licht);
    }
    var mass = moebel.map(function (l) { var r = zeichne(l, 0, 0); return { w: r.w, h: r.h }; });
    var reihen = raumReihen(mass, box.clientWidth, box.clientHeight);
    W.raumArgs = { moebel: moebel, m: m, reihen: reihen.length };
    var bMax = Math.max.apply(null, reihen.map(function (rh) { return rh.reduce(function (sum, i) { return sum + mass[i].w; }, 0) + 30 * (rh.length - 1); }));
    var fs = Math.max(2.5, Math.min(14, bMax / 70)), pad = Math.max(20, fs * 6);
    var hoehen = reihen.map(function (rh) { return Math.max.apply(null, rh.map(function (i) { return mass[i].h; })) + fs * 2; });
    var boden = 0, boeden = [];
    for (var ri = reihen.length - 1; ri >= 0; ri--) { boeden[ri] = boden; boden -= hoehen[ri] + pad; }   // unterste Reihe steht auf y = 0
    W.pos = {};
    reihen.forEach(function (rh, ri) {
      var rb = rh.reduce(function (sum, i) { return sum + mass[i].w; }, 0) + 30 * (rh.length - 1), x = (bMax - rb) / 2;
      rh.forEach(function (i) {
        var l = moebel[i], r = zeichne(l, x, boeden[ri]);
        teile.push({ l: l, x: x, r: r, boden: boeden[ri] });
        W.pos[l.id] = { x: x, y: boeden[ri] - r.h, w: r.w, h: r.h };
        x += r.w + 30;
      });
      if (ri < reihen.length - 1)   // Boden-Streifen unter den oberen Reihen
        s += '<rect x="' + (-pad) + '" y="' + boeden[ri] + '" width="' + (bMax + 2 * pad) + '" height="' + (pad * .55) + '" fill="url(#boden)" class="boden" rx="2"/>';
    });
    // Namen über den Möbeln: gleiche Größe für alle, passend zur Raumbreite
    teile.forEach(function (t) {
      var nm = String(t.l.name).toUpperCase() + (kuerzel && t.l.kuerzel ? " · " + t.l.kuerzel : ""), max = Math.max(3, Math.floor((t.r.w + 24) / (fs * 0.68)));
      if (nm.length > max) {   // Ende behalten (Kiste 1, Kiste 2 … bleiben unterscheidbar)
        var ende = nm.split(" ").pop();
        nm = t.l.kuerzel && kuerzel ? t.l.kuerzel : ende.length + 2 < max ? nm.slice(0, max - ende.length - 2) + "… " + ende : nm.slice(0, max - 1) + "…";
      }
      t.nm = nm;
      s += t.r.svg + '<text x="' + (t.x + t.r.w / 2) + '" y="' + (t.boden - t.r.h - fs * .7) + '" text-anchor="middle" font-size="' + fs + '" class="moebelname">' +
        esc(t.nm) + "</text>";
    });
    var hGesamt = -boden - pad;   // alle Reihen inkl. Namen und Abstände
    // mehrere Reihen: oben Platz für die Zoom-Knöpfe lassen (ca. 56 px auf dem Bildschirm)
    var oben = reihen.length > 1 ? 56 * (bMax + 2 * pad) / Math.max(1, box.clientWidth) : 0;
    var ganz = { x: -pad, y: -hGesamt - pad - oben, w: bMax + 2 * pad, h: hGesamt + 2 * pad + 10 + oben };
    if (W.raumReihenAlt !== reihen.length) { if (W.raumReihenAlt) W.vb = null; W.raumReihenAlt = reihen.length; }
    W.ganz = ganz;
    if (!W.vb) W.vb = Object.assign({}, ganz);
    // „Wo steht sie?“: auf das Möbel zoomen, in dem das Fach steht
    if (W.zuMoebel) {
      var zl = W.locations[W.zuMoebel], mid = zl && W.pos[zl.id] ? zl.id : zl && W.pos[zl.parent_id] ? zl.parent_id : null;
      if (mid) { var q = W.pos[mid], rand = Math.max(20, q.w * .12); W.vb = { x: q.x - rand, y: q.y - rand - fs * 2, w: q.w + 2 * rand, h: q.h + 2 * rand + fs * 2 }; }
      W.zuMoebel = null;
    }
    box.innerHTML = '<svg id="rsvg" class="rsvg' + (W.licht ? " mitlicht" : "") + '" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMax meet">' +
      '<defs><filter id="weich" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur stdDeviation="1.4"/></filter></defs>' +
      '<rect x="' + (ganz.x - 4000) + '" y="0" width="' + (ganz.w + 8000) + '" height="' + (ganz.h * .12 + 12) + '" fill="url(#boden)" class="boden"/>' +
      '<linearGradient id="boden" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A2618"/><stop offset=".04" stop-color="#2B1C12"/><stop offset="1" stop-color="#1A110B"/></linearGradient>' +
      s + "</svg>";
    setzeVb();
    zoomen($("#rsvg"));
    ablegenBinden($("#rsvg"));
  }
  // Möbel (Breite/Höhe in cm) in 1…n Reihen aufteilen, Reihenfolge bleibt; mehr Reihen nur, wenn das Bild ≥ 15 % größer wird
  function raumReihen(mass, bw, bh) {
    var n = mass.length, alle = mass.map(function (_, i) { return i; });
    if (!bw || !bh || n < 2) return [alle];
    function teilen(k) {
      var summe = mass.reduce(function (s2, x) { return s2 + x.w; }, 0), ziel = summe / k, out = [[]], akt = 0;
      mass.forEach(function (x, i) {
        if (out[out.length - 1].length && akt + x.w / 2 > ziel && out.length < k) { out.push([]); akt = 0; }
        out[out.length - 1].push(i); akt += x.w;
      });
      return out;
    }
    function groesse(rh) {
      var bMax = Math.max.apply(null, rh.map(function (r) { return r.reduce(function (s2, i) { return s2 + mass[i].w; }, 0) + 30 * (r.length - 1); }));
      var fs = Math.max(2.5, Math.min(14, bMax / 70)), pad = Math.max(20, fs * 6);
      var h = rh.reduce(function (s2, r) { return s2 + Math.max.apply(null, r.map(function (i) { return mass[i].h; })) + fs * 2 + pad; }, 0) + pad + 10;
      return Math.min(bw / (bMax + 2 * pad), (bh - (rh.length > 1 ? 56 : 0)) / h);
    }
    var best = [alle], bg = groesse(best);
    for (var k = 2; k <= n; k++) { var rh = teilen(k); if (rh.length !== k) break; var g = groesse(rh); if (g > bg * 1.15) { best = rh; bg = g; } }
    return best;
  }
  // Fenster gedreht/größer: Aufstellung neu, falls sich die Zahl der Reihen ändert
  var raumT;
  window.addEventListener("resize", function () {
    clearTimeout(raumT);
    raumT = setTimeout(function () {
      var box = W.user && W.bereich === "lager" ? $("#raumbild") : null, a = W.raumArgs;
      if (!box || !a || !$("#rsvg")) return;
      var mass = a.moebel.map(function (l) { var p = W.pos[l.id]; return p ? { w: p.w, h: p.h } : { w: 100, h: 100 }; });
      if (raumReihen(mass, box.clientWidth, box.clientHeight).length !== a.reihen) zeichneRaum(a.moebel, a.m);
    }, 250);
  });
  function setzeVb() { var v = W.vb, el = $("#rsvg"); if (el) el.setAttribute("viewBox", [v.x, v.y, v.w, v.h].join(" ")); }

  // Mausrad = Zoom um den Zeiger, Ziehen = verschieben, Klick auf Fach = Inhalt, Doppelklick = ganzes Zimmer.
  // Finger (19.12.): zwei Finger = Zoom, ein Finger = verschieben, Antippen = Fach; dazu Knöpfe + / − / „Ganzes Zimmer“ (auch mit Maus).
  function zoomen(el) {
    if (!el) return;
    function punkt(e) { var r = el.getBoundingClientRect(), v = W.vb, s = Math.max(v.w / r.width, v.h / r.height);
      var ox = (r.width - v.w / s) / 2, oy = r.height - v.h / s; return { x: v.x + (e.clientX - r.left - ox) * s, y: v.y + (e.clientY - r.top - oy) * s, s: s }; }
    // um Punkt p (Zimmer-Koordinaten) mit Faktor f zoomen – höchstens so nah, dass ein Fach gut lesbar ist (ca. 70 cm), nie kleiner als das ganze Zimmer
    function zoomUm(p, f, v) {
      v = v || W.vb; var g = W.ganz;
      var w = Math.min(g.w * 1.05, Math.max(Math.min(g.w, 70), v.w * f)), k = w / v.w;
      W.vb = { x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k, w: w, h: v.h * k };
      setzeVb();
    }
    function mitte() { var v = W.vb; return { x: v.x + v.w / 2, y: v.y + v.h / 2 }; }
    el.addEventListener("wheel", function (e) {
      e.preventDefault();
      var d = Math.max(-120, Math.min(120, e.deltaY));
      zoomUm(punkt(e), Math.exp(d * (e.ctrlKey ? 0.01 : 0.0012)));
    }, { passive: false });
    var start = null, zeiger = {}, pinch = null;
    function anzahl() { return Object.keys(zeiger).length; }
    function abstand() { var z = Object.values(zeiger); return Math.max(1, Math.hypot(z[0].x - z[1].x, z[0].y - z[1].y)); }
    el.addEventListener("pointerdown", function (e) {
      zeiger[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      if (anzahl() === 2) {
        var z = Object.values(zeiger);
        start = null; pinch = { d: abstand(), vb: Object.assign({}, W.vb), p: punkt({ clientX: (z[0].x + z[1].x) / 2, clientY: (z[0].y + z[1].y) / 2 }) };
      } else if (anzahl() === 1) start = { x: e.clientX, y: e.clientY, vb: Object.assign({}, W.vb), weg: 0, p: punkt(e) };
    });
    el.addEventListener("pointermove", function (e) {
      if (zeiger[e.pointerId]) zeiger[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (pinch && anzahl() === 2) { zoomUm(pinch.p, pinch.d / abstand(), pinch.vb); return; }
      if (!start) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y; start.weg = Math.max(start.weg, Math.abs(dx) + Math.abs(dy));
      if (start.weg < 5) return;
      el.classList.add("zieht");
      W.vb = { x: start.vb.x - dx * start.p.s, y: start.vb.y - dy * start.p.s, w: start.vb.w, h: start.vb.h }; setzeVb();
    });
    function los(e) {
      delete zeiger[e.pointerId];
      if (pinch) { if (anzahl() < 2) pinch = null; start = null; el.classList.remove("zieht"); return true; }
      return false;
    }
    el.addEventListener("pointercancel", function (e) { los(e); start = null; el.classList.remove("zieht"); });
    el.addEventListener("pointerup", function (e) {
      if (los(e)) return;
      el.classList.remove("zieht");
      var war = start; start = null;
      if (!war || war.weg >= 5) return;
      var t = document.elementFromPoint(e.clientX, e.clientY), g = t && t.closest ? t.closest(".fach.klick") : null;
      if (!g) return;
      if (Object.keys(W.wahl).length || W.ordnerWahl) { W.ziel = g.dataset.loc; W.licht = g.dataset.loc; }
      else { W.licht = g.dataset.loc; W.quelle = g.dataset.loc; }
      renderLager();
    });
    el.addEventListener("dblclick", function () { W.vb = Object.assign({}, W.ganz); setzeVb(); });
    var box = el.parentNode;
    if (box && !box.querySelector(".zoomknoepfe")) {
      box.insertAdjacentHTML("beforeend", '<div class="zoomknoepfe"><button class="btn" id="zoom-weg" aria-label="Verkleinern">−</button>' +
        '<button class="btn" id="zoom-hin" aria-label="Vergrößern">+</button><button class="btn ganz" id="zoom-ganz">Ganzes Zimmer</button></div>');
      box.querySelector("#zoom-hin").onclick = function () { zoomUm(mitte(), 0.7); };
      box.querySelector("#zoom-weg").onclick = function () { zoomUm(mitte(), 1 / 0.7); };
      box.querySelector("#zoom-ganz").onclick = function () { W.vb = Object.assign({}, W.ganz); setzeVb(); };
    }
  }

  // ---------- Quelle links: Neuzugänge · Stapel · Fach · Suche ----------
  function renderQuelle(m) {
    var box = $("#quelle"), stapel = Object.values(W.locations).filter(function (l) { return l.kind === "stack" && (m[l.id] || []).length; });
    var knoepfe = '<button class="qk' + (W.quelle === "neu" ? " on" : "") + '" data-q="neu">' + esc(W.inbox) + " <b>" + zahl((m.neu || []).length) + "</b></button>" +
      ((m.bestand || []).length || W.quelle === "bestand" ? '<button class="qk' + (W.quelle === "bestand" ? " on" : "") + '" data-q="bestand" title="Platten aus deinem Bestand (z. B. von Discogs), die noch kein Fach haben">' + BESTAND + " <b>" + zahl((m.bestand || []).length) + "</b></button>" : "") +
      stapel.map(function (l) { return '<button class="qk' + (W.quelle === l.id ? " on" : "") + '" data-q="' + esc(l.id) + '">' + esc(fachKurz(l.id)) + " <b>" + zahl(m[l.id].length) + "</b></button>"; }).join("");
    knoepfe += vonWahl(m);
    var titel, liste;
    if (W.quelle === "ordner" && !W.dc) W.quelle = "neu";
    if (W.quelle === "ordner") {
      W.liste = []; W.wahl = {};
      box.innerHTML = '<input type="search" id="q" placeholder="Platte suchen – wo steht sie?" value="">' + '<div class="qknoepfe">' + knoepfe + "</div>" +
        '<div class="qtitel"><span>Discogs-Ordner</span></div>' + ordnerListe() + ordnerAktion() + (W.undo.length ? '<button class="undo" id="undo">↶ Rückgängig · ' + esc(W.undo[W.undo.length - 1].text) + "</button>" : "");
      $$(".qk").forEach(function (b) { b.onclick = function () { W.quelle = b.dataset.q; W.q = ""; W.wahl = {}; W.ziel = null; W.ordnerWahl = null; W.licht = null; renderLager(); }; });
      $("#q").oninput = function (e) { W.q = e.target.value; W.quelle = "suche"; W.ordnerWahl = null; W.ziel = null; renderQuelle(inhalt()); var el = $("#q"); el.focus(); };
      ordnerBinden();
      if ($("#o-ok")) $("#o-ok").onclick = ordnerEinraeumen;
      if ($("#o-abbr")) $("#o-abbr").onclick = function () { W.ordnerWahl = null; W.ziel = null; W.licht = null; renderLager(); };
      if ($("#undo")) $("#undo").onclick = rueckgaengig;
      return;
    }
    if (W.quelle === "suche") {
      var q = W.q.trim().toLowerCase();
      liste = q.length < 2 ? [] : W.items.filter(function (i) { return [i.artist, i.title].some(function (v) { return v && String(v).toLowerCase().indexOf(q) >= 0; }); }).slice(0, 200);
      titel = q.length < 2 ? "Mindestens zwei Buchstaben" : liste.length + " gefunden";
    } else if (W.quelle === "neu") { liste = m.neu || []; titel = W.inbox; }
    else if (W.quelle === "bestand") { liste = m.bestand || []; titel = BESTAND; }
    else if (String(W.quelle).slice(0, 3) === "or:") { var fid = Number(W.quelle.slice(3)), o = (W.ordner || []).filter(function (x) { return x.id === fid; })[0];
      liste = ordnerPlatten(fid).sort(function (a, b) { return fgVergleich(a, b); }); titel = "Discogs „" + (o ? o.name : "…") + "“ · ohne Fach"; }
    else { liste = m[W.quelle] || []; titel = fachKurz(W.quelle); }
    W.liste = liste;
    // Auswahl nur aus der gezeigten Liste behalten
    var da = {}; liste.forEach(function (i) { da[i.id] = 1; });
    Object.keys(W.wahl).forEach(function (k) { if (!da[k]) delete W.wahl[k]; });
    var n = Object.keys(W.wahl).length;
    box.innerHTML = '<input type="search" id="q" placeholder="Platte suchen – wo steht sie?" value="' + esc(W.q) + '">' +
      '<div class="qknoepfe">' + knoepfe + "</div>" +
      '<div class="qtitel"><span>' + esc(titel) + "</span>" +
      (W.quelle !== "suche" && liste.length ? '<span class="qwahl"><button class="link" id="alle">Alle</button>' + (n ? ' · <button class="link" id="keine">Keine</button>' : "") + "</span>" : "") + "</div>" +
      (W.quelle === "suche" ? '<ul class="treffer">' + liste.map(function (i) {
        return '<li data-id="' + esc(i.id) + '">' + cover(i, "klein") + '<span class="tt"><b>' + esc(cleanArtist(i.artist)) + "</b><br>" + esc(i.title) + '</span><span class="ort">' + esc(i.location_id ? fachKurz(i.location_id) : ohneFachText(i)) + "</span></li>"; }).join("") + "</ul>"
        : liste.length ? '<div class="covers" id="covers">' + liste.map(function (i) {
          return '<div class="cv' + (W.wahl[i.id] ? " gew" : "") + '" draggable="true" data-id="' + esc(i.id) + '" title="' + esc(cleanArtist(i.artist) + " – " + i.title) + '">' + cover(i) +
            '<div class="ca">' + esc(cleanArtist(i.artist)) + "</div></div>"; }).join("") + "</div>"
          : '<p class="muted leertext">' + (W.quelle === "neu" ? "Keine neuen Platten." : W.quelle === "bestand" ? "Jede Platte aus deinem Bestand hat ein Fach." : "Hier steht noch nichts.") + "</p>") +
      aktionsleiste(n);
    var t;
    $("#q").oninput = function (e) { clearTimeout(t); t = setTimeout(function () { W.q = e.target.value; W.quelle = W.q.trim() ? "suche" : "neu"; W.wahl = {}; W.ziel = null; renderQuelle(inhalt()); var el = $("#q"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 180); };
    $$(".qk").forEach(function (b) { b.onclick = function () { W.quelle = b.dataset.q; W.q = ""; W.wahl = {}; W.ziel = null; W.licht = null; renderLager(); }; });
    vonBinden();
    $$(".treffer li").forEach(function (li) { li.onclick = function () { wo(li.dataset.id); }; });
    if ($("#alle")) $("#alle").onclick = function () { liste.forEach(function (i) { W.wahl[i.id] = 1; }); renderLager(); };
    if ($("#keine")) $("#keine").onclick = function () { W.wahl = {}; W.ziel = null; renderLager(); };
    $$(".cv").forEach(function (c) {
      c.onclick = function (e) { var b = e.shiftKey || W.bereichWahl; W.bereichWahl = false; waehlen(c.dataset.id, b); };
      c.ondragstart = function (e) { ziehStart(e, c.dataset.id); };
      // Ziehen ohne Ablegen (auch ein „Klick mit Wackeln“ in Safari): Auswahl bleibt, Knöpfe erscheinen
      c.ondragend = function () { $$(".fach.drop").forEach(function (g) { g.classList.remove("drop"); }); if (!W.busy) setTimeout(function () { if (!W.busy) renderLager(); }, 50); };
    });
    // gewählte Platte sichtbar halten (z. B. „Umräumen“ aus der Sammlung bei 100 Neuzugängen)
    if (W.letzte && W.wahl[W.letzte]) { var gw = app.querySelector('.cv[data-id="' + W.letzte + '"]'); if (gw) gw.scrollIntoView({ block: "nearest" }); }
    aktionenBinden();
  }

  // #313 „Aus einem anderen Ort“: jedes Fach, jede Kiste/Tasche, Verliehen und die Discogs-Ordner (Platten ohne Fach)
  function vonWahl(m) {
    var gruppen = [], ohneRaum = [];
    raeume().forEach(function (r) {
      var o = unterbaum(r.id).map(function (id) { return W.locations[id]; }).filter(function (l) { return l && l.kind !== "room" && l.kind !== "shelf" && l.kind !== "stack" && (m[l.id] || []).length; });
      if (o.length) gruppen.push([r.name, o]);
    });
    Object.values(W.locations).forEach(function (l) { if (!raumVon(l.id) && l.kind !== "room" && l.kind !== "stack" && (m[l.id] || []).length) ohneRaum.push(l); });
    if (ohneRaum.length) gruppen.push(["Unterwegs & verliehen", ohneRaum]);
    var h = gruppen.map(function (g) { return '<optgroup label="' + esc(g[0]) + '">' + g[1].sort(function (a, b) { return collator.compare(fachKurz(a.id), fachKurz(b.id)); }).map(function (l) {
      return '<option value="' + esc(l.id) + '"' + (W.quelle === l.id ? " selected" : "") + ">" + esc(fachKurz(l.id)) + " (" + zahl(m[l.id].length) + ")</option>"; }).join("") + "</optgroup>"; }).join("");
    if (W.dc) {
      if (!W.ordner) ladeOrdner();
      var od = (W.ordner || []).map(function (o) { var n = ordnerPlatten(o.id).length; return n ? '<option value="or:' + o.id + '"' + (W.quelle === "or:" + o.id ? " selected" : "") + ">" + esc(o.name) + " (" + zahl(n) + " ohne Fach)</option>" : ""; }).join("");
      if (od) h += '<optgroup label="Discogs-Ordner">' + od + "</optgroup>";
    }
    var an = W.locations[W.quelle] || String(W.quelle).slice(0, 3) === "or:";
    return '<select id="von" class="vonwahl' + (an ? " on" : "") + '" aria-label="Platten aus einem anderen Ort"><option value="">' + (h ? "Aus einem anderen Ort …" : "Sonst ist nichts eingeräumt") + "</option>" + h + "</select>";
  }
  function vonBinden() {
    var s = $("#von"); if (!s) return;
    s.onchange = function () {
      var v = s.value; if (!v) return;
      W.quelle = v; W.q = ""; W.wahl = {}; W.ziel = null;
      var l = W.locations[v];
      if (l) {
        var r = raumVon(v), top = l; while (top.parent_id && W.locations[top.parent_id] && W.locations[top.parent_id].kind !== "room") top = W.locations[top.parent_id];
        W.raum = r || (top.kind === "case" ? "unterwegs" : W.raum); store("raum", W.raum); W.vb = null;
        W.licht = l.kind === "compartment" || l.kind === "case" ? l.id : null; W.zuMoebel = W.licht;
      } else W.licht = null;
      renderLager();
    };
  }

  // ---------- D2: Auswählen → Ort bestimmen → Bestätigen ----------
  function waehlen(id, bereich) {
    var l = W.liste || [];
    if (bereich && W.letzte) {
      var a = l.findIndex(function (i) { return i.id === W.letzte; }), b = l.findIndex(function (i) { return i.id === id; });
      if (a >= 0 && b >= 0) { for (var k = Math.min(a, b); k <= Math.max(a, b); k++) W.wahl[l[k].id] = 1; }
    } else if (W.wahl[id]) delete W.wahl[id]; else W.wahl[id] = 1;
    W.letzte = id;
    if (!Object.keys(W.wahl).length) W.ziel = null;
    renderLager();
  }
  function gewaehlt() { return W.items.filter(function (i) { return W.wahl[i.id]; }); }
  // Mehr gewählt, als ins Ziel-Fach passt → ab hier füllen, dann die nächsten Fächer (Lese-Reihenfolge), Reihenfolge wie links gezeigt
  function lagerVerteilen() {
    var z = W.locations[W.ziel]; if (!z || (z.kind !== "compartment" && z.kind !== "case")) return null;
    var ids = W.wahl, A = (W.liste || []).filter(function (i) { return ids[i.id]; }); if (A.length < 2) return null;
    var weg = {}; A.forEach(function (i) { weg[i.id] = 1; });
    var fa = wdFaecherAb(W.ziel, weg); if (!fa.length || A.length <= fa[0].frei) return null;
    var plan = [], p = 0;
    fa.forEach(function (f) { if (p >= A.length || !f.frei) return; plan.push({ f: f, platten: A.slice(p, p + f.frei) }); p += f.frei; });
    return plan.length > 1 ? { plan: plan, rest: A.slice(p) } : null;
  }

  function aktionsleiste(n) {
    var h = "";
    if (n) {
      h += '<div class="aktion"><div class="azeile"><b>' + n + (n === 1 ? " Platte" : " Platten") + "</b> gewählt</div>";
      // Finger-Weg statt Shift-Klick (19.12.): „Bereich bis hier“ antippen, dann die letzte Platte des Bereichs
      if (FINGER && (W.liste || []).length > 1 && W.letzte && W.wahl[W.letzte])
        h += '<button class="btn klein bereichwahl' + (W.bereichWahl ? " on" : "") + '" id="bereich">' + (W.bereichWahl ? "Jetzt die letzte Platte antippen" : "Bereich bis hier …") + "</button>";
      if (W.ziel) {
        var p = passtNicht(gewaehlt(), W.ziel);
        if (p) h += '<div class="warn">⚠ ' + esc(p) + "</div>";
        var vp = lagerVerteilen();
        if (vp) {
          h += '<div class="plan">' + vp.plan.map(function (x) { return "<span>" + esc(fachKurz(x.f.ort.id)) + " <b>" + x.platten.length + "</b></span>"; }).join("") + "</div>" +
            (vp.rest.length ? '<div class="warn">⚠ ' + vp.rest.length + " passen ab hier nicht mehr hinein und bleiben, wo sie sind.</div>" : "") +
            '<button class="btn primary" id="verteilen">' + zahl(n - vp.rest.length) + " verteilen: " + esc(fachKurz(vp.plan[0].f.ort.id)) + " bis " + esc(fachKurz(vp.plan[vp.plan.length - 1].f.ort.id)) + "</button>" +
            '<button class="btn klein" id="einr">Alle in ' + esc(fachKurz(W.ziel)) + " (übervoll)</button>";
        } else h += '<button class="btn primary" id="einr">' + (p ? "Trotzdem in " : "In ") + esc(fachKurz(W.ziel)) + " einräumen</button>";
      } else h += '<div class="muted klein">Rechts ein Fach wählen – oder die Platten aufs Fach ziehen.</div>';
      var quelleOrt = W.locations[W.quelle] || null;
      if (quelleOrt) h += '<div class="reihe aus"><span class="muted klein">Ausräumen:</span>' +
        (quelleOrt.kind !== "stack" ? '<button class="btn klein" id="aus-stapel">Auf den Stapel</button>' : "") +
        '<button class="btn klein" id="aus-neu" title="Neue Platten gehen zu den Neuzugängen, alle anderen zu „Bestand ohne Fach“">Ohne Fach</button></div>';
      h += '<button class="link klein" id="abbr">Abbrechen</button></div>';
    }
    if (W.undo.length) {
      var u = W.undo[W.undo.length - 1];
      h += '<button class="undo" id="undo">↶ Rückgängig · ' + esc(u.text) + "</button>";
    }
    return h;
  }
  function aktionenBinden() {
    if ($("#einr")) $("#einr").onclick = function () { einraeumen(Object.keys(W.wahl), W.ziel); };
    if ($("#bereich")) $("#bereich").onclick = function () { W.bereichWahl = !W.bereichWahl; renderLager(); };
    if ($("#verteilen")) $("#verteilen").onclick = async function () {
      var vp = lagerVerteilen(); if (!vp) return;
      var teile = vp.plan.map(function (x) { return { ort: x.f.ort, platten: x.platten }; }), nn = teile.reduce(function (s2, x) { return s2 + x.platten.length; }, 0);
      var ok = await vorgangSpeichern(teile, W.locations[W.quelle] ? "umraeumen" : "einraeumen", zahl(nn) + " Platten → " + fachKurz(teile[0].ort.id) + " bis " + fachKurz(teile[teile.length - 1].ort.id));
      if (ok) { W.wahl = {}; W.ziel = null; } render();
    };
    if ($("#abbr")) $("#abbr").onclick = function () { W.wahl = {}; W.ziel = null; W.bereichWahl = false; W.licht = W.locations[W.quelle] ? W.quelle : null; renderLager(); };
    if ($("#aus-neu")) $("#aus-neu").onclick = function () { einraeumen(Object.keys(W.wahl), null); };
    if ($("#aus-stapel")) $("#aus-stapel").onclick = aufDenStapel;
    if ($("#undo")) $("#undo").onclick = rueckgaengig;
  }

  // Passt-Regel wie App (#275): 12″ nur LP · 10″ in LP/10 · 7″ in LP/10/7 · CD überall außer MC · MC in MC/LP · unbekannt überall
  var PASST = { "12": ["lp"], "10": ["lp", "10"], "7": ["lp", "10", "7"], cd: ["lp", "10", "7", "cd"], mc: ["mc", "lp"] };
  var FORMATNAME = { "12": "12″", "10": "10″", "7": "7″", cd: "CD", mc: "Kassette", lp: "LP", nichts: "–" };
  function groesse(i) {
    if (i.size_override) return i.size_override === "12" ? "12" : i.size_override;
    var f = i.format || "";
    if (/7"/.test(f)) return "7"; if (/10"/.test(f)) return "10"; if (/12"|\bLP\b/i.test(f)) return "12";
    if (/\bCD\b/.test(f)) return "cd"; if (/Cass/i.test(f)) return "mc"; return null;
  }
  function fachPasst(locId) {
    var l = W.locations[locId], p = l && W.locations[l.parent_id];
    if (!l || l.kind !== "compartment" || !p || !p.aufbau || !p.aufbau.reihen) return null;   // Raster-Regal, Kiste: alles erlaubt
    var t = String(l.name).toUpperCase(), r = t.charCodeAt(0) - 65, f = parseInt(t.slice(1), 10) - 1, reihe = p.aufbau.reihen[r];
    var fach = reihe && reihe.faecher[f];
    return fach && fach.platten !== false ? (fach.passt || "lp") : null;
  }
  function passtNicht(items, locId) {
    var fp = fachPasst(locId); if (!fp) return "";
    var falsch = items.filter(function (i) { var g = groesse(i); return g && PASST[g].indexOf(fp) < 0; });
    if (!falsch.length) return "";
    var g = groesse(falsch[0]);
    return (falsch.length === 1 ? FORMATNAME[g] + " passt" : falsch.length + " Platten passen") + " laut Plan nicht ins " + FORMATNAME[fp] + "-Fach (" + fachKurz(locId) + ").";
  }
  // wie location_category() in der Datenbank: Raum = fester Platz; Stapel, Tasche ohne Raum, Verliehen = unterwegs
  function festerPlatz(locId) {
    var l = W.locations[locId], n = 0;
    while (l && n++ < 20) { if (l.kind === "loan" || l.kind === "stack") return false; if (!l.parent_id) return l.kind === "room"; l = W.locations[l.parent_id]; }
    return false;
  }

  async function einraeumen(ids, ziel) {
    if (!ids.length || W.busy) return;
    W.busy = true;
    var map = {}; W.items.forEach(function (i) { map[i.id] = i; });
    var vorher = ids.map(function (id) { return { id: id, loc: map[id].location_id || null, neu: !!map[id].is_new }; });
    var upd = { location_id: ziel || null };
    if (ziel && festerPlatz(ziel)) upd.is_new = false;   // Neu-Regel #208: Einräumen an festen Ort beendet „Neu“
    try {
      for (var k = 0; k < ids.length; k += 200) {
        var r = await sb.from("copies").update(upd).in("id", ids.slice(k, k + 200));
        if (r.error) throw r.error;
      }
      ids.forEach(function (id) { map[id].location_id = upd.location_id; if ("is_new" in upd) map[id].is_new = false; });
      var wohin = ziel ? fachKurz(ziel) : "ohne Fach";
      W.undo.push({ text: ids.length + (ids.length === 1 ? " Platte" : " Platten") + " → " + wohin, vorher: vorher });
      if (W.undo.length > 20) W.undo.shift();
      melden((ids.length === 1 ? "1 Platte" : ids.length + " Platten") + (ziel ? " in " + wohin + " eingeräumt." : " jetzt ohne Fach (" + W.inbox + " bzw. " + BESTAND + ")."));
    } catch (e) {
      melden("Das hat nicht geklappt: " + fehlerText(e) + " – bitte neu laden, dann siehst du den echten Stand.");
    }
    W.wahl = {}; W.ziel = null; W.busy = false;
    render();
  }
  async function aufDenStapel() {
    var raum = raumVon(W.quelle);
    if (!raum) { melden("Ohne Raum gibt es keinen Stapel – die Platten sind jetzt ohne Fach."); return einraeumen(Object.keys(W.wahl), null); }
    var st = kinder(raum).filter(function (k) { return k.kind === "stack"; })[0];
    if (!st) {
      var r = await sb.from("locations").insert({ name: "Stapel", kind: "stack", parent_id: raum, sort_order: naechsteOrdnung(raum) }).select(LOC).single();
      if (r.error) { melden("Stapel anlegen hat nicht geklappt: " + fehlerText(r.error)); render(); return; }
      W.locations[r.data.id] = r.data; st = r.data;
    }
    einraeumen(Object.keys(W.wahl), st.id);
  }
  async function rueckgaengig() {
    var u = W.undo.pop(); if (!u || W.busy) return;
    if (u.batch) return vorgangZurueck(u);
    W.busy = true;
    var gruppen = {};
    u.vorher.forEach(function (v) { var k = (v.loc || "") + "|" + v.neu; (gruppen[k] = gruppen[k] || []).push(v.id); });
    try {
      for (var k in gruppen) {
        var teil = k.split("|"), ids = gruppen[k];
        for (var j = 0; j < ids.length; j += 200) {
          var r = await sb.from("copies").update({ location_id: teil[0] || null, is_new: teil[1] === "true" }).in("id", ids.slice(j, j + 200));
          if (r.error) throw r.error;
        }
      }
      var map = {}; W.items.forEach(function (i) { map[i.id] = i; });
      u.vorher.forEach(function (v) { if (map[v.id]) { map[v.id].location_id = v.loc; map[v.id].is_new = v.neu; } });
      melden("Rückgängig: " + u.text);
    } catch (e) { melden("Rückgängig hat nicht geklappt: " + fehlerText(e)); }
    W.busy = false; render();
  }

  // Ziehen: gezogene Platte (oder die ganze Auswahl, wenn sie dazugehört) aufs Fach
  function ziehStart(e, id) {
    if (!W.wahl[id]) { W.wahl = {}; W.wahl[id] = 1; }
    var n = Object.keys(W.wahl).length;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", "mopr");
    var bild = document.createElement("div");
    bild.className = "ziehbild"; bild.textContent = n === 1 ? "1 Platte" : n + " Platten";
    document.body.appendChild(bild); e.dataTransfer.setDragImage(bild, 20, 20);
    setTimeout(function () { bild.remove(); }, 0);
    $$(".cv").forEach(function (c) { c.classList.toggle("gew", !!W.wahl[c.dataset.id]); });
  }
  function ablegenBinden(el) {
    function fachBei(e) { var t = document.elementFromPoint(e.clientX, e.clientY); return t && t.closest ? t.closest(".fach.klick") : null; }
    el.addEventListener("dragover", function (e) {
      var g = fachBei(e); $$(".fach.drop").forEach(function (x) { if (x !== g) x.classList.remove("drop"); });
      if (g) { e.preventDefault(); g.classList.add("drop"); }
    });
    el.addEventListener("dragleave", function (e) { if (!el.contains(e.relatedTarget)) $$(".fach.drop").forEach(function (x) { x.classList.remove("drop"); }); });
    el.addEventListener("drop", function (e) {
      e.preventDefault();
      var g = fachBei(e); if (!g) return;
      if (W.quelle === "ordner" && W.ordnerWahl) { W.ziel = g.dataset.loc; W.licht = g.dataset.loc; renderLager(); return; }   // Ordner: erst Plan zeigen, dann bestätigen
      var ids = Object.keys(W.wahl), ziel = g.dataset.loc;
      // Loslassen = Ort bestimmt. Passt es laut Plan nicht, erst bestätigen (Hinweis links).
      if (passtNicht(gewaehlt(), ziel)) { W.ziel = ziel; W.licht = ziel; renderLager(); return; }
      einraeumen(ids, ziel);
    });
  }

  function cover(i, k) {
    return '<span class="img' + (k ? " " + k : "") + '">' + (i.cover_url ? '<img loading="lazy" alt="" src="' + esc(i.cover_url) + '">' : '<span class="ph">' + esc(cleanArtist(i.artist).slice(0, 18)) + "</span>") + "</span>";
  }

  // „Wo steht sie?“: Raum wechseln, Fach leuchtet, Inhalt links
  function wo(id, umraeumen) {
    var i = W.items.find(function (x) { return x.id === id; }); if (!i) return;
    W.wahl = {}; W.ziel = null; if (umraeumen) { W.wahl[id] = 1; W.letzte = id; }
    var umText = umraeumen ? " Jetzt rechts das neue Fach anklicken und links bestätigen." : "";
    if (!i.location_id) { W.quelle = i.is_new ? "neu" : "bestand"; W.q = ""; W.licht = null; melden((i.is_new ? "„" + i.title + "“ liegt bei " + beiInbox() + "." : "„" + i.title + "“ hat noch kein Fach (" + BESTAND + ").") + umText); render(); return; }
    var l = W.locations[i.location_id], raum = raumVon(i.location_id) || (l && l.kind === "case" && !l.parent_id ? "unterwegs" : W.raum);
    W.raum = raum; store("raum", raum); W.vb = null;
    var ziel = l && l.kind === "compartment" ? l.id : l && l.kind === "case" ? l.id : (W.locations[l && l.parent_id] && W.locations[l.parent_id].kind === "case" ? l.parent_id : l.id);
    W.licht = ziel; W.quelle = i.location_id; W.q = ""; W.zuMoebel = ziel;
    melden("„" + i.title + "“ steht in " + fachKurz(i.location_id) + "." + umText);
    render();
  }

  // =====================================================================
  // WERKSTATT
  // =====================================================================
  var ARTEN = { shelf: "Regal", "case": "Kiste, Tasche oder Koffer" };
  var OB = [["weiss", "Weiß"], ["nussbaum", "Nussbaum"], ["eiche", "Eiche"], ["schwarz", "Schwarz"]];

  function renderWerkstatt() {
    if (!W.sel) { var r0 = raeume()[0]; W.sel = r0 ? { typ: "raum", id: r0.id } : { typ: "neuRaum" }; }
    var h = '<div class="werkbank"><aside class="baum"><button class="bz t0 dc' + (W.sel && W.sel.typ === "discogs" ? " on" : "") + '" id="dc-sel"><span class="bn">DISCOGS</span><span class="bc">' + (W.dc ? "verbunden" : "verbinden") + '</span></button><div class="baumkopf"><span>RÄUME</span><button class="btn klein" id="neuraum">+ Raum</button></div>';
    raeume().forEach(function (r, i, all) {
      h += zeile(r, "raum", 0);
      kinder(r.id).filter(function (k) { return k.kind === "shelf" || k.kind === "case"; }).forEach(function (k) { h += zeile(k, k.kind === "shelf" ? "regal" : "kiste", 1); });
      if (W.sel && W.sel.id === r.id) h += '<div class="baumplus"><button class="btn klein" data-neu="neuRegal">+ Regal</button><button class="btn klein" data-neu="neuKiste">+ Kiste/Tasche</button></div>';
    });
    var ohne = kinder(null).filter(function (l) { return l.kind === "case"; });
    h += '<div class="baumgruppe">UNTERWEGS (OHNE RAUM)</div>';
    ohne.forEach(function (k) { h += zeile(k, "kiste", 1); });
    h += '<div class="baumplus"><button class="btn klein" data-neu="neuKisteOhne">+ Tasche/Koffer</button></div>';
    h += '</aside><section class="form" id="form"></section></div>';
    $("#main").innerHTML = h;
    $("#neuraum").onclick = function () { W.sel = { typ: "neuRaum" }; renderWerkstatt(); };
    $("#dc-sel").onclick = function () { W.sel = { typ: "discogs" }; renderWerkstatt(); };
    $$("[data-sel]").forEach(function (b) { b.onclick = function () { W.sel = { typ: b.dataset.typ, id: b.dataset.sel }; W.bau = false; renderWerkstatt(); }; });
    $$("[data-neu]").forEach(function (b) { b.onclick = function () {
      var t = b.dataset.neu; W.sel = t === "neuKisteOhne" ? { typ: "neuKiste", parent: null } : { typ: t, parent: W.sel.id }; renderWerkstatt(); }; });
    renderForm();
  }
  function zeile(l, typ, tiefe) {
    var n = plattenIn(l.id), on = W.sel && W.sel.id === l.id;
    return '<button class="bz t' + tiefe + (on ? " on" : "") + '" data-sel="' + esc(l.id) + '" data-typ="' + typ + '">' +
      '<span class="bn">' + esc(typ === "raum" ? l.name.toUpperCase() : l.name) + (l.kuerzel ? ' <i>' + esc(l.kuerzel) + "</i>" : "") + "</span>" +
      '<span class="bc">' + (n ? zahl(n) : "") + "</span></button>";
  }

  function renderForm() {
    if (W.bereich === "einraeumen") { renderEinraeumenInhalt(); return; }
    var f = $("#form"), s = W.sel, l = s.id ? W.locations[s.id] : null;
    if (s.typ === "discogs") { formDiscogs(f); return; }
    if (s.typ === "neuRaum") {
      f.innerHTML = '<h2>Neuer Raum</h2><p class="muted">Wo stehen deine Platten? Zum Beispiel Wohnzimmer, Musikzimmer, Keller.</p>' +
        feld("nm", "Name", "") + '<button class="btn primary" id="ok">Raum anlegen</button>';
      $("#nm").focus(); $("#ok").onclick = function () { neuerRaum($("#nm").value); };
      enter("#nm", "#ok"); return;
    }
    if (s.typ === "neuRegal") {
      f.innerHTML = '<h2>Neues Regal in ' + esc(W.locations[s.parent].name) + "</h2>" +
        '<p class="muted">Erst das Grundraster (wie ein Kallax 4 × 4). Besondere Regale danach mit „Aufbau aus Foto“ genau nachbauen.</p>' +
        feld("nm", "Name im Zimmer", "") +
        '<div class="zwei"><div><label for="rw">Reihen</label><input id="rw" type="number" min="1" max="26" value="4"></div><div><label for="sp">Fächer je Reihe</label><input id="sp" type="number" min="1" max="30" value="4"></div></div>' +
        obWahl("weiss") + '<button class="btn primary" id="ok">Regal anlegen</button>';
      $("#nm").focus(); obBinden();
      $("#ok").onclick = function () { neuesRegal(s.parent, $("#nm").value, Number($("#rw").value), Number($("#sp").value), W.obWahl || "weiss"); };
      return;
    }
    if (s.typ === "neuKiste") {
      f.innerHTML = "<h2>Neue Kiste, Tasche oder Koffer" + (s.parent ? " in " + esc(W.locations[s.parent].name) : " (unterwegs)") + "</h2>" +
        '<p class="muted">' + (s.parent ? "Steht im Raum (z. B. Plattenkiste am Boden)." : "Geht mit dir mit (z. B. DJ-Tasche, Plattenkoffer).") + "</p>" +
        feld("nm", "Name", "") + '<button class="btn primary" id="ok">Anlegen</button>';
      $("#nm").focus(); $("#ok").onclick = function () { neueKiste(s.parent, $("#nm").value); }; enter("#nm", "#ok");
      return;
    }
    if (!l) { W.sel = null; renderWerkstatt(); return; }
    var n = plattenIn(l.id);
    if (s.typ === "raum") {
      var mb = kinder(l.id).filter(function (k) { return k.kind === "shelf" || k.kind === "case"; });
      f.innerHTML = "<h2>" + esc(l.name) + '</h2><p class="muted">' + mb.length + " Möbel · " + zahl(n) + " Platten</p>" +
        feldMitKnopf("nm", "Name", l.name, "Umbenennen") +
        '<div class="reihe"><button class="btn" id="hoch">↑ Nach oben</button><button class="btn" id="runter">↓ Nach unten</button>' +
        '<button class="btn" id="ansehen">Im Lager ansehen</button></div>' +
        '<div class="reihe"><button class="btn primary halb" data-neu2="neuRegal">+ Regal</button><button class="btn halb" data-neu2="neuKiste">+ Kiste/Tasche</button></div>' +
        loeschKnopf(n, "Raum");
      $("#nm-ok").onclick = function () { umbenennen(l, $("#nm").value); };
      $("#hoch").onclick = function () { reihenfolge(l, -1); }; $("#runter").onclick = function () { reihenfolge(l, 1); };
      $("#ansehen").onclick = function () { W.raum = l.id; store("raum", l.id); W.vb = null; W.bereich = "lager"; store("bereich", "lager"); render(); };
      $$("[data-neu2]").forEach(function (b) { b.onclick = function () { W.sel = { typ: b.dataset.neu2, parent: l.id }; renderWerkstatt(); }; });
      if ($("#weg")) $("#weg").onclick = function () { loeschen(l); };
      return;
    }
    // Regal / Kiste
    var istRegal = l.kind === "shelf", raumOpts = '<option value="">' + (istRegal ? "– bitte wählen –" : "Unterwegs (ohne Raum)") + "</option>" + raeume().map(function (r) {
      return '<option value="' + esc(r.id) + '"' + (r.id === l.parent_id ? " selected" : "") + ">" + esc(r.name) + "</option>"; }).join("");
    var h = "<h2>" + esc(l.name) + '</h2><p class="muted">' + ARTEN[l.kind] + " · " + zahl(n) + " Platten" + (istRegal && l.aufbau ? " · eigener Aufbau" + (l.aufbau.modell ? " (" + esc(l.aufbau.modell) + ")" : "") : istRegal ? " · Raster " + (l.grid_rows || "?") + " × " + (l.grid_cols || "?") : "") + "</p>";
    if (istRegal) h += '<div class="vorschau" id="vorschau"></div>';
    h += feldMitKnopf("nm", "Name im Zimmer", l.name, "Umbenennen") + feldMitKnopf("kz", "Kürzel (1–3 Zeichen, z. B. T für T·B3)", l.kuerzel || "", "Ändern") +
      '<div><label for="rm">Raum</label><select id="rm">' + raumOpts + "</select></div>";
    if (istRegal) {
      h += obWahl(l.oberflaeche || "weiss");
      if (!l.aufbau) h += '<div class="zwei"><div><label for="rw">Reihen</label><input id="rw" type="number" min="1" max="26" value="' + (l.grid_rows || 4) + '"></div>' +
        '<div><label for="sp">Fächer je Reihe</label><input id="sp" type="number" min="1" max="30" value="' + (l.grid_cols || 4) + '"></div></div>' +
        '<button class="btn" id="raster">Raster übernehmen</button>';
      h += '<div class="zwei"><div><label for="kp">Platten je Fach (ca.)</label><input id="kp" type="number" min="1" max="1000" value="' + (l.capacity || 80) + '"></div><div class="unten"><button class="btn" id="kp-ok">Speichern</button></div></div>';
      h += '<button class="btn bau" id="bau">' + (l.aufbau ? "Aufbau bearbeiten (Maße, Türen, Schubladen)" : "Genau nachbauen: Aufbau aus Foto oder Maßen") + "</button>";
    } else {
      h += '<div class="zwei"><div><label for="kp">Platten (ca.)</label><input id="kp" type="number" min="1" max="1000" value="' + (l.capacity || 80) + '"></div><div class="unten"><button class="btn" id="kp-ok">Speichern</button></div></div>';
    }
    h += '<div class="reihe"><button class="btn" id="hoch">↑ Nach oben</button><button class="btn" id="runter">↓ Nach unten</button>' +
      (l.parent_id || !istRegal ? '<button class="btn" id="ansehen">Im Lager ansehen</button>' : "") + "</div>" + loeschKnopf(n, ARTEN[l.kind]);
    f.innerHTML = h + '<div id="baubox"></div>';
    if (istRegal) vorschau(l);
    $("#nm-ok").onclick = function () { umbenennen(l, $("#nm").value); };
    $("#kz-ok").onclick = function () { kuerzel(l, $("#kz").value); };
    $("#rm").onchange = function () { if (istRegal && !this.value) return; feld1(l, { parent_id: this.value || null }, "Raum geändert."); };
    $("#kp-ok").onclick = function () { var v = Math.round(Number($("#kp").value)); if (v >= 1 && v <= 1000) feld1(l, { capacity: v }, "Gespeichert."); };
    $("#hoch").onclick = function () { reihenfolge(l, -1); }; $("#runter").onclick = function () { reihenfolge(l, 1); };
    if ($("#ansehen")) $("#ansehen").onclick = function () { W.raum = l.parent_id || "unterwegs"; store("raum", W.raum); W.vb = null; W.licht = null; W.bereich = "lager"; store("bereich", "lager"); render(); };
    if ($("#weg")) $("#weg").onclick = function () { loeschen(l); };
    if (istRegal) {
      obBinden(function (ob) { feld1(l, { oberflaeche: ob }, "Oberfläche: " + OB.filter(function (o) { return o[0] === ob; })[0][1] + "."); });
      if ($("#raster")) $("#raster").onclick = function () { raster(l, Math.round(Number($("#rw").value)), Math.round(Number($("#sp").value))); };
      $("#bau").onclick = function () { bauen(l); };
      if (W.bau === l.id) bauen(l);
    }
  }
  function feld(id, label, wert) { return '<div><label for="' + id + '">' + label + '</label><input id="' + id + '" type="text" maxlength="80" value="' + esc(wert) + '"></div>'; }
  function feldMitKnopf(id, label, wert, knopf) {
    return '<div><label for="' + id + '">' + label + '</label><div class="mitknopf"><input id="' + id + '" type="text" maxlength="' + (id === "kz" ? 3 : 80) + '" value="' + esc(wert) + '"><button class="btn" id="' + id + '-ok">' + knopf + "</button></div></div>";
  }
  function enter(feldSel, knopfSel) { $(feldSel).onkeydown = function (e) { if (e.key === "Enter") $(knopfSel).click(); }; }
  function obWahl(akt) {
    W.obWahl = akt;
    return '<div><label>Oberfläche</label><div class="seg ob">' + OB.map(function (o) {
      return '<button data-ob="' + o[0] + '" class="' + (akt === o[0] ? "on" : "") + '"><span class="farbe" style="background:' + Z.FARBEN[o[0]].holz + '"></span>' + o[1] + "</button>"; }).join("") + "</div></div>";
  }
  function obBinden(cb) { $$(".ob button").forEach(function (b) { b.onclick = function () { W.obWahl = b.dataset.ob; $$(".ob button").forEach(function (x) { x.classList.toggle("on", x === b); }); if (cb) cb(b.dataset.ob); }; }); }
  function loeschKnopf(n, was) {
    return n ? '<p class="muted klein">Löschen geht erst, wenn hier keine Platten mehr stehen (' + zahl(n) + ").</p>"
      : '<button class="btn gefahr" id="weg">' + esc(was) + " löschen</button>";
  }
  function vorschau(l) {
    var orte = {}, m = inhalt(); kinder(l.id).forEach(function (k) { orte[String(k.name).toUpperCase()] = k; });
    var r = Z.regal(l, 0, 0, { orte: orte, inhalt: m });
    $("#vorschau").innerHTML = '<svg class="vsvg" viewBox="' + [-6, -r.h - 6, r.w + 12, r.h + 12].join(" ") + '" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><filter id="weich"><feGaussianBlur stdDeviation="1.2"/></filter></defs>' + r.svg + "</svg>";
  }
  // Bestehende Regal-Werkstatt (Foto, Maße, Türen, Schubladen) für genau dieses Regal
  function bauen(l) {
    W.bau = l.id;
    var box = $("#baubox"); if (!box || !window.MOPRRegal) return;
    box.innerHTML = '<div class="baukopf"><h3>Aufbau „' + esc(l.name) + '“</h3><button class="btn" id="bauzu">Schließen</button></div><div id="werk"></div>';
    $("#bauzu").onclick = async function () { W.bau = false; await ladeOrte(); renderWerkstatt(); };
    window.MOPRRegal.render($("#werk"), { sb: sb, locations: W.locations, items: W.items, esc: esc, collator: collator, start: l.id, nurDieses: true });
    $("#baubox").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- Schreiben (jede Änderung lädt die Orte neu) ----------
  async function schreib(fn, ok) {
    if (W.busy) return; W.busy = true;
    try { var r = await fn(); if (r && r.error) throw r.error; await ladeOrte(); melden(ok); }
    catch (e) { melden("Das hat nicht geklappt: " + fehlerText(e)); }
    W.busy = false; render();
  }
  function fehlerText(e) {
    var m = (e && (e.message || e.details)) || String(e);
    if (/kuerzel/i.test(m) && /unique|duplicate/i.test(m)) return "Dieses Kürzel ist schon vergeben.";
    if (/kuerzel/i.test(m)) return "Kürzel: nur A–Z und 0–9, höchstens 3 Zeichen.";
    return m;
  }
  function naechsteOrdnung(parent) { return kinder(parent).reduce(function (s, k) { return Math.max(s, k.sort_order || 0); }, 0) + 1; }
  function normal(t) { return String(t || "").trim().replace(/\s+/g, " ").slice(0, 80); }

  // Kürzel wie in der App (RegalKuerzel.swift): Großbuchstaben, Umlaute aufgelöst, A–Z/0–9, höchstens 3
  function kNorm(t) { return String(t || "").replace(/ß/g, "S").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3); }
  function kVorschlag(name, ausser) {
    var vergeben = {}; Object.values(W.locations).forEach(function (l) { if (l.kuerzel && l.id !== ausser) vergeben[l.kuerzel] = 1; });
    var b = kNorm(name).charAt(0) || "R"; if (!vergeben[b]) return b;
    for (var n = 2; n < 100; n++) if (!vergeben[b + n]) return b + n;
    return b;
  }

  function neuerRaum(name) {
    name = normal(name); if (!name) return;
    schreib(async function () {
      var r = await sb.from("locations").insert({ name: name, kind: "room", parent_id: null, sort_order: naechsteOrdnung(null) }).select("id").single();
      if (!r.error) W.sel = { typ: "raum", id: r.data.id };
      return r;
    }, "Raum „" + name + "“ angelegt.");
  }
  function neuesRegal(parent, name, rows, cols, ob) {
    name = normal(name); if (!name) return;
    if (!(rows >= 1 && rows <= 26 && cols >= 1 && cols <= 30)) { melden("Reihen 1–26, Fächer 1–30."); render(); return; }
    schreib(async function () {
      var r = await sb.from("locations").insert({ name: name, kind: "shelf", parent_id: parent, sort_order: naechsteOrdnung(parent), grid_rows: rows, grid_cols: cols,
        kuerzel: kVorschlag(name), oberflaeche: ob }).select(LOC).single();
      if (r.error) return r;
      var faecher = [];
      for (var i = 1; i <= rows; i++) for (var j = 1; j <= cols; j++)
        faecher.push({ parent_id: r.data.id, name: String.fromCharCode(64 + i) + j, kind: "compartment", grid_row: i, grid_col: j, sort_order: (i - 1) * cols + j });
      var f = await sb.from("locations").insert(faecher);
      W.sel = { typ: "regal", id: r.data.id };
      return f;
    }, "Regal „" + name + "“ mit " + rows * cols + " Fächern angelegt.");
  }
  function neueKiste(parent, name) {
    name = normal(name); if (!name) return;
    schreib(async function () {
      var r = await sb.from("locations").insert({ name: name, kind: "case", parent_id: parent || null, sort_order: naechsteOrdnung(parent || null), kuerzel: kVorschlag(name) }).select("id").single();
      if (!r.error) W.sel = { typ: "kiste", id: r.data.id };
      return r;
    }, "„" + name + "“ angelegt.");
  }
  function umbenennen(l, name) { name = normal(name); if (!name || name === l.name) return; feld1(l, { name: name }, "Umbenannt in „" + name + "“."); }
  function feld1(l, upd, ok) { schreib(function () { return sb.from("locations").update(upd).eq("id", l.id); }, ok); }
  function kuerzel(l, t) {
    var k = kNorm(t);
    if (!k) { melden("Bitte ein Kürzel eingeben (1–3 Zeichen)."); render(); return; }
    var an = Object.values(W.locations).filter(function (x) { return x.kuerzel === k && x.id !== l.id; })[0];
    if (an) { melden("„" + k + "“ ist schon vergeben – an „" + an.name + "“."); render(); return; }
    feld1(l, { kuerzel: k }, "Kürzel „" + k + "“ gespeichert.");
  }
  function reihenfolge(l, dir) {
    var g = kinder(l.parent_id).filter(function (k) { return l.kind === "room" ? k.kind === "room" : k.kind !== "compartment"; });
    var i = g.findIndex(function (k) { return k.id === l.id; }), j = i + dir;
    if (j < 0 || j >= g.length) return;
    var tmp = g[i]; g[i] = g[j]; g[j] = tmp;
    schreib(async function () {
      for (var n = 0; n < g.length; n++) if ((g[n].sort_order || 0) !== n + 1) { var r = await sb.from("locations").update({ sort_order: n + 1 }).eq("id", g[n].id); if (r.error) return r; }
    }, "Reihenfolge geändert.");
  }
  function loeschen(l) {
    if (plattenIn(l.id)) return;   // Schutz: nie Platten heimlich zu den Neuzugängen schieben
    var unter = unterbaum(l.id).length - 1;
    if (!confirm("„" + l.name + "“" + (unter ? " und " + unter + " leere Fächer/Orte darin" : "") + " löschen? Das lässt sich nicht rückgängig machen.")) return;
    schreib(function () { W.sel = null; return sb.from("locations").delete().eq("id", l.id); }, "„" + l.name + "“ gelöscht.");
  }
  // Raster ändern wie die App (applyGrid, #185): volle Fächer außerhalb sperren, leere außerhalb löschen, fehlende anlegen
  function raster(l, rows, cols) {
    if (!(rows >= 1 && rows <= 26 && cols >= 1 && cols <= 30)) { melden("Reihen 1–26, Fächer 1–30."); render(); return; }
    var kids = kinder(l.id), m = inhalt();
    function pos(k) { if (k.grid_row && k.grid_col) return [k.grid_row, k.grid_col]; var t = String(k.name).toUpperCase(), c = t.charCodeAt(0) - 64, n = parseInt(t.slice(1), 10); return c >= 1 && c <= 26 && n > 0 ? [c, n] : null; }
    var aussen = kids.filter(function (k) { var p = pos(k); return p && (p[0] > rows || p[1] > cols); });
    var voll = aussen.filter(function (k) { return plattenIn(k.id); });
    if (voll.length) { melden("Geht nicht: " + voll.map(function (k) { return k.name + " (" + plattenIn(k.id) + ")"; }).join(", ") + " – erst umräumen."); render(); return; }
    schreib(async function () {
      var r = await sb.from("locations").update({ grid_rows: rows, grid_cols: cols }).eq("id", l.id); if (r.error) return r;
      var byName = {}; kids.forEach(function (k) { if (!byName[String(k.name).toUpperCase()]) byName[String(k.name).toUpperCase()] = k; });
      var neu = [];
      for (var i = 1; i <= rows; i++) for (var j = 1; j <= cols; j++) {
        var name = String.fromCharCode(64 + i) + j, o = (i - 1) * cols + j, alt = byName[name];
        if (alt) { if (alt.grid_row !== i || alt.grid_col !== j || alt.sort_order !== o) { var u = await sb.from("locations").update({ grid_row: i, grid_col: j, sort_order: o }).eq("id", alt.id); if (u.error) return u; } }
        else neu.push({ parent_id: l.id, name: name, kind: "compartment", grid_row: i, grid_col: j, sort_order: o });
      }
      if (neu.length) { var ins = await sb.from("locations").insert(neu); if (ins.error) return ins; }
      var leer = aussen.filter(function (k) { return !plattenIn(k.id); }).map(function (k) { return k.id; });
      if (leer.length) return sb.from("locations").delete().in("id", leer);
    }, "Raster " + rows + " × " + cols + " übernommen.");
  }


  // =====================================================================
  // D3: DISCOGS am Desktop – verbinden, importieren, Ordner aufs Regal
  // =====================================================================
  var RUECK = location.origin + location.pathname;   // Rückkehr nach dem Discogs-Anmelden
  async function discogs(action, body) {
    var r = await sb.functions.invoke("discogs", { body: Object.assign({ action: action }, body || {}) });
    if (r.error) { var m = ""; try { m = (await r.error.context.json()).error; } catch (x) {} throw new Error(m || r.error.message || "Discogs antwortet nicht."); }
    return r.data;
  }
  async function ladeDiscogs() {
    var p = await sb.from("discogs_profiles").select("username, connected_at, auto_sync, location_field_id").maybeSingle();
    if (p.error) p = await sb.from("discogs_profiles").select("username, connected_at, auto_sync").maybeSingle();
    W.dc = p.data || null;
    var c = await sb.from("copies").select("id, discogs_folder_id").not("discogs_folder_id", "is", null).range(0, 9999);
    W.ordnerVon = {}; (c.data || []).forEach(function (x) { W.ordnerVon[x.id] = x.discogs_folder_id; });
  }
  // Rückkehr von Discogs: ?oauth_token=…&oauth_verifier=…
  async function discogsRueckkehr() {
    var q = new URLSearchParams(location.search), t = q.get("oauth_token"), v = q.get("oauth_verifier");
    if (!t) return;
    history.replaceState(null, "", RUECK);
    if (!v) { melden("Discogs-Verbindung abgebrochen."); return; }
    try { var r = await discogs("oauth_finish", { oauth_token: t, oauth_verifier: v }); melden("Mit Discogs verbunden als " + r.username + "."); if (W.bereich !== "einraeumen") { W.bereich = "werkstatt"; W.sel = { typ: "discogs" }; } }
    catch (e) { melden("Verbinden hat nicht geklappt: " + e.message); }
  }
  async function discogsVerbinden() {
    try { var r = await discogs("oauth_start", { callback: RUECK }); location.href = r.authorize_url; }
    catch (e) { melden("Verbinden hat nicht geklappt: " + e.message); render(); }
  }

  function formDiscogs(f) {
    var d = W.dc;
    if (!d) {
      f.innerHTML = '<h2>Discogs</h2><p class="muted">Verbinde dein Discogs-Konto. MOPR übernimmt deine Sammlung und Wunschliste und gleicht danach in beide Richtungen ab. Bei Discogs wird nichts gelöscht.</p>' +
        '<button class="btn primary" id="dc-verb">Mit Discogs verbinden</button><p class="muted klein">Du wirst zu Discogs geschickt, meldest dich dort an und kommst hierher zurück.</p>';
      $("#dc-verb").onclick = discogsVerbinden; return;
    }
    var imp = W.import || {};
    f.innerHTML = '<h2>Discogs</h2><p class="muted">Verbunden als <b>' + esc(d.username) + "</b>" + (d.connected_at ? " seit " + new Date(d.connected_at).toLocaleDateString("de-DE") : "") + ".</p>" +
      '<div class="dc-karte"><h3>Sammlung übernehmen</h3><p class="muted">Holt alle Platten aus deiner Discogs-Sammlung. Schon vorhandene werden übersprungen. Platten ohne Lagerort landen unter „' + BESTAND + '“ – sie stehen ja schon irgendwo, nur das Fach fehlt noch.</p>' +
      (imp.laeuft ? '<div class="fortschritt"><div style="width:' + Math.round(100 * imp.seite / Math.max(1, imp.seiten)) + '%"></div></div><p class="klein">' + esc(imp.text) + "</p>"
        : '<div class="reihe"><button class="btn primary halb" id="dc-samm">Sammlung importieren</button><button class="btn halb" id="dc-wun">Wunschliste importieren</button></div>' + (imp.text ? '<p class="klein">' + esc(imp.text) + "</p>" : "")) +
      '</div><div class="dc-karte"><h3>Ordner aufs Regal</h3><p class="muted">Hast du bei Discogs Ordner (z. B. „Jazz“, „Kallax oben“)? Im Lager unter „Discogs-Ordner“ ziehst du einen Ordner aufs Fach – seine Platten ohne Platz werden dort eingeräumt oder ab dort auf die nächsten Fächer verteilt.</p>' +
      '<button class="btn" id="dc-ordner">Zu den Discogs-Ordnern im Lager</button></div>';
    if ($("#dc-samm")) $("#dc-samm").onclick = function () { importieren("import_collection", "Sammlung"); };
    if ($("#dc-wun")) $("#dc-wun").onclick = function () { importieren("import_wantlist", "Wunschliste"); };
    $("#dc-ordner").onclick = function () { W.bereich = "lager"; store("bereich", "lager"); W.quelle = "neu"; W.wahl = {}; render(); };
  }
  async function importieren(action, was) {
    W.import = { laeuft: true, seite: 0, seiten: 1, text: was + " wird geholt …" }; renderForm();
    var neu = 0, verk = 0, uebr = 0;
    try {
      for (var page = 1; ; page++) {
        var r = await discogs(action, { page: page });
        neu += r.imported || 0; verk += r.linked || 0; uebr += r.skipped || 0;
        W.import = { laeuft: true, seite: page, seiten: r.pages || 1, text: "Seite " + page + " von " + (r.pages || 1) + " · " + neu + " neu · " + uebr + " schon da" };
        if ($("#form") && (W.bereich === "einraeumen" || W.sel && W.sel.typ === "discogs")) renderForm();
        if (page >= (r.pages || 1)) break;
        await new Promise(function (ok) { setTimeout(ok, 1100); });   // Discogs-Limit schonen
      }
      W.import = { text: "✓ " + was + ": " + neu + " neu übernommen, " + uebr + " waren schon da" + (verk ? ", " + verk + " verknüpft" : "") + "." };
      if (neu || verk) { await loadAll(true); return; }
    } catch (e) { W.import = { text: "Abgebrochen: " + e.message + " – erneut starten setzt fort (Vorhandenes wird übersprungen)." }; }
    renderForm();
  }

  // ---------- Ordner im Lager ----------
  async function ladeOrdner() {
    if (W.ordner || W.ordnerLaedt) return;
    W.ordnerLaedt = true;
    try { var r = await discogs("folders"); W.ordner = r.folders || []; }
    catch (e) {
      // ohne Server-Update: Ordner nur mit Nummer
      var z = {}; Object.keys(W.ordnerVon || {}).forEach(function (k) { var f = W.ordnerVon[k]; if (f) z[f] = (z[f] || 0) + 1; });
      W.ordner = Object.keys(z).filter(function (f) { return f !== "1"; }).map(function (f) { return { id: Number(f), name: "Ordner " + f, count: z[f], ohneName: true }; });
    }
    W.ordnerLaedt = false;
    // nur die gerade sichtbare Ansicht neu zeichnen (früher sprang die Werkstatt hier ins Lager)
    if (W.bereich === "werkstatt" || W.bereich === "einraeumen") { if ($("#form")) renderForm(); } else if (W.bereich === "lager") renderLager();
  }
  function ohnePlatz(i) { if (!i.location_id) return true; var l = W.locations[i.location_id]; return l && l.kind === "stack"; }
  function ordnerPlatten(fid) { return W.items.filter(function (i) { return W.ordnerVon[i.id] === fid && ohnePlatz(i); }); }
  function ordnerListe() {
    if (!W.ordner) { ladeOrdner(); return '<p class="muted leertext">Ordner werden geholt …</p>'; }
    if (!W.ordner.length) return '<p class="muted leertext">In deiner Discogs-Sammlung gibt es keine eigenen Ordner.</p>';
    return '<div class="ordner">' + W.ordner.map(function (o) {
      var n = ordnerPlatten(o.id).length;
      return '<div class="okarte' + (W.ordnerWahl === o.id ? " gew" : "") + (n ? "" : " leer") + '" draggable="' + (n ? "true" : "false") + '" data-ordner="' + o.id + '">' +
        '<span class="oname">' + esc(o.name) + '</span><span class="ozahl">' + (n ? zahl(n) + " ohne Platz" : "alle eingeräumt") + " · " + zahl(o.count) + "</span></div>"; }).join("") + "</div>" +
      (W.ordner.some(function (o) { return o.ohneName; }) ? '<p class="muted klein">Ordner-Namen kommen mit dem nächsten Server-Update.</p>' : "");
  }
  function ordnerBinden() {
    $$(".okarte").forEach(function (k) {
      var id = Number(k.dataset.ordner);
      k.onclick = function () { if (k.classList.contains("leer")) return; W.ordnerWahl = W.ordnerWahl === id ? null : id; W.ziel = null; renderLager(); };
      k.ondragstart = function (e) { W.ordnerWahl = id; W.wahl = {}; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "ordner"); };
    });
  }
  // Ziel-Fächer ab dem gewählten Fach: gleiche Reihenfolge wie im Regal (A1, A2 … B1 …), nur Fächer mit Platten
  function faecherAb(zielId) {
    var z = W.locations[zielId]; if (!z || z.kind !== "compartment") return [z];
    var regal = W.locations[z.parent_id], g = Z.geometrie(regal), kap = {}, ok = {};
    g.faecher.forEach(function (f) { if (f.platten) { ok[f.name] = 1; kap[f.name] = f.cap; } });
    var liste = kinder(regal.id).filter(function (k) { return k.kind === "compartment" && ok[String(k.name).toUpperCase()]; })
      .sort(function (a, b) { return (a.grid_row || 0) - (b.grid_row || 0) || (a.grid_col || 0) - (b.grid_col || 0) || collator.compare(a.name, b.name); });
    var i = liste.findIndex(function (k) { return k.id === zielId; });
    return liste.slice(Math.max(0, i)).map(function (k) { k._kap = k.capacity || kap[String(k.name).toUpperCase()] || regal.capacity || 80; return k; });
  }
  function ordnerPlan(fid, zielId) {
    var pl = ordnerPlatten(fid).slice().sort(function (a, b) { return collator.compare(sortName(a.artist), sortName(b.artist)) || collator.compare(a.title, b.title); });
    var m = inhalt(), plan = [], rest = pl.slice();
    faecherAb(zielId).forEach(function (f) {
      if (!rest.length || !f) return;
      var frei = f.kind === "compartment" ? Math.max(0, f._kap - (m[f.id] || []).length) : rest.length;
      if (!frei) return;
      plan.push({ ort: f, platten: rest.splice(0, frei) });
    });
    return { alle: pl, plan: plan, rest: rest };
  }
  function ordnerAktion() {
    var o = (W.ordner || []).filter(function (x) { return x.id === W.ordnerWahl; })[0]; if (!o) return "";
    var n = ordnerPlatten(o.id).length, h = '<div class="aktion"><div class="azeile">Ordner <b>„' + esc(o.name) + "“</b> · " + zahl(n) + " ohne Platz</div>";
    if (!W.ziel) return h + '<div class="muted klein">Rechts ein Fach wählen – oder den Ordner aufs Fach ziehen.</div><button class="link klein" id="o-abbr">Abbrechen</button></div>';
    var p = ordnerPlan(o.id, W.ziel), erste = p.plan[0], letzte = p.plan[p.plan.length - 1];
    if (!p.plan.length) return h + '<div class="warn">⚠ Ab ' + esc(fachKurz(W.ziel)) + " ist kein Platz frei.</div><button class=\"link klein\" id=\"o-abbr\">Abbrechen</button></div>";
    var warn = passtNicht(p.alle, W.ziel);
    h += '<div class="plan">' + p.plan.map(function (x) { return "<span>" + esc(fachKurz(x.ort.id)) + " <b>" + x.platten.length + "</b></span>"; }).join("") + "</div>";
    if (p.rest.length) h += '<div class="warn">⚠ ' + p.rest.length + " Platten passen ab hier nicht mehr hinein und bleiben, wo sie sind.</div>";
    if (warn) h += '<div class="warn">⚠ ' + esc(warn) + "</div>";
    h += '<button class="btn primary" id="o-ok">' + (p.plan.length === 1 ? zahl(erste.platten.length) + " in " + esc(fachKurz(erste.ort.id)) + " einräumen" :
      zahl(n - p.rest.length) + " verteilen: " + esc(fachKurz(erste.ort.id)) + " bis " + esc(fachKurz(letzte.ort.id))) + "</button>" +
      '<p class="muted klein">Sortiert A–Z nach Künstler, jedes Fach bis es voll ist.</p><button class="link klein" id="o-abbr">Abbrechen</button></div>';
    return h;
  }
  async function ordnerEinraeumen() {
    var p = ordnerPlan(W.ordnerWahl, W.ziel); if (!p.plan.length || W.busy) return;
    W.busy = true;
    var vorher = [], n = 0;
    try {
      for (var x = 0; x < p.plan.length; x++) {
        var ort = p.plan[x].ort, ids = p.plan[x].platten.map(function (i) { return i.id; }), upd = { location_id: ort.id };
        if (festerPlatz(ort.id)) upd.is_new = false;
        p.plan[x].platten.forEach(function (i) { vorher.push({ id: i.id, loc: i.location_id || null, neu: !!i.is_new }); });
        for (var k = 0; k < ids.length; k += 200) { var r = await sb.from("copies").update(upd).in("id", ids.slice(k, k + 200)); if (r.error) throw r.error; }
        p.plan[x].platten.forEach(function (i) { i.location_id = ort.id; if ("is_new" in upd) i.is_new = false; });
        n += ids.length;
      }
      var o = (W.ordner || []).filter(function (y) { return y.id === W.ordnerWahl; })[0];
      W.undo.push({ text: "Ordner „" + (o ? o.name : "") + "“ (" + n + ")", vorher: vorher });
      melden(n + " Platten eingeräumt" + (p.plan.length > 1 ? " (" + p.plan.length + " Fächer)" : "") + ".");
    } catch (e) {
      W.undo.push({ text: "Ordner (teilweise, " + vorher.length + ")", vorher: vorher });
      melden("Unterbrochen: " + fehlerText(e) + " – mit Rückgängig zurück oder neu laden.");
    }
    W.ordnerWahl = null; W.ziel = null; W.busy = false; render();
  }

  // =====================================================================
  // EINRÄUMEN (Konzept Fassung 3, Go 02.12.): erst klären, ob die Sammlung bei Discogs ist (und mit Lagerort),
  // dann der passende Weg: D+ Import · D sortiert Fachgrenzen · D durcheinander / A1 Fach-Serie (iPhone, #28) · A2 erfassen + Neu ordnen
  // Gespeichert wird immer in EINEM Schritt (lager_einraeumen), ein Rückgängig für alles (lager_rueckgaengig).
  // =====================================================================
  function sortKuenstler(i) { var a = cleanArtist(i.artist); return W.sortAs && W.sortAs[a.toLowerCase()] || sortName(a); }
  function klaeren(i) { var a = cleanArtist(i.artist).trim(); return !a || /^(various|various artists|verschiedene|v\.?a\.?|unknown artist)$/i.test(a); }
  function genreVon(i) { return i.sort_genre || (i.genres || [])[0] || "~ohne Genre"; }
  function stilVon(i) { return (i.styles || [])[0] || genreVon(i); }
  function kurzname(i) { var a = cleanArtist(i.artist); return a.length > 18 ? a.slice(0, 17) + "…" : a; }
  function plattenText(i) { return cleanArtist(i.artist) + " – " + (i.title || ""); }
  // Regale UND Kisten (Umzugskisten im Keller, Plattenkisten …): eine Kiste ohne Unterteilung zählt als ein Fach
  function eeRegale() {
    var out = [];
    raeume().forEach(function (r) { kinder(r.id).forEach(function (k) { if (k.kind === "shelf" || k.kind === "case") out.push(k); }); });
    kinder(null).forEach(function (k) { if (k.kind === "case") out.push(k); });
    return out;
  }
  function raumName(l) { var p = W.locations[l.parent_id]; return p ? p.name : "Unterwegs"; }
  function zeichneEinheit(regal, orte, m, licht) {
    if (regal.kind === "case") {
      var n = (m[regal.id] || []).length + kinder(regal.id).reduce(function (s, k) { return s + (m[k.id] || []).length; }, 0);
      return Z.kiste(regal, 0, 0, n, licht === regal.id || kinder(regal.id).some(function (k) { return k.id === licht; }));
    }
    return Z.regal(regal, 0, 0, { orte: orte, inhalt: m, licht: licht });
  }
  // Fächer eines Regals, die Platten fassen, in Lese-Reihenfolge (A1, A2 … B1 …), mit Kapazität _kap
  function regalFaecher(rid) {
    var r = W.locations[rid]; if (!r) return [];
    if (r.kind === "case") {
      var ks = kinder(rid).filter(function (k) { return k.kind !== "stack"; });
      if (!ks.length) { r._kap = r.capacity || 80; return [r]; }
      return ks.map(function (k) { k._kap = k.capacity || r.capacity || 80; return k; });
    }
    var erstes = kinder(rid).filter(function (k) { return k.kind === "compartment"; })
      .sort(function (a, b) { return (a.grid_row || 0) - (b.grid_row || 0) || (a.grid_col || 0) - (b.grid_col || 0) || collator.compare(a.name, b.name); })[0];
    return erstes ? faecherAb(erstes.id).filter(Boolean) : [];
  }
  function fgState() {
    if (!W.fg) {
      var s = null; try { s = JSON.parse(localStorage.getItem("mopr.werk.fg." + W.user.id) || "null"); } catch (e) {}
      W.fg = Object.assign({ weg: null, regale: [], regel: {}, quelle: "bestand", various: "v", grenzen: {}, ausnahmen: {}, gruppen: {}, aktiv: null }, s || {});
      if (!W.fg.ausnahmen) W.fg.ausnahmen = {};
      if (!W.fg.gruppen) W.fg.gruppen = {};
      if (W.fg.quelle === "ohne") W.fg.quelle = "bestand";
    }
    return W.fg;
  }
  function fgSichern() { try { localStorage.setItem("mopr.werk.fg." + W.user.id, JSON.stringify(W.fg)); } catch (e) {} }
  function wegSetzen(weg) { var g = fgState(); g.weg = weg; fgSichern(); W.meldung = ""; renderForm(); var f = $("#form"); if (f) f.scrollTop = 0; }

  // ---------- Dein Fall: erst Discogs klären, dann der passende Weg (Tabelle „Die Fälle zu Ende gedacht“, Georges 02.12.) ----------
  //   D+              Discogs, Lagerort dort eingetragen      → Import legt alles an (nur beim ersten Import!)
  //   D, sortiert     Discogs ohne Lagerort, Regal sortiert   → Fachgrenzen (Desktop)
  //   D, durcheinander Discogs, Regal unsortiert              → Fach-Serie „Fach füllen“ (iPhone)
  //   A1              kein Discogs, Ordnung bleibt            → Fach-Serie, Scan legt neu an (iPhone)
  //   A2              kein Discogs, alles neu einräumen       → erfassen (iPhone), dann Neu ordnen (Desktop)
  var FRAGEN = ["discogs", "lagerort", "regal", "ordnung"];
  function antworten() { var g = fgState(); if (!g.a) g.a = {}; return g.a; }
  function antwort(k, v) {
    var a = antworten(), i = FRAGEN.indexOf(k);
    a[k] = v; FRAGEN.slice(i + 1).forEach(function (x) { delete a[x]; });   // spätere Antworten hängen an dieser
    fgSichern(); renderForm();
    var neu = $$("#form .frage, #form .fall").pop(); if (neu) neu.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function fall() {
    var a = antworten();
    if (a.discogs === "ja") return a.lagerort === "ja" ? "D+" : a.lagerort === "nein" ? (a.regal === "sortiert" ? "D sortiert" : a.regal === "durcheinander" ? "D durcheinander" : null) : null;
    if (a.discogs === "nein") return a.ordnung === "behalten" ? "A1" : a.ordnung === "neu" ? "A2" : null;
    return null;
  }
  function formEinraeumen(f) {
    var g = fgState();
    f.classList.toggle("breit", g.weg === "sortiert" || g.weg === "wand");
    f.classList.toggle("wandmodus", g.weg === "wand");
    if (g.weg === "sortiert") return formFachgrenzen(f);
    if (g.weg === "ordnen") return formNeuOrdnen(f);
    if (g.weg === "wand") return formWand(f);
    formFall(f);
  }
  function zurueckKopf() { return ""; }   // seit #315 führt die Leiste links (Dein Weg · Plattenwand · Fachgrenzen · Neu ordnen)
  function letzterVorgang() {
    return W.eeLetzter ? '<div class="dc-karte ergebnis"><p>Letzter Vorgang: <b>' + esc(W.eeLetzter.text) + '</b></p><div class="reihe"><button class="btn" id="ee-undo">Ganzen Vorgang rückgängig machen</button>' +
      '<button class="btn" id="ee-lager">Im Lager ansehen</button></div></div>' : "";
  }
  function frage(k, nr, text, wahl, hilfe) {
    var a = antworten();
    return '<div class="dc-karte frage' + (a[k] ? " beantwortet" : "") + '"><h3>' + nr + " · " + text + '</h3><div class="wahl2">' + wahl.map(function (w) {
      return '<button class="wahlkarte' + (a[k] === w[0] ? " on" : "") + '" data-antwort="' + k + '" data-wert="' + w[0] + '"><span class="wt">' + w[1] + '</span><span class="wx">' + w[2] + "</span></button>"; }).join("") +
      "</div>" + (hilfe ? '<p class="muted klein">' + hilfe + "</p>" : "") + "</div>";
  }
  function dauer(sek) { var m = Math.round(sek / 60); return m < 90 ? "rund " + Math.max(1, m) + " Minuten" : "rund " + (Math.round(m / 30) / 2).toLocaleString("de-DE") + " Stunden"; }
  function formFall(f) {
    var a = antworten(), ohne = W.items.filter(ohnePlatz).length, ausDc = W.items.filter(function (i) { return i.discogs_instance_id; }).length, regale = eeRegale();
    var feld = W.dc ? (W.dc.location_field_id ? "gefunden" : W.dc.location_field_id === null ? "nicht gefunden" : "unbekannt") : null;
    var h = '<h2>Einräumen</h2><p class="muted">' + (!W.items.length ? "Noch keine Platten in MOPR." : ohne ? "<b>" + zahl(ohne) + "</b> " + (ohne === 1 ? "Platte hat" : "Platten haben") + " noch keinen festen Platz." : "Alle Platten haben einen festen Platz. 🎉") +
      " Drei kurze Fragen, dann weißt du, wie es am schnellsten geht.</p>" + letzterVorgang();
    // Was MOPR schon weiß – hilft beim Antworten, entscheidet aber nicht für dich
    h += '<div class="fakten"><span>Discogs: <b>' + (W.dc ? "verbunden als " + esc(W.dc.username) : "nicht verbunden") + "</b></span>" +
      (W.dc ? "<span>Von Discogs übernommen: <b>" + zahl(ausDc) + "</b> Platten</span><span>Feld „Lagerort“ bei Discogs: <b>" + feld + '</b> <button class="link klein" id="ee-feld">neu prüfen</button></span>' : "") + "</div>";
    h += frage("discogs", 1, "Ist deine Sammlung bei Discogs?", [["ja", "Ja", "Ganz oder größtenteils. Was fehlt, erfasst du danach am iPhone."], ["nein", "Nein", "Die Platten sind noch nirgends erfasst."]],
      W.dc && ausDc ? "MOPR sieht: " + zahl(ausDc) + " Platten kamen schon von Discogs." : "");
    if (a.discogs === "ja") h += frage("lagerort", 2, "Steht bei Discogs schon, wo jede Platte steht?", [["ja", "Ja, im Feld „Lagerort“", "z. B. „Wohnzimmer / Kallax / B3“ (auch „Standort“, „Regal“, „Shelf“)."], ["nein", "Nein", "Discogs weiß nicht, wo sie stehen."]], "");
    if (a.discogs === "ja" && a.lagerort === "nein") h += frage("regal", 3, "Wie stehen die Platten im Regal?", [["sortiert", "Sortiert", "A–Z nach Künstler oder erst Genre, dann A–Z."], ["durcheinander", "Durcheinander", "Kein festes System."]], "Teils so, teils so? Fang mit den sortierten Regalen an.");
    if (a.discogs === "nein") h += frage("ordnung", 2, "Bleibt deine Ordnung im Regal, wie sie ist?", [["behalten", "Ja, so lassen", "MOPR erfasst Fach für Fach, was drinsteht."], ["neu", "Nein, alles neu einräumen", "Alles raus, MOPR hilft beim neuen System."]], "");
    var F = fall();
    if (F) h += ergebnis(F, { ohne: ohne, ausDc: ausDc, regale: regale, feld: feld });

    f.innerHTML = h;
    eeGemeinsam();
  }
  function fallKopf(F, loesung, aufwand, geraet) {
    return '<div class="dc-karte fall"><div class="fallkopf"><span class="fallname">' + esc(F) + '</span><span class="fallmeta">' + aufwand + " · " + geraet + "</span></div><p>" + loesung + "</p>";
  }
  // Ergebnis = Checkliste in der richtigen Reihenfolge; MOPR hakt ab, was schon erledigt ist (Go Georges 02.12. 14:34)
  function schritte(liste) {
    var offen = false;
    return '<ol class="schritte">' + liste.map(function (s) {
      var jetzt = !s.ok && !offen; if (!s.ok) offen = true;
      return '<li class="' + (s.ok ? "ok" : jetzt ? "jetzt" : "spaeter") + '"><div><b>' + s.titel + "</b>" + (s.ok && s.erledigt ? ' <span class="muted">· ' + s.erledigt + "</span>" : "") + "</div>" +
        (s.text ? '<div class="muted klein">' + s.text + "</div>" : "") + (!s.ok && s.knopf ? '<div class="reihe">' + s.knopf + "</div>" : "") + "</li>"; }).join("") + "</ol>";
  }
  function ergebnis(F, x) {
    var einheiten = x.regale, nFaecher = einheiten.reduce(function (s, r) { return s + regalFaecher(r.id).length; }, 0),
      nRegal = einheiten.filter(function (r) { return r.kind === "shelf"; }).length, nKiste = einheiten.length - nRegal;
    var regaleOk = !!nFaecher, importOk = !!(W.dc && x.ausDc);
    var bestand = W.items.filter(function (i) { return !i.location_id && !i.is_new; }).length;
    var sRegale = { titel: "Räume, Regale und Kisten anlegen", ok: regaleOk, erledigt: [nRegal ? nRegal + (nRegal === 1 ? " Regal" : " Regale") : "", nKiste ? nKiste + (nKiste === 1 ? " Kiste" : " Kisten") : "", nFaecher + " Fächer"].filter(Boolean).join(", "),
      text: "In der Werkstatt: Regal mit Raster oder genau nachgebaut; Umzugs- und Plattenkisten als Kiste (eine Kiste = ein Fach).", knopf: '<button class="btn" id="ee-bauen">In der Werkstatt anlegen</button>' };
    var sImport = { titel: "Discogs verbinden und Sammlung importieren", ok: importOk, erledigt: zahl(x.ausDc) + " Platten übernommen",
      text: "Ohne Lagerort landen sie unter „" + BESTAND + "“ – nicht bei den Neuzugängen, sie stehen ja schon irgendwo.", knopf: '<button class="btn" id="ee-dc">' + (W.dc ? "Sammlung importieren" : "Mit Discogs verbinden") + "</button>" };
    var h;
    if (F === "D+") {
      h = fallKopf(F, "Der Import liest das Discogs-Feld „Lagerort“ und stellt jede Platte gleich an ihren Platz.", "0 Minuten fürs Einräumen", "Desktop");
      h += schritte([
        { titel: "Räume, Regale und Kisten anlegen – mit genau den Namen aus deinem Discogs-Feld", ok: regaleOk, erledigt: sRegale.erledigt,
          text: "Steht bei Discogs „Wohnzimmer / Kallax / B3“, braucht es hier Raum „Wohnzimmer“, Regal „Kallax“, Fach „B3“. Sonst legt der Import eigene, leere Orte an.", knopf: sRegale.knopf },
        { titel: "Feld „Lagerort“ bei Discogs vorhanden", ok: x.feld === "gefunden", erledigt: "gefunden",
          text: "Eigenes Feld in deiner Discogs-Sammlung, Inhalt „Raum / Regal / Fach“ (auch „Standort“, „Regal“, „Shelf“).", knopf: W.dc ? '<button class="btn" id="ee-feld2">Bei Discogs nachsehen</button>' : '<button class="btn" id="ee-dc">Mit Discogs verbinden</button>' },
        { titel: "Sammlung importieren", ok: importOk, erledigt: zahl(x.ausDc) + " Platten übernommen", knopf: '<button class="btn" id="ee-dc">Sammlung importieren</button>' },
        { titel: "Lagerort aus Discogs holen – auch für schon übernommene Platten", ok: importOk && !bestand, erledigt: "alles hat ein Fach",
          text: "Der Import liest das Feld nur bei neuen Platten. Dieser Schritt holt es für alle Platten ohne Fach nach – nur in vorhandene Fächer, es entstehen keine neuen Orte; was nicht passt, bekommst du als Liste. Ein Rückgängig. Bei Discogs wird nichts geändert.",
          knopf: importOk && x.feld === "gefunden" ? '<button class="btn primary" id="ee-hol">Lagerort aus Discogs holen</button>' : "" }
      ]);
      h += holStatus();
      if (importOk && bestand) h += '<p class="muted klein">Platten ohne Eintrag bei Discogs bleiben unter „' + BESTAND + '“ – für sie gilt Fall D sortiert oder D durcheinander.</p>' +
        '<div class="reihe"><button class="btn" data-antwort="lagerort" data-wert="nein">Für den Rest: ohne Lagerort weiter</button></div>';
    } else if (F === "D sortiert") {
      h = fallKopf(F, "Pro Fach (oder Kiste) nur die vorderste Platte nennen – den Rest ergibt die Sortierung.", nFaecher ? "ca. " + nFaecher + " × 20 s, " + dauer(nFaecher * 20) : "ca. 20 s pro Fach", "Desktop");
      h += schritte([sImport, sRegale,
        { titel: "Fachgrenzen erfassen", ok: importOk && regaleOk && !bestand, erledigt: "alles hat ein Fach", text: zahl(bestand) + " Platten aus dem Bestand haben noch kein Fach. Lieber selbst sortieren und zuweisen? Dann die Plattenwand.", knopf: '<button class="btn primary" data-weg="sortiert">Fachgrenzen starten</button><button class="btn" data-weg="wand">Plattenwand</button>' }]);
    } else if (F === "D durcheinander") {
      h = fallKopf(F, "Fach für Fach: jede Platte einmal scannen oder 3 Buchstaben tippen. Gesucht wird nur in deiner Sammlung, die Treffer sind sofort eindeutig.", "ca. " + zahl(bestand) + " × 3 s, " + dauer(bestand * 3), "iPhone");
      h += schritte([sImport, sRegale,
        { titel: "Am iPhone: Lager › Regal › Fach antippen › Fach füllen", ok: importOk && regaleOk && !bestand, erledigt: "alles hat ein Fach",
          text: "„Fach füllen“ kommt mit dem nächsten App-Update. Hier am Desktop: Plattenwand – sortieren und filtern, Platten markieren, Fach anklicken.", knopf: '<button class="btn primary" data-weg="wand">Plattenwand öffnen</button>' }]);
    } else if (F === "A1") {
      h = fallKopf(F, "Fach für Fach scannen – jeder Scan legt die Platte an und sie steht sofort im richtigen Fach. Platten ohne Barcode über die Suche.", "ca. 3 s pro Platte, plus Platten ohne Barcode", "iPhone");
      h += schritte([sRegale, { titel: "Am iPhone: Lager › Regal › Fach antippen › Fach füllen", ok: false, text: "Kommt mit dem nächsten App-Update." }]);
    } else {
      h = fallKopf(F, "Erst erfassen, dann verteilt MOPR alles sortiert neu auf deine Regale und Kisten – du räumst nach der Liste ein.", "wie A1, plus Einräumen", "iPhone, dann Desktop");
      h += schritte([sRegale,
        { titel: "Am iPhone: „Bestand erfassen“ – alle Platten scannen", ok: !!bestand, erledigt: zahl(bestand) + " im Bestand ohne Fach",
          text: "Sie landen unter „" + BESTAND + "“, nicht als neu. Kommt mit dem nächsten App-Update." },
        { titel: "Neu ordnen", ok: false, knopf: '<button class="btn primary" data-weg="ordnen">Neu ordnen öffnen</button>' }]);
    }
    return h + "</div>";
  }
  // #306: Lagerort aus Discogs holen (Serverfunktion discogs v21, seitenweise, ein Vorgang mit Rückgängig)
  function holStatus() {
    var d = W.dcHol; if (!d) return "";
    if (d.laeuft) return '<div class="fortschritt"><div style="width:' + Math.round(100 * d.seite / Math.max(1, d.seiten)) + '%"></div></div><p class="klein">Seite ' + d.seite + " von " + d.seiten + " · " + zahl(d.sum.gesetzt) + " Platten bekommen ihr Fach …</p>";
    var x = d.sum, liste = function (o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 8).map(function (k) { return "<li><b>" + esc(k) + "</b> · " + zahl(o[k]) + "</li>"; }).join(""); };
    var nU = Object.keys(x.unbekannt).reduce(function (s, k) { return s + x.unbekannt[k]; }, 0), nG = Object.keys(x.ungenau).reduce(function (s, k) { return s + x.ungenau[k]; }, 0);
    return '<div class="dc-karte ergebnis"><p>' + (d.fehler ? "⚠ Unterbrochen: " + esc(d.fehler) + "<br>" : "✓ ") + "<b>" + zahl(x.gesetzt) + "</b> Platten haben jetzt ihr Fach aus Discogs." +
      (x.ohne ? " " + zahl(x.ohne) + " ohne Eintrag bei Discogs." : "") + (x.schon ? " " + zahl(x.schon) + " hatten schon ein Fach (unverändert)." : "") + "</p>" +
      (nU ? '<p class="klein"><b>' + zahl(nU) + " Platten:</b> Pfad passt zu keinem Ort in MOPR – Namen hier oder bei Discogs angleichen, dann nochmal holen:</p><ul class=\"pfade\">" + liste(x.unbekannt) + "</ul>" : "") +
      (nG ? '<p class="klein"><b>' + zahl(nG) + " Platten:</b> Pfad endet bei Raum oder Regal statt beim Fach:</p><ul class=\"pfade\">" + liste(x.ungenau) + "</ul>" : "") + "</div>";
  }
  async function lagerortHolen() {
    if (W.busy) return; W.busy = true;
    var batch = crypto.randomUUID(), sum = { gesetzt: 0, schon: 0, ohne: 0, nicht: 0, unbekannt: {}, ungenau: {} };
    var plus = function (a, b) { Object.keys(b || {}).forEach(function (k) { a[k] = (a[k] || 0) + b[k]; }); };
    W.dcHol = { laeuft: true, seite: 0, seiten: 1, sum: sum }; renderForm();
    try {
      for (var page = 1; ; page++) {
        var r = await discogs("lagerort_holen", { page: page, batch: batch });
        sum.gesetzt += r.gesetzt || 0; sum.schon += r.schon_mit_fach || 0; sum.ohne += r.ohne_eintrag || 0; sum.nicht += r.nicht_in_mopr || 0;
        plus(sum.unbekannt, r.unbekannt); plus(sum.ungenau, r.ungenau);
        W.dcHol = { laeuft: true, seite: page, seiten: r.pages || 1, sum: sum };
        if ($("#form") && W.bereich === "einraeumen") renderForm();
        if (page >= (r.pages || 1)) break;
        await new Promise(function (ok) { setTimeout(ok, 1100); });   // Discogs-Limit schonen
      }
      W.dcHol = { sum: sum };
    } catch (e) { W.dcHol = { sum: sum, fehler: e.message }; }
    if (sum.gesetzt) {
      W.eeLetzter = { batch: batch, discogs: true, text: zahl(sum.gesetzt) + " Platten mit Lagerort aus Discogs" };
      try { localStorage.setItem("mopr.werk.eeLetzter", JSON.stringify(W.eeLetzter)); } catch (e2) {}
      W.undo.push(W.eeLetzter);
      melden("✓ " + W.eeLetzter.text + ". Rückgängig geht mit einem Klick.");
      W.busy = false; await loadAll(true); return;
    }
    W.busy = false; renderForm();
  }
  function eeGemeinsam() {
    if ($("#ee-hol")) $("#ee-hol").onclick = lagerortHolen;
    $$("[data-weg]").forEach(function (b) { b.onclick = function () { wegSetzen(b.dataset.weg); }; });
    $$("[data-antwort]").forEach(function (b) { b.onclick = function () { antwort(b.dataset.antwort, b.dataset.wert); }; });
    if ($("#weg-zurueck")) $("#weg-zurueck").onclick = function () { wegSetzen(null); };
    if ($("#ee-undo")) $("#ee-undo").onclick = function () { vorgangZurueck(W.eeLetzter); };
    if ($("#ee-lager")) $("#ee-lager").onclick = function () { W.bereich = "lager"; store("bereich", "lager"); W.quelle = W.items.some(function (i) { return !i.location_id && !i.is_new; }) ? "bestand" : "neu"; render(); };
    if ($("#ee-dc")) $("#ee-dc").onclick = function () { W.sel = { typ: "discogs" }; zuBereich("werkstatt"); };
    if ($("#ee-bauen")) $("#ee-bauen").onclick = function () { var r0 = raeume()[0]; W.sel = r0 ? { typ: "raum", id: r0.id } : { typ: "neuRaum" }; zuBereich("werkstatt"); };
    if ($("#ee-feld2")) $("#ee-feld2").onclick = function () { $("#ee-feld").click(); };
    if ($("#ee-feld")) $("#ee-feld").onclick = async function () {
      try { var r = await discogs("refresh_fields"); W.dc.location_field_id = r.location_field ? (W.dc.location_field_id || 1) : null; melden(r.location_field ? "Feld „Lagerort“ bei Discogs gefunden." : "Kein Feld „Lagerort“ bei Discogs gefunden."); }
      catch (e) { melden("Nachsehen hat nicht geklappt: " + e.message); }
      render();
    };
  }

  // =====================================================================
  // BEREICH EINRÄUMEN – geführt (Georges 03.12. 09:14: „alles drin, aber kein Flow“)
  // Aus Sicht des Sammlers: 3.000 Platten stehen schon irgendwo. Zwei Fragen, dann ein Schritt nach dem anderen.
  //   Frage 1 Discogs: ohne Lagerort · mit Lagerort · nein      Frage 2 Regal: geordnet (so lassen) · einfach so (so lassen) · neu ordnen
  //   Umräumen = Einräumen neu (Neu ordnen). Ein Bildschirm = eine Aufgabe, ein Hauptknopf, Weiter/Zurück.
  // =====================================================================
  var EW_DC = [["ohne", "Ja – ohne Lagerort", "Discogs weiß, welche Platten ich habe, aber nicht, wo sie stehen."],
    ["mit", "Ja – mit Lagerort", "Im Discogs-Feld „Lagerort“ steht schon, wo jede Platte steht."], ["nein", "Nein", "Die Platten sind noch nirgends erfasst."]];
  var EW_ST = [["geordnet", "Geordnet – so lassen", "A–Z, nach Genre oder nach deinem eigenen System. MOPR übernimmt deine Ordnung."],
    ["einfach", "Einfach so – so lassen", "Kein festes System. MOPR erfasst Fach für Fach, was drinsteht."],
    ["neu", "Neu ordnen", "Alles nach einer neuen Ordnung. MOPR sagt dir, welche Platte in welches Fach kommt. Auch später zum Umräumen."]];
  var EW_TITEL = { discogs: "Discogs", regale: "Regale", holen: "Lagerort holen", erfassen: "Erfassen", grenzen: "Fachgrenzen", fachweise: "Fach für Fach", ordnung: "Neue Ordnung", wand: "Plattenwand", fertig: "Fertig" };
  function ewState() {
    if (!W.ew) { var s = null; try { s = JSON.parse(localStorage.getItem("mopr.werk.ew." + W.user.id) || "null"); } catch (e) {} W.ew = Object.assign({ dc: null, st: null, schritt: null }, s || {}); }
    return W.ew;
  }
  function ewSichern() { try { localStorage.setItem("mopr.werk.ew." + W.user.id, JSON.stringify(W.ew)); } catch (e) {} }
  function ewSchritte() {
    var e = ewState(), s = [];
    if (e.schritt === "wand") return ["wand"];
    if (e.dc !== "nein") s.push("discogs");
    s.push("regale");
    if (e.dc === "mit" && e.st !== "neu") s.push("holen");
    if (e.dc === "nein") s.push("erfassen");
    if (e.dc !== "nein" && e.st === "geordnet") s.push("grenzen");
    if (e.dc !== "nein" && e.st === "einfach") s.push("fachweise");
    if (e.st === "neu") s.push("ordnung");
    s.push("fertig");
    return s;
  }
  function ewZahlen() {
    var reg = eeRegale(), nF = reg.reduce(function (s, r) { return s + regalFaecher(r.id).length; }, 0);
    return { ausDc: W.items.filter(function (i) { return i.discogs_instance_id; }).length, reg: reg, nF: nF,
      ohne: W.items.filter(ohnePlatz).length, bestand: W.items.filter(function (i) { return !i.location_id && !i.is_new; }).length, alle: W.items.length };
  }
  function ewOk(k) {
    var z = ewZahlen(), e = ewState();
    if (k === "discogs") return !!(W.dc && z.ausDc);
    if (k === "regale") return !!z.nF;
    if (k === "holen") return !!e.geholt;
    if (k === "erfassen") return e.st === "neu" ? z.alle > 0 : z.alle > 0 && !z.ohne;
    if (k === "grenzen" || k === "fachweise") return z.alle > 0 && !z.bestand;
    if (k === "ordnung") return !!e.geordnet;
    return false;
  }
  function renderEinraeumen() {
    $("#main").innerHTML = '<div class="ew"><div class="ew-kopf" id="ewkopf"></div><section class="form ew-body" id="form"></section><div class="ew-fuss" id="ewfuss"></div></div>';
    renderEinraeumenInhalt();
  }
  function renderEinraeumenInhalt() {
    if (!$("#ewkopf")) { renderEinraeumen(); return; }
    var e = ewState(), f = $("#form"), S = ewSchritte();
    if (e.schritt != null && e.schritt !== "wand" && (typeof e.schritt !== "number" || e.schritt >= S.length)) e.schritt = null;
    f.className = "form ew-body";
    if (e.schritt == null) { $("#ewkopf").innerHTML = ""; $("#ewfuss").innerHTML = ""; return ewStart(f); }
    var k = e.schritt === "wand" ? "wand" : S[e.schritt], i = e.schritt === "wand" ? 0 : e.schritt;
    // Kopf: der eigene Weg als Schritte, jeder anklickbar
    $("#ewkopf").innerHTML = '<button class="link ew-weg" id="ew-anders">‹ ' + (k === "wand" ? "Zurück" : "Anderer Weg") + "</button>" +
      (k === "wand" ? '<span class="ew-ttl">Plattenwand · frei zuweisen</span>' : '<ol class="ew-schritte">' + S.map(function (x, n) {
        var ok = x !== "fertig" && ewOk(x);
        return '<li><button class="' + (n === i ? "jetzt" : "") + (ok ? " ok" : "") + '" data-ews="' + n + '"><span class="n">' + (ok ? "✓" : n + 1) + "</span>" + EW_TITEL[x] + "</button></li>"; }).join("") + "</ol>");
    $("#ew-anders").onclick = function () { e.schritt = null; ewSichern(); renderEinraeumenInhalt(); };
    $$("[data-ews]").forEach(function (b) { b.onclick = function () { e.schritt = Number(b.dataset.ews); ewSichern(); renderEinraeumenInhalt(); $("#form").scrollTop = 0; }; });
    // Fuß: Zurück · Weiter
    var letzter = i === S.length - 1;
    $("#ewfuss").innerHTML = k === "wand" || k === "fertig" ? "" : '<button class="btn" id="ew-zur"' + (i ? "" : " disabled") + '>‹ Zurück</button><span class="ew-pos">Schritt ' + (i + 1) + " von " + S.length + "</span>" +
      '<button class="btn' + (ewOk(k) ? " primary" : "") + '" id="ew-vor">' + (ewOk(k) ? "Weiter ›" : "Überspringen ›") + "</button>";
    if ($("#ew-zur")) $("#ew-zur").onclick = function () { e.schritt = Math.max(0, i - 1); ewSichern(); renderEinraeumenInhalt(); $("#form").scrollTop = 0; };
    if ($("#ew-vor")) $("#ew-vor").onclick = function () { if (!letzter) { e.schritt = i + 1; ewSichern(); renderEinraeumenInhalt(); $("#form").scrollTop = 0; } };
    var g = fgState();
    if (k === "discogs") return ewDiscogs(f);
    if (k === "regale") return ewRegale(f);
    if (k === "holen") return ewHolen(f);
    if (k === "erfassen") return ewErfassen(f);
    if (k === "grenzen") { g.weg = "sortiert"; f.classList.add("breit"); return formFachgrenzen(f); }
    if (k === "fachweise") return ewFachweise(f);
    if (k === "ordnung") return ewOrdnung(f);
    if (k === "wand") { f.classList.add("breit", "wandmodus"); W.wdKopf = null; return formWand(f); }
    return ewFertig(f);
  }
  function karten(name, liste, wert) {
    return '<div class="ew-karten">' + liste.map(function (x) {
      return '<button class="ew-karte' + (wert === x[0] ? " on" : "") + '" data-' + name + '="' + x[0] + '"><span class="t">' + x[1] + '</span><span class="x">' + x[2] + "</span></button>"; }).join("") + "</div>";
  }
  function ewStart(f) {
    var e = ewState(), z = ewZahlen(), S = e.dc && e.st ? ewSchritte() : null;
    var h = '<div class="ew-start"><h1>Jede Platte bekommt ihren Platz.</h1><p class="ew-lead">Zwei Fragen – dann führt dich MOPR Schritt für Schritt. ' +
      (z.alle ? "<b>" + zahl(z.alle - z.ohne) + "</b> von <b>" + zahl(z.alle) + "</b> Platten haben schon ein Fach." : "") + "</p>" +
      '<h3><span class="nr">1</span>Sind deine Platten bei Discogs?</h3>' + karten("ewdc", EW_DC, e.dc) +
      '<h3><span class="nr">2</span>Wie stehen sie heute?</h3>' + karten("ewst", EW_ST, e.st);
    if (S) h += '<div class="ew-los"><div class="ew-pfad">' + S.map(function (x, n) { return '<span class="' + (x !== "fertig" && ewOk(x) ? "ok" : "") + '">' + (n + 1) + " " + EW_TITEL[x] + "</span>"; }).join('<i>›</i>') + "</div>" +
      '<button class="btn primary gross" id="ew-los">' + (S.some(function (x) { return x !== "fertig" && ewOk(x); }) ? "Weiter, wo ich war ›" : "Los geht’s ›") + "</button></div>";
    h += '<p class="muted ew-frei">Nur ein paar Platten zuweisen? <button class="link" id="ew-wand">Plattenwand öffnen</button> · Im Alltag räumst du im <button class="link" id="ew-lager">Lager</button> ein.</p></div>';
    f.innerHTML = h;
    $$("[data-ewdc]").forEach(function (b) { b.onclick = function () { e.dc = b.dataset.ewdc; ewSichern(); ewStart(f); }; });
    $$("[data-ewst]").forEach(function (b) { b.onclick = function () { e.st = b.dataset.ewst; ewSichern(); ewStart(f); var l = $("#ew-los"); if (l) l.scrollIntoView({ behavior: "smooth", block: "nearest" }); }; });
    if ($("#ew-los")) $("#ew-los").onclick = function () { var S2 = ewSchritte(), n = S2.findIndex(function (x) { return x === "fertig" || !ewOk(x); }); e.schritt = Math.max(0, n); ewSichern(); renderEinraeumenInhalt(); };
    $("#ew-wand").onclick = function () { e.schritt = "wand"; ewSichern(); renderEinraeumenInhalt(); };
    $("#ew-lager").onclick = function () { zuBereich("lager"); };
  }
  function ewSeite(titel, text, inhalt) { return '<div class="ew-seite"><h1>' + titel + '</h1><p class="ew-lead">' + text + "</p>" + inhalt + "</div>"; }
  function ewStatus(ok, text) { return '<div class="ew-status' + (ok ? " ok" : "") + '"><span>' + (ok ? "✓" : "○") + "</span>" + text + "</div>"; }
  function ewDiscogs(f) {
    var z = ewZahlen(), imp = W.import || {}, h;
    if (!W.dc) h = ewStatus(false, "Noch nicht mit Discogs verbunden.") + '<button class="btn primary gross" id="dc-verb">Mit Discogs verbinden</button><p class="muted">Du meldest dich bei Discogs an und kommst hierher zurück.</p>';
    else h = ewStatus(z.ausDc, z.ausDc ? "<b>" + zahl(z.ausDc) + "</b> Platten von Discogs übernommen (verbunden als " + esc(W.dc.username) + ")." : "Verbunden als " + esc(W.dc.username) + " – noch nichts übernommen.") +
      (imp.laeuft ? '<div class="fortschritt"><div style="width:' + Math.round(100 * imp.seite / Math.max(1, imp.seiten)) + '%"></div></div><p>' + esc(imp.text) + "</p>"
        : '<button class="btn ' + (z.ausDc ? "" : "primary gross") + '" id="dc-samm">' + (z.ausDc ? "Neue Platten von Discogs nachholen" : "Sammlung von Discogs übernehmen") + "</button>" + (imp.text ? "<p>" + esc(imp.text) + "</p>" : ""));
    f.innerHTML = ewSeite("Sammlung von Discogs holen", "MOPR übernimmt deine Platten. Bei Discogs wird nichts verändert. " + (ewState().dc === "mit" ? "Der Lagerort kommt im übernächsten Schritt." : "Sie landen erst unter „" + BESTAND + "“ – sie stehen ja schon irgendwo."), h);
    if ($("#dc-verb")) $("#dc-verb").onclick = discogsVerbinden;
    if ($("#dc-samm")) $("#dc-samm").onclick = function () { importieren("import_collection", "Sammlung"); };
  }
  function ewRegale(f) {
    var z = ewZahlen(), e = ewState(), h = ewStatus(z.nF, z.nF ? z.reg.length + (z.reg.length === 1 ? " Regal/Kiste" : " Regale & Kisten") + " mit " + z.nF + " Fächern" : "Noch kein Regal angelegt.");
    if (z.reg.length) h += '<div class="ew-regale">' + raeume().concat([{ id: null, name: "Unterwegs" }]).map(function (r) {
      var rs = z.reg.filter(function (x) { return (raumVon(x.id) || null) === r.id; }); if (!rs.length) return "";
      return '<div class="ew-raum"><b>' + esc(r.name) + "</b>" + rs.map(function (x) { return "<span>" + esc(x.name) + ' <i>' + regalFaecher(x.id).length + (regalFaecher(x.id)[0] === x ? " Kiste" : " Fächer") + "</i></span>"; }).join("") + "</div>"; }).join("") + "</div>";
    h += '<button class="btn ' + (z.nF ? "" : "primary gross") + '" id="ee-bauen">' + (z.nF ? "In der Werkstatt ändern" : "In der Werkstatt anlegen") + "</button>" +
      '<p class="muted">Danach oben auf <b>EINRÄUMEN</b> – du landest wieder genau hier.</p>';
    f.innerHTML = ewSeite("Regale und Kisten anlegen", e.dc === "mit" ? "Wichtig: Räume, Regale und Fächer genau so benennen wie in deinem Discogs-Feld (z. B. „Wohnzimmer / Kallax / B3“)." :
      "So, wie sie bei dir stehen: jedes Regal mit seinen Fächern, Umzugs- und Plattenkisten als Kiste (eine Kiste = ein Fach).", h);
    eeGemeinsam();
  }
  function ewHolen(f) {
    var z = ewZahlen(), feld = W.dc ? (W.dc.location_field_id ? "gefunden" : "nicht gefunden") : null, d = W.dcHol;
    var h = ewStatus(feld === "gefunden", "Feld „Lagerort“ bei Discogs: <b>" + (feld || "Discogs nicht verbunden") + '</b> <button class="link" id="ee-feld">neu prüfen</button>') +
      (d && d.laeuft ? "" : '<button class="btn primary gross" id="ee-hol"' + (feld === "gefunden" ? "" : " disabled") + ">Lagerort für " + zahl(z.bestand) + " Platten holen</button>") + holStatus() +
      '<p class="muted">Nur in vorhandene Fächer – es entstehen keine neuen Orte. Was nicht passt, bekommst du als Liste. Ein Rückgängig.</p>';
    f.innerHTML = ewSeite("Lagerort aus Discogs übernehmen", "MOPR liest für jede Platte ohne Fach das Discogs-Feld „Lagerort“ und stellt sie an ihren Platz.", h);
    eeGemeinsam();
    if ($("#ee-hol")) $("#ee-hol").onclick = async function () { await lagerortHolen(); ewState().geholt = true; ewSichern(); renderForm(); };
  }
  function ewErfassen(f) {
    var e = ewState(), z = ewZahlen(), neu = e.st === "neu";
    f.innerHTML = ewSeite("Platten erfassen – am iPhone", neu ? "Alle Platten einmal scannen. Sie landen unter „" + BESTAND + "“; im nächsten Schritt verteilt MOPR sie neu." :
      "Fach für Fach: Fach antippen, jede Platte scannen – sie steht sofort im richtigen Fach. Etwa 3 Sekunden pro Platte.",
      '<div class="ew-iphone"><div class="ew-weg2">' + (neu ? "MOPR-App › Einräumen › <b>Bestand erfassen</b>" : "MOPR-App › Lager › Regal › Fach antippen › <b>Fach füllen</b>") + "</div>" +
      '<p class="muted">Kommt mit dem nächsten App-Update (0.24 (59)).</p></div>' + ewStatus(ewOk("erfassen"), "<b>" + zahl(z.alle) + "</b> Platten in MOPR" + (neu ? "" : ", davon <b>" + zahl(z.alle - z.ohne) + "</b> mit Fach.")));
  }
  function ewFertig(f) {
    var z = ewZahlen();
    f.innerHTML = '<div class="ew-seite ew-fertig"><div class="ew-haken">' + (z.ohne ? zahl(z.alle - z.ohne) : "✓") + "</div><h1>" + (z.ohne ? "Fast geschafft." : "Jede Platte hat ihren Platz.") + "</h1>" +
      '<p class="ew-lead">' + (z.ohne ? zahl(z.alle - z.ohne) + " von " + zahl(z.alle) + " Platten haben ein Fach. " + zahl(z.ohne) + " fehlen noch – im Lager unter „" + BESTAND + "“ oder mit der Plattenwand." : "Ab jetzt räumst du im Lager ein – und am iPhone findest du jede Platte.") + "</p>" +
      '<div class="reihe"><button class="btn primary gross" id="ew-lager2">Im Lager ansehen</button>' + (z.ohne ? '<button class="btn gross" id="ew-wand2">Plattenwand</button>' : "") + "</div>" + letzterVorgang() + "</div>";
    $("#ew-lager2").onclick = function () { W.quelle = z.bestand ? "bestand" : "neu"; zuBereich("lager"); };
    if ($("#ew-wand2")) $("#ew-wand2").onclick = function () { ewState().schritt = "wand"; ewSichern(); renderEinraeumenInhalt(); };
    eeGemeinsam();
  }
  // Neu ordnen = Einräumen neu: Ordnung wählen, MOPR plant Fach für Fach, du räumst nach der Liste
  var EW_ORD = [["az", "A–Z nach Künstler"], ["genre", "Genre, darin A–Z"], ["stil", "Stil, darin A–Z"], ["jahr", "Nach Jahr"]];
  function ewOrdnung(f) {
    var w = wdState(), e = ewState();
    if (!e.ordnungStart) { w.quelle = "gesamt"; w.sort = "az"; w.wahl = {}; w.start = null; w.grenzen = {}; w.genre = ""; w.format = ""; w.q = ""; e.ordnungStart = true; ewSichern(); wdSichern(); }
    f.classList.add("breit", "wandmodus");
    W.wdKopf = '<div class="ew-ordkopf"><h1>Neue Ordnung</h1><div class="ew-ordwahl"><span>Wie sollen sie stehen?</span>' + EW_ORD.map(function (o) {
      return '<button class="chip gross' + (w.sort === o[0] ? " on" : "") + '" data-ewo="' + o[0] + '">' + o[1] + "</button>"; }).join("") + "</div>" +
      '<p class="ew-lead">Rechts das Fach anklicken, in dem es losgeht. MOPR füllt jedes Fach bis voll und macht im nächsten weiter. Prüfen, einräumen – dann nach der Liste umstellen.</p></div>';
    formWand(f, function () { e.geordnet = true; ewSichern(); });
    $$("[data-ewo]").forEach(function (b) { b.onclick = function () { w.sort = b.dataset.ewo; w.grenzen = {}; w.start = null; wdSichern(); renderForm(); }; });
  }
  // Einfach so: Fach für Fach erfassen am Desktop (3 Buchstaben, Enter) – wie „Fach füllen“ am iPhone
  function ffState() { if (!W.ff) W.ff = { regal: null, fach: null, liste: [] }; return W.ff; }
  function ffSuche(q) {
    var t = fgNorm(q).split(" ").filter(Boolean); if (!t.length) return [];
    if (!W.ffIdx || W.ffIdx.n !== W.items.length) W.ffIdx = { n: W.items.length, a: W.items.map(function (i) { return { i: i, a: fgNorm(cleanArtist(i.artist) + " " + sortKuenstler(i)), x: fgNorm(cleanArtist(i.artist) + " " + sortKuenstler(i) + " " + i.title) }; }) };
    var ff = ffState(), drin = {}; ff.liste.forEach(function (i) { drin[i.id] = 1; });
    return W.ffIdx.a.filter(function (z) { return !drin[z.i.id] && t.every(function (w) { return z.x.indexOf(w) >= 0; }); })
      .sort(function (a, b) { return (ohnePlatz(a.i) ? 0 : 1) - (ohnePlatz(b.i) ? 0 : 1) || (a.a.indexOf(t[0]) === 0 ? 0 : 1) - (b.a.indexOf(t[0]) === 0 ? 0 : 1) || fgVergleich(a.i, b.i); })
      .slice(0, 7).map(function (z) { return z.i; });
  }
  function ewFachweise(f) {
    var ff = ffState(), reg = eeRegale();
    if (!reg.length) { f.innerHTML = ewSeite("Fach für Fach", "Erst ein Regal anlegen (Schritt davor).", ""); return; }
    if (!ff.regal || !W.locations[ff.regal]) ff.regal = reg[0].id;
    var faecher = regalFaecher(ff.regal); if (!ff.fach || !faecher.some(function (x) { return x.id === ff.fach; })) { ff.fach = faecher[0] && faecher[0].id; ff.liste = []; }
    var fach = W.locations[ff.fach], schon = inhalt()[ff.fach] || [], z = ewZahlen();
    var h = '<div class="ff"><div class="ff-links"><label class="wd-q"><span>Regal</span><select id="ff-regal">' + reg.map(function (r) { return '<option value="' + esc(r.id) + '"' + (r.id === ff.regal ? " selected" : "") + ">" + esc(raumName(r) + " › " + r.name) + "</option>"; }).join("") +
      '</select></label><div class="vorschau" id="ff-bild"></div><p class="muted">Fach anklicken = dorthin springen.</p>' + ewStatus(!z.bestand, "<b>" + zahl(z.bestand) + "</b> Platten aus deinem Bestand haben noch kein Fach.") + "</div>" +
      '<div class="ff-rechts"><div class="ff-fach">' + esc(fachKurz(ff.fach)) + '</div><p class="ff-frage">Nimm die Platten aus dem Fach, eine nach der anderen: <b>3 Buchstaben, Enter.</b></p>' +
      '<div class="fg-suche"><input type="text" id="ff-in" autocomplete="off" spellcheck="false" placeholder="Künstler oder Titel"><ul class="fg-vor" id="ff-vor"></ul></div>' +
      '<ol class="ff-liste">' + ff.liste.map(function (i, n) { return '<li><span>' + esc(plattenText(i)) + '</span><span class="muted klein">' + esc(i.location_id ? "vorher " + fachKurz(i.location_id) : ohneFachText(i)) + '</span><button class="link" data-ffweg="' + n + '">✕</button></li>'; }).join("") + "</ol>" +
      (schon.length ? '<p class="muted klein">Laut MOPR stehen hier schon ' + schon.length + " Platten – sie bleiben.</p>" : "") +
      '<div class="reihe"><button class="btn primary gross" id="ff-ok">' + (ff.liste.length ? zahl(ff.liste.length) + " in " + esc(fachKurz(ff.fach)) + " – nächstes Fach ›" : "Fach ist leer – nächstes Fach ›") + "</button></div></div></div>";
    f.innerHTML = ewSeite("Fach für Fach", "Für Regale ohne festes System. Am iPhone geht es mit „Fach füllen“ noch schneller (scannen).", h) + letzterVorgang();
    f.classList.add("breit");
    // Regal-Bild mit aktivem Fach
    var regal = W.locations[ff.regal], orte = {}, m = inhalt(); kinder(regal.id).forEach(function (k) { orte[String(k.name).toUpperCase()] = k; });
    if (m[ff.fach]) m[ff.fach] = m[ff.fach].concat(ff.liste); else m[ff.fach] = ff.liste.slice();
    var r = zeichneEinheit(regal, orte, m, ff.fach);
    $("#ff-bild").innerHTML = '<svg class="vsvg wdsvg" viewBox="' + [-6, -r.h - 6, r.w + 12, r.h + 12].join(" ") + '" xmlns="http://www.w3.org/2000/svg"><defs><filter id="weich"><feGaussianBlur stdDeviation="1.2"/></filter></defs>' + r.svg + "</svg>";
    $$("#ff-bild .fach.klick").forEach(function (el) { el.onclick = function () { ff.fach = el.dataset.loc; ff.liste = []; renderForm(); }; });
    $("#ff-regal").onchange = function () { ff.regal = this.value; ff.fach = null; renderForm(); };
    $$("[data-ffweg]").forEach(function (b) { b.onclick = function () { ff.liste.splice(Number(b.dataset.ffweg), 1); renderForm(); }; });
    $("#ff-ok").onclick = async function () {
      var naechstes = faecher[faecher.findIndex(function (x) { return x.id === ff.fach; }) + 1];
      if (ff.liste.length) { var ok = await vorgangSpeichern([{ ort: fach, platten: ff.liste.slice() }], "einraeumen", zahl(ff.liste.length) + " Platten in " + fachKurz(ff.fach)); if (!ok) { render(); return; } }
      ff.liste = []; if (naechstes) ff.fach = naechstes.id; else melden("Regal fertig. Nächstes Regal oben wählen.");
      render();
    };
    var inp = $("#ff-in"), vor = $("#ff-vor"), treffer = [], wahl = 0;
    function zeigen() {
      vor.innerHTML = treffer.map(function (i, k) { return '<li data-i="' + k + '" class="' + (k === wahl ? "on" : "") + '">' + cover(i, "klein") + "<span><b>" + esc(cleanArtist(i.artist)) + "</b><br>" + esc(i.title) +
        ' <span class="muted klein">· ' + esc(i.location_id ? fachKurz(i.location_id) : ohneFachText(i)) + "</span></span></li>"; }).join("") +
        (inp.value.trim().length >= 2 && !treffer.length ? '<li class="nichts">Nicht in deiner Sammlung – am iPhone scannen.</li>' : "");
      $$("#ff-vor li[data-i]").forEach(function (li) { li.onmousedown = function (ev) { ev.preventDefault(); nimm(treffer[+li.dataset.i]); }; });
    }
    function nimm(i) { if (!i) return; ff.liste.push(i); renderForm(); }
    inp.oninput = function () { treffer = inp.value.trim().length >= 2 ? ffSuche(inp.value) : []; wahl = 0; zeigen(); };
    inp.onkeydown = function (ev) {
      if (ev.key === "ArrowDown") { wahl = Math.min(treffer.length - 1, wahl + 1); zeigen(); ev.preventDefault(); }
      else if (ev.key === "ArrowUp") { wahl = Math.max(0, wahl - 1); zeigen(); ev.preventDefault(); }
      else if (ev.key === "Enter" && treffer[wahl]) { ev.preventDefault(); nimm(treffer[wahl]); }
    };
    inp.focus({ preventScroll: true });
    eeGemeinsam();
  }

  // ---------- Plattenwand (#316/#317): Quelle sortieren/filtern, markieren, Fach anklicken = ab hier füllen ----------
  var WSORT = [["az", "A–Z Künstler"], ["genre", "Genre, darin A–Z"], ["stil", "Stil, darin A–Z"], ["jahr", "Jahr"], ["erfasst", "Reihenfolge wie erfasst"]];
  function wdState() {
    if (!W.wd) {
      var s = null; try { s = JSON.parse(localStorage.getItem("mopr.werk.wd." + W.user.id) || "null"); } catch (e) {}
      W.wd = Object.assign({ quelle: "bestand", sort: "az", q: "", genre: "", format: "", wahl: {}, start: null, grenzen: {}, regal: null, grenzeFuer: null }, s || {});
    }
    return W.wd;
  }
  function wdSichern() { try { var c = Object.assign({}, W.wd); delete c.grenzeFuer; localStorage.setItem("mopr.werk.wd." + W.user.id, JSON.stringify(c)); } catch (e) {} }
  function wdQuellen() {
    var q = eeQuellen().map(function (x) { return x.id.slice(0, 3) === "or:" ? Object.assign({}, x, { name: x.name + " · ohne Fach" }) : x; });
    // dazu jeder einzelne Ort mit Platten (Fach, Kiste, Tasche, Verliehen) – „das muss aus allen Orten gehen“
    var m = inhalt();
    Object.values(W.locations).filter(function (l) { return l.kind !== "room" && l.kind !== "shelf" && l.kind !== "stack" && (m[l.id] || []).length; })
      .sort(function (a, b) { return collator.compare(ortLang(a.id), ortLang(b.id)); })
      .forEach(function (l) { q.push({ id: "loc:" + l.id, name: ortLang(l.id), platten: m[l.id] }); });
    // 05.12. (Georges): „Alle Platten“ nie als Vorgabe – ganz am Ende, nur bewusst und mit Rückfrage
    q.push({ id: "gesamt", name: "Alle Platten – alles neu ordnen (auch schon eingeräumte)", platten: W.items.slice() });
    return q;
  }
  function ortLang(id) { var r = raumVon(id); return (r ? W.locations[r].name : "Unterwegs") + " › " + fachKurz(id); }
  function wdQuelle() {
    var w = wdState(), qs = wdQuellen(), q = qs.filter(function (x) { return x.id === w.quelle; })[0];
    // 05.12.: eine leer geräumte Quelle bleibt gewählt (früher Sprung auf die erste Quelle – war „Alle Platten“)
    return q || { id: w.quelle, name: w.quelleName || "Diese Quelle", platten: [], leer: true };
  }
  function wdQuelleWahl(id) {
    var w = wdState(), q = wdQuellen().filter(function (x) { return x.id === id; })[0]; if (!q) return false;
    if (id === "gesamt" && !confirm("Wirklich alle " + zahl(q.platten.length) + " Platten neu einräumen?\n\nAuch Platten, die schon ein Fach haben, bekommen dann ein neues. Für einzelne Kisten oder Fächer: die Kiste bzw. das Fach als Quelle wählen.")) return false;
    w.quelle = id; w.quelleName = q.name; w.wahl = {}; w.start = null; w.genre = ""; w.format = ""; w.q = ""; w.grenzen = {}; W.wdPruef = null; W.wdQAuf = false; wdSichern(); return true;
  }
  // Quellen gruppiert für die große Auswahl
  function wdQuellGruppen(qs) {
    var g = [["Ohne Fach", []], ["Stapel", []], ["Discogs-Ordner", []], ["Kisten, Taschen, Fächer", []], ["Ganze Regale (neu ordnen)", []], ["Alles", []]];
    qs.forEach(function (q) {
      var k = q.id === "gesamt" ? 5 : q.id.slice(0, 3) === "st:" ? 1 : q.id.slice(0, 3) === "or:" ? 2 : q.id.slice(0, 4) === "loc:" ? 3 : q.id.slice(0, 3) === "rg:" ? 4 : 0;
      g[k][1].push(q);
    });
    return g.filter(function (x) { return x[1].length; });
  }
  function wdListe() {
    var w = wdState(), q = wdQuelle(), t = fgNorm(w.q).split(" ").filter(Boolean);
    var l = q.platten.filter(function (i) {
      if (w.genre && genreVon(i) !== w.genre) return false;
      if (w.format && sGroesse(i) !== w.format) return false;
      if (!t.length) return true;
      var x = fgNorm(cleanArtist(i.artist) + " " + sortKuenstler(i) + " " + i.title + " " + (i.label || ""));
      return t.every(function (s) { return x.indexOf(s) >= 0; });
    });
    var key = w.sort === "genre" ? genreVon : w.sort === "stil" ? stilVon : null;
    l.sort(w.sort === "jahr" ? function (a, b) { return (a.year || 9999) - (b.year || 9999) || fgVergleich(a, b); }
      : w.sort === "erfasst" ? function (a, b) { return collator.compare(String(a.created_at), String(b.created_at)); }
      : function (a, b) { return (key ? collator.compare(key(a), key(b)) : 0) || fgVergleich(a, b); });
    return l;
  }
  // Fächer ab dem Start-Fach in Lese-Reihenfolge (A1, A2 … B1 …), danach die nächsten Regale/Kisten wie im Lager
  function wdFaecherAb(start, weg) {
    // nur im selben Raum weiter (nie ungefragt in die DJ-Tasche oder ein anderes Zimmer)
    var m = inhalt(), alle = [], raum = raumVon(start) || null;
    eeRegale().forEach(function (r) { if ((raumVon(r.id) || null) !== raum) return; regalFaecher(r.id).forEach(function (f) { alle.push({ f: f, regal: r.id }); }); });
    if (!raum) alle = alle.filter(function (x) { return x.regal === (W.locations[start].kind === "case" && !W.locations[start].parent_id ? start : W.locations[start].parent_id); });
    var i = alle.findIndex(function (x) { return x.f.id === start; }); if (i < 0) return [];
    return alle.slice(i).map(function (x) {
      var bleibt = (m[x.f.id] || []).filter(function (p) { return !weg[p.id]; }).length;
      return { ort: x.f, regal: x.regal, kap: x.f._kap, frei: Math.max(0, x.f._kap - bleibt), leerVorher: !bleibt };
    });
  }
  function wdPlan(L) {
    var w = wdState(); if (!w.start || !W.locations[w.start]) return null;
    var A = Object.keys(w.wahl).length ? L.filter(function (i) { return w.wahl[i.id]; }) : L;
    var weg = {}; A.forEach(function (i) { weg[i.id] = 1; });
    var fa = wdFaecherAb(w.start, weg), pos = {}, plan = [], p = 0;
    A.forEach(function (i, n) { pos[i.id] = n; });
    for (var k = 0; k < fa.length && p < A.length; k++) {
      var f = fa[k], g = w.grenzen[f.ort.id];
      if (g != null && pos[g] != null && pos[g] >= p) p = pos[g];
      var ende = A.length, direkt = false;
      for (var j = k + 1; j < fa.length; j++) { var g2 = w.grenzen[fa[j].ort.id]; if (g2 != null && pos[g2] != null && pos[g2] > p) { ende = pos[g2]; direkt = j === k + 1; break; } }
      var bis = direkt ? ende : Math.min(ende, p + f.frei);
      if (bis <= p) { if (plan.length) plan.push({ f: f, platten: [], von: p }); continue; }
      plan.push({ f: f, platten: A.slice(p, bis), von: p, uebervoll: bis - p > f.frei, grenze: g != null });
      p = bis;
    }
    while (plan.length && !plan[plan.length - 1].platten.length) plan.pop();
    return { A: A, plan: plan, rest: A.slice(p) };
  }
  function formWand(f, nachSpeichern) {
    W.wdNach = nachSpeichern || null;
    var w = wdState(), qs = wdQuellen(), Q = wdQuelle(), L = wdListe(), P = wdPlan(L), reg = eeRegale();
    if (W.dc && !W.ordner) ladeOrdner();
    if (w.quelle !== Q.id) w.quelle = Q.id;
    if (!Q.leer) w.quelleName = Q.name;
    var nW = Object.keys(w.wahl).filter(function (id) { return L.some(function (i) { return i.id === id; }); }).length;
    var genres = {}, formate = {}; Q.platten.forEach(function (i) { genres[genreVon(i)] = (genres[genreVon(i)] || 0) + 1; formate[sGroesse(i)] = 1; });
    var wallAlt = $("#wand"), top = wallAlt ? wallAlt.scrollTop : 0;
    // Plan-Markierungen auf der Wand: Fach-Schild an der ersten Platte jedes Fachs, Bänder abwechselnd
    var inFach = {}, erste = {};
    if (P) P.plan.forEach(function (x, k) { x.platten.forEach(function (i) { inFach[i.id] = k % 2 ? "pb" : "pa"; }); if (x.platten[0]) erste[x.platten[0].id] = x; });
    var h = W.wdKopf ? W.wdKopf + letzterVorgang() : '<div class="wd-kopf"><h2>Plattenwand</h2><p class="muted"><b>1</b> Platten wählen (' + (FINGER ? "Antippen · „Bereich bis hier“ = Bereich" : "Klick · Shift-Klick = Bereich") + ' · ohne Markierung alle) <b>2</b> rechts das Fach anklicken, in dem es losgeht – MOPR füllt bis voll, dann das nächste <b>3</b> prüfen, einräumen.</p></div>' + letzterVorgang();
    var wdr = Number(load("wdr")) || 470;
    var qOrt = Q.id.slice(0, 4) === "loc:" ? W.locations[Q.id.slice(4)] : null;
    var umr = Q.id === "gesamt" || Q.id.slice(0, 3) === "rg:" || !!(qOrt && qOrt.kind === "compartment");
    h += '<div class="wd" id="wd" style="--wdr:' + wdr + 'px"><div class="wd-links">' +
      '<div class="wd-qkarte' + (umr ? " umr" : "") + (Q.leer ? " qleer" : "") + '"><span class="lb">' + (umr ? "Umräumen aus" : "Einräumen aus") + '</span><b class="qn">' + esc(Q.name) + '</b><span class="qz">' +
        (Q.leer ? "leer ✓" : zahl(Q.platten.length) + (Q.platten.length === 1 ? " Platte" : " Platten")) + '</span><button class="btn" id="wd-qwechsel">' + (W.wdQAuf ? "Schließen" : "Quelle wechseln") + "</button></div>" +
      (W.wdQAuf ? '<div class="wd-qliste">' + wdQuellGruppen(qs).map(function (gr) {
        return '<div class="wd-qgr' + (gr[0] === "Alles" ? " alles" : "") + '"><h4>' + esc(gr[0]) + "</h4>" + gr[1].map(function (q) {
          return '<button class="wd-qk' + (q.id === Q.id ? " on" : "") + '" data-wq="' + esc(q.id) + '"><span>' + esc(q.name) + "</span><b>" + zahl(q.platten.length) + "</b></button>"; }).join("") + "</div>"; }).join("") + "</div>" : "") +
      (W.wdPruef ? wdPruefHtml() : "") +
      (Q.leer ? '<p class="muted leertext">„' + esc(Q.name) + '“ ist leer – alles eingeräumt.' + (W.wdPruef ? "" : " Weiter mit „Quelle wechseln“.") + "</p></div>" : '<div class="wd-werkzeug">' +
      (W.wdKopf ? "" : '<label><span>Sortiert</span><select id="wd-sort">' + WSORT.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === w.sort ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label>") +
      '<label><span>Genre</span><select id="wd-genre"><option value="">Alle</option>' + Object.keys(genres).sort(collator.compare).map(function (x) { return '<option value="' + esc(x) + '"' + (x === w.genre ? " selected" : "") + ">" + esc(x.replace(/^~/, "")) + " (" + zahl(genres[x]) + ")</option>"; }).join("") + "</select></label>" +
      '<label><span>Format</span><select id="wd-format"><option value="">Alle</option>' + Object.keys(formate).sort().map(function (x) { return '<option value="' + esc(x) + '"' + (x === w.format ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select></label>" +
      '<label class="wd-such"><span>Suchen</span><input type="search" id="wd-q" value="' + esc(w.q) + '" placeholder="Künstler, Titel, Label"></label></div>' +
      (umr && !Q.leer ? '<div class="streifen umr">Umräumen: diese Platten haben schon einen Platz und bekommen ein neues Fach.</div>' : "") +
      '<div class="wd-zeile"><span><b>' + zahl(L.length) + "</b> Platten" + (nW ? " · <b>" + zahl(nW) + "</b> markiert" : "") + '</span><span class="reihe"><button class="btn klein" id="wd-alle">Alle markieren</button>' +
      (nW ? '<button class="btn klein" id="wd-keine">Markierung aufheben</button>' : "") +
      (FINGER && nW && W.wdLetzte && w.wahl[W.wdLetzte] && L.length > 1 ? '<button class="btn klein bereichwahl' + (W.wdBereich ? " on" : "") + '" id="wd-bereich">' + (W.wdBereich ? "Jetzt die letzte Platte antippen" : "Bereich bis hier …") + "</button>" : "") + "</span></div>" +
      (w.grenzeFuer ? '<div class="streifen">Klick auf die Platte, die in ' + esc(fachKurz(w.grenzeFuer)) + ' ganz vorne steht · <button class="link" id="wd-gabbr">Abbrechen</button></div>' : "") +
      '<div class="wand" id="wand">' + (L.length ? L.map(function (i) {
        var x = erste[i.id];
        return '<div class="wc' + (w.wahl[i.id] ? " gew" : "") + (inFach[i.id] ? " " + inFach[i.id] : "") + (P && nW && !w.wahl[i.id] ? " blass" : "") + '" data-wc="' + esc(i.id) + '" title="' + esc(plattenText(i) + (i.year ? " · " + i.year : "")) + '">' +
          (x ? '<span class="wc-fach">' + esc(fachKurz(x.f.ort.id)) + " ›</span>" : "") + cover(i) + '<div class="ca">' + esc(cleanArtist(i.artist)) + '</div><div class="ct">' + esc(i.title || "") + "</div></div>"; }).join("")
        : '<p class="muted leertext">' + (Q.platten.length ? "Keine Platte passt zu Filter und Suche." : "Hier ist nichts ohne Fach. 🎉") + "</p>") + "</div></div>");
    // rechts: Regal mit Plan
    var rid = w.start && W.locations[w.start] ? (W.locations[w.start].kind === "case" && !kinder(w.start).length ? w.start : W.locations[w.start].parent_id) : w.regal;
    if (!rid || !W.locations[rid]) rid = (reg[0] || {}).id;
    w.regal = rid;
    h += '<div class="wd-trenner" id="wd-trenner" title="Breite ziehen · Doppelklick = Standard"></div><div class="wd-rechts">';
    if (!reg.length) h += '<div class="dc-karte"><p>Noch kein Regal. Leg zuerst in der Werkstatt ein Regal oder eine Kiste an.</p><button class="btn" id="ee-bauen">In der Werkstatt anlegen</button></div>';
    else {
      h += '<label class="wd-q"><span>Wohin</span><select id="wd-regal">' + reg.map(function (r) { return '<option value="' + esc(r.id) + '"' + (r.id === rid ? " selected" : "") + ">" + esc(raumName(r) + " › " + r.name + (r.kuerzel ? " (" + r.kuerzel + ")" : "")) + "</option>"; }).join("") + "</select></label>" +
        '<div class="vorschau wd-bild" id="wd-bild"></div>';
      if (!P) h += '<p class="wd-tipp">' + (L.length ? "Klick auf das Fach, in dem es losgeht." : "") + "</p>";
      else h += wdPlanHtml(P);
    }
    f.innerHTML = h + "</div></div>";
    if (reg.length) wdBild(rid, P);
    var wall = $("#wand"); if (wall) wall.scrollTop = top;
    wdBinden(L, P);
    trennerBinden();
    eeGemeinsam();
  }
  // Spalte rechts (Wohin/Plan) in der Breite ziehbar, gemerkt
  function trennerBinden() {
    var t = $("#wd-trenner"), box = $("#wd"); if (!t || !box) return;
    t.ondblclick = function () { store("wdr", ""); box.style.setProperty("--wdr", "470px"); };
    t.onpointerdown = function (e) {
      e.preventDefault(); var x0 = e.clientX, w0 = Number(load("wdr")) || 470, w = w0;
      t.classList.add("zieht");
      function mv(ev) { w = Math.max(320, Math.min(900, w0 - (ev.clientX - x0))); box.style.setProperty("--wdr", w + "px"); }
      function up() { document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); t.classList.remove("zieht"); store("wdr", String(Math.round(w))); }
      document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
    };
  }
  function wdPruefHtml() {
    var p = W.wdPruef;
    return '<div class="wd-pruef"><h3>✓ ' + zahl(p.n) + (p.n === 1 ? " Platte" : " Platten") + " aus „" + esc(p.quelle) + "“ eingeräumt</h3>" +
      '<p>Jetzt einmal ans Regal: Steht in jedem Fach, was hier steht? Einzelne Platten umstellen geht im Lager (Platte anklicken › Umräumen).</p>' +
      '<table class="ee-tab"><thead><tr><th>Fach</th><th>vorne – hinten</th><th>Platten</th><th></th></tr></thead><tbody>' + p.teile.map(function (t) {
        return "<tr><td><b>" + esc(fachKurz(t.id)) + "</b></td><td>" + esc(t.vorne) + ' <span class="muted">– ' + esc(t.hinten) + "</span></td><td>" + zahl(t.n) + '</td><td><button class="btn klein" data-pf="' + esc(t.id) + '">Fach ansehen</button></td></tr>'; }).join("") +
      '</tbody></table><div class="reihe"><button class="btn primary" id="wd-pok">Stimmt so – nächste Quelle</button></div><p class="muted klein">Passt etwas gar nicht: oben „Ganzen Vorgang rückgängig machen“.</p></div>';
  }
  function wdPlanHtml(P) {
    var w = wdState(), n = P.plan.reduce(function (s, x) { return s + x.platten.length; }, 0), a = P.plan[0], z = P.plan[P.plan.length - 1];
    var h = '<div class="wd-plan"><h3>' + zahl(n) + (n === 1 ? " Platte" : " Platten") + (P.plan.length > 1 ? " auf " + P.plan.length + " Fächer" : "") + "</h3>" +
      '<table class="ee-tab wd-tab"><thead><tr><th>Fach</th><th>vorne steht – hinten</th><th>Platten</th><th>Grenze</th></tr></thead><tbody>' +
      P.plan.map(function (x, k) {
        var p0 = x.platten[0], pz = x.platten[x.platten.length - 1];
        return '<tr class="' + (x.uebervoll ? "warn" : "") + (w.grenzeFuer === x.f.ort.id ? " akt" : "") + '"><td><b>' + esc(fachKurz(x.f.ort.id)) + "</b></td><td>" +
          (p0 ? esc(kurzname(p0)) + ' <span class="muted">– ' + esc(kurzname(pz)) + "</span>" : '<span class="muted">leer</span>') + "</td><td>" + zahl(x.platten.length) + ' <span class="muted">/ ' + zahl(x.f.frei) + "</span>" + (x.uebervoll ? " ⚠" : "") + "</td><td>" +
          (k ? '<span class="gz"><button class="btn klein" data-gz="' + esc(x.f.ort.id) + '" data-d="-1" title="Eine Platte früher anfangen">‹</button><button class="btn klein" data-gz="' + esc(x.f.ort.id) + '" data-d="1" title="Eine Platte später anfangen">›</button>' +
            '<button class="btn klein" data-gw="' + esc(x.f.ort.id) + '" title="Auf der Wand die Platte anklicken, die hier ganz vorne steht">wählen</button></span>' : '<span class="muted klein">Start</span>') + "</td></tr>";
      }).join("") + "</tbody></table>";
    if (P.rest.length) h += '<div class="warn">⚠ ' + zahl(P.rest.length) + " Platten passen ab hier nicht mehr hinein und bleiben, wo sie sind.</div>";
    var warnF = P.plan.map(function (x) { return passtNicht(x.platten, x.f.ort.id); }).filter(Boolean)[0];
    if (warnF) h += '<div class="warn">⚠ ' + esc(warnF) + "</div>";
    if (P.plan.some(function (x) { return x.uebervoll; })) h += '<div class="warn">⚠ Ein Fach wird durch eine verschobene Grenze voller als seine Kapazität – erlaubt, kurz prüfen.</div>';
    h += '<div class="reihe"><button class="btn primary" id="wd-ok">' + zahl(n) + " Platten einräumen: " + esc(fachKurz(a.f.ort.id)) + (P.plan.length > 1 ? " bis " + esc(fachKurz(z.f.ort.id)) : "") + "</button>" +
      '<button class="btn" id="wd-abbr">Abbrechen</button></div><p class="muted klein">Ein Schritt, ein Rückgängig. Der Lagerort geht wie gewohnt an Discogs.</p></div>';
    return h;
  }
  function wdBild(rid, P) {
    var box = $("#wd-bild"), regal = W.locations[rid]; if (!box || !regal) return;
    var orte = {}, m = {}, alt = inhalt(), weg = {}, plan = {};
    if (P) { P.A.forEach(function (i) { weg[i.id] = 1; }); P.plan.forEach(function (x) { plan[x.f.ort.id] = x.platten; }); }
    kinder(regal.id).forEach(function (k) { orte[String(k.name).toUpperCase()] = k; m[k.id] = (alt[k.id] || []).filter(function (i) { return !weg[i.id]; }).concat(plan[k.id] || []); });
    if (regal.kind === "case") m[regal.id] = (alt[regal.id] || []).filter(function (i) { return !weg[i.id]; }).concat(plan[regal.id] || []);
    var r = zeichneEinheit(regal, orte, m, wdState().start);
    box.innerHTML = '<svg class="vsvg wdsvg' + (regal.kind === "case" ? " kistensvg" : "") + '" viewBox="' + [-6, -r.h - 6, r.w + 12, r.h + 12].join(" ") + '" xmlns="http://www.w3.org/2000/svg"><defs><filter id="weich"><feGaussianBlur stdDeviation="1.2"/></filter></defs>' + r.svg + "</svg>";
    $$("#wd-bild .fach.klick").forEach(function (el) { el.onclick = function () { var w = wdState(); w.start = el.dataset.loc; w.grenzen = {}; w.grenzeFuer = null; wdSichern(); renderForm(); }; });
  }
  function wdBinden(L, P) {
    var w = wdState();
    function neu(k, v) { w[k] = v; if (k !== "regal") { w.grenzen = {}; } if (k === "quelle") { w.wahl = {}; w.start = null; w.genre = ""; w.format = ""; w.q = ""; } wdSichern(); renderForm(); }
    if ($("#wd-qwechsel")) $("#wd-qwechsel").onclick = function () { W.wdQAuf = !W.wdQAuf; renderForm(); };
    $$("[data-wq]").forEach(function (b) { b.onclick = function () { if (wdQuelleWahl(b.dataset.wq)) renderForm(); }; });
    $$("[data-pf]").forEach(function (b) { b.onclick = function () { W.licht = b.dataset.pf; W.quelle = b.dataset.pf; W.q = ""; W.wahl = {}; W.ziel = null; zuBereich("lager"); }; });
    if ($("#wd-pok")) $("#wd-pok").onclick = function () { W.wdPruef = null; W.wdQAuf = true; renderForm(); };
    if ($("#wd-sort")) $("#wd-sort").onchange = function () { neu("sort", this.value); };
    if ($("#wd-genre")) $("#wd-genre").onchange = function () { neu("genre", this.value); };
    if ($("#wd-format")) $("#wd-format").onchange = function () { neu("format", this.value); };
    if ($("#wd-regal")) $("#wd-regal").onchange = function () { w.regal = this.value; w.start = null; w.grenzen = {}; wdSichern(); renderForm(); };
    var t; if ($("#wd-q")) $("#wd-q").oninput = function (e) { clearTimeout(t); t = setTimeout(function () { w.q = e.target.value; w.grenzen = {}; wdSichern(); renderForm(); var el = $("#wd-q"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 200); };
    if ($("#wd-alle")) $("#wd-alle").onclick = function () { L.forEach(function (i) { w.wahl[i.id] = 1; }); w.grenzen = {}; wdSichern(); renderForm(); };
    if ($("#wd-keine")) $("#wd-keine").onclick = function () { w.wahl = {}; w.grenzen = {}; W.wdBereich = false; wdSichern(); renderForm(); };
    if ($("#wd-bereich")) $("#wd-bereich").onclick = function () { W.wdBereich = !W.wdBereich; renderForm(); };
    if ($("#wd-gabbr")) $("#wd-gabbr").onclick = function () { w.grenzeFuer = null; renderForm(); };
    if ($("#wd-abbr")) $("#wd-abbr").onclick = function () { w.start = null; w.grenzen = {}; w.grenzeFuer = null; wdSichern(); renderForm(); };
    if ($("#wd-ok")) $("#wd-ok").onclick = function () { wdSpeichern(P); };
    $$("[data-gw]").forEach(function (b) { b.onclick = function () { w.grenzeFuer = w.grenzeFuer === b.dataset.gw ? null : b.dataset.gw; renderForm(); }; });
    $$("[data-gz]").forEach(function (b) { b.onclick = function () {
      var x = P.plan.filter(function (y) { return y.f.ort.id === b.dataset.gz; })[0]; if (!x) return;
      var p = x.von + Number(b.dataset.d), v = P.plan[P.plan.indexOf(x) - 1];
      if (p < (v ? v.von + 1 : 1) || p >= P.A.length) return;
      w.grenzen[x.f.ort.id] = P.A[p].id; wdSichern(); renderForm(); }; });
    var letzte = W.wdLetzte || null;
    $$(".wc").forEach(function (c) { c.onclick = function (e) {
      var id = c.dataset.wc;
      if (w.grenzeFuer) { if (!P || !P.A.some(function (i) { return i.id === id; })) { melden("Diese Platte gehört nicht zu den Platten, die gerade eingeräumt werden."); render(); return; }
        w.grenzen[w.grenzeFuer] = id; w.grenzeFuer = null; wdSichern(); renderForm(); return; }
      var bereich = e.shiftKey || W.wdBereich; W.wdBereich = false;
      if (bereich && letzte) {
        var a = L.findIndex(function (i) { return i.id === letzte; }), b = L.findIndex(function (i) { return i.id === id; });
        if (a >= 0 && b >= 0) for (var k = Math.min(a, b); k <= Math.max(a, b); k++) w.wahl[L[k].id] = 1;
      } else if (w.wahl[id]) delete w.wahl[id]; else w.wahl[id] = 1;
      W.wdLetzte = id; w.grenzen = {}; wdSichern(); renderForm();
    }; });
  }
  async function wdSpeichern(P) {
    if (!P || !P.plan.length) return;
    var w = wdState(), teile = P.plan.filter(function (x) { return x.platten.length; }).map(function (x) { return { ort: x.f.ort, regal: x.f.regal, platten: x.platten, leerVorher: x.f.leerVorher }; });
    var n = teile.reduce(function (s, x) { return s + x.platten.length; }, 0), a = teile[0], z = teile[teile.length - 1];
    var text = zahl(n) + " Platten eingeräumt (" + fachKurz(a.ort.id) + (teile.length > 1 ? " bis " + fachKurz(z.ort.id) : "") + ")";
    // Trennkarten nur bei sortierter Wand und nur in Fächern, die vorher leer waren (bestehende bleiben unberührt)
    var regel = { az: "az", genre: "genre", stil: "style" }[w.sort], trenn = null;
    if (regel) trenn = teile.filter(function (x) { return x.leerVorher; }).map(function (x) { return { ort: x.ort, regal: x.regal, regel: regel, platten: x.platten, regelSetzen: false }; });
    var art = /^(loc|rg):|^gesamt$/.test(w.quelle) ? "umraeumen" : "einraeumen";
    var qn = wdQuelle().name;
    var ok = await vorgangSpeichern(teile, art, text, trenn);
    if (ok) {
      // 05.12. (Georges): erst im echten Regal prüfen, dann bewusst die nächste Quelle
      W.wdPruef = { quelle: qn, n: n, teile: teile.map(function (x) { return { id: x.ort.id, n: x.platten.length, vorne: kurzname(x.platten[0]), hinten: kurzname(x.platten[x.platten.length - 1]) }; }) };
      W.wdQAuf = false; w.wahl = {}; w.start = null; w.grenzen = {}; w.grenzeFuer = null; wdSichern(); if (W.wdNach) W.wdNach();
    }
    render();
  }

  // ---------- Sortiert: Fachgrenzen ----------
  var REGELN = [["az", "A–Z nach Künstler"], ["genre", "Genre, darin A–Z"], ["style", "Stil, darin A–Z"]];
  function fgRegel(rid) { var g = fgState(), r = W.locations[rid]; return g.regel[rid] || (r && /^(az|genre|style)$/.test(r.sort_system || "") ? r.sort_system : "az"); }
  function fgGruppe(regel, i) { return regel === "genre" ? genreVon(i) : regel === "style" ? stilVon(i) : ""; }
  function fgQuellen() { return eeQuellen().filter(function (q) { return q.id.slice(0, 3) !== "rg:"; }); }
  function fgVergleich(a, b) { return collator.compare(sortKuenstler(a), sortKuenstler(b)) || collator.compare(String(a.title || ""), String(b.title || "")); }
  function fgPool() {
    var g = fgState(), qs = fgQuellen(), q = qs.filter(function (x) { return x.id === g.quelle; })[0] || qs[0];
    return { quelle: q, platten: g.various === "k" ? q.platten.filter(function (i) { return !klaeren(i); }) : q.platten.slice(), klaeren: g.various === "k" ? q.platten.filter(klaeren) : [] };
  }
  // Wie die PlacementEngine der App: Gruppen in der Reihenfolge ihres ersten Fachs; das erste Fach einer Gruppe beginnt am Anfang,
  // jedes weitere an seiner Grenzplatte (= vorderste Platte). Speziellere Regeln (Stil, Genre) nehmen sich ihre Platten zuerst, A–Z den Rest.
  function fgPlan() {
    var g = fgState(), P = fgPool(), faecher = [], proRegel = {}, map = {}, inRun = {};
    W.items.forEach(function (i) { map[i.id] = i; });
    g.regale.forEach(function (rid) { if (W.locations[rid]) regalFaecher(rid).forEach(function (f) { inRun[f.id] = 1; }); });
    var aus = {}; Object.keys(g.ausnahmen).forEach(function (id) { if (inRun[g.ausnahmen[id]]) aus[id] = g.ausnahmen[id]; });
    var rest = P.platten.filter(function (i) { return !aus[i.id]; }), reserv = [];
    g.regale.forEach(function (rid) {
      if (!W.locations[rid]) return;
      var regel = fgRegel(rid);
      regalFaecher(rid).forEach(function (f) {
        var e = { ort: f, regal: rid, regel: regel, kap: f._kap, platten: [], grenze: g.grenzen[f.id] || null, hinweis: "", L: null, p: null };
        faecher.push(e); (proRegel[regel] = proRegel[regel] || []).push(e);
      });
    });
    ["style", "genre", "az"].forEach(function (regel) {
      var es = proRegel[regel]; if (!es) return;
      var reihen = {}, ordnung = [], aktuell = regel === "az" ? "" : null, imRegal = null, reserviert = {};
      es.forEach(function (e) {
        // Gruppen-Regal: beginnt mit dem ersten gewählten Genre/Stil (bis eine Grenzplatte etwas anderes sagt)
        if (regel !== "az" && e.regal !== imRegal) { imRegal = e.regal; aktuell = (g.gruppen[e.regal] || [])[0] || null; (g.gruppen[e.regal] || []).forEach(function (x) { reserviert[x] = 1; }); }
        if (e.grenze === "leer") { e.leer = true; return; }
        var gp = e.grenze ? map[e.grenze] : null;
        if (gp && regel !== "az") aktuell = fgGruppe(regel, gp);
        if (aktuell == null) { e.hinweis = "Oben die " + (regel === "genre" ? "Genres" : "Stile") + " dieses Regals wählen – oder die vorderste Platte eintragen."; return; }
        e.gruppe = aktuell;
        if (!reihen[aktuell]) { reihen[aktuell] = []; ordnung.push(aktuell); }
        reihen[aktuell].push(e);
      });
      var gset = {}; ordnung.forEach(function (x) { gset[x] = 1; }); Object.keys(reserviert).forEach(function (x) { gset[x] = 1; });
      var meine = rest.filter(function (i) { return regel === "az" || gset[fgGruppe(regel, i)]; }).sort(fgVergleich), nimm = {};
      ordnung.forEach(function (gr) {
        var L = regel === "az" ? meine : meine.filter(function (i) { return fgGruppe(regel, i) === gr; }), pos = {}, rs = reihen[gr];
        L.forEach(function (i, n) { pos[i.id] = n; });
        // Grenzplatten müssen in Sortier-Reihenfolge stehen. Passt eine nicht, steht entweder sie falsch (gehört weiter nach vorn)
        // oder die Grenzplatte im Fach davor (gehört weiter nach hinten – erkennbar daran, dass das Fach davor davor übervoll wird).
        var ok = [];
        rs.forEach(function (e, k) {
          e.L = L;
          var p = e.grenze && pos[e.grenze] != null ? pos[e.grenze] : null;
          if (k === 0) { e.p = 0; e.anker = p != null; ok.push(e); return; }
          if (p == null) { if (e.grenze) e.hinweis = "Diese Platte ist nicht in der Auswahl oder hat ein anderes " + (regel === "style" ? "Stil" : "Genre") + "."; return; }
          var j = ok[ok.length - 1], jj = ok[ok.length - 2];
          if (p > j.p) { e.p = p; e.anker = true; ok.push(e); return; }
          if (jj && j.p - jj.p > 1.3 * jj.kap && p > jj.p) {
            j.p = null; j.anker = false; j.konflikt = true;
            j.hinweis = "Diese Platte gehört laut Sortierung weiter nach hinten – sie steht wohl falsch. Welche Platte steht direkt dahinter?";
            ok.pop(); e.p = p; e.anker = true; ok.push(e); return;
          }
          e.konflikt = true; e.hinweis = "Diese Platte gehört laut Sortierung weiter nach vorn – sie steht wohl falsch. Welche Platte steht direkt dahinter?";
        });
        for (var k = 0; k < rs.length; k++) {
          if (rs[k].p == null) continue;
          var ende = L.length;
          for (var j = k + 1; j < rs.length; j++) if (rs[j].p != null) { ende = rs[j].p; break; }
          rs[k].platten = L.slice(rs[k].p, ende);
          rs[k].platten.forEach(function (i) { nimm[i.id] = 1; });
        }
      });
      // Platten gewählter Genres ohne eigenes Fach bleiben für dieses Regal reserviert (landen nicht im A–Z-Regal)
      var ohneFach = meine.filter(function (i) { return !nimm[i.id] && regel !== "az"; });
      ohneFach.forEach(function (i) { nimm[i.id] = 1; });
      reserv = reserv.concat(ohneFach);
      rest = rest.filter(function (i) { return !nimm[i.id]; });
    });
    faecher.forEach(function (e) {
      e.erste = e.platten[0] || null;
      var falsch = P.platten.filter(function (i) { return aus[i.id] === e.ort.id; });
      if (falsch.length) { e.falsch = falsch; e.platten = falsch.concat(e.platten); }
      e.status = e.leer ? "leer" : e.hinweis ? "fehlt" : !e.grenze && e.p == null ? "offen" : e.platten.length > e.kap * 1.15 ? "voll" : "ok";
    });
    return { pool: P, faecher: faecher, rest: rest, reserv: reserv, aus: aus, n: faecher.reduce(function (s, e) { return s + e.platten.length; }, 0) };
  }
  // Schätzung für das aktive Fach: dort, wo das Fach davor aufhört, wenn es so voll ist wie die anderen
  function fgNaehe(P, e) {
    var i = P.faecher.indexOf(e), v = P.faecher[i - 1];
    if (!v || v.regel !== e.regel || v.p == null || !v.L) return [];
    var voll = P.faecher.filter(function (x) { return x.anker && x.platten.length && x !== v && x.status === "ok"; }).map(function (x) { return x.platten.length / x.kap; }).sort();
    var anteil = voll.length >= 2 ? voll[Math.floor(voll.length / 2)] : 0.85;
    var est = v.p + Math.max(1, Math.round(e.kap * anteil)), L = v.L;
    if (est >= L.length) return [];
    return L.slice(Math.max(v.p + 1, est - 3), est + 4);
  }
  function fgNorm(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function fgSuche(P, q) {
    var t = fgNorm(q).split(" ").filter(Boolean); if (!t.length) return [];
    if (!P.pool.idx || P.pool.idx.n !== P.pool.platten.length) {
      P.pool.idx = { n: P.pool.platten.length, a: P.pool.platten.map(function (i) { return { i: i, k: fgNorm(sortKuenstler(i)), a: fgNorm(cleanArtist(i.artist)), x: fgNorm(cleanArtist(i.artist) + " " + sortKuenstler(i) + " " + i.title) }; }) };
    }
    var out = [];
    P.pool.idx.a.forEach(function (z) {
      if (!t.every(function (w) { return z.x.indexOf(w) >= 0; })) return;
      var s = z.k.indexOf(t[0]) === 0 || z.a.indexOf(t[0]) === 0 ? 0 : (" " + z.a).indexOf(" " + t[0]) >= 0 ? 1 : 2;
      out.push({ i: z.i, s: s });
    });
    out.sort(function (a, b) { return a.s - b.s || fgVergleich(a.i, b.i); });
    return out.slice(0, 8).map(function (x) { return x.i; });
  }
  function fgAktiv(P) {
    var g = fgState(), e = P.faecher.filter(function (x) { return x.ort.id === g.aktiv; })[0];
    if (!e) e = P.faecher.filter(function (x) { return !x.grenze; })[0] || P.faecher[0];
    if (e) g.aktiv = e.ort.id;
    return e;
  }
  function fgFachName(e) { var r = W.locations[e.regal]; if (e.ort.id === e.regal) return r.name; return (r && r.kuerzel && eeRegale().length > 1 ? r.kuerzel + "·" : "") + e.ort.name; }

  function formFachgrenzen(f) {
    var g = fgState(), regale = eeRegale();
    g.regale = g.regale.filter(function (id) { return W.locations[id]; });
    var h = zurueckKopf() + '<h2>Sortiert: Fachgrenzen</h2><p class="muted">Stell dich vors Regal und sag MOPR pro Fach, welche Platte <b>ganz vorne</b> steht. Alles dazwischen ergibt sich aus der Sortierung. Bei 30 Fächern rund 10 Minuten.</p>' + letzterVorgang();
    // 1 · Regale + Regel je Regal + Auswahl (zugeklappt, sobald erfasst wird)
    var zu = g.regale.length && Object.keys(g.grenzen).length && !W.fgEinstOffen;
    if (zu) h += '<div class="dc-karte fg-einst zu"><div class="fg-kurz"><b>1 · </b>' + g.regale.map(function (rid) {
      var r = W.locations[rid], regel = fgRegel(rid), gr = g.gruppen[rid] || [];
      return "<span><b>" + esc(r.name) + "</b> " + (regel === "az" ? "A–Z" : esc(gr.join(", ") || (regel === "genre" ? "Genre" : "Stil")) + ", darin A–Z") + "</span>"; }).join(" · ") +
      ' · <span class="muted">' + esc(fgPool().quelle.name.replace(/ \(.*\)$/, "")) + '</span></div><button class="link klein" id="fg-einst">ändern</button></div>';
    else h += '<div class="dc-karte fg-einst"><h3>1 · Welche Regale sind sortiert – und wie?</h3><div class="fg-regale">' + regale.map(function (r) {
      var n = g.regale.indexOf(r.id), regel = fgRegel(r.id);
      return '<div class="fg-regal' + (n >= 0 ? " an" : "") + '"><label><input type="checkbox" data-fgregal="' + esc(r.id) + '"' + (n >= 0 ? " checked" : "") + "> " + (n >= 0 ? "<b>" + (n + 1) + ".</b> " : "") + esc(r.name) +
        (r.kuerzel ? " <i>" + esc(r.kuerzel) + "</i>" : "") + ' <span class="muted">' + esc(raumName(r)) + " · " + (r.kind === "case" && regalFaecher(r.id)[0] === r ? "Kiste" : regalFaecher(r.id).length + " Fächer") + "</span></label>" +
        (n >= 0 ? '<select data-fgregel="' + esc(r.id) + '">' + REGELN.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === regel ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select>" : "") +
        (n >= 0 && regel !== "az" ? fgGruppenWahl(r.id, regel) : "") + "</div>";
    }).join("") + "</div>";
    var qs = fgQuellen();
    if (!zu) h += '<div class="fg-zeile"><label for="fg-q">Welche Platten?</label><select id="fg-q">' + qs.map(function (q) {
      return '<option value="' + esc(q.id) + '"' + (q.id === (fgPool().quelle.id) ? " selected" : "") + ">" + esc(q.name) + " (" + zahl(q.platten.length) + ")</option>"; }).join("") + "</select></div>" +
      '<div class="fg-zeile"><span>Various &amp; Sampler</span><div class="seg klein" id="fg-va"><button data-va="v" class="' + (g.various !== "k" ? "on" : "") + '">stehen unter V</button><button data-va="k" class="' + (g.various === "k" ? "on" : "") + '">später klären</button></div></div>' +
      '<p class="muted klein">Künstler wie in der App „Sortiert unter“ (The Cure unter C). Regale mit Genre oder Stil nehmen sich zuerst ihre Platten, A–Z-Regale den Rest.</p>' +
      (W.fgEinstOffen ? '<button class="btn klein" id="fg-einst">Fertig</button>' : "") + "</div>";
    if (!regale.length) { f.innerHTML = h + '<div class="dc-karte"><p>Lege zuerst in der <b>Werkstatt</b> ein Regal an.</p><button class="btn" id="ee-bauen">Zur Werkstatt</button></div>'; fgBinden(); eeGemeinsam(); return; }
    if (!g.regale.length) { f.innerHTML = h + '<p class="muted">Wähle oben die sortierten Regale – in der Reihenfolge, in der sie stehen.</p>'; fgBinden(); eeGemeinsam(); return; }
    var P = fgPlan(), e = fgAktiv(P), naehe = e ? fgNaehe(P, e) : [];
    W.fgP = P;
    // 2 · Erfassen: Regal mit aktivem Fach + Eingabe
    var erfasst = P.faecher.filter(function (x) { return x.grenze; }).length;
    h += '<div class="fg-arbeit"><div class="dc-karte fg-bild"><div class="fg-bildkopf"><h3>2 · Fach für Fach</h3><span class="muted klein">' + erfasst + " von " + P.faecher.length + ' Fächern</span></div><div class="vorschau" id="fg-bild"></div><p class="muted klein">Fach anklicken = dorthin springen.</p></div>';
    if (e) {
      var gp = e.grenze && e.grenze !== "leer" ? W.items.filter(function (i) { return i.id === e.grenze; })[0] : null;
      h += '<div class="dc-karte fg-eingabe"><div class="fg-fach">' + esc(fgFachName(e)) + '</div><p class="fg-frage">Welche Platte steht <b>ganz vorne</b>?</p>' +
        (gp ? '<div class="fg-gesetzt">' + cover(gp, "klein") + "<span><b>" + esc(cleanArtist(gp.artist)) + "</b><br>" + esc(gp.title) + '</span><button class="link klein" id="fg-weg">ändern</button></div>' : "") +
        (e.leer ? '<div class="fg-gesetzt"><span><b>Fach ist leer</b></span><button class="link klein" id="fg-weg">ändern</button></div>' : "") +
        (e.falsch ? '<p class="muted klein">Steht falsch, bleibt aber hier: ' + esc(e.falsch.map(plattenText).join(", ")) + "</p>" : "") +
        (e.hinweis ? '<div class="warn">⚠ ' + esc(e.hinweis) + "</div>" : "") +
        ((!gp || e.hinweis) && !e.leer ? '<div class="fg-suche"><input type="text" id="fg-in" autocomplete="off" spellcheck="false" placeholder="3 Buchstaben – Künstler oder Titel"><ul class="fg-vor" id="fg-vor"></ul></div>' +
          (naehe.length && !e.hinweis ? '<div class="fg-naehe"><span class="muted klein">Vermutlich in der Nähe:</span>' + naehe.map(function (i) { return '<button class="chip" data-pick="' + esc(i.id) + '">' + esc(kurzname(i)) + " – " + esc(String(i.title || "").slice(0, 22)) + "</button>"; }).join("") + "</div>" : "") : "") +
        '<div class="fg-kontrolle">' + fgKontrolle(e) + fgDavor(P, e) + "</div>" +
        '<div class="reihe">' + (!gp && !e.leer ? '<button class="btn klein" id="fg-leer">Fach ist leer</button>' : "") + '<button class="btn klein" id="fg-zur">‹ Fach davor</button><button class="btn klein" id="fg-vorw">Nächstes Fach ›</button></div></div>';
    }
    h += "</div>";
    // 3 · Übersicht mit Kontrollzahlen
    h += '<div class="dc-karte fg-liste"><h3>3 · Kontrolle</h3><p class="muted klein">Passt die Zahl ungefähr zu deinem echten Fach, stimmt es. Steht eine Platte doch im Nachbarfach, verschiebst du sie einfach beim Finden.</p>' +
      '<table class="ee-tab fg-tab"><thead><tr><th>Fach</th><th>Vorne steht</th><th>Im Fach (von – bis)</th><th>Platten</th></tr></thead><tbody>';
    var regalVorher = null;
    P.faecher.forEach(function (x) {
      if (x.regal !== regalVorher) { regalVorher = x.regal; var rr = W.locations[x.regal]; h += '<tr class="fg-rk"><td colspan="4">' + esc(rr.name) + ' <span class="muted">· ' + esc(REGELN.filter(function (y) { return y[0] === x.regel; })[0][1]) + "</span></td></tr>"; }
      var gp2 = x.grenze && x.grenze !== "leer" ? W.items.filter(function (i) { return i.id === x.grenze; })[0] : null, a = x.platten[0], z = x.platten[x.platten.length - 1];
      h += '<tr data-fgfach="' + esc(x.ort.id) + '" class="st-' + x.status + (e && x === e ? " akt" : "") + '"><td><b>' + esc(x.ort.name) + "</b></td><td>" +
        (x.leer ? '<span class="muted">leer</span>' : gp2 ? esc(kurzname(gp2)) + ' <span class="muted">– ' + esc(String(gp2.title || "").slice(0, 26)) + "</span>" : x.p === 0 && x.platten.length ? '<span class="muted">automatisch: ' + esc(kurzname(a)) + "</span>" : '<span class="muted">–</span>') +
        (x.falsch ? ' <span class="muted klein">(+' + x.falsch.length + " falsch einsortiert)</span>" : "") + "</td><td>" + (a ? esc(kurzname(x.erste || a)) + " – " + esc(kurzname(z)) : "") + (x.gruppe ? ' <span class="muted klein">' + esc(x.gruppe) + "</span>" : "") + "</td><td>" + (x.leer ? "" : zahl(x.platten.length) + ' <span class="muted">/ ' + x.kap + "</span>") +
        (x.status === "voll" ? " ⚠" : x.status === "fehlt" ? " ⚠" : "") + "</td></tr>";
    });
    h += "</tbody></table></div>";
    // 4 · Speichern
    var offen = P.faecher.filter(function (x) { return x.status === "offen"; }).length, voll = P.faecher.filter(function (x) { return x.status === "voll"; }).length,
      fehlt = P.faecher.filter(function (x) { return x.status === "fehlt"; }).length, mit = P.faecher.filter(function (x) { return x.platten.length; });
    h += '<div class="dc-karte fg-fertig"><h3>4 · Verorten</h3>';
    if (offen) h += '<div class="warn">' + offen + (offen === 1 ? " Fach hat" : " Fächer haben") + " noch keine vorderste Platte – das Fach davor nimmt so lange alles mit.</div>";
    if (fehlt) h += '<div class="warn">⚠ ' + fehlt + (fehlt === 1 ? " Grenzplatte passt" : " Grenzplatten passen") + " nicht – in der Liste mit ⚠ markiert.</div>";
    if (voll) h += '<div class="warn">⚠ ' + voll + (voll === 1 ? " Fach wird" : " Fächer werden") + " deutlich voller als ihre Kapazität. Fehlt dahinter eine Grenzplatte?</div>";
    if (P.reserv.length) h += '<div class="warn">' + zahl(P.reserv.length) + " Platten gehören zu einem gewählten " + "Genre/Stil, das noch kein Fach hat (z. B. " + esc(P.reserv.slice(0, 2).map(plattenText).join(", ")) + "). Trag dort, wo es beginnt, die vorderste Platte ein.</div>";
    if (P.rest.length) h += '<div class="warn">' + zahl(P.rest.length) + " Platten aus der Auswahl liegen in keinem der Regale (z. B. " + esc(P.rest.slice(0, 2).map(plattenText).join(", ")) + ") – sie bleiben, wo sie sind.</div>";
    if (P.pool.klaeren.length) h += '<div class="warn">Klären: ' + zahl(P.pool.klaeren.length) + " Various/Sampler bleiben, wo sie sind.</div>";
    h += P.n ? '<button class="btn primary" id="fg-ok">' + zahl(P.n) + " Platten verorten: " + esc(fgFachName(mit[0])) + " bis " + esc(fgFachName(mit[mit.length - 1])) + "</button>" +
      '<p class="muted klein">Ein Schritt, ein Rückgängig. MOPR merkt sich dabei die Trennkarten („ab Bowie“) – so findet die iPhone-App für neue Platten den richtigen Platz. Der Lagerort geht wie gewohnt an Discogs.</p>' : '<p class="muted">Noch nichts zu verorten.</p>';
    f.innerHTML = h + "</div>";
    fgBild(P, e);
    fgBinden(P, e);
    eeGemeinsam();
    var inp = $("#fg-in"); if (inp && !W.fgKeinFokus) inp.focus({ preventScroll: true });
    W.fgKeinFokus = false;
  }
  // Welche Genres/Stile stehen in diesem Regal – in der Reihenfolge, wie sie stehen (Klick = dazu/weg)
  function fgGruppenWahl(rid, regel) {
    var g = fgState(), gew = g.gruppen[rid] || [], z = {};
    fgPool().platten.forEach(function (i) { var x = fgGruppe(regel, i); z[x] = (z[x] || 0) + 1; });
    var alle = Object.keys(z).sort(function (a, b) { return z[b] - z[a]; });
    return '<div class="fg-gruppen"><span class="muted klein">' + (regel === "genre" ? "Genres" : "Stile") + " hier, in dieser Reihenfolge:</span>" + alle.slice(0, 18).map(function (x) {
      var k = gew.indexOf(x);
      return '<button class="chip' + (k >= 0 ? " on" : "") + '" data-fggr="' + esc(rid) + '" data-wert="' + esc(x) + '">' + (k >= 0 ? "<b>" + (k + 1) + ".</b> " : "") + esc(x.replace(/^~/, "")) + ' <span class="muted">' + zahl(z[x]) + "</span></button>"; }).join("") +
      (!gew.length ? '<span class="warnwort klein">Bitte wählen</span>' : "") + "</div>";
  }
  function fgKontrolle(e) {
    if (e.leer) return '<span class="muted">Bleibt leer.</span>';
    if (!e.platten.length) return '<span class="muted">' + (e.p == null ? "Noch nichts in diesem Fach." : "Nichts in diesem Fach.") + "</span>";
    var a = e.platten[0], z = e.platten[e.platten.length - 1];
    return "<b>" + esc(e.ort.name) + ":</b> " + esc(kurzname(a)) + " – " + esc(kurzname(z)) + " · <b>" + zahl(e.platten.length) + "</b> Platten" + (e.status === "voll" ? ' <span class="warnwort">mehr als passen (' + e.kap + ")</span>" : "");
  }
  function fgDavor(P, e) {
    var v = P.faecher[P.faecher.indexOf(e) - 1];
    if (!v || v.leer || v.regal !== e.regal || !e.anker) return "";   // ohne eigene Grenzplatte ist das Fach davor noch offen
    return '<br><span class="muted">Fach davor ' + esc(v.ort.name) + ": " + zahl(v.platten.length) + " / " + v.kap + "</span>" + (v.status === "voll" ? ' <span class="warnwort">zu voll – stimmt die vorderste Platte hier?</span>' : "");
  }
  function fgBild(P, e) {
    var box = $("#fg-bild"); if (!box) return;
    var rid = e ? e.regal : fgState().regale[0], regal = W.locations[rid]; if (!regal) return;
    var orte = {}, m = {}, alt = inhalt(), plan = {};
    P.faecher.forEach(function (x) { if (x.regal === rid) plan[x.ort.id] = x.platten; });
    kinder(regal.id).forEach(function (k) { orte[String(k.name).toUpperCase()] = k; m[k.id] = (alt[k.id] || []).concat(plan[k.id] || []); });
    var r = zeichneEinheit(regal, orte, m, e ? e.ort.id : null);
    box.innerHTML = '<svg class="vsvg fgsvg' + (regal.kind === "case" ? " kistensvg" : "") + '" viewBox="' + [-6, -r.h - 6, r.w + 12, r.h + 12].join(" ") + '" xmlns="http://www.w3.org/2000/svg"><defs><filter id="weich"><feGaussianBlur stdDeviation="1.2"/></filter></defs>' + r.svg + "</svg>" +
      '<div class="fg-regalname">' + esc(regal.name) + "</div>";
    $$("#fg-bild .fach.klick").forEach(function (el) { el.onclick = function () { fgGeheZu(el.dataset.loc); }; });
  }
  function fgGeheZu(id) { var g = fgState(); g.aktiv = id; fgSichern(); renderForm(); }
  function fgSchritt(d) {
    var P = W.fgP, g = fgState(); if (!P) return;
    var i = P.faecher.findIndex(function (x) { return x.ort.id === g.aktiv; }), n = P.faecher[i + d];
    if (n) fgGeheZu(n.ort.id);
  }
  function fgSetzen(wert) {
    var P = W.fgP, g = fgState(); if (!P) return;
    var e0 = P.faecher.filter(function (x) { return x.ort.id === g.aktiv; })[0];
    // Die vorderste Platte stand falsch: sie bleibt in diesem Fach (Ausnahme), die neue Wahl wird die Grenze
    if (e0 && e0.konflikt && g.grenzen[g.aktiv] && wert !== "leer") g.ausnahmen[g.grenzen[g.aktiv]] = g.aktiv;
    g.grenzen[g.aktiv] = wert;
    var P2 = fgPlan(), e = P2.faecher.filter(function (x) { return x.ort.id === g.aktiv; })[0];
    var frueher = P2.faecher.slice(0, P2.faecher.indexOf(e)).filter(function (x) { return x.konflikt; }).pop();
    if (frueher) { g.aktiv = frueher.ort.id; melden("Moment – in " + fgFachName(frueher) + " passt die vorderste Platte nicht zur Sortierung."); fgSichern(); render(); return; }
    else if (!(e && e.hinweis)) {
      var i = P2.faecher.indexOf(e), n = P2.faecher.slice(i + 1).filter(function (x) { return !g.grenzen[x.ort.id]; })[0];
      if (n) g.aktiv = n.ort.id;
    }
    fgSichern(); renderForm();
  }
  function fgBinden(P, e) {
    var g = fgState();
    $$("[data-fgregal]").forEach(function (c) { c.onchange = function () {
      var id = c.dataset.fgregal, i = g.regale.indexOf(id);
      if (c.checked && i < 0) g.regale.push(id); if (!c.checked && i >= 0) g.regale.splice(i, 1); g.aktiv = null; fgSichern(); renderForm(); }; });
    if ($("#fg-einst")) $("#fg-einst").onclick = function () { W.fgEinstOffen = !W.fgEinstOffen; W.fgKeinFokus = true; renderForm(); };
    $$("[data-fgregel]").forEach(function (s) { s.onchange = function () { g.regel[s.dataset.fgregel] = s.value; fgSichern(); renderForm(); }; });
    if ($("#fg-q")) $("#fg-q").onchange = function () { g.quelle = this.value; fgSichern(); W.fgKeinFokus = true; renderForm(); };
    $$("#fg-va button").forEach(function (b) { b.onclick = function () { g.various = b.dataset.va; fgSichern(); renderForm(); }; });
    $$("[data-fggr]").forEach(function (b) { b.onclick = function () {
      var l = g.gruppen[b.dataset.fggr] = g.gruppen[b.dataset.fggr] || [], k = l.indexOf(b.dataset.wert);
      if (k >= 0) l.splice(k, 1); else l.push(b.dataset.wert); W.fgKeinFokus = true; fgSichern(); renderForm(); }; });
    if (!P) return;
    $$("[data-fgfach]").forEach(function (tr) { tr.onclick = function () { fgGeheZu(tr.dataset.fgfach); }; });
    $$("[data-pick]").forEach(function (b) { b.onclick = function () { fgSetzen(b.dataset.pick); }; });
    if ($("#fg-leer")) $("#fg-leer").onclick = function () { fgSetzen("leer"); };
    if ($("#fg-weg")) $("#fg-weg").onclick = function () {
      delete g.grenzen[g.aktiv]; Object.keys(g.ausnahmen).forEach(function (id) { if (g.ausnahmen[id] === g.aktiv) delete g.ausnahmen[id]; }); fgSichern(); renderForm(); };
    if ($("#fg-zur")) $("#fg-zur").onclick = function () { fgSchritt(-1); };
    if ($("#fg-vorw")) $("#fg-vorw").onclick = function () { fgSchritt(1); };
    if ($("#fg-ok")) $("#fg-ok").onclick = function () { fgSpeichern(P); };
    var inp = $("#fg-in"), vor = $("#fg-vor"), treffer = [], wahl = 0;
    if (!inp) return;
    function zeigen() {
      vor.innerHTML = treffer.map(function (i, k) {
        return '<li data-i="' + k + '" class="' + (k === wahl ? "on" : "") + '">' + cover(i, "klein") + "<span><b>" + esc(cleanArtist(i.artist)) + "</b><br>" + esc(i.title) +
          (e && e.regel !== "az" ? ' <span class="muted klein">· ' + esc(fgGruppe(e.regel, i)) + "</span>" : "") + "</span></li>"; }).join("") +
        (inp.value.trim().length >= 2 && !treffer.length ? '<li class="nichts">Nichts gefunden – ist die Platte in der Auswahl oben?</li>' : "");
      $$("#fg-vor li[data-i]").forEach(function (li) { li.onmousedown = function (ev) { ev.preventDefault(); fgSetzen(treffer[+li.dataset.i].id); }; });
    }
    inp.oninput = function () { treffer = inp.value.trim().length >= 2 ? fgSuche(P, inp.value) : []; wahl = 0; zeigen(); };
    inp.onkeydown = function (ev) {
      if (ev.key === "ArrowDown") { wahl = Math.min(treffer.length - 1, wahl + 1); zeigen(); ev.preventDefault(); }
      else if (ev.key === "ArrowUp") { wahl = Math.max(0, wahl - 1); zeigen(); ev.preventDefault(); }
      else if (ev.key === "Enter" && treffer[wahl]) { ev.preventDefault(); fgSetzen(treffer[wahl].id); }
      else if (ev.key === "Escape") { inp.value = ""; treffer = []; zeigen(); }
    };
  }
  async function fgSpeichern(P) {
    var g = fgState(), teile = P.faecher.filter(function (x) { return x.platten.length; }).map(function (x) {
      return { ort: x.ort, regal: x.regal, regel: x.regel, gruppe: x.gruppe, platten: x.platten, erste: x.erste }; });
    var alle = P.faecher.map(function (x) { return { ort: x.ort, regal: x.regal, regel: x.regel, gruppe: x.gruppe, platten: x.platten, erste: x.erste }; });
    var proRegal = {}; teile.forEach(function (x) { var r = W.locations[x.regal], k = r.kind === "case" ? "Kisten" : r.name; proRegal[k] = (proRegal[k] || 0) + x.platten.length; });
    var text = zahl(P.n) + " Platten verortet (" + Object.keys(proRegal).map(function (k) { return k + " " + zahl(proRegal[k]); }).join(" · ") + ")";
    var ok = await vorgangSpeichern(teile, "einraeumen", text, alle);
    if (ok) { g.grenzen = {}; g.ausnahmen = {}; g.aktiv = null; fgSichern(); }
    render();
  }

  // ---------- Gemeinsam: ein Vorgang speichern, Trennkarten setzen, ganz zurücknehmen ----------
  // teile: [{ ort, platten }] · trenn: Fächer, deren Trennkarten (Regel des Regals, „ab Künstler“, Gruppe) gesetzt werden
  async function vorgangSpeichern(teile, art, text, trenn) {
    if (W.busy) return false; W.busy = true;
    var moves = [], vorher = [];
    teile.forEach(function (x) {
      var aus = festerPlatz(x.ort.id);
      x.platten.forEach(function (i) {
        var mv = { copy_id: i.id, location_id: x.ort.id }; if (aus) mv.neu = false; moves.push(mv);
        vorher.push({ i: i, loc: i.location_id || null, neu: !!i.is_new, nach: x.ort.id, aus: aus });
      });
    });
    var ok = false;
    try {
      var r = await sb.rpc("lager_einraeumen", { p_moves: moves, p_art: art });
      if (r.error) throw r.error;
      vorher.forEach(function (v) { v.i.location_id = v.nach; if (v.aus) v.i.is_new = false; });
      var tk = trenn ? await trennkartenSetzen(trenn) : null;
      W.eeLetzter = { batch: r.data.batch_id, text: text, trenn: tk };
      try { localStorage.setItem("mopr.werk.eeLetzter", JSON.stringify(W.eeLetzter)); } catch (e2) {}
      W.undo.push(W.eeLetzter);
      melden("✓ " + text + ". Rückgängig geht mit einem Klick.");
      ok = true;
    } catch (e) { melden("Einräumen hat nicht geklappt – es wurde nichts verändert: " + fehlerText(e)); }
    W.busy = false;
    return ok;
  }
  // Trennkarten wie in der App (locations.sort_system / divider_group / divider_from): die App räumt neue Platten danach ein.
  // Rückgabe: vorherige Werte zum Zurücknehmen. Fehler hier stoppen nichts (Platten sind schon verortet).
  async function trennkartenSetzen(trenn) {
    if (!W.trennOk) return null;
    var alt = [], upd = [], regale = {};
    trenn.forEach(function (x) {
      var l = W.locations[x.ort.id], a = x.erste || x.platten[0];
      var neu = { divider_from: a ? sortKuenstler(a) : null, divider_group: a && x.regel !== "az" ? (x.gruppe || fgGruppe(x.regel, a)) : null };
      if ((l.divider_from || null) !== neu.divider_from || (l.divider_group || null) !== neu.divider_group) {
        alt.push({ id: l.id, divider_from: l.divider_from || null, divider_group: l.divider_group || null }); upd.push({ id: l.id, u: neu });
      }
      if (x.regelSetzen !== false) regale[x.regal] = x.regel;
    });
    Object.keys(regale).forEach(function (rid) {
      var l = W.locations[rid];
      if ((l.sort_system || null) !== regale[rid]) { alt.push({ id: rid, sort_system: l.sort_system || null }); upd.push({ id: rid, u: { sort_system: regale[rid] } }); }
    });
    try {
      for (var k = 0; k < upd.length; k += 8) {
        var rs = await Promise.all(upd.slice(k, k + 8).map(function (x) { return sb.from("locations").update(x.u).eq("id", x.id); }));
        rs.forEach(function (r) { if (r.error) throw r.error; });
      }
      upd.forEach(function (x) { Object.assign(W.locations[x.id], x.u); });
    } catch (e) { melden("Platten sind verortet, aber die Trennkarten fehlen noch: " + fehlerText(e)); }
    return alt;
  }
  async function vorgangZurueck(u) {
    if (!u || !u.batch || W.busy) return; W.busy = true;
    try {
      var r = u.discogs ? { data: await discogs("lagerort_zurueck", { batch: u.batch }) } : await sb.rpc("lager_rueckgaengig", { p_batch: u.batch });
      if (r.error) throw r.error;
      if (u.trenn && u.trenn.length) {
        for (var k = 0; k < u.trenn.length; k += 8) await Promise.all(u.trenn.slice(k, k + 8).map(function (x) { var v = Object.assign({}, x); delete v.id; return sb.from("locations").update(v).eq("id", x.id); }));
      }
      W.undo = W.undo.filter(function (x) { return x.batch !== u.batch; });
      W.eeLetzter = null; try { localStorage.removeItem("mopr.werk.eeLetzter"); } catch (e2) {}
      melden("Rückgängig: " + zahl(r.data.zurueck) + " Platten zurück" + (r.data.uebersprungen ? ", " + zahl(r.data.uebersprungen) + " seither woanders hingestellt – die bleiben." : "."));
      await loadAll(true); W.busy = false; return;
    } catch (e) { melden("Rückgängig hat nicht geklappt: " + fehlerText(e)); }
    W.busy = false; render();
  }
  try { var _ee = JSON.parse(localStorage.getItem("mopr.werk.eeLetzter") || "null"); if (_ee && _ee.batch) W.eeLetzter = _ee; } catch (e) {}

  // ---------- Neu ordnen (früher D4 „Erstes Einräumen“): MOPR verteilt neu, Fach für Fach bis voll ----------
  function eeState() { if (!W.ee) W.ee = { quelle: "bestand", regale: [], ordnung: "az", grenzen: {} }; return W.ee; }
  function eeQuellen() {
    var q = [{ id: "bestand", name: BESTAND, platten: W.items.filter(function (i) { return !i.location_id && !i.is_new; }) },
             { id: "neu", name: W.inbox, platten: W.items.filter(function (i) { return !i.location_id && i.is_new; }) },
             { id: "alle", name: "Alle Platten ohne festen Platz (auch Neuzugänge und Stapel)", platten: W.items.filter(ohnePlatz) }];
    Object.values(W.locations).filter(function (l) { return l.kind === "stack"; }).forEach(function (st) {
      q.push({ id: "st:" + st.id, name: st.name + (raumVon(st.id) ? " · " + W.locations[raumVon(st.id)].name : ""), platten: W.items.filter(function (i) { return i.location_id === st.id; }) });
    });
    (W.ordner || []).forEach(function (o) { var pl = ordnerPlatten(o.id); if (pl.length) q.push({ id: "or:" + o.id, name: "Discogs-Ordner „" + o.name + "“", platten: pl }); });
    eeRegale().forEach(function (r) {
      var ids = {}; unterbaum(r.id).forEach(function (x) { ids[x] = 1; });
      var pl = W.items.filter(function (i) { return ids[i.location_id]; });
      if (pl.length) q.push({ id: "rg:" + r.id, name: "Alles aus „" + r.name + "“ neu ordnen", platten: pl });
    });
    return q.filter(function (x) { return x.id === "bestand" || x.platten.length; });
  }
  function eeQuelle() { var e = eeState(), qs = eeQuellen(); return qs.filter(function (x) { return x.id === e.quelle; })[0] || qs[0]; }
  // Fächer der gewählten Regale; frei = Kapazität minus Platten, die dort bleiben (wer neu geordnet wird, zählt nicht)
  function eeFaecher() {
    var e = eeState(), m = inhalt(), out = [], weg = {};
    eeQuelle().platten.forEach(function (i) { weg[i.id] = 1; });
    e.regale.forEach(function (rid) {
      if (!W.locations[rid]) return;
      regalFaecher(rid).forEach(function (f) {
        var bleibt = (m[f.id] || []).filter(function (i) { return !weg[i.id]; }).length, frei = Math.max(0, f._kap - bleibt);
        if (frei) out.push({ ort: f, frei: frei, kap: f._kap, leerVorher: !bleibt, regal: rid });
      });
    });
    return out;
  }
  function eeSortiert() {
    var e = eeState(), q = eeQuelle();
    var pl = q.platten.filter(function (i) { return !klaeren(i); }), kl = q.platten.filter(klaeren);
    var key = e.ordnung === "genre" ? genreVon : e.ordnung === "stil" ? stilVon : null;
    if (e.ordnung !== "frei") pl.sort(function (a, b) {
      return (key ? collator.compare(key(a), key(b)) : 0) || collator.compare(sortKuenstler(a), sortKuenstler(b)) ||
        collator.compare(String(a.title || ""), String(b.title || ""));
    });
    if (e.ordnung === "frei") kl = []; // ohne Ordnung gibt es nichts zu klären
    return { quelle: q, platten: e.ordnung === "frei" ? q.platten.slice() : pl, klaeren: kl };
  }
  // Verteilen: Grenzplatte = erste Platte eines Fachs (vom Nutzer); sonst füllt jedes Fach bis zur Kapazität
  function eePlan() {
    var e = eeState(), s = eeSortiert(), fa = eeFaecher(), L = s.platten, pos = {}, plan = [], p = 0;
    L.forEach(function (i, n) { pos[i.id] = n; });
    for (var k = 0; k < fa.length && p < L.length; k++) {
      var f = fa[k], g = e.grenzen[f.ort.id];
      if (g != null && pos[g] != null && pos[g] >= p) p = pos[g];
      var ende = L.length, direkt = false;
      for (var j = k + 1; j < fa.length; j++) { var g2 = e.grenzen[fa[j].ort.id]; if (g2 != null && pos[g2] != null && pos[g2] > p) { ende = pos[g2]; direkt = j === k + 1; break; } }
      var bis = direkt ? ende : Math.min(ende, p + f.frei);
      if (bis <= p) { plan.push({ f: f, platten: [] }); continue; }
      plan.push({ f: f, platten: L.slice(p, bis), uebervoll: bis - p > f.frei, grenze: g != null });
      p = bis;
    }
    return { s: s, plan: plan, rest: L.slice(p), faecher: fa };
  }
  function formNeuOrdnen(f) {
    var e = eeState(), regale = eeRegale();
    var h = zurueckKopf() + '<h2>Neu ordnen</h2><p class="muted">Für einen Neuanfang: MOPR verteilt Platten neu auf deine Regale – sortiert, Fach für Fach, bis es voll ist. Danach räumst du nach der Liste um. Ein Schritt, ein Rückgängig.</p>' + letzterVorgang();
    if (!regale.length) { f.innerHTML = h + '<div class="dc-karte"><p>Lege zuerst in der <b>Werkstatt</b> ein Regal an.</p><button class="btn" id="ee-bauen">Zur Werkstatt</button></div>'; eeBinden(); return; }
    if (W.dc && !W.ordner) ladeOrdner();
    h += '<div class="dc-karte"><h3>1 · Was neu ordnen?</h3><div class="ee-wahl">' + eeQuellen().map(function (q) {
      return '<label><input type="radio" name="ee-q" value="' + esc(q.id) + '"' + (eeQuelle().id === q.id ? " checked" : "") + "> " + esc(q.name) + " <span class=\"muted\">" + zahl(q.platten.length) + "</span></label>"; }).join("") + "</div></div>";
    h += '<div class="dc-karte"><h3>2 · Wohin?</h3><p class="muted klein">In dieser Reihenfolge, Fach für Fach wie gelesen (A1, A2 … dann B1 …). Volle Fächer werden übersprungen.</p><div class="ee-wahl">' + regale.map(function (r) {
      var n = e.regale.indexOf(r.id);
      return '<label><input type="checkbox" data-regal="' + esc(r.id) + '"' + (n >= 0 ? " checked" : "") + "> " + (n >= 0 ? "<b>" + (n + 1) + ".</b> " : "") + esc(r.name) + (r.kuerzel ? " (" + esc(r.kuerzel) + ")" : "") + ' <span class="muted">' + esc(raumName(r)) + "</span></label>"; }).join("") + "</div></div>";
    var ORD = [["az", "A–Z nach Künstler"], ["genre", "Genre, darin A–Z"], ["stil", "Stil, darin A–Z"], ["frei", "Ohne Ordnung"]];
    h += '<div class="dc-karte"><h3>3 · Wie sollen sie stehen?</h3><div class="seg" id="ee-ord">' + ORD.map(function (o) {
      return '<button data-ord="' + o[0] + '" class="' + (e.ordnung === o[0] ? "on" : "") + '">' + o[1] + "</button>"; }).join("") +
      '</div><p class="muted klein">' + (e.ordnung === "frei" ? "Die Platten kommen in der Reihenfolge, in der sie in MOPR sind." : "Künstler wie in der App „Sortiert unter“ (ohne „The“). Platten ohne Künstler oder „Various“ kommen in „Klären“ statt falsch einsortiert.") + "</p></div>";
    if (!e.regale.length) { f.innerHTML = h + '<p class="muted">Wähle oben mindestens ein Regal.</p>'; eeBinden(); return; }
    var P = eePlan(), gesetzt = P.plan.filter(function (x) { return x.platten.length; }), L = P.s.platten;
    if (!P.s.quelle.platten.length) { f.innerHTML = h + '<p class="muted">Hier gibt es nichts neu zu ordnen.</p>'; eeBinden(); return; }
    h += '<div class="dc-karte"><h3>4 · Vorschau</h3><p class="muted klein">Willst du eine Grenze verschieben? Trag die <b>Grenzplatte</b> ein – die vorderste Platte in diesem Fach. Der Rest richtet sich danach.</p>' +
      '<datalist id="ee-liste">' + L.map(function (i) { return '<option value="' + esc(plattenText(i)) + '">'; }).join("") + "</datalist>" +
      '<table class="ee-tab"><thead><tr><th>Fach</th><th>von – bis</th><th>Platten</th><th>Grenzplatte (vorderste)</th></tr></thead><tbody>' +
      P.plan.map(function (x) {
        var pl = x.platten, a = pl[0], z = pl[pl.length - 1];
        return '<tr class="' + (x.uebervoll ? "warn" : "") + '"><td><b>' + esc(fachKurz(x.f.ort.id)) + "</b></td><td>" + (a ? esc(kurzname(a)) + " – " + esc(kurzname(z)) : '<span class="muted">leer</span>') +
          "</td><td>" + zahl(pl.length) + ' <span class="muted">/ ' + zahl(x.f.frei) + "</span>" + (x.uebervoll ? " ⚠" : "") + '</td><td><input list="ee-liste" class="ee-g" data-fach="' + esc(x.f.ort.id) + '" placeholder="' + (a ? esc(plattenText(a)) : "") + '" value="' +
          (x.grenze && a ? esc(plattenText(a)) : "") + '">' + (x.grenze ? ' <button class="link klein" data-wegg="' + esc(x.f.ort.id) + '">✕</button>' : "") + "</td></tr>";
      }).join("") + "</tbody></table>";
    if (P.rest.length) h += '<div class="warn">⚠ ' + zahl(P.rest.length) + " Platten passen nicht mehr in die gewählten Regale und bleiben, wo sie sind. Weiteres Regal wählen?</div>";
    if (P.s.klaeren.length) h += '<div class="warn">Klären: ' + zahl(P.s.klaeren.length) + " Platten ohne Künstler oder „Various“ bleiben, wo sie sind (z. B. " + esc(P.s.klaeren.slice(0, 2).map(function (i) { return i.title; }).join(", ")) + ").</div>";
    var vor = P.plan.filter(function (x) { return x.uebervoll; }).length;
    if (vor) h += '<div class="warn">⚠ ' + vor + " Fächer werden laut Grenzplatten voller als ihre Kapazität. Das ist erlaubt – prüf es kurz.</div>";
    var warnFormat = gesetzt.map(function (x) { return passtNicht(x.platten, x.f.ort.id); }).filter(Boolean)[0];
    if (warnFormat) h += '<div class="warn">⚠ ' + esc(warnFormat) + "</div>";
    var n = gesetzt.reduce(function (s, x) { return s + x.platten.length; }, 0);
    h += '<div class="vorschau" id="ee-bild"></div>';
    h += n ? '<button class="btn primary" id="ee-ok">' + zahl(n) + " Platten neu ordnen: " + esc(fachKurz(gesetzt[0].f.ort.id)) + " bis " + esc(fachKurz(gesetzt[gesetzt.length - 1].f.ort.id)) + "</button>" +
      '<p class="muted klein">Ein Schritt, ein Rückgängig. Der Lagerort geht danach wie gewohnt an Discogs.</p>' : '<p class="muted">Nichts einzuräumen.</p>';
    f.innerHTML = h + "</div>";
    eeBild(P);
    eeBinden(P);
  }
  function eeBild(P) {
    var r0 = eeState().regale[0], regal = W.locations[r0]; if (!regal || !$("#ee-bild")) return;
    var orte = {}, m = {}, alt = inhalt(), weg = {};
    P.s.quelle.platten.forEach(function (i) { weg[i.id] = 1; });
    kinder(regal.id).forEach(function (k) { orte[String(k.name).toUpperCase()] = k; m[k.id] = (alt[k.id] || []).filter(function (i) { return !weg[i.id]; }); });
    P.plan.forEach(function (x) { if (m[x.f.ort.id]) m[x.f.ort.id] = m[x.f.ort.id].concat(x.platten); });
    var r = zeichneEinheit(regal, orte, m, null);
    $("#ee-bild").innerHTML = '<p class="muted klein">So sieht ' + esc(regal.name) + " danach aus:</p>" + '<svg class="vsvg" viewBox="' + [-6, -r.h - 6, r.w + 12, r.h + 12].join(" ") + '" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><filter id="weich"><feGaussianBlur stdDeviation="1.2"/></filter></defs>' + r.svg + "</svg>";
  }
  function eeBinden(P) {
    var e = eeState();
    eeGemeinsam();
    $$('input[name="ee-q"]').forEach(function (r) { r.onchange = function () { e.quelle = r.value; e.grenzen = {}; renderForm(); }; });
    $$("[data-regal]").forEach(function (c) { c.onchange = function () {
      var id = c.dataset.regal, i = e.regale.indexOf(id);
      if (c.checked && i < 0) e.regale.push(id); if (!c.checked && i >= 0) e.regale.splice(i, 1); e.grenzen = {}; renderForm(); }; });
    $$("#ee-ord button").forEach(function (b) { b.onclick = function () { e.ordnung = b.dataset.ord; e.grenzen = {}; renderForm(); }; });
    if (!P) return;
    var L = P.s.platten, nachText = {};
    L.forEach(function (i) { var t = plattenText(i); if (!nachText[t]) nachText[t] = i.id; });
    $$(".ee-g").forEach(function (inp) { inp.onchange = function () {
      var id = nachText[inp.value.trim()];
      if (!id) { melden("Diese Platte ist nicht in der Auswahl – bitte aus der Liste wählen."); render(); return; }
      e.grenzen[inp.dataset.fach] = id; renderForm(); }; });
    $$("[data-wegg]").forEach(function (b) { b.onclick = function () { delete e.grenzen[b.dataset.wegg]; renderForm(); }; });
    if ($("#ee-ok")) $("#ee-ok").onclick = function () { eeSpeichern(P); };
  }
  async function eeSpeichern(P) {
    var e = eeState(), teile = P.plan.filter(function (x) { return x.platten.length; }).map(function (x) { return { ort: x.f.ort, regal: x.f.regal, platten: x.platten, leerVorher: x.f.leerVorher }; });
    var nf = teile.length, n = teile.reduce(function (s, x) { return s + x.platten.length; }, 0);
    var text = zahl(n) + " Platten neu geordnet (" + (nf === 1 ? "1 Fach" : nf + " Fächer") + ")";
    // Trennkarten nur bei sortierter Ordnung und nur in Fächern, die vorher leer waren (bestehende bleiben unberührt)
    var regel = { az: "az", genre: "genre", stil: "style" }[e.ordnung], trenn = null;
    if (regel) {
      var m = inhalt(), weg = {}, regalLeer = {};
      eeQuelle().platten.forEach(function (i) { weg[i.id] = 1; });
      e.regale.forEach(function (rid) { regalLeer[rid] = regalFaecher(rid).every(function (f) { return !(m[f.id] || []).some(function (i) { return !weg[i.id]; }); }); });
      trenn = teile.filter(function (x) { return x.leerVorher; }).map(function (x) { return { ort: x.ort, regal: x.regal, regel: regel, platten: x.platten, regelSetzen: !!regalLeer[x.regal] }; });
    }
    var ok = await vorgangSpeichern(teile, eeQuelle().id.slice(0, 3) === "rg:" ? "umraeumen" : "einraeumen", text, trenn);
    if (ok) e.grenzen = {};
    render();
  }

  // ---------- Start ----------
  sb.auth.onAuthStateChange(function (event, session) {
    var before = W.user; W.user = session ? session.user : null;
    if (event === "SIGNED_OUT" || !W.user) { konzerteWeg(); W.items = []; W.login = { step: "mail", email: "", busy: false, error: "" }; renderLogin(); return; }
    if (!before || event === "SIGNED_IN" && before.id !== W.user.id) setTimeout(loadAll, 0);
  });
  window.MOPRWerk = { W: W, render: render, wo: wo };
})();
