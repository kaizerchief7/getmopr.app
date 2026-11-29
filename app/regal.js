/* MOPR Desktop – Regal-Werkstatt (#137 „Regal aus Foto“, 29.11.2026)
   Ein echtes Regal nachbauen: Foto hochladen → KI schlägt Reihen und Fächer vor → per Klick korrigieren.
   Trennwände ziehen, Fach teilen/verbinden, Art (offen · Tür · Schublade), passt LP, Oberfläche, Breite → Kapazität.
   Das Foto bleibt im Browser (wird nicht gespeichert). Gespeichert wird nur der Aufbau am Regal
   (locations.aufbau + oberflaeche). Fächer anlegen/umbenennen kommt im nächsten Schritt. */
(function () {
  "use strict";
  var CM_JE_LP = 0.45;      // Mittel inkl. Klapphüllen (Messung Georges 27.11.)
  var FARBEN = {
    weiss:    { holz: "#EFE8DA", kante: "#D9D0BF", innen: "#E4DCCB", schatten: "rgba(60,40,20,.18)", text: "#3B3127", knopf: "#B9AE99" },
    schwarz:  { holz: "#2A2724", kante: "#16130F", innen: "#1E1B18", schatten: "rgba(0,0,0,.45)", text: "#E9E1D0", knopf: "#6B645B" },
    nussbaum: { holz: "#6A4429", kante: "#4A2E1A", innen: "#3E2716", schatten: "rgba(0,0,0,.4)", text: "#F1E4CC", knopf: "#C9A46B" }
  };
  var ART = { offen: "offen", tuer: "Tür", schublade: "Schublade" };
  var C, R, box;   // C = Hilfen aus app.js, R = Zustand

  function neu(reihen, spalten) {
    var r = [];
    for (var i = 0; i < reihen; i++) {
      var f = [];
      for (var j = 0; j < spalten; j++) f.push({ breite: 1, art: "offen", lp: true });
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
  }
  function summe(arr, k) { return arr.reduce(function (s, x) { return s + x[k]; }, 0); }
  function fachCm(r, f) { return (R.a.breite_cm || 0) * f.breite / summe(r.faecher, "breite"); }
  function kap(r, f) { return f.lp && f.art === "offen" ? Math.max(0, Math.floor((fachCm(r, f) - 1.8) / CM_JE_LP)) : 0; }
  function reiheName(i) { return String.fromCharCode(65 + i); }

  // ---------- Zeichnen ----------
  var W = 760, RAND = 16, WAND = 10;
  function svg() {
    var F = FARBEN[R.ob], a = R.a, hs = summe(a.reihen, "hoehe");
    var innenH = 470, H = innenH + 2 * RAND + (a.reihen.length - 1) * WAND, y = RAND, s = "", gesamt = 0;
    s += '<svg viewBox="0 0 ' + W + " " + (H + 18) + '" class="regal-svg" role="img" aria-label="Regal-Aufbau">' +
      '<defs><pattern id="ruecken" width="7" height="10" patternUnits="userSpaceOnUse"><rect width="7" height="10" fill="none"/>' +
      '<line x1="3.5" y1="0" x2="3.5" y2="10" stroke="' + F.kante + '" stroke-opacity=".35" stroke-width="1"/></pattern></defs>' +
      '<rect x="6" y="10" width="' + (W - 4) + '" height="' + H + '" rx="4" fill="' + F.schatten + '"/>' +
      '<rect x="0" y="0" width="' + W + '" height="' + H + '" rx="4" fill="' + F.holz + '" stroke="' + F.kante + '"/>';
    a.reihen.forEach(function (r, ri) {
      var h = innenH * r.hoehe / hs, bs = summe(r.faecher, "breite"), x = RAND, innenW = W - 2 * RAND - (r.faecher.length - 1) * WAND;
      r.faecher.forEach(function (f, fi) {
        var w = innenW * f.breite / bs, sel = R.sel && R.sel[0] === ri && R.sel[1] === fi, k = kap(r, f);
        gesamt += k;
        s += '<g class="fach" data-r="' + ri + '" data-f="' + fi + '">';
        if (f.art === "offen") {
          s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + F.innen + '"/>' +
            '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="6" fill="' + F.schatten + '"/>';
          if (f.lp) s += '<rect x="' + (x + 4) + '" y="' + (y + h * 0.18) + '" width="' + Math.max(0, w - 8) + '" height="' + (h * 0.82) + '" fill="url(#ruecken)"/>';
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
    return s + "</svg>";
  }

  // ---------- Oberfläche ----------
  function render() {
    var liste = regale(), l = C.locations[R.id], sel = R.sel ? R.a.reihen[R.sel[0]].faecher[R.sel[1]] : null;
    var opts = liste.map(function (x) { return '<option value="' + C.esc(x.id) + '"' + (x.id === R.id ? " selected" : "") + ">" + C.esc(x.name) + "</option>"; }).join("");
    var h = '<div class="werk">' +
      '<div class="werk-kopf"><div><label for="rg">Regal</label><select id="rg">' + (opts || "<option>Noch kein Regal</option>") + "</select></div>" +
      '<div><label>Oberfläche</label><div class="seg" id="ob">' + ["weiss", "schwarz", "nussbaum"].map(function (o) {
        return '<button data-ob="' + o + '" class="' + (R.ob === o ? "on" : "") + '">' + { weiss: "Weiß", schwarz: "Schwarz", nussbaum: "Nussbaum" }[o] + "</button>";
      }).join("") + "</div></div>" +
      '<div><label for="bcm">Gesamt innen cm</label><input id="bcm" type="number" min="20" max="600" step="1" value="' + (R.a.breite_cm || "") + '"></div>' +
      '<div class="werk-foto"><label>Foto</label><button class="btn" id="foto">' + (R.busy ? "Erkenne …" : "Foto hochladen") + '</button><input type="file" id="datei" accept="image/*" hidden></div>' +
      "</div>" +
      (R.fehler ? '<p class="werk-fehler">' + C.esc(R.fehler) + "</p>" : "") +
      '<div class="werk-main">' +
      (R.foto ? '<div class="werk-bild"><img alt="Dein Foto" src="' + R.foto + '"><p class="muted">Nur zum Vergleich – wird nicht gespeichert.</p></div>' : "") +
      '<div class="werk-regal" id="regal">' + svg() + "</div>" +
      '<aside class="werk-seite">' +
      '<div class="werk-summe"><b>≈ ' + R.gesamt + "</b> LPs passen hinein<br><span class=\"muted\">" + R.a.reihen.length + " Reihen · " +
      summe(R.a.reihen.map(function (r) { return { n: r.faecher.length }; }), "n") + " Fächer</span></div>" +
      '<div class="werk-zeile"><button class="btn" id="r-plus">+ Reihe</button><button class="btn" id="r-minus">− Reihe</button></div>' +
      (sel ? fachPanel(sel) : '<p class="muted">Fach anklicken zum Ändern. Trennwände mit der Maus ziehen.</p>') +
      '<button class="btn primary" id="speichern"' + (R.id && R.geaendert ? "" : " disabled") + ">Aufbau speichern</button>" +
      (l && l.aufbau ? "" : '<p class="muted klein">Gespeichert wird nur der Aufbau. Deine Platten bleiben, wo sie sind.</p>') +
      "</aside></div></div>";
    box.innerHTML = h;
    binden();
  }
  function fachPanel(f) {
    var ri = R.sel[0], fi = R.sel[1], r = R.a.reihen[ri];
    return '<div class="werk-fach"><h3>Fach ' + reiheName(ri) + (fi + 1) + "</h3>" +
      '<div class="seg" id="art">' + Object.keys(ART).map(function (k) { return '<button data-art="' + k + '" class="' + (f.art === k ? "on" : "") + '">' + ART[k] + "</button>"; }).join("") + "</div>" +
      '<label class="werk-check"><input type="checkbox" id="lp"' + (f.lp ? " checked" : "") + "> LP passt hinein</label>" +
      // 29.11. (Georges): Breite direkt am Fach messen – das ganze Regal skaliert mit
      '<div class="werk-zeile"><label for="fcm" class="werk-inline">Innen</label><input id="fcm" type="number" min="5" max="300" step="0.5" value="' + (Math.round(fachCm(r, f) * 10) / 10) + '"><span class="muted">cm</span></div>' + (kap(r, f) ? '<p class="muted" style="margin:0">≈ ' + kap(r, f) + " LPs</p>" : "") +
      '<button class="btn" id="gleich">Alle Fächer gleich breit</button>' +
      '<div class="werk-zeile"><button class="btn" id="teilen">Teilen</button>' +
      (fi < r.faecher.length - 1 ? '<button class="btn" id="verbinden">Mit rechtem verbinden</button>' : "") + "</div>" +
      '<div class="werk-zeile"><span class="muted">Reihe ' + reiheName(ri) + ' Höhe</span><button class="btn" id="h-minus">−</button><button class="btn" id="h-plus">+</button>' +
      '<button class="btn" id="alle">Ganze Reihe so</button></div></div>';
  }

  function geaendert() { R.geaendert = true; render(); }
  function $(s) { return box.querySelector(s); }
  function binden() {
    var rg = $("#rg");
    if (rg) rg.onchange = function () { if (R.geaendert && !confirm("Änderungen verwerfen?")) { rg.value = R.id; return; } laden(rg.value); render(); };
    box.querySelectorAll("#ob button").forEach(function (b) { b.onclick = function () { R.ob = b.dataset.ob; geaendert(); }; });
    $("#bcm").onchange = function () { var v = Number($("#bcm").value); if (v >= 20 && v <= 600) { R.a.breite_cm = v; geaendert(); } };
    $("#foto").onclick = function () { $("#datei").click(); };
    $("#datei").onchange = function () { var f = this.files[0]; if (f) foto(f); };
    $("#r-plus").onclick = function () { var v = R.a.reihen[R.a.reihen.length - 1]; R.a.reihen.push(JSON.parse(JSON.stringify(v))); geaendert(); };
    $("#r-minus").onclick = function () { if (R.a.reihen.length > 1) { R.a.reihen.pop(); R.sel = null; geaendert(); } };
    $("#speichern").onclick = speichern;
    box.querySelectorAll(".fach").forEach(function (g) {
      g.onclick = function () { R.sel = [Number(g.dataset.r), Number(g.dataset.f)]; render(); };
    });
    box.querySelectorAll(".wand").forEach(function (w) { w.onpointerdown = function (e) { ziehen(e, Number(w.dataset.r), Number(w.dataset.f)); }; });
    if (!R.sel) return;
    var r = R.a.reihen[R.sel[0]], f = r.faecher[R.sel[1]];
    box.querySelectorAll("#art button").forEach(function (b) { b.onclick = function () { f.art = b.dataset.art; geaendert(); }; });
    $("#lp").onchange = function () { f.lp = $("#lp").checked; geaendert(); };
    $("#teilen").onclick = function () { if (r.faecher.length >= 30) return; f.breite /= 2; r.faecher.splice(R.sel[1] + 1, 0, { breite: f.breite, art: f.art, lp: f.lp }); geaendert(); };
    if ($("#verbinden")) $("#verbinden").onclick = function () { var n = r.faecher[R.sel[1] + 1]; f.breite += n.breite; r.faecher.splice(R.sel[1] + 1, 1); geaendert(); };
    $("#h-minus").onclick = function () { r.hoehe = Math.max(0.25, Math.round((r.hoehe - 0.25) * 100) / 100); geaendert(); };
    $("#h-plus").onclick = function () { r.hoehe = Math.min(4, Math.round((r.hoehe + 0.25) * 100) / 100); geaendert(); };
    $("#fcm").onchange = function () {
      var v = Number($("#fcm").value);
      if (!(v >= 5 && v <= 300)) return;
      R.a.breite_cm = Math.round(v * summe(r.faecher, "breite") / f.breite * 10) / 10;
      geaendert();
    };
    $("#gleich").onclick = function () {
      // jede Reihe: Fächer gleich breit; Maß dieses Fachs gilt dann für die Reihen mit gleicher Fachzahl
      var cm = fachCm(r, f);
      R.a.reihen.forEach(function (x) { x.faecher.forEach(function (y) { y.breite = 1; }); });
      R.a.breite_cm = Math.round(cm * r.faecher.length * 10) / 10;
      geaendert();
    };
    $("#alle").onclick = function () { r.faecher.forEach(function (x) { x.art = f.art; x.lp = f.lp; }); geaendert(); };
  }

  // Trennwand ziehen: verschiebt Breite zwischen linkem und rechtem Fach
  function ziehen(e, ri, fi) {
    e.preventDefault(); e.stopPropagation();
    var el = $("#regal svg"), rect = el.getBoundingClientRect(), skala = W / rect.width;
    var r = R.a.reihen[ri], bs = summe(r.faecher, "breite"), innenW = W - 2 * RAND - (r.faecher.length - 1) * WAND;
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
        R.a = { breite_cm: R.a.breite_cm, reihen: j.reihen }; R.ob = j.oberflaeche || R.ob; R.sel = null; R.geaendert = true;
        if (j.confidence < 0.5) R.fehler = "Die KI war sich unsicher – bitte genau nachsehen und korrigieren.";
      } catch (e) {
        R.fehler = e.message || String(e);
      }
      R.busy = false; render();
    };
    img.onerror = function () { R.fehler = "Das Foto konnte nicht gelesen werden."; render(); };
    img.src = url;
  }

  async function speichern() {
    if (!R.id) return;
    var max = Math.max.apply(null, R.a.reihen.map(function (r) { return r.faecher.length; }));
    var k = R.a.reihen.map(function (r) { return r.faecher.map(function (f) { return kap(r, f); }).filter(Boolean); });
    var alle = [].concat.apply([], k), cap = alle.length ? Math.round(alle.reduce(function (s, x) { return s + x; }, 0) / alle.length) : null;
    var upd = { aufbau: R.a, oberflaeche: R.ob, grid_rows: R.a.reihen.length, grid_cols: Math.min(30, max) };
    if (cap) upd.capacity = cap;
    var r = await C.sb.from("locations").update(upd).eq("id", R.id).select("id");
    if (r.error) {
      R.fehler = /aufbau|oberflaeche|column/i.test(r.error.message) ? "Speichern geht erst nach dem Datenbank-Update (angesagt 29.11.)." : "Speichern fehlgeschlagen: " + r.error.message;
      render(); return;
    }
    Object.assign(C.locations[R.id], upd);
    R.geaendert = false; R.fehler = ""; render();
    C.toast && C.toast("Aufbau gespeichert.");
  }

  window.MOPRRegal = {
    render: function (container, ctx) {
      box = container; C = ctx;
      if (!R) { R = {}; var l = regale()[0]; if (l) laden(l.id); else { R.a = neu(4, 4); R.ob = "weiss"; } }
      render();
    }
  };
})();
