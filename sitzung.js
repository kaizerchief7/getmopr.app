/* MOPR – eine Anmeldung für alles im Web (Paket „Ein Desktop“, 19.12.2026)
   Desktop (/app), Konzerte (/konzerte) und Beitreten (/live) teilen sich EINE Sitzung im Browser-Speicher: „mopr.auth“.
   Früher getrennt: „mopr.web.auth“ (Desktop/Werkstatt) und „mopr.konzerte.auth“ (Konzerte/Live).
   Übernahme: Ist „mopr.auth“ leer, wird beim Laden einmalig die vorhandene alte Sitzung übernommen (bei zwei alten die
   jüngere, nach expires_at). Danach werden die alten Schlüssel gelöscht – sonst käme eine abgemeldete Sitzung beim
   nächsten Laden zurück. Abmelden löscht die Sitzung überall (alle Seiten lesen denselben Schlüssel).
   Der PIN-Weg der Konzerte (konzerte.k / konzerte.me / konzerte.pin) wird hier nie angefasst.
   Nur Browser-Speicher (localStorage), nie in einer URL, keine Schlüssel im Code. */
(function () {
  "use strict";
  var KEY = "mopr.auth";
  var ALT = ["mopr.web.auth", "mopr.konzerte.auth"];

  function lies(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function weg(k) { try { localStorage.removeItem(k); } catch (e) {} }
  // Ablauf einer gespeicherten Sitzung (supabase-js speichert das Sitzungs-Objekt als JSON); -1 = unbrauchbar
  function ablauf(s) {
    try {
      var j = JSON.parse(s), x = j && (j.currentSession || j);
      return x && x.access_token ? Number(x.expires_at || 0) : -1;
    } catch (e) { return -1; }
  }

  function uebernehmen() {
    if (!lies(KEY)) {
      var beste = null, bz = -1;
      ALT.forEach(function (k) { var s = lies(k), z = s ? ablauf(s) : -1; if (z > bz) { beste = s; bz = z; } });
      if (beste) { try { localStorage.setItem(KEY, beste); } catch (e) { return; } }
    }
    ALT.forEach(function (k) { weg(k); weg(k + "-user"); weg(k + "-code-verifier"); });
  }

  /** Nach dem Abmelden: Sitzung vom Gerät nehmen. alles = auch die zwischengespeicherte Konzert-Liste der Gruppe
      (Desktop-Abmelden; die Konzerte-Seite räumt ihren eigenen Stand selbst auf). */
  function aufraeumen(alles) {
    [KEY].concat(ALT).forEach(function (k) { weg(k); weg(k + "-user"); weg(k + "-code-verifier"); });
    if (alles) { weg("konzerte.stand"); weg("konzerte.gruppen"); }
  }

  /** Meldet sich jemand in einem anderen Fenster/Reiter (oder im eingebetteten Konzerte-Rahmen) ab bzw. an? */
  function beobachten(beiAb, beiAn) {
    window.addEventListener("storage", function (e) {
      if (e.key !== KEY && e.key !== null) return;
      var da = !!lies(KEY);
      if (!da && beiAb) beiAb();
      if (da && e.key === KEY && !e.oldValue && beiAn) beiAn();
    });
  }

  uebernehmen();
  window.MOPRSitzung = { KEY: KEY, uebernehmen: uebernehmen, aufraeumen: aufraeumen, beobachten: beobachten, da: function () { return !!lies(KEY); } };
})();
