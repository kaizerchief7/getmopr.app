/* MOPR Desktop – Regal-Werkstatt (#137 „Regal aus Foto“, 29.11.2026)
   Ein echtes Regal nachbauen: Foto hochladen → KI schlägt Reihen und Fächer vor → per Klick korrigieren.
   Trennwände ziehen, Fach teilen/verbinden, Art (offen · Tür · Schublade), passt LP, Oberfläche, Breite → Kapazität.
   Das Foto bleibt im Browser (wird nicht gespeichert). Gespeichert wird nur der Aufbau am Regal
   (locations.aufbau + oberflaeche). Fächer anlegen/umbenennen kommt im nächsten Schritt. */
(function () {
  "use strict";
  // cm je Stück im Fach (Mittel inkl. Hüllen; LP-Wert aus Messung Georges 27.11.)
  var MASS = { lp: 0.45, "10": 0.4, "7": 0.25, cd: 1.0, mc: 1.7 };
  var PASST = { lp: "LP (12″)", "10": "10″", "7": "7″ Single", cd: "CD", mc: "Kassette", nichts: "nichts (Deko, Bücher …)" };
  // Reihenfolge fest (Zahlen-Schlüssel wie "10" sortiert JavaScript sonst nach vorn)
  var FORMATE = ["lp", "10", "7", "cd", "mc"], WAHL = FORMATE;
  // übliche lichte Fachhöhe je Format (cm), wenn noch nicht gemessen
  var STD_H = { lp: 34, "10": 29, "7": 21, cd: 15, mc: 13 };
  var EINHEIT = { lp: "LPs", "10": "10″", "7": "Singles", cd: "CDs", mc: "Kassetten" };
  var FARBEN = {
    weiss:    { holz: "#EFE8DA", kante: "#D9D0BF", innen: "#E4DCCB", schatten: "rgba(60,40,20,.18)", text: "#3B3127", knopf: "#B9AE99" },
    schwarz:  { holz: "#2A2724", kante: "#16130F", innen: "#1E1B18", schatten: "rgba(0,0,0,.45)", text: "#E9E1D0", knopf: "#6B645B" },
    nussbaum: { holz: "#6A4429", kante: "#4A2E1A", innen: "#3E2716", schatten: "rgba(0,0,0,.4)", text: "#F1E4CC", knopf: "#C9A46B" },
    eiche:    { holz: "#D4B48A", kante: "#B08E63", innen: "#C4A276", schatten: "rgba(60,40,20,.22)", text: "#3B2A1A", knopf: "#8A6A43" }
  };
  var ART = { offen: "offen", tuer: "Tür", schublade: "Schublade" };
  var C, R, box;   // C = Hilfen aus app.js, R = Zustand

  function neu(reihen, spalten) {
    var r = [];
    for (var i = 0; i < reihen; i++) {
      var f = [];
      for (var j = 0; j < spalten; j++) f.push({ breite: 1, art: "offen", passt: "lp", lp: true });
      r.push({ hoehe: 1, faecher: f });
    }
    return { breite_cm: 150, reihen: r };
  }
  function regale() {
    return Object.values(C.locations).filter(function (l) { return l.kind === "shelf"; })
      .sort(function (a, b) { return C.collator.compare(a.name, b.name); });
  }
  function laden(id) {
    var l = C.locations[id];
    R.id = id; R.sel = null; R.foto = null; R.fehler = ""; R.geaendert = false;
    if (l && l.aufbau && l.aufbau.reihen) R.a = JSON.parse(JSON.stringify(l.aufbau));
    else R.a = neu((l && l.grid_rows) || 4, (l && l.grid_cols) || 4);
    R.ob = (l && l.oberflaeche) || "weiss";
    normal();
  }
  // ältere/KI-Aufbauten: „passt“ aus lp ableiten, lp für die App mitführen
  function normal() {
    R.a.reihen.forEach(function (r) { r.faecher.forEach(function (f) {
      // 29.11. (Georges): je Fach ein Haken „Platten hier“ – „nichts“ ist kein Format mehr
      if (f.platten === undefined) f.platten = !(f.passt === "nichts" || (!f.passt && f.lp === false));
      if (!MASS[f.passt]) f.passt = "lp";
      f.lp = f.platten && f.passt === "lp";
    }); });
  }
  function summe(arr, k) { return arr.reduce(function (s, x) { return s + x[k]; }, 0); }
  // Gemessene Reihe: „breite“ ist cm. Sonst Anteil an der Gesamtbreite.
  function fachCm(r, f) { return r.gemessen ? f.breite : (R.a.breite_cm || 0) * f.breite / summe(r.faecher, "breite"); }
  // Kapazität zählt nur mit Haken „Platten hier“ – auch hinter Türen und in Schubladen
  function kap(r, f) { return f.platten !== false && MASS[f.passt] ? Math.max(0, Math.floor((fachCm(r, f) - 1.8) / MASS[f.passt])) : 0; }
  function faktorH() {
    var g = R.a.reihen.filter(function (r) { return r.hoehe_cm; });
    return g.length ? g.reduce(function (s, r) { return s + r.hoehe_cm / r.hoehe; }, 0) / g.length : null;
  }
  // Ungemessene Reihe: übliche Höhe ihres Formats (offenes Fach), sonst Anteil × Maßstab der gemessenen Reihen
  function hoeheCm(r) {
    var k = faktorH(); if (r.hoehe_cm) return r.hoehe_cm; if (!k) return null;
    var f = r.faecher.filter(function (x) { return x.platten !== false && STD_H[x.passt]; })[0];
    return f ? STD_H[f.passt] : r.hoehe * k;
  }
  function breiteNeu() {
    var g = R.a.reihen.filter(function (r) { return r.gemessen; }).map(function (r) { return summe(r.faecher, "breite"); });
    if (g.length) R.a.breite_cm = Math.round(Math.max.apply(null, g) * 10) / 10;
  }
  function messen(r) {   // Reihe auf cm umstellen (Anteile → cm)
    if (r.gemessen) return;
    var cm = r.faecher.map(function (f) { return fachCm(r, f); });
    r.faecher.forEach(function (f, i) { f.breite = Math.round(cm[i] * 10) / 10; });
    r.gemessen = true;
  }
  // Breite, auf die eine Reihe gezeichnet wird: gemessene Reihen von links im echten Maßstab (29.11. Georges:
  // „immer von vorne rechnen“) – ist sie schmaler als das Regal, bleibt rechts Rand stehen
  function spanne(r) { var s = summe(r.faecher, "breite"); return r.gemessen && R.a.breite_cm > s ? R.a.breite_cm : s; }
  function bestesFormat(h) { return h >= 32 ? "lp" : h >= 27 ? "10" : h >= 19 ? "7" : h >= 13 ? "cd" : h >= 11 ? "mc" : "nichts"; }
  function reiheName(i) { return String.fromCharCode(65 + i); }

  // ---------- Zeichnen ----------
  var W = 760, RAND = 16, WAND = 10;
  function svg() {
    var F = FARBEN[R.ob], a = R.a, k = faktorH();
    var hv = a.reihen.map(function (r) { return k ? hoeheCm(r) : r.hoehe; }), hs = hv.reduce(function (x, y) { return x + y; }, 0);
    var innenH = k && a.breite_cm ? Math.max(260, Math.min(720, (W - 2 * RAND) * hs / a.breite_cm)) : 470, H = innenH + 2 * RAND + (a.reihen.length - 1) * WAND, y = RAND, s = "", gesamt = 0;
    s += '<svg viewBox="0 0 ' + W + " " + (H + 18) + '" class="regal-svg" role="img" aria-label="Regal-Aufbau">' +
      '<defs><pattern id="ruecken" width="7" height="10" patternUnits="userSpaceOnUse"><rect width="7" height="10" fill="none"/>' +
      '<line x1="3.5" y1="0" x2="3.5" y2="10" stroke="' + F.kante + '" stroke-opacity=".35" stroke-width="1"/></pattern></defs>' +
      '<rect x="6" y="10" width="' + (W - 4) + '" height="' + H + '" rx="4" fill="' + F.schatten + '"/>' +
      '<rect x="0" y="0" width="' + W + '" height="' + H + '" rx="4" fill="' + F.holz + '" stroke="' + F.kante + '"/>';
    a.reihen.forEach(function (r, ri) {
      var h = innenH * hv[ri] / hs, bs = spanne(r), x = RAND, innenW = W - 2 * RAND - (r.faecher.length - 1) * WAND;
      r.faecher.forEach(function (f, fi) {
        var w = innenW * f.breite / bs, sel = R.sel && R.sel[0] === ri && R.sel[1] === fi, k = kap(r, f);
        gesamt += k;
        s += '<g class="fach" data-r="' + ri + '" data-f="' + fi + '">';
        if (f.art === "offen") {
          s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + F.innen + '"/>' +
            '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="6" fill="' + F.schatten + '"/>';
          if (f.platten !== false) s += '<rect x="' + (x + 4) + '" y="' + (y + h * 0.18) + '" width="' + Math.max(0, w - 8) + '" height="' + (h * 0.82) + '" fill="url(#ruecken)"/>';
          else s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + F.holz + '" fill-opacity=".35"/>';
        } else {
          s += '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (w - 2) + '" height="' + (h - 2) + '" fill="' + F.holz + '" stroke="' + F.kante + '"/>';
          if (f.art === "tuer") s += '<circle cx="' + (x + w - 12) + '" cy="' + (y + h / 2) + '" r="3.5" fill="' + F.knopf + '"/>';
          else s += '<rect x="' + (x + w / 2 - 18) + '" y="' + (y + 12) + '" width="36" height="4" rx="2" fill="' + F.knopf + '"/>';
        }
        // Beschriftung: Fach-Name + Kapazität
        s += '<text x="' + (x + 8) + '" y="' + (y + 18) + '" class="fname" fill="' + F.text + '">' + reiheName(ri) + (fi + 1) + "</text>";
        if (k) s += '<text x="' + (x + w - 8) + '" y="' + (y + h - 8) + '" class="fkap" text-anchor="end" fill="' + F.text + '">≈ ' + k + "</text>";
        if (sel) s += '<rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="' + (w - 4) + '" height="' + (h - 4) + '" fill="none" stroke="#E9B23F" stroke-width="3" rx="2"/>';
        s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="transparent" class="hit"/></g>';
        x += w;
        if (fi < r.faecher.length - 1) {
          s += '<rect x="' + x + '" y="' + y + '" width="' + WAND + '" height="' + h + '" fill="' + F.holz + '"/>' +
            '<rect x="' + (x - 3) + '" y="' + y + '" width="' + (WAND + 6) + '" height="' + h + '" fill="transparent" class="wand" data-r="' + ri + '" data-f="' + fi + '"><title>Trennwand ziehen</title></rect>';
          x += WAND;
        }
      });
      y += h + WAND;
    });
    R.gesamt = gesamt;
    R.jeFormat = {};
    a.reihen.forEach(function (r) { r.faecher.forEach(function (f) { var n = kap(r, f); if (n) R.jeFormat[f.passt] = (R.jeFormat[f.passt] || 0) + n; }); });
    return s + "</svg>";
  }

  // ---------- Oberfläche ----------
  function render() {
    var liste = regale(), l = C.locations[R.id], sel = R.sel ? R.a.reihen[R.sel[0]].faecher[R.sel[1]] : null;
    function raum(x) { var p = C.locations[x.parent_id]; return p ? p.name : ""; }
    var opts = '<option value=""' + (R.id ? "" : " selected") + ">Regal wählen …</option>" + liste.map(function (x) {
      return '<option value="' + C.esc(x.id) + '"' + (x.id === R.id ? " selected" : "") + ">" + C.esc(x.name) + (x.kuerzel ? " (" + C.esc(x.kuerzel) + ")" : "") + (raum(x) ? " · " + C.esc(raum(x)) : "") + "</option>"; }).join("");
    if (!R.id) {
      box.innerHTML = '<div class="werk"><div class="werk-kopf"><div><label for="rg">Welches Regal baust du nach?</label><select id="rg">' + opts + "</select></div></div>" +
        '<p class="muted" style="margin-top:16px">Erst das Regal wählen, das in deinem Zimmer steht. Ein neues Regal legst du in der App an (Lager › +).</p></div>';
      $("#rg").onchange = function () { if (this.value) { laden(this.value); render(); } };
      return;
    }
    var h = '<div class="werk">' +
      '<div class="werk-kopf"><div><label for="rg">Regal (Ort)</label><select id="rg">' + opts + "</select></div>" +
      '<div><label for="nm">Name im Zimmer</label><input id="nm" type="text" maxlength="80" value="' + C.esc(l ? l.name : "") + '"></div>' +
      '<div><label for="md">Modell</label><input id="md" type="text" maxlength="60" placeholder="z. B. Tylko Type02" value="' + C.esc(R.a.modell || "") + '"></div>' +
      '<div><label>Oberfläche</label><div class="seg" id="ob">' + ["weiss", "nussbaum", "eiche", "schwarz"].map(function (o) {
        return '<button data-ob="' + o + '" class="' + (R.ob === o ? "on" : "") + '">' + { weiss: "Weiß", nussbaum: "Nussbaum", eiche: "Eiche", schwarz: "Schwarz" }[o] + "</button>";
      }).join("") + "</div></div>" +
      '<div><label for="bcm">Gesamt innen cm</label><input id="bcm" type="number" min="20" max="600" step="1" value="' + (R.a.breite_cm || "") + '"></div>' +
      '<div class="werk-foto"><label>Foto</label><button class="btn" id="foto">' + (R.busy ? "Erkenne …" : "Foto hochladen") + '</button><input type="file" id="datei" accept="image/*" hidden></div>' +
      "</div>" +
      (R.fehler ? '<p class="werk-fehler">' + C.esc(R.fehler) + "</p>" : "") +
      (R.foto ? "" : HILFE) +
      '<div class="werk-main">' +
      (R.foto ? '<div class="werk-bild"><img alt="Dein Foto" src="' + R.foto + '"><p class="muted">Nur zum Vergleich – wird nicht gespeichert.</p></div>' : "") +
      '<div class="werk-regal" id="regal">' + svg() + "</div>" +
      '<aside class="werk-seite">' +
      '<div class="werk-summe">' + (Object.keys(R.jeFormat).length ? FORMATE.filter(function (k) { return R.jeFormat[k]; }).map(function (k) {
        return "<b>≈ " + R.jeFormat[k] + "</b> " + EINHEIT[k]; }).join("<br>") : "<b>0</b> Platten") + "<br><span class=\"muted\">" + R.a.reihen.length + " Reihen · " +
      summe(R.a.reihen.map(function (r) { return { n: r.faecher.length }; }), "n") + " Fächer</span></div>" +
      '<div class="werk-zeile"><button class="btn" id="r-plus">+ Reihe</button><button class="btn" id="r-minus">− Reihe</button></div>' +
      (sel ? fachPanel(sel) : '<button class="btn" id="anl">Aufbauanleitung (unten links beginnen)</button>' +
        '<p class="muted">Oder: Fach anklicken zum Ändern, Trennwände mit der Maus ziehen.</p>') +
      '<button class="btn primary" id="speichern"' + (R.id && R.geaendert ? "" : " disabled") + ">Aufbau speichern</button>" +
      (l && l.aufbau && !R.geaendert ? '<button class="btn" id="uebernehmen">Fächer übernehmen …</button>' +
        '<p class="muted klein">Legt die Fächer (A1, B3 …) für Lager und App an. Nichts wird gelöscht.</p>'
        : '<p class="muted klein">Gespeichert wird nur der Aufbau. Deine Platten bleiben, wo sie sind.</p>') +
      "</aside></div></div>";
    box.innerHTML = h;
    binden();
  }
  // 21.12. (Georges): Anleitung direkt in der Werkstatt – steht dort, wo später das Foto erscheint
  var HILFE = '<div class="werk-hilfe"><h3>So geht’s</h3><ol>' +
    '<li><b>Foto:</b> frontal, ganzes Regal, hell – „Foto hochladen“ (am iPad direkt fotografieren).</li>' +
    '<li><b>Nachzeichnen:</b> MOPR zeichnet das Regal. Stimmt etwas nicht, Fach antippen (teilen, verbinden, Tür, Schublade, was passt hinein) oder Trennwand ziehen – oder rechts „Aufbauanleitung“ Fach für Fach.</li>' +
    '<li><b>Maße (freiwillig):</b> „Gesamt innen cm“ – dann rechnet MOPR, wie viele Platten hineinpassen.</li>' +
    '<li><b>Fertig:</b> „Aufbau speichern“, dann „Fächer übernehmen …“ – erst dann gibt es die Fächer in Lager und App. Deine Platten bleiben, wo sie sind.</li>' +
    '</ol><p class="muted">Das Foto wird nicht gespeichert. Ohne Foto geht es auch: Fächer direkt bauen.</p></div>';
  // 29.11. (Georges): unten links beginnen · Höhe + Breite · „Ganze Reihe so“ · Fach für Fach nach rechts feinschleifen
  function fachPanel(f) {
    var ri = R.sel[0], fi = R.sel[1], r = R.a.reihen[ri], h = hoeheCm(r), k = kap(r, f), n = R.a.reihen.length, letzt = fi === r.faecher.length - 1;
    var kopf = R.anl ? '<div class="werk-anl"><b>Reihe ' + reiheName(ri) + "</b> · " + (n - ri) + " von " + n + " (von unten) · Fach " + (fi + 1) + " von " + r.faecher.length + "<br>" +
      '<span class="muted">' + (fi === 0 ? "Anzahl, Höhe und Breite eintragen, dann „Ganze Reihe so“." : "Nur abweichende Fächer ändern – was links davon liegt, bleibt.") + "</span></div>" : "";
    var weiter = R.anl ? (!letzt ? '<button class="btn weiter" id="naechstes">Nächstes Fach →</button>'
      : ri > 0 ? '<button class="btn weiter" id="anl-weiter">Weiter: Reihe ' + reiheName(ri - 1) + " ↑</button>"
      : '<button class="btn weiter" id="anl-fertig">Fertig: Maßstab übernehmen</button>') : "";
    return '<div class="werk-fach">' + kopf +
      '<div class="werk-zeile"><label for="anz" class="werk-inline">Fächer in Reihe ' + reiheName(ri) + '</label><input id="anz" type="number" min="1" max="30" step="1" value="' + r.faecher.length + '"></div>' +
      "<h3>Fach " + reiheName(ri) + (fi + 1) + "</h3>" +
      '<div class="werk-mass"><div><label for="fcm">Breite cm</label><input id="fcm" type="number" min="5" max="300" step="0.5" value="' + (Math.round(fachCm(r, f) * 10) / 10) + '"></div>' +
      '<div><label for="hcm">Höhe cm (Reihe)</label><input id="hcm" type="number" min="3" max="200" step="0.5" placeholder="?" value="' + (h ? Math.round(h * 10) / 10 : "") + '"></div></div>' +
      '<div class="seg" id="art">' + Object.keys(ART).map(function (x) { return '<button data-art="' + x + '" class="' + (f.art === x ? "on" : "") + '">' + ART[x] + "</button>"; }).join("") + "</div>" +
      '<label class="werk-check"><input type="checkbox" id="pl"' + (f.platten !== false ? " checked" : "") + "> Platten hier (sonst zählt der Platz nicht)</label>" +
      (f.platten !== false ? '<select id="passt" aria-label="Format">' + WAHL.map(function (x) {
        return '<option value="' + x + '"' + (f.passt === x ? " selected" : "") + ">" + PASST[x] + "</option>"; }).join("") + "</select>" : "") +
      (k ? '<p class="muted" style="margin:0">≈ ' + k + " " + EINHEIT[f.passt] + "</p>" : "") +
      (letzt ? "" : '<button class="btn" id="alle" title="Breite, Art und Haken für dieses und alle Fächer rechts davon">' + (fi === 0 ? "Ganze Reihe so" : "Ab hier nach rechts so") + "</button>") +
      weiter +
      '<details class="werk-mehr"><summary>Mehr</summary><div class="werk-zeile"><button class="btn" id="teilen">Teilen</button>' +
      (!letzt ? '<button class="btn" id="verbinden" title="Trennwand rechts entfernen">Mit rechtem verbinden</button>' : "") +
      (r.faecher.length > 1 ? '<button class="btn" id="weg">Fach löschen</button>' : "") + "</div>" +
      (R.anl ? '<button class="btn" id="anl-ende">Anleitung beenden</button>' : "") + "</details></div>";
  }

  function geaendert() { R.geaendert = true; render(); }
  function $(s) { return box.querySelector(s); }
  function binden() {
    var rg = $("#rg");
    if (rg) rg.onchange = function () { if (R.geaendert && !confirm("Änderungen verwerfen?")) { rg.value = R.id; return; } if (rg.value) laden(rg.value); else R.id = null; render(); };
    $("#md").onchange = function () { R.a.modell = $("#md").value.trim().slice(0, 60) || undefined; geaendert(); };
    $("#nm").onchange = async function () {
      var v = $("#nm").value.trim(); if (!v || v === C.locations[R.id].name) return;
      var u = await C.sb.from("locations").update({ name: v }).eq("id", R.id).select("id");
      if (u.error || !u.data || !u.data.length) { R.fehler = "Umbenennen hat nicht geklappt."; }
      else { C.locations[R.id].name = v; R.fehler = "✓ Umbenannt in „" + v + "“."; }
      render();
    };
    box.querySelectorAll("#ob button").forEach(function (b) { b.onclick = function () { R.ob = b.dataset.ob; geaendert(); }; });
    $("#bcm").onchange = function () { var v = Number($("#bcm").value); if (v >= 20 && v <= 600) { R.a.breite_cm = v; geaendert(); } };
    $("#foto").onclick = function () { $("#datei").click(); };
    $("#datei").onchange = function () { var f = this.files[0]; if (f) foto(f); };
    $("#r-plus").onclick = function () { var v = R.a.reihen[R.a.reihen.length - 1]; R.a.reihen.push(JSON.parse(JSON.stringify(v))); geaendert(); };
    $("#r-minus").onclick = function () { if (R.a.reihen.length > 1) { R.a.reihen.pop(); R.sel = null; geaendert(); } };
    $("#speichern").onclick = speichern;
    if ($("#anl")) $("#anl").onclick = function () { R.anl = true; R.sel = [R.a.reihen.length - 1, 0]; render(); };
    if ($("#uebernehmen")) $("#uebernehmen").onclick = uebernehmen;
    box.querySelectorAll(".fach").forEach(function (g) {
      g.onclick = function () { R.sel = [Number(g.dataset.r), Number(g.dataset.f)]; render(); };
    });
    box.querySelectorAll(".wand").forEach(function (w) { w.onpointerdown = function (e) { ziehen(e, Number(w.dataset.r), Number(w.dataset.f)); }; });
    if (!R.sel) return;
    var r = R.a.reihen[R.sel[0]], f = r.faecher[R.sel[1]];
    box.querySelectorAll("#art button").forEach(function (b) { b.onclick = function () { f.art = b.dataset.art; geaendert(); }; });
    $("#anz").onchange = function () {
      var n = Math.round(Number($("#anz").value)); if (!(n >= 1 && n <= 30) || n === r.faecher.length) return;
      var summeAlt = summe(r.faecher, "breite"), vorlage = r.faecher[r.faecher.length - 1];
      while (r.faecher.length > n) r.faecher.pop();
      while (r.faecher.length < n) r.faecher.push({ art: vorlage.art, passt: vorlage.passt, lp: vorlage.lp, breite: 1 });
      // gleich breit aufteilen; gemessene Reihe behält ihre Gesamtbreite
      r.faecher.forEach(function (x) { x.breite = r.gemessen ? Math.round(summeAlt / n * 10) / 10 : 1; });
      R.sel = [R.sel[0], Math.min(R.sel[1], n - 1)];
      geaendert();
    };
    $("#pl").onchange = function () { f.platten = $("#pl").checked; f.lp = f.platten && f.passt === "lp"; geaendert(); };
    if ($("#naechstes")) $("#naechstes").onclick = function () { R.sel = [R.sel[0], R.sel[1] + 1]; render(); };
    if ($("#passt")) $("#passt").onchange = function () {
      f.passt = $("#passt").value; f.lp = f.passt === "lp";
      // 29.11. (Georges): Format wählen ändert die Höhe der Reihe, solange sie nicht gemessen ist
      if (!r.hoehe_cm && STD_H[f.passt]) { r.hoehe_cm = STD_H[f.passt]; r.hoehe_geschaetzt = true; }
      else if (r.hoehe_geschaetzt && STD_H[f.passt]) r.hoehe_cm = STD_H[f.passt];
      geaendert();
    };
    $("#fcm").onchange = function () {
      var v = Number($("#fcm").value); if (!(v >= 5 && v <= 300)) return;
      messen(r); f.breite = v; breiteNeu(); geaendert();
    };
    $("#hcm").onchange = function () {
      var v = Number($("#hcm").value); if (!(v >= 3 && v <= 200)) return;
      var erstes = !r.hoehe_cm || r.hoehe_geschaetzt; r.hoehe_cm = v; delete r.hoehe_geschaetzt;
      // Vorschlag „was passt“ nach Höhe – nur für offene Fächer, die noch auf LP stehen
      var b = bestesFormat(v);
      // beim ersten Messen auch „nichts“ (KI: LP passt nicht) – danach bleibt, was der Nutzer gewählt hat
      r.faecher.forEach(function (x) {
        if (b === "nichts") { if (erstes) { x.platten = false; x.lp = false; } return; }
        if (x.passt === "lp" && b !== "lp" || erstes) { x.passt = b; if (erstes) x.platten = true; x.lp = x.platten && b === "lp"; }
      });
      geaendert();
    };
    $("#teilen").onclick = function () { if (r.faecher.length >= 30) return; f.breite /= 2; r.faecher.splice(R.sel[1] + 1, 0, { breite: f.breite, art: f.art, passt: f.passt, platten: f.platten, lp: f.lp }); geaendert(); };
    if ($("#verbinden")) $("#verbinden").onclick = function () { var n = r.faecher[R.sel[1] + 1]; f.breite += n.breite; r.faecher.splice(R.sel[1] + 1, 1); geaendert(); };
    if ($("#anl-weiter")) $("#anl-weiter").onclick = function () { R.sel = [R.sel[0] - 1, 0]; render(); };
    if ($("#anl-fertig")) $("#anl-fertig").onclick = function () { breiteNeu(); R.anl = false; R.sel = null; R.geaendert = true; render(); };
    if ($("#anl-ende")) $("#anl-ende").onclick = function () { R.anl = false; render(); };
    if ($("#weg")) $("#weg").onclick = function () { r.faecher.splice(R.sel[1], 1); R.sel = null; geaendert(); };
    if ($("#alle")) $("#alle").onclick = function () {
      var cm = Math.round(fachCm(r, f) * 10) / 10;
      messen(r);
      // nur dieses Fach und alles rechts davon – links Feingeschliffenes bleibt
      r.faecher.forEach(function (x, i) { if (i >= R.sel[1]) { x.art = f.art; x.passt = f.passt; x.platten = f.platten; x.lp = f.lp; x.breite = cm; } });
      breiteNeu(); geaendert();
    };
  }

  // Trennwand ziehen: verschiebt Breite zwischen linkem und rechtem Fach
  function ziehen(e, ri, fi) {
    e.preventDefault(); e.stopPropagation();
    var el = $("#regal svg"), rect = el.getBoundingClientRect(), skala = W / rect.width;
    var r = R.a.reihen[ri], bs = spanne(r), innenW = W - 2 * RAND - (r.faecher.length - 1) * WAND;
    var L = r.faecher[fi], Rf = r.faecher[fi + 1], start = e.clientX, l0 = L.breite, r0 = Rf.breite, min = bs * 30 / innenW;
    function mv(ev) {
      var d = (ev.clientX - start) * skala * bs / innenW;
      d = Math.max(min - l0, Math.min(r0 - min, d));
      L.breite = l0 + d; Rf.breite = r0 - d; R.geaendert = true;
      $("#regal").innerHTML = svg();
      box.querySelectorAll(".wand").forEach(function (w) { w.onpointerdown = function (x) { ziehen(x, Number(w.dataset.r), Number(w.dataset.f)); }; });
    }
    function up() { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); render(); }
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  }

  // Foto verkleinern (max. 1568 px, wie konzert-link) und erkennen lassen
  function foto(datei) {
    var img = new Image(), url = URL.createObjectURL(datei);
    img.onload = async function () {
      var s = Math.min(1, 1568 / Math.max(img.width, img.height)), cv = document.createElement("canvas");
      cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      var daten = cv.toDataURL("image/jpeg", 0.85);
      URL.revokeObjectURL(url);
      R.foto = daten; R.busy = true; R.fehler = ""; render();
      try {
        var res = await C.sb.functions.invoke("regal-foto", { body: { bild: daten.split(",")[1] } });
        if (res.error) {
          var m = ""; try { m = (await res.error.context.json()).error; } catch (x) {}
          throw new Error(m || "Die Erkennung hat nicht geklappt.");
        }
        var j = res.data;
        R.a = { breite_cm: R.a.breite_cm, reihen: j.reihen }; normal(); R.ob = j.oberflaeche || R.ob; R.sel = null; R.geaendert = true;
        if (j.confidence < 0.5) R.fehler = "Die KI war sich unsicher – bitte genau nachsehen und korrigieren.";
      } catch (e) {
        R.fehler = e.message || String(e);
      }
      R.busy = false; render();
    };
    img.onerror = function () { R.fehler = "Das Foto konnte nicht gelesen werden."; render(); };
    img.src = url;
  }

  // Schutz echter Sammlungen (29.11.): Das Raster wird nie kleiner, als Fächer mit Platten es brauchen –
  // sonst verschwinden volle Fächer in der App aus der Ansicht (#185).
  function belegteFaecher() {
    var z = {}; (C.items || []).forEach(function (i) { if (i.location_id) z[i.location_id] = (z[i.location_id] || 0) + 1; });
    return Object.values(C.locations).filter(function (x) { return x.parent_id === R.id && z[x.id]; })
      .map(function (x) { return { ort: x, platten: z[x.id] }; });
  }
  function raster() {
    var b = belegteFaecher(), rows = R.a.reihen.length, cols = Math.max.apply(null, R.a.reihen.map(function (x) { return x.faecher.length; }));
    b.forEach(function (x) { rows = Math.max(rows, x.ort.grid_row || 0); cols = Math.max(cols, x.ort.grid_col || 0); });
    return { grid_rows: Math.min(26, rows), grid_cols: Math.min(30, cols) };
  }

  async function speichern() {
    if (!R.id) return;
    var max = Math.max.apply(null, R.a.reihen.map(function (r) { return r.faecher.length; }));
    var k = R.a.reihen.map(function (r) { return r.faecher.filter(function (f) { return f.passt === "lp"; }).map(function (f) { return kap(r, f); }).filter(Boolean); });
    var alle = [].concat.apply([], k), cap = alle.length ? Math.round(alle.reduce(function (s, x) { return s + x; }, 0) / alle.length) : null;
    var upd = Object.assign({ aufbau: R.a, oberflaeche: R.ob }, raster());
    if (cap) upd.capacity = cap;
    var r = await C.sb.from("locations").update(upd).eq("id", R.id).select("id");
    if (!r.error && (!r.data || !r.data.length)) r.error = { message: "nichts gespeichert (keine Berechtigung?)" };
    if (r.error) {
      R.fehler = /aufbau|oberflaeche|column/i.test(r.error.message) ? "Speichern geht erst nach dem Datenbank-Update (angesagt 29.11.)." : "Speichern fehlgeschlagen: " + r.error.message;
      render(); return;
    }
    Object.assign(C.locations[R.id], upd);
    R.geaendert = false; R.fehler = "✓ Aufbau gespeichert. Jetzt „Fächer übernehmen …“ – dann steht das Regal im Lager der App."; render();
  }

  // Schritt 1 (29.11., Go Georges): aus dem gespeicherten Aufbau echte Fächer anlegen – gleiche Namen wie die App
  // (Reihe A = oben, Spalte = Position in der Reihe). Bestehende Fächer gleichen Namens werden nur neu einsortiert.
  // Nichts wird gelöscht; Fächer, die im Aufbau nicht mehr vorkommen, bleiben stehen und werden genannt.
  async function uebernehmen() {
    var kinder = Object.values(C.locations).filter(function (x) { return x.parent_id === R.id; });
    var nachName = {}; kinder.forEach(function (x) { nachName[String(x.name).toUpperCase()] = x; });
    var neu = [], aendern = [], soll = {}, order = 0;
    R.a.reihen.forEach(function (r, ri) { r.faecher.forEach(function (f, fi) {
      order++;
      if (f.platten === false) return;
      var name = reiheName(ri) + (fi + 1), k = kap(r, f) || null, alt = nachName[name];
      soll[name] = true;
      var felder = { grid_row: ri + 1, grid_col: fi + 1, sort_order: order, capacity: k ? Math.min(10000, k) : null };
      if (alt) aendern.push({ id: alt.id, felder: felder });
      else neu.push(Object.assign({ parent_id: R.id, name: name, kind: "compartment" }, felder));
    }); });
    var zaehl = {}; (C.items || []).forEach(function (i) { if (i.location_id) zaehl[i.location_id] = (zaehl[i.location_id] || 0) + 1; });
    var rest = kinder.filter(function (x) { return !soll[String(x.name).toUpperCase()]; })
      .map(function (x) { return x.name + (zaehl[x.id] ? " (" + zaehl[x.id] + " Platten)" : " (leer)"); });
    var belegt = {}; belegteFaecher().forEach(function (x) { belegt[x.ort.id] = x.platten; });
    var wandern = aendern.filter(function (a) { var o = C.locations[a.id]; return belegt[a.id] && (o.grid_row !== a.felder.grid_row || o.grid_col !== a.felder.grid_col); })
      .map(function (a) { return C.locations[a.id].name + " (" + belegt[a.id] + " Platten)"; });
    var text = neu.length + " Fächer neu anlegen, " + aendern.length + " bestehende neu einsortieren." +
      (wandern.length ? "\n\nAchtung – diese Fächer mit Platten bekommen einen anderen Platz in der Zeichnung (die Platten bleiben im Fach gleichen Namens):\n" + wandern.join(", ") : "") +
      (rest.length ? "\n\nBleiben unverändert stehen (kommen im Aufbau nicht vor):\n" + rest.join(", ") : "") + "\n\nNichts wird gelöscht. Weiter?";
    if (!confirm(text)) return;
    R.busy = true; render();
    try {
      if (neu.length) {
        var ins = await C.sb.from("locations").insert(neu).select("id, parent_id, name, kind, sort_order, grid_row, grid_col, grid_rows, grid_cols, capacity");
        if (ins.error) throw ins.error;
        ins.data.forEach(function (x) { C.locations[x.id] = x; });
      }
      var g = raster();
      var gu = await C.sb.from("locations").update(g).eq("id", R.id);
      if (gu.error) throw gu.error;
      Object.assign(C.locations[R.id], g);
      for (var i = 0; i < aendern.length; i++) {
        var u = await C.sb.from("locations").update(aendern[i].felder).eq("id", aendern[i].id);
        if (u.error) throw u.error;
        Object.assign(C.locations[aendern[i].id], aendern[i].felder);
      }
      R.fehler = "✓ Fertig: " + neu.length + " Fächer neu, " + aendern.length + " angepasst. Das Regal steht jetzt im Lager – in der App einmal aktualisieren.";
    } catch (e) {
      R.fehler = "Übernehmen fehlgeschlagen: " + (e.message || e) + " – bereits Angelegtes bleibt.";
    }
    R.busy = false; render();
  }

  window.addEventListener("beforeunload", function (e) { if (R && R.geaendert) { e.preventDefault(); e.returnValue = ""; } });

  window.MOPRRegal = {
    render: function (container, ctx) {
      box = container; C = ctx;
      if (!R) { R = { id: null }; }
      // Testversion /werkstatt (01.12.): gleich das gewählte Regal öffnen
      if (ctx.start && R.id !== ctx.start && C.locations[ctx.start]) laden(ctx.start);
      render();
    }
  };
})();
