/* Konzerte – Konto (Etappe 4, Zweig konto-web, Stand 13.12.2026; eine Anmeldung mit dem Desktop seit 19.12.)
   Gemeinsamer Kern für getmopr.app/konzerte und getmopr.app/live (Beitreten):
   Anmelden per E-Mail-Code (supabase-js, wie der Desktop /app), Aufrufe der Serverfunktion „Konzerte“ v22
   im Konto-Weg (Authorization: Bearer <Sitzung> + x-gruppe-id), Texte Deutsch/Englisch.
   Regeln: paket2-konto.md §2.6 (im Web NUR E-Mail-Code, kein Apple – E5), §3.2 (Verknüpfen), §4.1 (Beitreten).
   Vertrag: mopr/supabase/functions/konzerte/SCHNITTSTELLE.md.
   Sicherheit: nur der öffentliche publishable-Schlüssel (steht so auch im Desktop-Code), supabase-js als feste
   Version vom eigenen Server mit Prüfsumme (SRI), Sitzung nur im Browser-Speicher (localStorage), nie in einer URL.
   Wird erst geladen, wenn jemand angemeldet ist oder sich anmelden will – der alte PIN-Weg bleibt unberührt. */
(function () {
  "use strict";

  var URL_SB = "https://nazewbepsrjmvpkycymg.supabase.co";
  var KEY_SB = "sb_publishable_LmplLiX7PI3s5lvzhEL0xw_jw5P-pjt";   // öffentlich (wie /app/app.js) – Schutz über Konto + Serverfunktion
  var FN = URL_SB + "/functions/v1/Konzerte";
  // supabase-js 2.119.0 = dieselbe Datei wie /app/vendor/supabase.js (Desktop), hier mit Versionsnummer im Namen,
  // damit ein Update am Desktop die Prüfsumme nicht bricht.
  var SB_SRC = "/konzerte/vendor/supabase-2.119.0.js";
  var SB_SRI = "sha384-uteMfOloLDGt042uDz+xHGF3ym63/WQ6rFq7murQRG8Ih7QrXGEGNtWd8688sb4O";
  // Eine Anmeldung (Paket „Ein Desktop“, 19.12.): Desktop, Konzerte und Beitreten teilen sich die Sitzung „mopr.auth“.
  // Übernahme der alten Sitzungen („mopr.konzerte.auth“ / „mopr.web.auth“) macht /sitzung.js beim Laden; falls die Datei
  // (z. B. wegen einer zwischengespeicherten alten Seite) fehlt, übernimmt diese Zeile hier dasselbe in Kurzform.
  var SPEICHER = "mopr.auth";
  if (!window.MOPRSitzung) {
    try {
      if (!localStorage.getItem(SPEICHER)) { var alt = localStorage.getItem("mopr.konzerte.auth") || localStorage.getItem("mopr.web.auth"); if (alt) localStorage.setItem(SPEICHER, alt); }
      localStorage.removeItem("mopr.konzerte.auth"); localStorage.removeItem("mopr.web.auth");
    } catch (e) {}
  }

  // ------------------------------------------------------------ Texte (alle neuen Texte Deutsch + Englisch)
  // Szene-Wörter laut konzerte.md bleiben Englisch; Gruppennamen werden nie übersetzt.
  var T = {
    de: {
      // Fehler-Codes der Serverfunktion (SCHNITTSTELLE.md §3.1)
      konto_ungueltig: "Anmeldung abgelaufen – bitte neu anmelden",
      nur_konto: "Dafür bitte mit deinem MOPR-Konto anmelden",
      anmelden: "Bitte mit deinem MOPR-Konto anmelden",
      kein_mitglied: "Du bist nicht (mehr) in dieser Gruppe",
      gruppe_geloescht: "Diese Gruppe wurde gelöscht",
      nur_admin: "Das dürfen nur Admins der Gruppe",
      link_unvollstaendig: "Der Gruppen-Link fehlt – bitte die Seite über den Link aus der Gruppe öffnen",
      link_ungueltig: "Der Gruppen-Link stimmt nicht",
      pin_fehlt: "Bitte Kürzel und PIN eingeben",
      pin_falsch: "PIN falsch",
      pin_gesperrt: "Zu viele falsche Versuche – bitte in 15 Minuten nochmal",
      pin_nicht_gesetzt: "Für dieses Kürzel gibt es keine PIN – bitte einen Admin um eine persönliche Einladung",
      kuerzel_unbekannt: "Unbekanntes Kürzel",
      kuerzel_verknuepft: "Dieses Kürzel ist schon mit einem MOPR-Konto gesichert – bitte anmelden",
      kuerzel_ungueltig: "Kürzel: 1–4 Großbuchstaben, z. B. MK",
      kuerzel_vergeben: "Dieses Kürzel ist schon vergeben – bitte ein anderes",
      kuerzel_nicht_reservierbar: "Dieses Kürzel gibt es in der Gruppe nicht oder es hat schon ein Konto",
      schon_mitglied: "Du bist schon in dieser Gruppe",
      name_ungueltig: "Name: nur Buchstaben, Zahlen, Leerzeichen, Punkt, Bindestrich",
      mail_ungueltig: "Bitte eine gültige E-Mail-Adresse eingeben",
      zu_viele_einladungen: "Zu viele offene Einladungen – bitte alte zurückziehen",
      zu_viele_freigaben: "Dafür sind schon genug E-Mail-Adressen freigegeben – bitte einen Admin fragen",
      einladung_ungueltig: "Diese Einladung gibt es nicht – bitte den ganzen Link öffnen",
      einladung_abgelaufen: "Diese Einladung ist abgelaufen – bitte um einen neuen Link",
      einladung_widerrufen: "Diese Einladung wurde zurückgezogen – bitte um einen neuen Link",
      einladung_voll: "Diese Einladung wurde schon zu oft benutzt – bitte um einen neuen Link",
      einladung_unbekannt: "Einladung nicht gefunden",
      bitte_nochmal: "Gerade viel los – bitte nochmal tippen",
      letzter_admin: "Die Gruppe braucht mindestens einen Admin",
      ohne_konto: "Admin kann nur werden, wer ein MOPR-Konto hat",
      mitglied_unbekannt: "Dieses Kürzel gibt es in der Gruppe nicht",
      gruppe_fehlt: "Bitte eine Gruppe wählen",
      spaeter_nochmal: "Hat nicht geklappt – bitte später nochmal",
      netz: "Gerade keine Verbindung – bitte nochmal versuchen",
      kommt_bald: "Kommt bald – die Anmeldung mit E-Mail ist noch nicht freigeschaltet.",
      // Anmelden
      a_titel: "Anmelden",
      a_sub: "Mit deinem MOPR-Konto – Code per Mail, kein Passwort.",
      a_mail: "E-Mail",
      a_mail_hint: "Dieselbe E-Mail wie bei MOPR bzw. TestFlight.",
      a_code_schicken: "Code schicken",
      a_code_titel: "Code eingeben",
      a_code_sub: "Der Code ist an {mail} unterwegs. Schau auch im Spam nach.",
      a_code: "Code aus der Mail",
      a_anmelden: "Anmelden",
      a_nochmal: "Code nochmal schicken",
      a_andere: "‹ Andere E-Mail",
      a_gesendet: "Code ist unterwegs.",
      a_kein_konto: "Zu dieser E-Mail gibt es noch kein MOPR-Konto.",
      a_kein_konto_hint: "Öffne den Einladungslink deiner Gruppe – oder sichere zuerst dein Kürzel mit der PIN („Mit E-Mail sichern“).",
      a_code_falsch: "Der Code stimmt nicht oder ist abgelaufen.",
      a_warten: "Bitte einen Moment warten und dann nochmal versuchen.",
      a_fehler: "Das hat nicht geklappt – bitte nochmal versuchen.",
      a_zurueck: "‹ Zurück",
      a_hallo: "Hallo {k}!",
      // Gruppen
      g_titel: "Deine Gruppen",
      g_sub: "Antippen zum Wechseln",
      g_aktuell: "aktuell",
      g_admin: "Admin",
      g_keine: "Dein Konto ist noch in keiner Konzert-Gruppe.",
      g_keine_hint: "Öffne den Einladungslink, den du von deiner Gruppe bekommen hast.",
      g_gruenden: "Eine neue Gruppe gründen geht in der App MOPR Live.",
      g_keine_desktop: "Du nutzt die Konzertliste bisher mit Kürzel und PIN? Öffne sie auf dem Handy (getmopr.app/konzerte) und tippe „Einmal sichern“ – mit derselben E-Mail wie hier. Danach ist sie auch im Desktop da.",
      g_abmelden: "Abmelden",
      g_angemeldet: "Angemeldet als {mail}",
      g_wechseln: "Gruppe wechseln",
      g_gewechselt: "Gruppe: {g}",
      // Sichern (Übergang, paket2-konto.md §3.2)
      s_streifen: "<b>Einmal sichern</b> – danach keine PIN mehr",
      s_spaeter: "Später",
      s_titel: "Mit E-Mail sichern",
      s_text: "Einmal sichern – danach keine PIN mehr. Du meldest dich dann mit einem Code per Mail an, auch auf anderen Geräten.",
      s_kuerzel: "Dein Kürzel",
      s_mail_hint: "Nimm dieselbe E-Mail wie bei MOPR bzw. TestFlight, falls du die schon nutzt – sonst hast du zwei Konten.",
      s_fertig: "Gesichert ✓",
      s_fertig_text: "{k} gehört jetzt zu deinem MOPR-Konto. Ab jetzt keine PIN mehr. Auf einem anderen Gerät: „Anmelden“ mit derselben E-Mail.",
      s_zur_liste: "Zur Konzertliste",
      s_schon_anderes: "Dein Konto ist schon mit {k} verknüpft.",
      s_gesichert_hint: "Schon mit E-Mail gesichert?",
      s_k_gesichert: "{k} ist mit einem MOPR-Konto gesichert – bitte anmelden.",
      // Meins
      m_konto: "MOPR-Konto",
      m_sichern_hint: "Einmal sichern – danach keine PIN mehr. Danach geht es auch auf anderen Geräten ohne PIN.",
      m_gruppe: "Gruppe",
      m_verwalten: "Mitglieder & Einladungen ›",
      m_loeschen_hint: "Konto löschen: in der App MOPR bzw. MOPR Live unter Einstellungen – oder Mail an hello@getmopr.app.",
      m_du_bist: "Du bist {k}",
      // Admin (E3: nur Admins laden ein)
      ad_titel: "Gruppe verwalten",
      ad_einladen: "Einladen",
      ad_einladen_hint: "Ein Link für alle: 30 Tage gültig, bis zu 50 Leute. Wer ihn öffnet, meldet sich an und wählt sein Kürzel.",
      ad_link_neu: "Einladungslink erstellen",
      ad_link_da: "Neuer Einladungslink",
      ad_teilen_text: "Komm in unsere Konzertliste „{g}“ – Link antippen, anmelden, Kürzel wählen:",
      ad_pers_text: "Dein persönlicher Link für unsere Konzertliste „{g}“ – dein Kürzel {k} ist schon reserviert:",
      ad_offen: "Offene Einladungen",
      ad_keine: "Keine offenen Einladungen.",
      ad_link_vom: "Link vom {d}",
      ad_link_pers: "Persönlich für {k}",
      ad_genutzt: "{n} von {m} genutzt · bis {d}",
      ad_zurueckziehen: "Zurückziehen",
      ad_zurueck_frage: "Einladung zurückziehen? Der Link geht dann nicht mehr.",
      ad_zurueck_ok: "Zurückgezogen.",
      ad_mitglieder: "Mitglieder",
      ad_st_admin: "Admin",
      ad_st_konto: "mit Konto",
      ad_st_pin: "noch mit PIN",
      ad_st_ohne: "ohne Konto",
      ad_admin_machen: "Admin machen",
      ad_admin_frage: "{k} zum Admin machen? Admins dürfen einladen und Mitglieder verwalten.",
      ad_admin_ok: "{k} ist jetzt Admin.",
      ad_pers: "Einladen",
      ad_app_hint: "Gruppe gründen oder löschen geht in der App MOPR Live.",
      ad_neu_ok: "Link erstellt – jetzt teilen.",
      ad_teilen: "Teilen",
      // Beitreten (getmopr.app/live)
      l_titel: "Einladung",
      l_eingeladen: "Du bist eingeladen in",
      l_bis: "Link gültig bis {d}",
      l_kaputt: "Dieser Link ist unvollständig. Bitte den ganzen Link aus der Nachricht öffnen.",
      l_anmelden_text: "Melde dich mit deiner E-Mail an – du bekommst einen Code per Mail.",
      l_kuerzel: "Dein Kürzel",
      l_kuerzel_hint: "1–4 Großbuchstaben, z. B. MK. So stehst du in der Liste.",
      l_vergeben: "Schon vergeben: {l}",
      l_reserviert: "Für dich reserviert: {k}",
      l_name: "Dein Name (freiwillig)",
      l_name_hint: "Vorname oder Spitzname – steht in Sätzen wie „Andi, bestell mir eins mit“.",
      l_beitreten: "Beitreten",
      l_schon: "Du bist schon in dieser Gruppe.",
      l_zur_liste: "Zur Konzertliste",
      l_nicht_du: "Nicht du? Abmelden",
      l_lade: "Lade …",
      l_willkommen: "Willkommen in „{g}“!",
      l_k_vergeben: "{k} ist schon vergeben – bitte ein anderes.",
      datenschutz: "Datenschutz",
      a_mit_konto: "Mit MOPR-Konto?",
      du: "du",
      zurueck_alle: "‹ Alle"
    },
    en: {
      konto_ungueltig: "Session expired – please sign in again",
      nur_konto: "Please sign in with your MOPR account",
      anmelden: "Please sign in with your MOPR account",
      kein_mitglied: "You're not (or no longer) in this group",
      gruppe_geloescht: "This group was deleted",
      nur_admin: "Only group admins can do that",
      link_unvollstaendig: "The group link is missing – please open the page via the link from your group",
      link_ungueltig: "The group link is wrong",
      pin_fehlt: "Please enter initials and PIN",
      pin_falsch: "Wrong PIN",
      pin_gesperrt: "Too many wrong attempts – please try again in 15 minutes",
      pin_nicht_gesetzt: "These initials have no PIN – please ask an admin for a personal invite",
      kuerzel_unbekannt: "Unknown initials",
      kuerzel_verknuepft: "These initials are already secured with a MOPR account – please sign in",
      kuerzel_ungueltig: "Initials: 1–4 capital letters, e.g. MK",
      kuerzel_vergeben: "These initials are taken – please pick others",
      kuerzel_nicht_reservierbar: "These initials don't exist in the group or already have an account",
      schon_mitglied: "You're already in this group",
      name_ungueltig: "Name: letters, digits, spaces, dot and hyphen only",
      mail_ungueltig: "Please enter a valid email address",
      zu_viele_einladungen: "Too many open invites – please revoke old ones",
      zu_viele_freigaben: "Enough email addresses have been approved for this – please ask an admin",
      einladung_ungueltig: "This invite doesn't exist – please open the full link",
      einladung_abgelaufen: "This invite has expired – please ask for a new link",
      einladung_widerrufen: "This invite was revoked – please ask for a new link",
      einladung_voll: "This invite has been used up – please ask for a new link",
      einladung_unbekannt: "Invite not found",
      bitte_nochmal: "Busy right now – please tap again",
      letzter_admin: "The group needs at least one admin",
      ohne_konto: "Only members with a MOPR account can become admins",
      mitglied_unbekannt: "These initials don't exist in the group",
      gruppe_fehlt: "Please choose a group",
      spaeter_nochmal: "That didn't work – please try again later",
      netz: "No connection right now – please try again",
      kommt_bald: "Coming soon – email sign-in isn't switched on yet.",
      a_titel: "Sign in",
      a_sub: "With your MOPR account – code by email, no password.",
      a_mail: "Email",
      a_mail_hint: "The same email you use for MOPR or TestFlight.",
      a_code_schicken: "Send code",
      a_code_titel: "Enter code",
      a_code_sub: "The code is on its way to {mail}. Check your spam folder too.",
      a_code: "Code from the email",
      a_anmelden: "Sign in",
      a_nochmal: "Resend code",
      a_andere: "‹ Different email",
      a_gesendet: "Code sent.",
      a_kein_konto: "There's no MOPR account for this email yet.",
      a_kein_konto_hint: "Open your group's invite link – or first secure your initials with your PIN (“Secure with email”).",
      a_code_falsch: "The code is wrong or has expired.",
      a_warten: "Please wait a moment and try again.",
      a_fehler: "That didn't work – please try again.",
      a_zurueck: "‹ Back",
      a_hallo: "Hi {k}!",
      g_titel: "Your groups",
      g_sub: "Tap to switch",
      g_aktuell: "current",
      g_admin: "Admin",
      g_keine: "Your account isn't in a concert group yet.",
      g_keine_hint: "Open the invite link you got from your group.",
      g_gruenden: "To start a new group, use the MOPR Live app.",
      g_keine_desktop: "Using the concert list with initials and PIN so far? Open it on your phone (getmopr.app/konzerte) and tap “Secure once” – with the same email as here. After that it shows up on the desktop too.",
      g_abmelden: "Sign out",
      g_angemeldet: "Signed in as {mail}",
      g_wechseln: "Switch group",
      g_gewechselt: "Group: {g}",
      s_streifen: "<b>Secure once</b> – no more PIN after that",
      s_spaeter: "Later",
      s_titel: "Secure with email",
      s_text: "Secure once – no more PIN after that. From then on you sign in with a code by email, on other devices too.",
      s_kuerzel: "Your initials",
      s_mail_hint: "Use the same email as for MOPR or TestFlight if you already use it – otherwise you'll end up with two accounts.",
      s_fertig: "Secured ✓",
      s_fertig_text: "{k} now belongs to your MOPR account. No more PIN from now on. On another device: “Sign in” with the same email.",
      s_zur_liste: "To the concert list",
      s_schon_anderes: "Your account is already linked to {k}.",
      s_gesichert_hint: "Already secured with email?",
      s_k_gesichert: "{k} is secured with a MOPR account – please sign in.",
      m_konto: "MOPR account",
      m_sichern_hint: "Secure once – no more PIN after that, on other devices too.",
      m_gruppe: "Group",
      m_verwalten: "Members & invites ›",
      m_loeschen_hint: "Delete account: in the MOPR or MOPR Live app under Settings – or email hello@getmopr.app.",
      m_du_bist: "You are {k}",
      ad_titel: "Manage group",
      ad_einladen: "Invite",
      ad_einladen_hint: "One link for everyone: valid for 30 days, up to 50 people. Whoever opens it signs in and picks their initials.",
      ad_link_neu: "Create invite link",
      ad_link_da: "New invite link",
      ad_teilen_text: "Join our concert list “{g}” – tap the link, sign in, pick your initials:",
      ad_pers_text: "Your personal link to our concert list “{g}” – your initials {k} are already reserved:",
      ad_offen: "Open invites",
      ad_keine: "No open invites.",
      ad_link_vom: "Link from {d}",
      ad_link_pers: "Personal for {k}",
      ad_genutzt: "{n} of {m} used · until {d}",
      ad_zurueckziehen: "Revoke",
      ad_zurueck_frage: "Revoke this invite? The link will stop working.",
      ad_zurueck_ok: "Revoked.",
      ad_mitglieder: "Members",
      ad_st_admin: "Admin",
      ad_st_konto: "with account",
      ad_st_pin: "still on PIN",
      ad_st_ohne: "no account",
      ad_admin_machen: "Make admin",
      ad_admin_frage: "Make {k} an admin? Admins can invite people and manage members.",
      ad_admin_ok: "{k} is now an admin.",
      ad_pers: "Invite",
      ad_app_hint: "To start or delete a group, use the MOPR Live app.",
      ad_neu_ok: "Link created – share it now.",
      ad_teilen: "Share",
      l_titel: "Invitation",
      l_eingeladen: "You're invited to",
      l_bis: "Link valid until {d}",
      l_kaputt: "This link is incomplete. Please open the full link from the message.",
      l_anmelden_text: "Sign in with your email – you'll get a code by email.",
      l_kuerzel: "Your initials",
      l_kuerzel_hint: "1–4 capital letters, e.g. MK. That's how you show up in the list.",
      l_vergeben: "Already taken: {l}",
      l_reserviert: "Reserved for you: {k}",
      l_name: "Your name (optional)",
      l_name_hint: "First name or nickname – used in sentences like “Andi, get me one too”.",
      l_beitreten: "Join",
      l_schon: "You're already in this group.",
      l_zur_liste: "Open the concert list",
      l_nicht_du: "Not you? Sign out",
      l_lade: "Loading …",
      l_willkommen: "Welcome to “{g}”!",
      l_k_vergeben: "{k} is taken – please pick others.",
      datenschutz: "Privacy",
      a_mit_konto: "Got a MOPR account?",
      du: "you",
      zurueck_alle: "‹ All"
    }
  };
  var MON = { de: ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"], en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] };

  // Sprache: nach Gruppe (sprache), solange keine Gruppe bekannt ist nach Browser
  var browserLang = /^de\b/i.test((navigator.languages && navigator.languages[0]) || navigator.language || "de") ? "de" : "en";
  var lang = browserLang;
  function t(k, v) {
    var s = (T[lang] && T[lang][k]) || T.de[k] || k;
    if (v) s = s.replace(/\{(\w+)\}/g, function (_, n) { return v[n] == null ? "" : String(v[n]); });
    return s;
  }
  function datum(iso) { var d = new Date(iso); if (isNaN(d)) return ""; return lang === "en" ? MON.en[d.getMonth()] + " " + d.getDate() : d.getDate() + ". " + MON.de[d.getMonth()]; }

  // ------------------------------------------------------------ supabase-js nur bei Bedarf laden (mit Prüfsumme)
  var sbP = null, sbClient = null;
  function sb() {
    if (sbP) return sbP;
    sbP = new Promise(function (ok, nein) {
      function bauen() {
        try {
          sbClient = window.supabase.createClient(URL_SB, KEY_SB, {
            auth: { persistSession: true, storageKey: SPEICHER, autoRefreshToken: true, detectSessionInUrl: false }
          });
          ok(sbClient);
        } catch (e) { nein(e); }
      }
      if (window.supabase && window.supabase.createClient) { bauen(); return; }
      var s = document.createElement("script");
      s.src = SB_SRC; s.integrity = SB_SRI; s.crossOrigin = "anonymous"; s.async = true;
      s.onload = bauen;
      s.onerror = function () { sbP = null; nein(Object.assign(new Error(t("netz")), { code: "netz" })); };
      document.head.appendChild(s);
    });
    return sbP;
  }

  /** Liegt auf diesem Gerät eine Sitzung? (ohne supabase-js zu laden) */
  function sitzungDa() { try { return !!localStorage.getItem(SPEICHER); } catch (e) { return false; } }

  function sitzung() {
    return sb().then(function (c) { return c.auth.getSession(); }).then(function (r) { return (r && r.data && r.data.session) || null; });
  }
  function token() { return sitzung().then(function (s) { return s ? s.access_token : null; }); }
  function email() { return sitzung().then(function (s) { return s && s.user ? s.user.email || "" : ""; }); }

  /** Auth-Fehler (supabase-js) → verständlicher Text + Code */
  function authFehler(e, schritt) {
    var m = String((e && (e.message || e.msg)) || ""), code = (e && e.code) || "";
    var f = new Error(t("a_fehler")); f.code = "auth";
    if (/not allowed|signup|signups|user not found|otp_disabled/i.test(m + " " + code)) { f.code = "kein_konto"; f.message = t("a_kein_konto"); }
    else if (schritt === "code" && /expired|invalid|otp/i.test(m + " " + code)) { f.code = "code_falsch"; f.message = t("a_code_falsch"); }
    else if (/rate|seconds|too many|429/i.test(m + " " + code) || (e && e.status === 429)) { f.code = "warten"; f.message = t("a_warten"); }
    else if (/fetch|network|failed/i.test(m)) { f.code = "netz"; f.message = t("netz"); }
    return f;
  }

  /** Code per Mail. neu = Konto darf angelegt werden (nach mail_freigeben / einladung_mail, Freigabeliste E1). */
  function mailCode(adresse, neu) {
    return sb().then(function (c) {
      return c.auth.signInWithOtp({ email: adresse, options: { shouldCreateUser: !!neu } });
    }).then(function (r) { if (r && r.error) throw authFehler(r.error, "mail"); return true; }, function (e) { throw e.code ? e : authFehler(e, "mail"); });
  }
  function codePruefen(adresse, code) {
    return sb().then(function (c) {
      return c.auth.verifyOtp({ email: adresse, token: String(code || "").replace(/\s/g, ""), type: "email" });
    }).then(function (r) { if (r && r.error) throw authFehler(r.error, "code"); return r.data && r.data.session; }, function (e) { throw e.code ? e : authFehler(e, "code"); });
  }
  function abmelden() {
    return sb().then(function (c) { return c.auth.signOut({ scope: "local" }); }).catch(function () {})
      .then(function () {
        // Abmelden = überall abmelden (Desktop, Konzerte, Beitreten lesen denselben Schlüssel)
        try { localStorage.removeItem(SPEICHER); } catch (e) {}
        if (window.MOPRSitzung) window.MOPRSitzung.aufraeumen(false);
      });
  }

  // ------------------------------------------------------------ Serverfunktion im Konto-Weg
  /** Fehler der Serverfunktion als Error mit status, code, text, j (ganzer Körper für Zusatzfelder) */
  function serverFehler(status, j) {
    var code = (j && j.code) || "";
    var e = new Error(fehlerText(code, j));
    e.status = status; e.code = code; e.grund = (j && j.grund) || code; e.j = j || {};
    // v21 kennt die neuen Aktionen nicht: 400 „Unbekannte Aktion“ ohne Code bzw. 401 „Link unvollständig“ ohne Code
    if (!code && (status === 400 || status === 401)) { e.code = "v21"; e.message = t("kommt_bald"); }
    return e;
  }
  function fehlerText(code, j) {
    if (code && (T.de[code])) return t(code);
    if (code === "db" || code === "serverfehler" || code === "einstellungen") return t("spaeter_nochmal");
    if (lang === "de" && j && (j.text || j.fehler)) return j.text || j.fehler;
    return t("spaeter_nochmal");
  }
  function netzFehler() { var e = new Error(t("netz")); e.code = "netz"; e.status = 0; return e; }

  /**
   * POST an „Konzerte“ mit Sitzung. o.gruppe = x-gruppe-id, o.schluessel = x-gruppe (alter Gruppen-Schlüssel, nur konto_verknuepfen),
   * o.ohneKonto = ohne Authorization (einladung_ansehen/einladung_mail ohne Anmeldung).
   * 401 konto_ungueltig → einmal Sitzung erneuern und wiederholen.
   */
  function rufe(action, body, o) {
    o = o || {};
    function los(tok, zweiter) {
      var h = { "content-type": "application/json" };
      if (tok) h.authorization = "Bearer " + tok;
      if (o.gruppe) h["x-gruppe-id"] = o.gruppe;
      if (o.schluessel) h["x-gruppe"] = o.schluessel;
      return fetch(o.fn || FN, { method: "POST", headers: h, body: JSON.stringify(Object.assign({ action: action }, body || {})) })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) {
            if (r.ok) return j;
            var e = serverFehler(r.status, j);
            if (e.code === "konto_ungueltig" && tok && !zweiter) {
              return sb().then(function (c) { return c.auth.refreshSession(); }).then(function (x) {
                var neu = x && x.data && x.data.session ? x.data.session.access_token : null;
                if (!neu) throw e;
                return los(neu, true);
              }, function () { throw e; });
            }
            throw e;
          });
        }, function (err) { if (err && err.status !== undefined) throw err; throw netzFehler(); });
    }
    if (o.ohneKonto) return los(null);
    if (o.tokenOptional && !sitzungDa()) return los(null);
    return token().then(function (tok) {
      if (!tok && !o.tokenOptional) { var e = new Error(t("nur_konto")); e.code = "nur_konto"; e.status = 401; throw e; }
      return los(tok);
    });
  }

  /** Läuft schon v22? Ohne Konto: v22 antwortet auf meine_gruppen mit Code „nur_konto“, v21 ohne Code. Je Sitzung gemerkt. */
  function v22() {
    try { var m = sessionStorage.getItem("konzerte.v22"); if (m) return Promise.resolve(m === "1"); } catch (e) {}
    return fetch(FN, { method: "POST", headers: { "content-type": "application/json" }, body: '{"action":"meine_gruppen"}' })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (j) { var ja = !!(j && j.code); try { sessionStorage.setItem("konzerte.v22", ja ? "1" : "0"); } catch (e) {} return ja; }, function () { return false; });
  }

  // Gruppen-Auswahl auf diesem Gerät merken (zuletzt genutzte Gruppe, Liste für den Kopf)
  function merke(k, v) { try { if (v === null) localStorage.removeItem("konzerte." + k); else localStorage.setItem("konzerte." + k, v); } catch (e) {} }
  function lies(k) { try { return localStorage.getItem("konzerte." + k); } catch (e) { return null; } }

  /** Befund 13.12. (Bilder 03/11): Sobald wieder getippt wird, verschwindet die alte Fehlermeldung (.kfehler) – ohne die Seite neu
      zu zeichnen, damit Fokus und Cursor im Feld bleiben. zustand() liefert das Objekt mit .fehler, felder = IDs der Eingabefelder. */
  function fehlerBeimTippen(zustand, felder) {
    document.addEventListener("input", function (e) {
      var z = zustand();
      if (!e.target || felder.indexOf(e.target.id) < 0 || !z || !z.fehler) return;
      z.fehler = "";
      var alt = document.querySelectorAll("#app .kfehler");
      for (var i = 0; i < alt.length; i++) alt[i].parentNode.removeChild(alt[i]);
    });
  }

  window.KT = {
    FN: FN,
    t: t, datum: datum,
    get lang() { return lang; },
    setLang: function (l) { lang = l === "en" ? "en" : l === "de" ? "de" : browserLang; document.documentElement.lang = lang; },
    sb: sb, sitzungDa: sitzungDa, sitzung: sitzung, token: token, email: email,
    mailCode: mailCode, codePruefen: codePruefen, abmelden: abmelden,
    rufe: rufe, v22: v22, fehlerText: fehlerText,
    merke: merke, lies: lies, fehlerBeimTippen: fehlerBeimTippen,
    KUERZEL_RE: /^[A-ZÄÖÜ]{1,4}$/
  };
})();
