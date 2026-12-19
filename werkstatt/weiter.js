/* Alte Adresse getmopr.app/werkstatt → getmopr.app/app (19.12.2026). Parameter und Anker bleiben erhalten
   (z. B. ?neu=… oder die Rückkehr von Discogs ?oauth_token=…&oauth_verifier=…). */
location.replace("/app/" + location.search + location.hash);
