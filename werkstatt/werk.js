/* MOPR Desktop-Testversion (Konzept 01.12.2026, Etappe D1) – Testpfad getmopr.app/werkstatt/
   LAGER: ganzer Raum mit allen Regalen (ein Zeichner), links Neuzugänge · Stapel · Fach · Suche („Wo steht sie?“).
   WERKSTATT: Räume, Regale, Kisten/Taschen/Koffer anlegen und einrichten; Aufbau aus Foto (bestehende Regal-Werkstatt).
   Gleiche Datenbank und Regeln wie die iPhone-App. Geschützt über die Zeilenregeln (jede Person sieht nur ihre Daten). */
(function () {
  "use strict";
  var SUPABASE_URL = "https://nazewbepsrjmvpkycymg.supabase.co";
  var SUPABASE_KEY = "sb_publishable_LmplLiX7PI3s5lvzhEL0xw_jw5P-pjt";
  var COLUMNS = "id, discogs_release_id, discogs_instance_id, artist, title, cover_url, location_id, format, size_override, is_new, created_at, genres, styles, sort_genre";
  // Platten verschieben schreibt nur copies.location_id (+ is_new laut Neu-Regel); Heimatplatz setzt die Datenbank (copies_home_before)
  var LOC = "id, parent_id, name, kind, sort_order, grid_row, grid_col, grid_rows, grid_cols, capacity, kuerzel, aufbau, oberflaeche";
  var sb = window.MOPR_SB || supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, storageKey: "mopr.web.auth", autoRefreshToken: true }
  });
  var app = document.getElementById("app");
  var collator = new Intl.Collator("de", { numeric: true, sensitivity: "base" });
  var Z = window.MOPRZeichner, esc = Z.esc;

  var W = {
    user: null, items: [], locations: {}, inbox: "Neuzugänge",
    bereich: load("bereich") || "lager", raum: load("raum") || null, quelle: "neu", q: "", licht: null,
    sel: null, vb: null, meldung: "", busy: false, wahl: {}, ziel: null, undo: [],
    login: { step: "mail", email: "", busy: false, error: "" }
  };

  function store(k, v) { try { localStorage.setItem("mopr.werk." + k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem("mopr.werk." + k); } catch (e) { return null; } }
  function $(s) { return app.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(app.querySelectorAll(s)); }
  function cleanArtist(a) { return String(a || "").replace(/\s*\(\d+\)/g, ""); }
  // „bei den Neuzugängen“ – bei eigenem Namen in Anführungszeichen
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
    var m = {}; W.items.forEach(function (i) { var k = i.location_id || "neu"; (m[k] = m[k] || []).push(i); });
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
      '<button class="btn primary" id="go">Code schicken</button><p class="note">Dieselbe Anmeldung wie in der iPhone-App.</p>';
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
    await ladeDiscogs();
    await discogsRueckkehr();
    render();
  }
  async function ladeOrte() {
    var l = await sb.from("locations").select(LOC);
    if (l.error) throw l.error;
    W.locations = {}; l.data.forEach(function (x) { W.locations[x.id] = x; });
  }

  // ---------- Rahmen ----------
  function render() {
    app.innerHTML = '<div class="wk-shell">' +
      '<header class="top"><span class="logo">M<span class="o"></span>PR</span><nav class="tabs">' +
      tab("lager", "Lager") + tab("werkstatt", "Werkstatt") + '<a class="tab" href="../app/">Sammlung</a>' +
      '<button class="tab" disabled title="kommt">Plattenzimmer</button></nav>' +
      '<div class="who"><span class="test">Testversion</span>' + esc(W.user.email || "") + ' <button class="btn" id="logout">Abmelden</button></div></header>' +
      '<div class="wk-main" id="main"></div>' +
      // Pflichtsatz Discogs (#173) – Cover kommen von Discogs
      '<footer class="legal">This application uses Discogs\' API but is not affiliated with, sponsored or endorsed by Discogs. \'Discogs\' is a trademark of Zink Media, LLC.</footer>' +
      (W.meldung ? '<div class="wk-meldung" id="meldung">' + esc(W.meldung) + "</div>" : "") + "</div>";
    $("#logout").onclick = function () { sb.auth.signOut(); };
    $$("[data-bereich]").forEach(function (b) { b.onclick = function () { W.bereich = b.dataset.bereich; store("bereich", W.bereich); W.meldung = ""; render(); }; });
    if (W.bereich === "werkstatt") renderWerkstatt(); else renderLager();
    if (W.meldung) setTimeout(function () { var m = $("#meldung"); if (m) m.classList.add("weg"); }, 3500);
  }
  function tab(k, t) { return '<button class="tab' + (W.bereich === k ? " on" : "") + '" data-bereich="' + k + '">' + t + "</button>"; }
  function melden(t) { W.meldung = t; }

  // =====================================================================
  // LAGER
  // =====================================================================
  function renderLager() {
    var m = inhalt(), raumOpts = raeume().map(function (r) { return '<option value="' + esc(r.id) + '"' + (r.id === W.raum ? " selected" : "") + ">" + esc(r.name.toUpperCase()) + "</option>"; }).join("");
    var unterwegs = kinder(null).filter(function (l) { return l.kind === "case"; });
    if (unterwegs.length) raumOpts += '<option value="unterwegs"' + (W.raum === "unterwegs" ? " selected" : "") + ">UNTERWEGS</option>";
    var moebel = W.raum === "unterwegs" ? unterwegs : kinder(W.raum).filter(function (l) { return l.kind === "shelf" || l.kind === "case"; });
    var nRegal = moebel.filter(function (l) { return l.kind === "shelf"; }).length, nKiste = moebel.length - nRegal;
    var nPl = W.raum === "unterwegs" ? unterwegs.reduce(function (s, l) { return s + plattenIn(l.id); }, 0) : plattenIn(W.raum);
    $("#main").innerHTML = '<div class="lager">' +
      '<aside class="quelle" id="quelle"></aside>' +
      '<section class="buehne"><div class="raumkopf"><label class="sr" for="raum">Raum</label>' +
      '<div class="pappschild"><select id="raum">' + raumOpts + '</select></div>' +
      '<div class="raumzeile">' + [nRegal ? nRegal + (nRegal === 1 ? " REGAL" : " REGALE") : "", nKiste ? nKiste + (nKiste === 1 ? " KISTE/TASCHE" : " KISTEN & TASCHEN") : "", zahl(nPl) + " PLATTEN"].filter(Boolean).join(" · ") + "</div></div>" +
      (W.ordnerWahl && W.quelle === "ordner" ? '<div class="streifen">ORDNER EINRÄUMEN · ' + (W.ziel ? "AB " + esc(fachKurz(W.ziel)) + " – LINKS BESTÄTIGEN" : "FACH WÄHLEN ODER HINZIEHEN") + "</div>" : "") +
      (Object.keys(W.wahl).length ? '<div class="streifen">' + Object.keys(W.wahl).length + (Object.keys(W.wahl).length === 1 ? " PLATTE" : " PLATTEN") + " EINRÄUMEN · " +
        (W.ziel ? "ZIEL " + esc(fachKurz(W.ziel)) + " – LINKS BESTÄTIGEN" : "FACH WÄHLEN ODER HINZIEHEN") + "</div>" : "") +
      '<div class="raum" id="raumbild"></div>' +
      '<div class="raumhilfe">Mausrad = Zoom · Ziehen = verschieben · Doppelklick = ganzes Zimmer · Fach anklicken = Inhalt links</div></section></div>';
    $("#raum").onchange = function () { W.raum = this.value; store("raum", W.raum); W.vb = null; W.licht = null; if (W.quelle !== "suche") W.quelle = "neu"; render(); };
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
    var x = 0, boden = 0, s = "", hMax = 0, kuerzel = zeigtKuerzel(), teile = [];
    W.pos = {};
    moebel.forEach(function (l) {
      var r;
      if (l.kind === "shelf") {
        var orte = {}; kinder(l.id).forEach(function (k) { orte[String(k.name).toUpperCase()] = k; });
        r = Z.regal(l, x, boden, { orte: orte, inhalt: m, licht: W.licht });
      } else r = Z.kiste(l, x, boden, (m[l.id] || []).length + kinder(l.id).reduce(function (s2, k) { return s2 + (m[k.id] || []).length; }, 0), l.id === W.licht);
      teile.push({ l: l, x: x, r: r });
      W.pos[l.id] = { x: x, y: boden - r.h, w: r.w, h: r.h };
      x += r.w + 30;
    });
    // Namen über den Möbeln: gleiche Größe für alle, passend zur Raumbreite
    var fs = Math.max(2.5, Math.min(14, (x - 30) / 70));
    teile.forEach(function (t) {
      s += t.r.svg + '<text x="' + (t.x + t.r.w / 2) + '" y="' + (boden - t.r.h - fs * .7) + '" text-anchor="middle" font-size="' + fs + '" class="moebelname">' +
        esc(String(t.l.name).toUpperCase() + (kuerzel && t.l.kuerzel ? " · " + t.l.kuerzel : "")) + "</text>";
      hMax = Math.max(hMax, t.r.h + fs * 2);
    });
    var breite = x - 30, pad = Math.max(20, fs * 6);
    var ganz = { x: -pad, y: -hMax - pad, w: breite + 2 * pad, h: hMax + 2 * pad + 10 };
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
  function setzeVb() { var v = W.vb, el = $("#rsvg"); if (el) el.setAttribute("viewBox", [v.x, v.y, v.w, v.h].join(" ")); }

  // Mausrad = Zoom um den Zeiger, Ziehen = verschieben, Klick auf Fach = Inhalt, Doppelklick = ganzes Zimmer
  function zoomen(el) {
    if (!el) return;
    function punkt(e) { var r = el.getBoundingClientRect(), v = W.vb, s = Math.max(v.w / r.width, v.h / r.height);
      var ox = (r.width - v.w / s) / 2, oy = r.height - v.h / s; return { x: v.x + (e.clientX - r.left - ox) * s, y: v.y + (e.clientY - r.top - oy) * s, s: s }; }
    el.addEventListener("wheel", function (e) {
      e.preventDefault();
      var d = Math.max(-120, Math.min(120, e.deltaY)), p = punkt(e), f = Math.exp(d * (e.ctrlKey ? 0.01 : 0.0012)), v = W.vb, g = W.ganz;
      // höchstens so nah, dass ein Fach gut lesbar ist (ca. 70 cm Breite im Bild), nie kleiner als das ganze Zimmer
      var w = Math.min(g.w * 1.05, Math.max(Math.min(g.w, 70), v.w * f)), k = w / v.w;
      W.vb = { x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k, w: w, h: v.h * k };
      setzeVb();
    }, { passive: false });
    var start = null;
    el.addEventListener("pointerdown", function (e) { start = { x: e.clientX, y: e.clientY, vb: Object.assign({}, W.vb), weg: 0, p: punkt(e) }; el.setPointerCapture(e.pointerId); });
    el.addEventListener("pointermove", function (e) {
      if (!start) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y; start.weg = Math.max(start.weg, Math.abs(dx) + Math.abs(dy));
      if (start.weg < 5) return;
      el.classList.add("zieht");
      W.vb = { x: start.vb.x - dx * start.p.s, y: start.vb.y - dy * start.p.s, w: start.vb.w, h: start.vb.h }; setzeVb();
    });
    el.addEventListener("pointerup", function (e) {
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
  }

  // ---------- Quelle links: Neuzugänge · Stapel · Fach · Suche ----------
  function renderQuelle(m) {
    var box = $("#quelle"), stapel = Object.values(W.locations).filter(function (l) { return l.kind === "stack" && (m[l.id] || []).length; });
    var knoepfe = '<button class="qk' + (W.quelle === "neu" ? " on" : "") + '" data-q="neu">' + esc(W.inbox) + " <b>" + zahl((m.neu || []).length) + "</b></button>" +
      stapel.map(function (l) { return '<button class="qk' + (W.quelle === l.id ? " on" : "") + '" data-q="' + esc(l.id) + '">' + esc(fachKurz(l.id)) + " <b>" + zahl(m[l.id].length) + "</b></button>"; }).join("") +
      (W.dc ? '<button class="qk' + (W.quelle === "ordner" ? " on" : "") + '" data-q="ordner">Discogs-Ordner</button>' : "");
    var titel, liste;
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
        return '<li data-id="' + esc(i.id) + '">' + cover(i, "klein") + '<span class="tt"><b>' + esc(cleanArtist(i.artist)) + "</b><br>" + esc(i.title) + '</span><span class="ort">' + esc(i.location_id ? fachKurz(i.location_id) : W.inbox) + "</span></li>"; }).join("") + "</ul>"
        : liste.length ? '<div class="covers" id="covers">' + liste.map(function (i) {
          return '<div class="cv' + (W.wahl[i.id] ? " gew" : "") + '" draggable="true" data-id="' + esc(i.id) + '" title="' + esc(cleanArtist(i.artist) + " – " + i.title) + '">' + cover(i) +
            '<div class="ca">' + esc(cleanArtist(i.artist)) + "</div></div>"; }).join("") + "</div>"
          : '<p class="muted leertext">' + (W.quelle === "neu" ? "Keine neuen Platten." : "Hier steht noch nichts.") + "</p>") +
      aktionsleiste(n);
    var t;
    $("#q").oninput = function (e) { clearTimeout(t); t = setTimeout(function () { W.q = e.target.value; W.quelle = W.q.trim() ? "suche" : "neu"; W.wahl = {}; W.ziel = null; renderQuelle(inhalt()); var el = $("#q"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 180); };
    $$(".qk").forEach(function (b) { b.onclick = function () { W.quelle = b.dataset.q; W.q = ""; W.wahl = {}; W.ziel = null; W.licht = null; renderLager(); }; });
    $$(".treffer li").forEach(function (li) { li.onclick = function () { wo(li.dataset.id); }; });
    if ($("#alle")) $("#alle").onclick = function () { liste.forEach(function (i) { W.wahl[i.id] = 1; }); renderLager(); };
    if ($("#keine")) $("#keine").onclick = function () { W.wahl = {}; W.ziel = null; renderLager(); };
    $$(".cv").forEach(function (c) {
      c.onclick = function (e) { waehlen(c.dataset.id, e.shiftKey); };
      c.ondragstart = function (e) { ziehStart(e, c.dataset.id); };
      // Ziehen ohne Ablegen (auch ein „Klick mit Wackeln“ in Safari): Auswahl bleibt, Knöpfe erscheinen
      c.ondragend = function () { $$(".fach.drop").forEach(function (g) { g.classList.remove("drop"); }); if (!W.busy) setTimeout(function () { if (!W.busy) renderLager(); }, 50); };
    });
    aktionenBinden();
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

  function aktionsleiste(n) {
    var h = "";
    if (n) {
      h += '<div class="aktion"><div class="azeile"><b>' + n + (n === 1 ? " Platte" : " Platten") + "</b> gewählt</div>";
      if (W.ziel) {
        var p = passtNicht(gewaehlt(), W.ziel);
        if (p) h += '<div class="warn">⚠ ' + esc(p) + "</div>";
        h += '<button class="btn primary" id="einr">' + (p ? "Trotzdem in " : "In ") + esc(fachKurz(W.ziel)) + " einräumen</button>";
      } else h += '<div class="muted klein">Rechts ein Fach wählen – oder die Platten aufs Fach ziehen.</div>';
      var quelleOrt = W.quelle !== "neu" && W.quelle !== "suche" ? W.locations[W.quelle] : null;
      if (quelleOrt) h += '<div class="reihe aus"><span class="muted klein">Ausräumen:</span>' +
        (quelleOrt.kind !== "stack" ? '<button class="btn klein" id="aus-stapel">Auf den Stapel</button>' : "") +
        '<button class="btn klein" id="aus-neu">' + esc(W.inbox === "Neuzugänge" ? "Zu den Neuzugängen" : "Zu „" + W.inbox + "“") + "</button></div>";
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
    if ($("#abbr")) $("#abbr").onclick = function () { W.wahl = {}; W.ziel = null; W.licht = W.quelle !== "neu" && W.quelle !== "suche" ? W.quelle : null; renderLager(); };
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
      var wohin = ziel ? fachKurz(ziel) : W.inbox;
      W.undo.push({ text: ids.length + (ids.length === 1 ? " Platte" : " Platten") + " → " + wohin, vorher: vorher });
      if (W.undo.length > 20) W.undo.shift();
      melden((ids.length === 1 ? "1 Platte" : ids.length + " Platten") + (ziel ? " in " + wohin + " eingeräumt." : " zurück bei " + beiInbox() + "."));
    } catch (e) {
      melden("Das hat nicht geklappt: " + fehlerText(e) + " – bitte neu laden, dann siehst du den echten Stand.");
    }
    W.wahl = {}; W.ziel = null; W.busy = false;
    render();
  }
  async function aufDenStapel() {
    var raum = raumVon(W.quelle);
    if (!raum) { melden("Ohne Raum gibt es keinen Stapel – die Platten gehen zu " + beiInbox() + "."); return einraeumen(Object.keys(W.wahl), null); }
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
  function wo(id) {
    var i = W.items.find(function (x) { return x.id === id; }); if (!i) return;
    if (!i.location_id) { W.quelle = "neu"; W.q = ""; melden("„" + i.title + "“ liegt bei " + beiInbox() + "."); render(); return; }
    var l = W.locations[i.location_id], raum = raumVon(i.location_id) || (l && l.kind === "case" && !l.parent_id ? "unterwegs" : W.raum);
    W.raum = raum; store("raum", raum); W.vb = null;
    var ziel = l && l.kind === "compartment" ? l.id : l && l.kind === "case" ? l.id : (W.locations[l && l.parent_id] && W.locations[l.parent_id].kind === "case" ? l.parent_id : l.id);
    W.licht = ziel; W.quelle = i.location_id; W.q = ""; W.zuMoebel = ziel;
    melden("„" + i.title + "“ steht in " + fachKurz(i.location_id) + ".");
    render();
  }

  // =====================================================================
  // WERKSTATT
  // =====================================================================
  var ARTEN = { shelf: "Regal", "case": "Kiste, Tasche oder Koffer" };
  var OB = [["weiss", "Weiß"], ["nussbaum", "Nussbaum"], ["eiche", "Eiche"], ["schwarz", "Schwarz"]];

  function renderWerkstatt() {
    if (!W.sel) { var r0 = raeume()[0]; W.sel = r0 ? { typ: "raum", id: r0.id } : { typ: "neuRaum" }; }
    var h = '<div class="werkbank"><aside class="baum"><button class="bz t0 dc' + (W.sel && W.sel.typ === "discogs" ? " on" : "") + '" id="dc-sel"><span class="bn">DISCOGS</span><span class="bc">' + (W.dc ? "verbunden" : "verbinden") + '</span></button><button class="bz t0 dc' + (W.sel && W.sel.typ === "einraeumen" ? " on" : "") + '" id="ee-sel"><span class="bn">ERSTES EINRÄUMEN</span><span class="bc">' + zahl(W.items.filter(ohnePlatz).length) + '</span></button><div class="baumkopf"><span>RÄUME</span><button class="btn klein" id="neuraum">+ Raum</button></div>';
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
    $("#ee-sel").onclick = function () { W.sel = { typ: "einraeumen" }; renderWerkstatt(); };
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
    var f = $("#form"), s = W.sel, l = s.id ? W.locations[s.id] : null;
    if (s.typ === "discogs") { formDiscogs(f); return; }
    if (s.typ === "einraeumen") { formEinraeumen(f); return; }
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
    var p = await sb.from("discogs_profiles").select("username, connected_at, auto_sync").maybeSingle();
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
    try { var r = await discogs("oauth_finish", { oauth_token: t, oauth_verifier: v }); melden("Mit Discogs verbunden als " + r.username + "."); W.bereich = "werkstatt"; W.sel = { typ: "discogs" }; }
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
      '<div class="dc-karte"><h3>Sammlung übernehmen</h3><p class="muted">Holt alle Platten aus deiner Discogs-Sammlung. Schon vorhandene werden übersprungen. Platten ohne Ort landen bei ' + esc(beiInbox()) + ".</p>" +
      (imp.laeuft ? '<div class="fortschritt"><div style="width:' + Math.round(100 * imp.seite / Math.max(1, imp.seiten)) + '%"></div></div><p class="klein">' + esc(imp.text) + "</p>"
        : '<div class="reihe"><button class="btn primary halb" id="dc-samm">Sammlung importieren</button><button class="btn halb" id="dc-wun">Wunschliste importieren</button></div>' + (imp.text ? '<p class="klein">' + esc(imp.text) + "</p>" : "")) +
      '</div><div class="dc-karte"><h3>Ordner aufs Regal</h3><p class="muted">Hast du bei Discogs Ordner (z. B. „Jazz“, „Kallax oben“)? Im Lager unter „Discogs-Ordner“ ziehst du einen Ordner aufs Fach – seine Platten ohne Platz werden dort eingeräumt oder ab dort auf die nächsten Fächer verteilt.</p>' +
      '<button class="btn" id="dc-ordner">Zu den Discogs-Ordnern im Lager</button></div>';
    if ($("#dc-samm")) $("#dc-samm").onclick = function () { importieren("import_collection", "Sammlung"); };
    if ($("#dc-wun")) $("#dc-wun").onclick = function () { importieren("import_wantlist", "Wunschliste"); };
    $("#dc-ordner").onclick = function () { W.bereich = "lager"; store("bereich", "lager"); W.quelle = "ordner"; W.wahl = {}; render(); };
  }
  async function importieren(action, was) {
    W.import = { laeuft: true, seite: 0, seiten: 1, text: was + " wird geholt …" }; renderForm();
    var neu = 0, verk = 0, uebr = 0;
    try {
      for (var page = 1; ; page++) {
        var r = await discogs(action, { page: page });
        neu += r.imported || 0; verk += r.linked || 0; uebr += r.skipped || 0;
        W.import = { laeuft: true, seite: page, seiten: r.pages || 1, text: "Seite " + page + " von " + (r.pages || 1) + " · " + neu + " neu · " + uebr + " schon da" };
        if ($("#form") && W.sel && W.sel.typ === "discogs") renderForm();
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
    W.ordnerLaedt = false; renderLager();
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

  // ---------- D4: Erstes Einräumen (Konzept 01.12., Go 02.12.) ----------
  // Ablauf: Vorbereitung (Discogs zuerst) → Was → Wohin → Wie stehen sie → Grenzplatten (optional) → Vorschau → Bestätigen.
  // Gespeichert wird in EINEM Schritt (Datenbank-Funktion lager_einraeumen), ein Rückgängig für alles (lager_rueckgaengig).
  function eeState() { if (!W.ee) W.ee = { quelle: "alle", regale: [], ordnung: "az", grenzen: {} }; return W.ee; }
  function sortKuenstler(i) { var a = cleanArtist(i.artist); return W.sortAs && W.sortAs[a.toLowerCase()] || sortName(a); }
  function klaeren(i) { var a = cleanArtist(i.artist).trim(); return !a || /^(various|various artists|verschiedene|v\.?a\.?|unknown artist)$/i.test(a); }
  function genreVon(i) { return i.sort_genre || (i.genres || [])[0] || "~ohne Genre"; }
  function stilVon(i) { return (i.styles || [])[0] || genreVon(i); }
  function eeQuellen() {
    var q = [{ id: "alle", name: "Alle Platten ohne festen Platz", platten: W.items.filter(ohnePlatz) },
             { id: "neu", name: W.inbox, platten: W.items.filter(function (i) { return !i.location_id; }) }];
    Object.values(W.locations).filter(function (l) { return l.kind === "stack"; }).forEach(function (st) {
      q.push({ id: "st:" + st.id, name: st.name + (raumVon(st.id) ? " · " + W.locations[raumVon(st.id)].name : ""), platten: W.items.filter(function (i) { return i.location_id === st.id; }) });
    });
    (W.ordner || []).forEach(function (o) { var pl = ordnerPlatten(o.id); if (pl.length) q.push({ id: "or:" + o.id, name: "Discogs-Ordner „" + o.name + "“", platten: pl }); });
    return q.filter(function (x) { return x.id === "alle" || x.platten.length; });
  }
  function eeRegale() {
    var out = [];
    raeume().forEach(function (r) { kinder(r.id).forEach(function (k) { if (k.kind === "shelf") out.push(k); }); });
    return out;
  }
  // Fächer der gewählten Regale in Lese-Reihenfolge (A1, A2 … B1 …), nur Fächer, die Platten fassen, mit freiem Platz
  function eeFaecher() {
    var e = eeState(), m = inhalt(), out = [];
    e.regale.forEach(function (rid) {
      var regal = W.locations[rid]; if (!regal) return;
      var erstes = kinder(rid).filter(function (k) { return k.kind === "compartment"; })
        .sort(function (a, b) { return (a.grid_row || 0) - (b.grid_row || 0) || (a.grid_col || 0) - (b.grid_col || 0) || collator.compare(a.name, b.name); })[0];
      if (!erstes) return;
      faecherAb(erstes.id).forEach(function (f) { var frei = Math.max(0, f._kap - (m[f.id] || []).length); if (frei) out.push({ ort: f, frei: frei, kap: f._kap }); });
    });
    return out;
  }
  function eeSortiert() {
    var e = eeState(), q = eeQuellen().filter(function (x) { return x.id === e.quelle; })[0] || eeQuellen()[0];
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
      // nächste Grenzplatte: das Fach direkt davor nimmt alles bis dorthin (auch über/unter Kapazität), alle anderen füllen bis zur Kapazität
      var ende = L.length, direkt = false;
      for (var j = k + 1; j < fa.length; j++) { var g2 = e.grenzen[fa[j].ort.id]; if (g2 != null && pos[g2] != null && pos[g2] > p) { ende = pos[g2]; direkt = j === k + 1; break; } }
      var bis = direkt ? ende : Math.min(ende, p + f.frei);
      if (bis <= p) { plan.push({ f: f, platten: [] }); continue; }
      plan.push({ f: f, platten: L.slice(p, bis), uebervoll: bis - p > f.frei, grenze: g != null });
      p = bis;
    }
    return { s: s, plan: plan, rest: L.slice(p), faecher: fa };
  }
  function kurzname(i) { var a = cleanArtist(i.artist); return a.length > 18 ? a.slice(0, 17) + "…" : a; }
  function formEinraeumen(f) {
    var e = eeState(), ohne = W.items.filter(ohnePlatz).length, regale = eeRegale(), mitDiscogs = W.items.some(function (i) { return i.discogs_instance_id; });
    var h = '<h2>Erstes Einräumen</h2><p class="muted">Deine Platten sind in MOPR – jetzt bekommen sie ihren Platz. MOPR verteilt sie in deine Regale, du bestätigst einmal, und alles lässt sich mit einem Klick zurücknehmen.</p>';
    // Schritt 0: Reihenfolge (Georges 02.12.: wer Discogs hat, importiert zuerst)
    var s1 = raeume().length && regale.length, s2 = !!W.dc && mitDiscogs;
    h += '<div class="dc-karte"><h3>Bevor du loslegst</h3><ol class="ee-schritte">' +
      '<li class="' + (s1 ? "ok" : "") + '"><b>Räume und Regale anlegen</b> – links unter RÄUME (Regal mit Raster, besondere Regale „genau nachbauen“).</li>' +
      '<li class="' + (s2 ? "ok" : "") + '"><b>Discogs zuerst</b> – wer Discogs nutzt, importiert die Sammlung, bevor er einräumt. Tipp: Legst du bei Discogs in deiner Sammlung ein eigenes Feld „Lagerort“ an und trägst <i>vor</i> dem Import z. B. „Wohnzimmer / Tylko / B3“ ein, legt der Import die Platten gleich an ihren Platz (gleiche Namen wie hier, sonst entstehen neue Orte). Ordner bei Discogs (z. B. „Jazz“) kannst du hier als Quelle wählen.' +
        (W.dc ? (mitDiscogs ? "" : ' <button class="link" id="ee-dc">Jetzt importieren ›</button>') : ' <button class="link" id="ee-dc">Discogs verbinden ›</button>') + "</li>" +
      '<li><b>Den Rest einräumen</b> – hier, für alle Platten ohne festen Platz (' + zahl(ohne) + ").</li></ol></div>";
    if (W.eeLetzter) h += '<div class="dc-karte"><p>Letzter Vorgang: <b>' + esc(W.eeLetzter.text) + '</b></p><button class="btn" id="ee-undo">Ganzen Vorgang rückgängig machen</button></div>';
    if (!regale.length) { f.innerHTML = h + '<p class="muted">Lege zuerst ein Regal an, dann geht es hier weiter.</p>'; eeBinden(); return; }
    if (!ohne) { f.innerHTML = h + '<p class="muted">Alle Platten haben einen festen Platz. 🎉</p>'; eeBinden(); return; }
    if (W.dc && !W.ordner) ladeOrdner();
    // 1 Was
    h += '<div class="dc-karte"><h3>1 · Was einräumen?</h3><div class="ee-wahl">' + eeQuellen().map(function (q) {
      return '<label><input type="radio" name="ee-q" value="' + esc(q.id) + '"' + (e.quelle === q.id ? " checked" : "") + "> " + esc(q.name) + " <span class=\"muted\">" + zahl(q.platten.length) + "</span></label>"; }).join("") + "</div></div>";
    // 2 Wohin
    h += '<div class="dc-karte"><h3>2 · Wohin?</h3><p class="muted klein">In dieser Reihenfolge, Fach für Fach wie gelesen (A1, A2 … dann B1 …). Volle Fächer werden übersprungen.</p><div class="ee-wahl">' + regale.map(function (r) {
      var n = e.regale.indexOf(r.id);
      return '<label><input type="checkbox" data-regal="' + esc(r.id) + '"' + (n >= 0 ? " checked" : "") + "> " + (n >= 0 ? "<b>" + (n + 1) + ".</b> " : "") + esc(r.name) + (r.kuerzel ? " (" + esc(r.kuerzel) + ")" : "") + ' <span class="muted">' + esc(W.locations[r.parent_id].name) + "</span></label>"; }).join("") + "</div></div>";
    // 3 Wie
    var ORD = [["az", "A–Z nach Künstler"], ["genre", "Genre, darin A–Z"], ["stil", "Stil, darin A–Z"], ["frei", "Ohne Ordnung"]];
    h += '<div class="dc-karte"><h3>3 · Wie stehen sie?</h3><div class="seg" id="ee-ord">' + ORD.map(function (o) {
      return '<button data-ord="' + o[0] + '" class="' + (e.ordnung === o[0] ? "on" : "") + '">' + o[1] + "</button>"; }).join("") +
      '</div><p class="muted klein">' + (e.ordnung === "frei" ? "Die Platten kommen in der Reihenfolge, in der sie in MOPR sind." : "Künstler wie in der App „Sortiert unter“ (ohne „The“). Platten ohne Künstler oder „Various“ kommen in „Klären“ statt falsch einsortiert.") + "</p></div>";
    if (!e.regale.length) { f.innerHTML = h + '<p class="muted">Wähle oben mindestens ein Regal.</p>'; eeBinden(); return; }
    // 4 Vorschau mit Grenzplatten
    var P = eePlan(), gesetzt = P.plan.filter(function (x) { return x.platten.length; }), L = P.s.platten;
    h += '<div class="dc-karte"><h3>4 · Vorschau</h3><p class="muted klein">Stimmt ein Fach nicht mit deinem echten Regal überein? Trag die <b>Grenzplatte</b> ein – die vorderste Platte in diesem Fach. Der Rest richtet sich danach.</p>' +
      '<datalist id="ee-liste">' + L.map(function (i, n) { return '<option value="' + esc(cleanArtist(i.artist) + " – " + (i.title || "")) + '">'; }).join("") + "</datalist>" +
      '<table class="ee-tab"><thead><tr><th>Fach</th><th>von – bis</th><th>Platten</th><th>Grenzplatte (vorderste)</th></tr></thead><tbody>' +
      P.plan.map(function (x) {
        var pl = x.platten, a = pl[0], z = pl[pl.length - 1];
        return '<tr class="' + (x.uebervoll ? "warn" : "") + '"><td><b>' + esc(fachKurz(x.f.ort.id)) + "</b></td><td>" + (a ? esc(kurzname(a)) + " – " + esc(kurzname(z)) : '<span class="muted">leer</span>') +
          "</td><td>" + zahl(pl.length) + ' <span class="muted">/ ' + zahl(x.f.frei) + "</span>" + (x.uebervoll ? " ⚠" : "") + '</td><td><input list="ee-liste" class="ee-g" data-fach="' + esc(x.f.ort.id) + '" placeholder="' + (a ? esc(cleanArtist(a.artist) + " – " + (a.title || "")) : "") + '" value="' +
          (x.grenze && a ? esc(cleanArtist(a.artist) + " – " + (a.title || "")) : "") + '">' + (x.grenze ? ' <button class="link klein" data-weg="' + esc(x.f.ort.id) + '">✕</button>' : "") + "</td></tr>";
      }).join("") + "</tbody></table>";
    if (P.rest.length) h += '<div class="warn">⚠ ' + zahl(P.rest.length) + " Platten passen nicht mehr in die gewählten Regale und bleiben, wo sie sind. Weiteres Regal wählen?</div>";
    if (P.s.klaeren.length) h += '<div class="warn">Klären: ' + zahl(P.s.klaeren.length) + " Platten ohne Künstler oder „Various“ bleiben, wo sie sind (z. B. " + esc(P.s.klaeren.slice(0, 2).map(function (i) { return i.title; }).join(", ")) + ").</div>";
    var vor = P.plan.filter(function (x) { return x.uebervoll; }).length;
    if (vor) h += '<div class="warn">⚠ ' + vor + " Fächer werden laut Grenzplatten voller als ihre Kapazität. Das ist erlaubt – prüf es kurz.</div>";
    var warnFormat = gesetzt.map(function (x) { return passtNicht(x.platten, x.f.ort.id); }).filter(Boolean)[0];
    if (warnFormat) h += '<div class="warn">⚠ ' + esc(warnFormat) + "</div>";
    var n = gesetzt.reduce(function (s, x) { return s + x.platten.length; }, 0);
    h += '<div class="vorschau" id="ee-bild"></div>';
    h += n ? '<button class="btn primary" id="ee-ok">' + zahl(n) + " Platten einräumen: " + esc(fachKurz(gesetzt[0].f.ort.id)) + " bis " + esc(fachKurz(gesetzt[gesetzt.length - 1].f.ort.id)) + "</button>" +
      '<p class="muted klein">Ein Schritt, ein Rückgängig. Der Lagerort geht danach wie gewohnt an Discogs.</p>' : '<p class="muted">Nichts einzuräumen.</p>';
    f.innerHTML = h + "</div>";
    eeBild(P);
    eeBinden(P);
  }
  function eeBild(P) {
    var r0 = eeState().regale[0], regal = W.locations[r0]; if (!regal || !$("#ee-bild")) return;
    var orte = {}, m = {}, alt = inhalt();
    kinder(regal.id).forEach(function (k) { orte[String(k.name).toUpperCase()] = k; m[k.id] = (alt[k.id] || []).slice(); });
    P.plan.forEach(function (x) { if (m[x.f.ort.id]) m[x.f.ort.id] = m[x.f.ort.id].concat(x.platten); });
    var r = Z.regal(regal, 0, 0, { orte: orte, inhalt: m });
    $("#ee-bild").innerHTML = '<p class="muted klein">So sieht ' + esc(regal.name) + " danach aus:</p>" + '<svg class="vsvg" viewBox="' + [-6, -r.h - 6, r.w + 12, r.h + 12].join(" ") + '" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><filter id="weich"><feGaussianBlur stdDeviation="1.2"/></filter></defs>' + r.svg + "</svg>";
  }
  function eeBinden(P) {
    var e = eeState();
    if ($("#ee-dc")) $("#ee-dc").onclick = function () { W.sel = { typ: "discogs" }; renderWerkstatt(); };
    if ($("#ee-undo")) $("#ee-undo").onclick = function () { vorgangZurueck(W.eeLetzter); };
    $$('input[name="ee-q"]').forEach(function (r) { r.onchange = function () { e.quelle = r.value; e.grenzen = {}; renderForm(); }; });
    $$("[data-regal]").forEach(function (c) { c.onchange = function () {
      var id = c.dataset.regal, i = e.regale.indexOf(id);
      if (c.checked && i < 0) e.regale.push(id); if (!c.checked && i >= 0) e.regale.splice(i, 1); e.grenzen = {}; renderForm(); }; });
    $$("#ee-ord button").forEach(function (b) { b.onclick = function () { e.ordnung = b.dataset.ord; e.grenzen = {}; renderForm(); }; });
    if (!P) return;
    var L = P.s.platten, nachText = {};
    L.forEach(function (i) { var t = cleanArtist(i.artist) + " – " + (i.title || ""); if (!nachText[t]) nachText[t] = i.id; });
    $$(".ee-g").forEach(function (inp) { inp.onchange = function () {
      var id = nachText[inp.value.trim()];
      if (!id) { melden("Diese Platte ist nicht in der Auswahl – bitte aus der Liste wählen."); render(); return; }
      e.grenzen[inp.dataset.fach] = id; renderForm(); }; });
    $$("[data-weg]").forEach(function (b) { b.onclick = function () { delete e.grenzen[b.dataset.weg]; renderForm(); }; });
    if ($("#ee-ok")) $("#ee-ok").onclick = function () { eeSpeichern(P); };
  }
  async function eeSpeichern(P) {
    if (W.busy) return; W.busy = true;
    var moves = [], vorher = [];
    P.plan.forEach(function (x) {
      var neu = festerPlatz(x.f.ort.id) ? false : undefined;
      x.platten.forEach(function (i) {
        var mv = { copy_id: i.id, location_id: x.f.ort.id }; if (neu === false) mv.neu = false; moves.push(mv);
        vorher.push({ i: i, loc: i.location_id || null, neu: !!i.is_new, nach: x.f.ort.id, aus: neu === false });
      });
    });
    try {
      var r = await sb.rpc("lager_einraeumen", { p_moves: moves, p_art: "einraeumen" });
      if (r.error) throw r.error;
      vorher.forEach(function (v) { v.i.location_id = v.nach; if (v.aus) v.i.is_new = false; });
      var nf = P.plan.filter(function (x) { return x.platten.length; }).length, text = zahl(moves.length) + " Platten " + (nf === 1 ? "in 1 Fach" : "auf " + nf + " Fächer verteilt");
      W.eeLetzter = { batch: r.data.batch_id, text: text, vorher: vorher.map(function (v) { return { id: v.i.id, loc: v.loc, neu: v.neu }; }) };
      try { localStorage.setItem("mopr.werk.eeLetzter", JSON.stringify({ batch: r.data.batch_id, text: text })); } catch (e2) {}
      W.undo.push(W.eeLetzter);
      W.ee.grenzen = {};
      melden("✓ " + text + ". Rückgängig geht oben oder hier mit einem Klick.");
    } catch (e) { melden("Einräumen hat nicht geklappt – es wurde nichts verändert: " + fehlerText(e)); }
    W.busy = false; render();
  }
  async function vorgangZurueck(u) {
    if (!u || !u.batch || W.busy) return; W.busy = true;
    try {
      var r = await sb.rpc("lager_rueckgaengig", { p_batch: u.batch });
      if (r.error) throw r.error;
      W.undo = W.undo.filter(function (x) { return x.batch !== u.batch; });
      W.eeLetzter = null; try { localStorage.removeItem("mopr.werk.eeLetzter"); } catch (e2) {}
      melden("Rückgängig: " + zahl(r.data.zurueck) + " Platten zurück" + (r.data.uebersprungen ? ", " + zahl(r.data.uebersprungen) + " seither woanders hingestellt – die bleiben." : "."));
      await loadAll(true); W.busy = false; return;
    } catch (e) { melden("Rückgängig hat nicht geklappt: " + fehlerText(e)); }
    W.busy = false; render();
  }
  try { var _ee = JSON.parse(localStorage.getItem("mopr.werk.eeLetzter") || "null"); if (_ee && _ee.batch) W.eeLetzter = _ee; } catch (e) {}

  // ---------- Start ----------
  sb.auth.onAuthStateChange(function (event, session) {
    var before = W.user; W.user = session ? session.user : null;
    if (event === "SIGNED_OUT" || !W.user) { W.items = []; W.login = { step: "mail", email: "", busy: false, error: "" }; renderLogin(); return; }
    if (!before || event === "SIGNED_IN" && before.id !== W.user.id) setTimeout(loadAll, 0);
  });
  window.MOPRWerk = { W: W, render: render, wo: wo };
})();
