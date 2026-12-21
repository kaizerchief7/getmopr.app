-- =====================================================================================
-- ENTWURF #389 „Bestellt mit Teilmenge“ + Preis einmal – NICHT EINSPIELEN.
-- Stand 21.12.2026, Hilfs-Agent. Erst nach Go von Georges und Prüfung durch den Chat.
-- Ziel: so wenig neu wie möglich. Neu sind nur
--   1) Spalte konzert_leute.gemeldet_am (+ kleiner Trigger, der sie pflegt)
--   2) ein weiterer Wert 'teilweise' für konzerte.bestell_stand
--   3) drei Funktionen, damit „Bestellt“, „Nicht bekommen“ und „Bestellt zurück“ in EINEM Schritt laufen (atomar)
-- Keine neue Tabelle. Mehrere Besteller nacheinander: konzerte.besteller = wer gerade dran ist (bzw. zuletzt),
-- konzert_leute.gekauft_von + von bleiben je Person stehen → jeder Zettel und jede Abrechnung lässt sich ableiten.
-- =====================================================================================

-- 1) Reihenfolge der Meldung ----------------------------------------------------------
alter table public.konzert_leute add column if not exists gemeldet_am timestamptz;
comment on column public.konzert_leute.gemeldet_am is
  '#389: wann die Person „Bestellt mir eins mit“ gewählt hat – Reihenfolge bei Teil-Bestellung. Bleibt beim Zurücknehmen von „Bestellt“ erhalten.';

-- Altfälle: wer jetzt schon auf einem Zettel steht, wird nach der letzten Änderung eingereiht (beste vorhandene Näherung).
-- Gleichstand → Kürzel alphabetisch (das macht die Abfrage in der Funktion unten).
update public.konzert_leute
   set gemeldet_am = geaendert_am
 where karte = 'mit' and status in ('fix', 'geplant') and gemeldet_am is null;

-- Pflege im Trigger (gilt für jeden Schreibweg: Seite, App, Serverfunktion, Datenbank-Funktionen)
--  · wird „mit“ und hat noch keine Zeit → jetzt
--  · zieht sich selbst zurück (Nein/Vielleicht, Ticket-Angabe leer/„selbst“) oder hat selbst gekauft → Zeit weg
--  · bekommt ein Ticket vom Besteller (hab + gekauft_von gesetzt) → Zeit bleibt (für „Bestellt zurücknehmen“)
create or replace function public.konzert_leute_gemeldet() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.karte = 'mit' and new.status in ('fix', 'geplant') then
    if new.gemeldet_am is null then new.gemeldet_am := now(); end if;
  elsif new.status in ('nein', 'eventuell') or coalesce(new.karte, '') in ('', 'selbst')
        or (new.karte = 'hab' and new.gekauft_von is null) then
    new.gemeldet_am := null;
  end if;
  return new;
end $$;
drop trigger if exists konzert_leute_gemeldet on public.konzert_leute;
create trigger konzert_leute_gemeldet before insert or update on public.konzert_leute
  for each row execute function public.konzert_leute_gemeldet();

-- 2) Neuer Stand 'teilweise' = „Bestellt, aber noch nicht für alle“ ------------------------
--    offen → (Bestellt mit Teilmenge) → teilweise → (Ich bestell den Rest) → offen (neuer Besteller) → … → bestellt
alter table public.konzerte drop constraint if exists konzerte_bestell_stand_check;
alter table public.konzerte add constraint konzerte_bestell_stand_check
  check (bestell_stand in ('offen', 'bestellt', 'nicht', 'teilweise'));
comment on column public.konzerte.bestell_stand is
  'offen | bestellt | nicht (nicht bekommen) | teilweise (#389: ein Teil bestellt, Rest offen – „Ich bestell den Rest“)';

-- Hilfe: Gab es schon eine frühere Runde eines ANDEREN Bestellers? (Zeilen mit von = gekauft_von ≠ p_wer)
create or replace function public.konzert_fruehere_runde(p_konzert uuid, p_wer text) returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from public.konzert_leute
                  where konzert_id = p_konzert and karte = 'hab' and gekauft_von is not null
                    and von = gekauft_von and gekauft_von <> p_wer);
