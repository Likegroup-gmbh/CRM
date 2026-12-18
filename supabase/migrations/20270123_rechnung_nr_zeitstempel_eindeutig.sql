-- Rechnungsname ist ein Zeitstempel („Rechnung-1797504773493“, Contracting
-- „CTR-…“). Gleichzeitig angelegte Rechnungen dürfen nicht denselben Namen
-- bekommen: der Trigger zählt einen vergebenen Zeitstempel hoch, der Index
-- verhindert Dubletten hart.

begin;

create or replace function public.rechnung_nr_zeitstempel_eindeutig()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_ms bigint;
begin
  if new.rechnung_nr is null or btrim(new.rechnung_nr) = '' then
    v_prefix := case when new.rechnungstyp = 'contracting' then 'CTR' else 'Rechnung' end;
    v_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  elsif new.rechnung_nr ~ '^(Rechnung|CTR)-[0-9]+$' then
    v_prefix := split_part(new.rechnung_nr, '-', 1);
    v_ms := split_part(new.rechnung_nr, '-', 2)::bigint;
  else
    return new;
  end if;

  -- Serialisiert parallele Inserts, bis die Transaktion endet.
  perform pg_advisory_xact_lock(hashtext('rechnung_nr_zeitstempel'));

  while exists (
    select 1 from public.rechnung r
    where r.rechnung_nr = v_prefix || '-' || v_ms
      and r.rechnung_nr ~ '^(Rechnung|CTR)-[0-9]+$'
  ) loop
    v_ms := v_ms + 1;
  end loop;

  new.rechnung_nr := v_prefix || '-' || v_ms;
  return new;
end;
$$;

drop trigger if exists trg_rechnung_nr_zeitstempel_eindeutig on public.rechnung;

create trigger trg_rechnung_nr_zeitstempel_eindeutig
before insert on public.rechnung
for each row
execute function public.rechnung_nr_zeitstempel_eindeutig();

create unique index if not exists rechnung_nr_zeitstempel_unique
  on public.rechnung (rechnung_nr)
  where rechnung_nr ~ '^(Rechnung|CTR)-[0-9]+$';

commit;
