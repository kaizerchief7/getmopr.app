/* MOPR Desktop-Testversion – EIN Regal-Zeichner für alle Regale (Konzept 01.12.2026, Regel 4)
   Regal mit eigenem Aufbau (Werkstatt) wird nach Aufbau gezeichnet, alle anderen als Standard-Raster Reihen × Fächer.
   Einheiten im SVG = Zentimeter. Oberflächen wie Desktop-Werkstatt und App (#297): Weiß (Standard) · Nussbaum · Eiche · Schwarz. */
(function () {
  "use strict";
  var FARBEN = {
    weiss:    { holz: "#EFE8DA", kante: "#D9D0BF", innen: "#E4DCCB", schatten: "rgba(60,40,20,.18)", text: "#3B3127", knopf: "#B9AE99", maser: false },
    nussbaum: { holz: "#6A4429", kante: "#4A2E1A", innen: "#3E2716", schatten: "rgba(0,0,0,.4)", text: "#F1E4CC", knopf: "#C9A46B", maser: true },
    eiche:    { holz: "#D4B48A", kante: "#B08E63", innen: "#C4A276", schatten: "rgba(60,40,20,.22)", text: "#3B2A1A", knopf: "#8A6A43", maser: true },
    schwarz:  { holz: "#2A2724", kante: "#16130F", innen: "#1E1B18", schatten: "rgba(0,0,0,.45)", text: "#E9E1D0", knopf: "#6B645B", maser: false }
  };
  var STD_H = { lp: 34, "10": 29, "7": 21, cd: 15, mc: 13 };          // lichte Fachhöhe je Format (cm)
  var PLATTE_H = { lp: 31.5, "10": 26, "7": 18.5, cd: 12.5, mc: 11 };  // Höhe der Hülle (cm)
  var MASS = { lp: 0.45, "10": 0.4, "7": 0.25, cd: 1.0, mc: 1.7 };      // cm je Stück
  var FACH = 34, RAND = 3, WAND = 1.8;                                   // Standard-Raster: Kallax-ähnlich
  // ruhige Rückenfarben (Karton, Schwarz, Creme, gedämpfte Töne) – kein Laden fremder Cover nötig
  var RUECKEN = ["#1C1A18", "#2E2A26", "#D9C9A8", "#B9A27A", "#7A4B33", "#3E5A5C", "#8C3B2E", "#E8E0CC", "#4B4036", "#A8B5A2", "#5B3A4A", "#C8613A"];

  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function hash(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function reiheName(i) { return String.fromCharCode(65 + i); }
  function summe(a, k) { return a.reduce(function (s, x) { return s + x[k]; }, 0); }

  /* Geometrie eines Regals in cm: { w, h, faecher: [{ name, x, y, w, h, art, platten, passt, cap }] } */
  function geometrie(regal) {
    var a = regal.aufbau && regal.aufbau.reihen && regal.aufbau.reihen.length ? regal.aufbau : null;
    var reihen = [];
    if (a) {
      var gem = a.reihen.filter(function (r) { return r.gemessen; }).map(function (r) { return summe(r.faecher, "breite"); });
      var B = a.breite_cm || (gem.length ? Math.max.apply(null, gem) : 150);
      var maxN = Math.max.apply(null, a.reihen.map(function (r) { return r.faecher.length; }));
      var hs = a.reihen.map(function (r) {
        if (r.hoehe_cm) return r.hoehe_cm;
        var f = r.faecher.filter(function (x) { return x.platten !== false && STD_H[x.passt]; })[0];
        return f ? STD_H[f.passt] : (r.hoehe || 1) * FACH;
      });
      var W = B + 2 * RAND + (maxN - 1) * WAND;
      a.reihen.forEach(function (r, ri) {
        var span = r.gemessen && B > summe(r.faecher, "breite") ? B : summe(r.faecher, "breite");
        var innen = W - 2 * RAND - (r.faecher.length - 1) * WAND;
        reihen.push({ h: hs[ri], faecher: r.faecher.map(function (f, fi) {
          var platten = f.platten !== false && !(f.passt === "nichts");
          var wcm = innen * f.breite / span;
          return { name: reiheName(ri) + (fi + 1), w: wcm, art: f.art || "offen", platten: platten, passt: MASS[f.passt] ? f.passt : "lp",
            cap: platten ? Math.max(0, Math.floor(((r.gemessen ? f.breite : wcm) - 1.8) / (MASS[f.passt] || 0.45))) : 0 };
        }) });
      });
      return bauen(reihen, W);
    }
    var rows = Math.max(1, regal.grid_rows || 1), cols = Math.max(1, regal.grid_cols || 1);
    for (var r = 0; r < rows; r++) {
      var fs = [];
      for (var c = 0; c < cols; c++) fs.push({ name: reiheName(r) + (c + 1), w: FACH, art: "offen", platten: true, passt: "lp", cap: regal.capacity || 80 });
      reihen.push({ h: FACH, faecher: fs });
    }
    return bauen(reihen, cols * FACH + 2 * RAND + (cols - 1) * WAND);
  }
  function bauen(reihen, W) {
    var y = RAND, out = [];
    reihen.forEach(function (r) {
      var x = RAND;
      r.faecher.forEach(function (f, fi) {
        out.push(Object.assign({}, f, { x: x, y: y, h: r.h }));
        x += f.w + (fi < r.faecher.length - 1 ? WAND : 0);
      });
      y += r.h + WAND;
    });
    return { w: W, h: y - WAND + RAND, faecher: out };
  }

  /* Ein Regal als SVG-Gruppe an (ox, oy) – ox/oy = linke untere Ecke auf dem Boden.
     o: { orte: {Name→Location}, inhalt: {locId→[items]}, licht: locId, passtNicht: {locId:true}, kuerzel: "T" } */
  function regal(regal, ox, oy, o) {
    var F = FARBEN[regal.oberflaeche] || FARBEN.weiss, g = geometrie(regal), top = oy - g.h, s = "";
    var id = "m" + hash(regal.id);
    s += '<g class="regal" data-regal="' + esc(regal.id) + '">';
    if (F.maser) s += '<defs><pattern id="' + id + '" width="40" height="1.2" patternUnits="userSpaceOnUse"><rect width="40" height="1.2" fill="' + F.holz + '"/>' +
      '<path d="M0 .4 Q10 .2 20 .5 T40 .4" stroke="' + F.kante + '" stroke-opacity=".28" stroke-width=".12" fill="none"/></pattern></defs>';
    var holz = F.maser ? "url(#" + id + ")" : F.holz;
    // Schatten an der Wand + Korpus
    s += '<rect x="' + (ox + 1.2) + '" y="' + (top + 1.8) + '" width="' + g.w + '" height="' + g.h + '" rx=".6" fill="rgba(0,0,0,.35)" filter="url(#weich)"/>';
    s += '<rect x="' + ox + '" y="' + top + '" width="' + g.w + '" height="' + g.h + '" rx=".5" fill="' + holz + '" stroke="' + F.kante + '" stroke-width=".25"/>';
    g.faecher.forEach(function (f) {
      var x = ox + f.x, y = top + f.y, ort = o.orte[f.name.toUpperCase()], liste = ort ? (o.inhalt[ort.id] || []) : [], n = liste.length;
      var cap = (ort && ort.capacity) || f.cap || 80, an = ort && ort.id === o.licht, aus = ort && o.passtNicht && o.passtNicht[ort.id];
      s += '<g class="fach' + (ort && f.platten ? " klick" : "") + (an ? " an" : "") + (aus ? " aus" : "") + '"' + (ort && f.platten ? ' data-loc="' + esc(ort.id) + '"' : "") + ">";
      if (f.art === "offen") {
        s += '<rect x="' + x + '" y="' + y + '" width="' + f.w + '" height="' + f.h + '" fill="' + F.innen + '"/>';
        s += '<rect x="' + x + '" y="' + y + '" width="' + f.w + '" height="' + Math.min(2.2, f.h * .08) + '" fill="' + F.schatten + '"/>';
        if (!f.platten) s += '<rect x="' + x + '" y="' + y + '" width="' + f.w + '" height="' + f.h + '" fill="' + F.holz + '" fill-opacity=".45"/>';
        else if (n) s += ruecken(liste, x, y, f, cap);
      } else {
        s += '<rect x="' + (x + .15) + '" y="' + (y + .15) + '" width="' + (f.w - .3) + '" height="' + (f.h - .3) + '" fill="' + holz + '" stroke="' + F.kante + '" stroke-width=".2"/>';
        if (f.art === "tuer") s += '<circle cx="' + (x + f.w - 2.4) + '" cy="' + (y + f.h / 2) + '" r=".7" fill="' + F.knopf + '"/>';
        else s += '<rect x="' + (x + f.w / 2 - 4) + '" y="' + (y + 2.2) + '" width="8" height=".9" rx=".45" fill="' + F.knopf + '"/>';
      }
      // Schild unten mittig: „B3 · 34“ (Tür/Schublade nur mit Inhalt; im Licht immer)
      if (ort && f.platten && (f.art === "offen" || n || an)) s += schild(f.name + (n ? " · " + n : ""), x, y, f, n > cap);
      if (an) s += '<rect x="' + (x + .3) + '" y="' + (y + .3) + '" width="' + (f.w - .6) + '" height="' + (f.h - .6) + '" fill="rgba(233,178,63,.16)" stroke="#E9B23F" stroke-width="1.2" rx=".3"/>';
      s += '<rect class="hit" x="' + x + '" y="' + y + '" width="' + f.w + '" height="' + f.h + '" fill="transparent"/></g>';
    });
    s += "</g>";
    return { svg: s, w: g.w, h: g.h };
  }

  function ruecken(liste, x, y, f, cap) {
    var innen = f.w - 1.2, d = innen / Math.max(cap, liste.length), hp = Math.min(f.h * .93, PLATTE_H[f.passt] || 31.5), s = "", px = x + .6;
    // Platten stehen dicht von links; die letzte lehnt leicht (wie in der App, #292)
    liste.forEach(function (it, i) {
      var c = RUECKEN[hash(it.id) % RUECKEN.length], dicke = d * (it.dick || 1);
      var letzte = i === liste.length - 1 && liste.length < cap * .9;
      var yb = y + f.h, top = yb - hp;
      if (letzte) s += '<rect x="' + px + '" y="' + top + '" width="' + Math.max(.15, dicke * .9) + '" height="' + hp + '" fill="' + c + '" transform="rotate(5 ' + px + " " + yb + ')"/>';
      else s += '<rect x="' + px + '" y="' + top + '" width="' + Math.max(.15, dicke * .92) + '" height="' + hp + '" fill="' + c + '"/>';
      px += dicke;
      if (px > x + f.w - .6) px = x + f.w - .6;
    });
    return s;
  }

  function schild(text, x, y, f, voll) {
    var fs = Math.min(4, f.h * .12, Math.max(1.4, f.w / 9)), b = text.length * fs * .62 + fs * 1.2, h = fs * 1.55;
    if (b > f.w * .8) { text = text.split(" · ")[0]; b = text.length * fs * .62 + fs * 1.2; }
    if (b > f.w * .9) return "";
    var sx = x + f.w / 2 - b / 2, sy = y + f.h - h - .6;
    return '<g class="schild"><rect x="' + sx + '" y="' + sy + '" width="' + b + '" height="' + h + '" rx=".25" fill="' + (voll ? "#E9B23F" : "#E6D3AE") + '" stroke="rgba(0,0,0,.25)" stroke-width=".1"/>' +
      '<text x="' + (x + f.w / 2) + '" y="' + (sy + h * .72) + '" text-anchor="middle" font-size="' + fs + '" class="schildtext">' + esc(text) + "</text></g>";
  }

  /* Kiste, Tasche, Koffer am Boden (Raum) – einfache Plattenkiste von vorn */
  function kiste(ort, ox, oy, n, an) {
    var w = 40, h = 30, top = oy - h, F = FARBEN[ort.oberflaeche] || FARBEN.eiche;
    var s = '<g class="fach klick kiste' + (an ? " an" : "") + '" data-loc="' + esc(ort.id) + '">';
    s += '<rect x="' + (ox + 1) + '" y="' + (top + 1.5) + '" width="' + w + '" height="' + h + '" rx=".6" fill="rgba(0,0,0,.35)" filter="url(#weich)"/>';
    s += '<rect x="' + ox + '" y="' + (top - 6) + '" width="' + w + '" height="8" fill="#151311"/>';
    s += '<rect x="' + ox + '" y="' + top + '" width="' + w + '" height="' + h + '" rx=".6" fill="' + F.holz + '" stroke="' + F.kante + '" stroke-width=".3"/>';
    s += '<rect x="' + (ox + w / 2 - 6) + '" y="' + (top + 4) + '" width="12" height="3" rx="1.5" fill="#1C1A18"/>';
    s += schild((ort.kuerzel ? ort.kuerzel + " · " : "") + n, ox, top, { w: w, h: h }, false);
    if (an) s += '<rect x="' + (ox - .5) + '" y="' + (top - 6.5) + '" width="' + (w + 1) + '" height="' + (h + 7) + '" fill="none" stroke="#E9B23F" stroke-width=".8" rx=".5"/>';
    s += '<rect class="hit" x="' + ox + '" y="' + (top - 6) + '" width="' + w + '" height="' + (h + 6) + '" fill="transparent"/></g>';
    return { svg: s, w: w, h: h + 6 };
  }

  window.MOPRZeichner = { regal: regal, kiste: kiste, geometrie: geometrie, FARBEN: FARBEN, esc: esc };
})();