$$;

-- 3a) „Bestellt“ – ganz oder mit Teilmenge, in einem Schritt ---------------------------------
-- p_bekommen  null = alle auf dem Zettel (+ p_extra frei) → wie heute (alte App-/Web-Stände funktionieren weiter)
-- p_fuer      null = Vorschlag des Servers (Besteller zuerst, dann nach gemeldet_am; Begleitung nur zusammen;
--             passt jemand nicht mehr, kommt der Nächste, der noch passt). Sonst: die getauschte Liste aus der Vorschau.
-- p_preis     Preis je Ticket (optional). Wird auch der „Preis je Ticket“ des Bestellers (Preis-Befund #389).
-- p_listenpreis  true → konzerte.preis wird gleich mitgesetzt (Haken „Auch als Konzertpreis für alle“)
-- Antwort: { stand, bekommen: [..], offen: [..], frei } oder { fehler: code }
create or replace function public.konzert_bestellt(
  p_konzert uuid, p_wer text, p_bekommen int, p_fuer text[], p_extra int,
  p_preis numeric, p_listenpreis boolean, p_kauf_bei text, p_kauf_form text
) returns jsonb language plpgsql set search_path = public as $$
declare
  k public.konzerte; ich public.konzert_leute; r record;
  v_eigen int := 0;          -- Tickets, die der Besteller selbst noch braucht (mit Begleitung)
  v_bedarf int := 0;         -- alle auf dem Zettel zusammen
  v_frei int := 0; v_platz int; v_je numeric(8,2);
  v_bek text[] := '{}'; v_off text[] := '{}';
begin
  select * into k from public.konzerte where id = p_konzert for update;
  if not found then return jsonb_build_object('fehler', 'konzert_unbekannt'); end if;
  if k.besteller is distinct from p_wer then return jsonb_build_object('fehler', 'nur_besteller'); end if;
  if k.bestell_stand is distinct from 'offen' then return jsonb_build_object('fehler', 'schon_bestellt'); end if;
  perform 1 from public.konzert_leute where konzert_id = p_konzert for update;   -- Zettel sperren

  select * into ich from public.konzert_leute where konzert_id = p_konzert and kuerzel = p_wer;
  -- Besteller hat schon ein Ticket → braucht selbst keins (Randfall „Besteller hat schon Tickets“)
  if not found or ich.status in ('nein', 'eventuell') then v_eigen := 1;
  elsif ich.karte = 'hab' then v_eigen := 0;
  else v_eigen := greatest(1, ich.karten); end if;

  select v_eigen + coalesce(sum(greatest(1, karten)), 0) into v_bedarf
    from public.konzert_leute where konzert_id = p_konzert and kuerzel <> p_wer and karte = 'mit' and status in ('fix', 'geplant');
  if p_bekommen is null then p_bekommen := v_bedarf + greatest(coalesce(p_extra, 0), 0); end if;
  if p_bekommen < v_eigen then return jsonb_build_object('fehler', 'zu_wenig_fuer_dich'); end if;
  if p_bekommen > v_bedarf + 20 then return jsonb_build_object('fehler', 'zu_viele'); end if;
  v_platz := p_bekommen - v_eigen;

  -- Vergabe
  for r in select kuerzel, greatest(1, karten) as n from public.konzert_leute
            where konzert_id = p_konzert and kuerzel <> p_wer and karte = 'mit' and status in ('fix', 'geplant')
            order by gemeldet_am nulls last, kuerzel loop
    if (p_fuer is null and r.n <= v_platz) or (p_fuer is not null and r.kuerzel = any(p_fuer)) then
      v_bek := v_bek || r.kuerzel; v_platz := v_platz - r.n;
    else
      v_off := v_off || r.kuerzel;
    end if;
  end loop;
  if v_platz < 0 then return jsonb_build_object('fehler', 'fuer_passt_nicht'); end if;
  if p_fuer is not null and cardinality(v_bek) <> cardinality(p_fuer) then return jsonb_build_object('fehler', 'fuer_ungueltig'); end if;
  v_frei := v_platz;   -- übrig = mehr bekommen als nötig (oder Begleitung passte nicht) → frei beim Besteller

  v_je := coalesce(p_preis, ich.preis_je);
  update public.konzert_leute
     set status = 'fix', karte = 'hab', karten = greatest(1, karten), frei = 0, gekauft_von = p_wer, von = p_wer,
         betrag = case when v_je is null then null else round(v_je * greatest(1, karten), 2) end,
         bezahlt = false, bezahlt_gemeldet = false, kauf_bei = p_kauf_bei, kauf_form = p_kauf_form, geaendert_am = now()
   where konzert_id = p_konzert and kuerzel = any(v_bek);

  -- eigene Zeile des Bestellers
  if v_eigen > 0 then
    insert into public.konzert_leute (konzert_id, kuerzel, status, karte, karten, frei, gekauft_von, betrag, bezahlt, bezahlt_gemeldet, kauf_bei, kauf_form, preis_je, quelle, geaendert_am)
    values (p_konzert, p_wer, 'fix', 'hab', v_eigen + v_frei, v_frei, null, null, false, false, p_kauf_bei, p_kauf_form, p_preis, null, now())
    on conflict (konzert_id, kuerzel) do update
      set status = 'fix', karte = 'hab', karten = v_eigen + v_frei, frei = v_frei, gekauft_von = null, betrag = null,
          bezahlt = false, bezahlt_gemeldet = false, kauf_bei = p_kauf_bei, kauf_form = p_kauf_form,
          preis_je = coalesce(p_preis, public.konzert_leute.preis_je), quelle = null, geaendert_am = now();
  elsif v_frei > 0 then
    -- Besteller hatte schon ein Ticket: Übrige nur auf eine EIGENE Zeile (nicht auf ein Ticket, das ein anderer für ihn gekauft hat)
    if ich.gekauft_von is not null then return jsonb_build_object('fehler', 'frei_nicht_moeglich'); end if;
    update public.konzert_leute set karten = karten + v_frei, frei = frei + v_frei, geaendert_am = now()
     where konzert_id = p_konzert and kuerzel = p_wer;
  end if;

  -- Konzertpreis gleich mitsetzen (Haken) – der Besteller darf das immer
  if p_listenpreis and p_preis is not null then
    update public.konzerte set preis = replace(to_char(p_preis, 'FM99990.00'), '.', ',') || ' €' where id = p_konzert;
  end if;

  update public.konzerte
     set bestell_stand = case when cardinality(v_off) > 0 then 'teilweise' else 'bestellt' end,
         bestell_frist = case when cardinality(v_off) > 0 then null else bestell_frist end
   where id = p_konzert;
  return jsonb_build_object('stand', case when cardinality(v_off) > 0 then 'teilweise' else 'bestellt' end,
                            'bekommen', to_jsonb(v_bek), 'offen', to_jsonb(v_off), 'frei', v_frei);
end $$;

-- 3b) „Keine Tickets bekommen“ --------------------------------------------------------------
-- Erste Runde: wie heute (Stand 'nicht', alle auf dem Zettel wieder „Ticket offen“).
-- Spätere Runde (Rest): nur diese Runde scheitert → Stand zurück auf 'teilweise', die Offenen bleiben mit ihrem Platz in der Reihe.
create or replace function public.konzert_nicht_bekommen(p_konzert uuid, p_wer text) returns text
language plpgsql set search_path = public as $$
declare k public.konzerte;
begin
  select * into k from public.konzerte where id = p_konzert for update;
  if not found or k.besteller is distinct from p_wer or k.bestell_stand is distinct from 'offen' then return 'nur_besteller_vorher'; end if;
  if public.konzert_fruehere_runde(p_konzert, p_wer) then
    update public.konzerte set bestell_stand = 'teilweise', bestell_frist = null where id = p_konzert;
    return 'teilweise';
  end if;
  update public.konzerte set bestell_stand = 'nicht' where id = p_konzert;
  update public.konzert_leute set karte = '', geaendert_am = now()
   where konzert_id = p_konzert and karte = 'mit' and status in ('fix', 'geplant');
  return 'nicht';
