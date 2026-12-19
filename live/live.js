/* Beitreten über Einladungslink – getmopr.app/live/#e=<Token> (Konto Etappe 4, Zweig konto-web, nicht live)
   Ablauf (paket2-konto.md §4.1, SCHNITTSTELLE.md §4.1 + §9):
   einladung_ansehen (Gruppenname, vergebene Kürzel) → ohne Konto: Mail → einladung_mail (Freigabeliste, E1) → Code per Mail
   → angemeldet → Kürzel wählen (1–4 Großbuchstaben) + Name (freiwillig) → beitreten → weiter zur Konzertliste der Gruppe.
   Das Einladungs-Token steht nur im Link (#…, geht nicht an Server-Protokolle); die Anmelde-Sitzung nie in einer URL. */
(function () {
  "use strict";
  var t = KT.t;
  var app = document.getElementById("app");
  var S = { token: null, info: null, schritt: "lade", mail: "", fehler: "", hinweis: "", email: "", kuerzel: "", name: "", busy: false };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function busy(an) { S.busy = an; document.body.classList.toggle("busy", an); }
  function fehlerText(e) {
    if (!e) return t("a_fehler");
    if (e.code === "v21") return t("kommt_bald");
    if (e.code === "kein_konto") return t("a_kein_konto");
    if (e.j && e.code) return KT.fehlerText(e.code, e.j) + ".";
    return e.message || t("a_fehler");
  }

  function plakat() {
    var i = S.info;
    if (!i) return "";
    return '<div class="plakat"><span class="over">' + t("l_eingeladen") + "</span><b>" + esc(i.gruppe.name) + "</b>" +
      (i.gruppe.heimatstadt ? '<span class="sub">' + esc(i.gruppe.heimatstadt) + "</span>" : "") +
      (i.gueltig_bis ? '<span class="hint">' + esc(t("l_bis", { d: KT.datum(i.gueltig_bis) })) + "</span>" : "") + "</div>";
  }
  function render() {
    var h = '<div class="stack"><div><h1 class="brand">Konzerte</h1><div class="sub">' + t("l_titel") + "</div></div>";
    if (S.schritt === "lade") h += '<p class="hint">' + t("l_lade") + "</p>";
    else if (S.schritt === "kaputt") h += '<p class="kfehler" role="alert">' + esc(S.fehler || t("l_kaputt")) + "</p>";
    else {
      h += plakat();
      if (S.hinweis) h += '<div class="kinfo" role="status">' + esc(S.hinweis) + "</div>";
      if (S.schritt === "mail") {
        h += '<p style="margin:0">' + t("l_anmelden_text") + "</p>" +
          '<label class="fld"><span class="lbl">' + t("a_mail") + '</span><input id="mail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" maxlength="254" value="' + esc(S.mail) + '"></label>' +
          '<span class="hint">' + t("a_mail_hint") + "</span>" +
          '<button class="primary" type="button" data-act="code">' + t("a_code_schicken") + "</button>";
      } else if (S.schritt === "code") {
        h += '<p style="margin:0">' + esc(t("a_code_sub", { mail: S.mail })) + "</p>" +
          '<label class="fld"><span class="lbl">' + t("a_code") + '</span><input id="code" class="codein" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" maxlength="10" enterkeyhint="go"></label>' +
          '<button class="primary" type="button" data-act="login">' + t("a_anmelden") + "</button>";
      } else if (S.schritt === "kuerzel") {
        var res = S.info.kuerzel_reserviert;
        if (res) h += '<p class="ok" style="margin:0">' + esc(t("l_reserviert", { k: res })) + "</p>";
        else h += '<label class="fld"><span class="lbl">' + t("l_kuerzel") + '</span><input id="kuerzel" class="gross" maxlength="4" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" value="' + esc(S.kuerzel) + '"></label>' +
          '<span class="hint">' + esc(t("l_kuerzel_hint")) + (S.info.vergeben && S.info.vergeben.length ? " " + esc(t("l_vergeben", { l: S.info.vergeben.join(", ") })) : "") + "</span>";
        h += '<label class="fld"><span class="lbl">' + t("l_name") + '</span><input id="name" maxlength="16" autocomplete="nickname" enterkeyhint="done" value="' + esc(S.name) + '"></label>' +
          '<span class="hint">' + esc(t("l_name_hint")) + "</span>" +
          '<button class="primary" type="button" data-act="beitreten">' + t("l_beitreten") + "</button>";
      } else if (S.schritt === "schon") {
        h += '<p class="ok" style="margin:0">' + t("l_schon") + "</p>" +
          '<button class="primary" type="button" data-act="zurliste">' + t("l_zur_liste") + "</button>";
      }
      if (S.fehler) h += '<p class="kfehler" role="alert">' + esc(S.fehler) + "</p>";
      if (S.schritt === "code") h += '<div class="zeile"><button class="back" type="button" data-act="andere">' + t("a_andere") + '</button><button class="back" type="button" data-act="nochmal">' + t("a_nochmal") + "</button></div>";
      if ((S.schritt === "kuerzel" || S.schritt === "schon") && S.email) h += '<span class="hint">' + esc(t("g_angemeldet", { mail: S.email })) + '</span><button class="back" type="button" data-act="abmelden">' + t("l_nicht_du") + "</button>";
    }
    h += '</div><div class="fuss"><a href="../konzerte/datenschutz.html">' + t("datenschutz") + "</a></div>" +
      '<a class="mopr" href="https://getmopr.app/" target="_blank" rel="noopener"><span class="rec" aria-hidden="true"></span><span>powered by <b>MOPR</b></span></a>';
    app.innerHTML = h;
  }
  function fokus(id) { setTimeout(function () { var i = document.getElementById(id); if (i && !i.value) i.focus(); }, 50); }

  // Einladung lesen (mit Konto, falls angemeldet: dann sagt der Server auch „schon Mitglied“)
  function ansehen() {
    return KT.rufe("einladung_ansehen", { token: S.token }, { tokenOptional: true }).then(function (j) {
      S.info = j;
      return KT.sitzung().catch(function () { return null; }).then(function (s) {
        S.email = s && s.user ? s.user.email || "" : "";
        S.schritt = j.schon_mitglied ? "schon" : s ? "kuerzel" : "mail";
        render(); fokus(S.schritt === "mail" ? "mail" : "kuerzel");
      });
    }, function (e) { S.schritt = "kaputt"; S.fehler = fehlerText(e); render(); });
  }
  function weiter(gid) {
    try { sessionStorage.removeItem("live.einladung"); } catch (x) {}
    KT.merke("gruppe", gid);
    location.href = "/konzerte/#g=" + encodeURIComponent(gid);
  }

  var A = {
    code: function () {
      var m = (document.getElementById("mail").value || "").trim().toLowerCase();
      S.mail = m; S.fehler = "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)) { S.fehler = t("mail_ungueltig") + "."; render(); return; }
      busy(true);
      // E1 Registrierung geschlossen: die Einladung trägt die Mail in die Freigabeliste ein, dann darf das Konto entstehen
      KT.rufe("einladung_mail", { token: S.token, email: m }, { ohneKonto: true })
        .then(function () { return KT.mailCode(m, true); })
        .then(function () { busy(false); S.schritt = "code"; S.hinweis = t("a_gesendet"); render(); fokus("code"); },
          function (e) { busy(false); S.fehler = fehlerText(e); render(); });
    },
    nochmal: function () {
      S.fehler = ""; busy(true);
      KT.mailCode(S.mail, true).then(function () { busy(false); S.hinweis = t("a_gesendet"); render(); }, function (e) { busy(false); S.fehler = fehlerText(e); render(); });
    },
    andere: function () { S.schritt = "mail"; S.fehler = ""; S.hinweis = ""; render(); fokus("mail"); },
    login: function () {
      var c = (document.getElementById("code").value || "").replace(/\s/g, "");
      S.fehler = "";
      if (!/^\d{6,10}$/.test(c)) { S.fehler = t("a_code_falsch"); render(); return; }
      busy(true);
      KT.codePruefen(S.mail, c).then(function () { S.hinweis = ""; return ansehen(); })
        .then(function () { busy(false); }, function (e) { busy(false); S.fehler = fehlerText(e); render(); });
    },
    beitreten: function () {
      var res = S.info.kuerzel_reserviert, k = res || (document.getElementById("kuerzel").value || "").trim().toUpperCase();
      var n = (document.getElementById("name").value || "").replace(/\s+/g, " ").trim();
      S.kuerzel = res ? "" : k; S.name = n; S.fehler = "";
      if (!res) {
        if (!KT.KUERZEL_RE.test(k)) { S.fehler = t("kuerzel_ungueltig") + "."; render(); return; }
        if ((S.info.vergeben || []).indexOf(k) >= 0) { S.fehler = t("l_k_vergeben", { k: k }); render(); return; }
      }
      if (n && !/^[\p{L}\p{N} .'’-]{1,16}$/u.test(n)) { S.fehler = t("name_ungueltig") + "."; render(); return; }
      var body = { token: S.token };
      if (!res) body.kuerzel = k;
      if (n) body.mein_name = n;
      busy(true);
      KT.rufe("beitreten", body).then(function (r) {
        busy(false); S.hinweis = t("l_willkommen", { g: r.gruppe.name }); render();
        weiter(r.gruppe.id);
      }, function (e) {
        busy(false);
        if (e.code === "schon_mitglied" && e.j && e.j.gruppe_id) { weiter(e.j.gruppe_id); return; }
        if (e.code === "kuerzel_vergeben") { S.info.vergeben = (S.info.vergeben || []).concat([k]); S.fehler = t("l_k_vergeben", { k: k }); render(); return; }
        if (e.code === "konto_ungueltig" || e.code === "nur_konto") { S.schritt = "mail"; S.fehler = t("konto_ungueltig") + "."; render(); return; }
        S.fehler = fehlerText(e); render();
      });
    },
    // Schon Mitglied: „beitreten“ antwortet mit 409 schon_mitglied + gruppe_id (zählt keine Nutzung)
    zurliste: function () {
      busy(true);
      KT.rufe("beitreten", { token: S.token }).then(function (r) { busy(false); weiter(r.gruppe.id); }, function (e) {
        busy(false);
        if (e.j && e.j.gruppe_id) { weiter(e.j.gruppe_id); return; }
        location.href = "/konzerte/";
      });
    },
    abmelden: function () { busy(true); KT.abmelden().then(function () { busy(false); S.email = ""; S.schritt = "mail"; S.fehler = ""; S.hinweis = ""; render(); fokus("mail"); }); }
  };
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-act]");
    if (!el || S.busy) return;
    var fn = A[el.getAttribute("data-act")];
    if (fn) { e.preventDefault(); fn(el.dataset, el); }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || S.busy || !e.target) return;
    var m = { mail: "code", code: "login", kuerzel: "beitreten", name: "beitreten" }[e.target.id];
    if (m) { e.preventDefault(); A[m](); }
  });
  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "kuerzel") { var p = e.target.selectionStart; e.target.value = e.target.value.toUpperCase().replace(/[^A-ZÄÖÜ]/g, ""); try { e.target.setSelectionRange(p, p); } catch (x) {} }
  });

  // Wieder tippen = alte Fehlermeldung weg (Befund 13.12., z. B. „GW ist schon vergeben“ bleibt sonst stehen)
  KT.fehlerBeimTippen(function () { return S.schritt === "kaputt" ? null : S; }, ["mail", "code", "kuerzel", "name"]);

  // #365: Token einmal lesen und sofort aus der Adresszeile nehmen – wandert so nicht mit beim Teilen, in Lesezeichen
  // oder im Verlauf. Für ein Neuladen (z. B. iPhone lädt den Tab nach dem Mail-Code neu) nur in diesem Tab merken.
  var MERK = "live.einladung";
  var m = location.hash.match(/[#&]e=([A-Za-z0-9_-]{20,200})/), tok = m ? m[1] : null;
  if (tok) {
    try { sessionStorage.setItem(MERK, tok); } catch (x) {}
    var rest = location.hash.replace(/^#/, "").split("&").filter(function (p) { return p && !/^e=/.test(p); }).join("&");
    try { history.replaceState(history.state, "", location.pathname + location.search + (rest ? "#" + rest : "")); } catch (x) {}
  } else {
    try { tok = sessionStorage.getItem(MERK); } catch (x) {}
    if (tok && !/^[A-Za-z0-9_-]{20,200}$/.test(tok)) tok = null;
  }
  // Neuer Einladungslink im schon offenen Tab (nur das #… ändert sich, kein Neuladen) → frisch starten
  window.addEventListener("hashchange", function () { if (/[#&]e=/.test(location.hash)) location.reload(); });
  if (!tok) { S.schritt = "kaputt"; render(); return; }
  S.token = tok;
  render();
  ansehen();
})();