end $$;

-- 3c) „Bestellt“ zurücknehmen (Versehen) – auch nach Teil-Bestellt, solange der Rest noch niemand übernommen hat --------
-- Nur die eigene Runde (von = gekauft_von = p_wer); nichts darf bezahlt oder gemeldet sein. Plätze in der Reihe bleiben.
create or replace function public.konzert_bestellt_zurueck(p_konzert uuid, p_wer text) returns text
language plpgsql set search_path = public as $$
declare k public.konzerte; ich public.konzert_leute; v_spaeter boolean;
begin
  select * into k from public.konzerte where id = p_konzert for update;
  if not found or k.besteller is distinct from p_wer or k.bestell_stand not in ('bestellt', 'teilweise') then return 'nur_besteller_nachher'; end if;
  perform 1 from public.konzert_leute where konzert_id = p_konzert for update;
  if exists (select 1 from public.konzert_leute where konzert_id = p_konzert and gekauft_von = p_wer and von = p_wer
              and karte = 'hab' and (bezahlt or bezahlt_gemeldet)) then return 'schon_bezahlt'; end if;
  v_spaeter := public.konzert_fruehere_runde(p_konzert, p_wer);
  update public.konzert_leute
     set karte = 'mit', gekauft_von = null, von = null, betrag = null, bezahlt = false, bezahlt_gemeldet = false,
         kauf_bei = null, kauf_form = null, geaendert_am = now()
   where konzert_id = p_konzert and gekauft_von = p_wer and von = p_wer and karte = 'hab';
  select * into ich from public.konzert_leute where konzert_id = p_konzert and kuerzel = p_wer;
  if found and ich.gekauft_von is null and ich.karte = 'hab' then
    -- Runde 1: wie heute Ticket-Angabe leer · Rest-Runde: der Rest-Besteller war selbst offen → wieder „mit“
    update public.konzert_leute set karte = case when v_spaeter then 'mit' else '' end,
           karten = greatest(1, karten - coalesce(frei, 0)), frei = 0, kauf_bei = null, kauf_form = null, geaendert_am = now()
     where konzert_id = p_konzert and kuerzel = p_wer;
  end if;
  update public.konzerte set bestell_stand = 'offen' where id = p_konzert;
  return 'ok';
end $$;

-- Rechte wie bei den anderen Konzert-Funktionen: nur die Serverfunktion (service_role)
revoke execute on function public.konzert_bestellt(uuid, text, int, text[], int, numeric, boolean, text, text) from public, anon, authenticated;
revoke execute on function public.konzert_nicht_bekommen(uuid, text) from public, anon, authenticated;
revoke execute on function public.konzert_bestellt_zurueck(uuid, text) from public, anon, authenticated;
revoke execute on function public.konzert_fruehere_runde(uuid, text) from public, anon, authenticated;
grant execute on function public.konzert_bestellt(uuid, text, int, text[], int, numeric, boolean, text, text) to service_role;
grant execute on function public.konzert_nicht_bekommen(uuid, text) to service_role;
grant execute on function public.konzert_bestellt_zurueck(uuid, text) to service_role;
grant execute on function public.konzert_fruehere_runde(uuid, text) to service_role;
notify pgrst, 'reload schema';

-- Nicht hier, sondern in der Serverfunktion „Konzerte“ (ohne SQL):
--  · rest_uebernehmen: update konzerte set besteller = wer, bestell_stand = 'offen', bestell_frist = :frist
--                      where id = :id and gruppe_id = :g and bestell_stand = 'teilweise'  (ein Befehl → nie zwei Rest-Besteller)
--  · teilnahme: „mit“ auch bei 'teilweise' erlaubt (stellt sich hinten an), bei 'bestellt' weiter gesperrt
--  · gekauft / mein_preis: Preis setzt preis_je des Käufers; Haken listenpreis → konzerte.preis (siehe konzept.md)
--  · laden: gemeldet_am für Zeilen mit karte = 'mit' mitschicken
-- Prüfen vor dem Einspielen: heißt die Prüfregel wirklich konzerte_bestell_stand_check? (\d public.konzerte)
