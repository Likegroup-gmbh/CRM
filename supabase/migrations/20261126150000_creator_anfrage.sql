-- Creator-Anfrage (ADR 0086): Casting-Eintraege per Mail anfragen, Creator mit
-- Management gebuendelt ueber das Management. Eine Zeile pro Mail, eine Zeile je
-- Mail und Eintrag. Geschrieben wird nur ueber die Service-Role (Netlify Functions).

create table if not exists public.creator_anfrage (
  id uuid primary key default gen_random_uuid(),
  creator_auswahl_id uuid not null references public.creator_auswahl(id) on delete cascade,
  empfaenger_typ text not null check (empfaenger_typ in ('creator', 'management')),
  creator_id uuid references public.creator(id) on delete set null,
  management_id uuid references public.management(id) on delete set null,
  ansprechpartner_id uuid references public.ansprechpartner(id) on delete set null,
  email text not null,
  token_hash text not null unique,
  betreff text,
  body text,
  vorlage_id uuid references public.mailvorlage(id) on delete set null,
  art text not null default 'anfrage' check (art in ('anfrage', 'nachfassen')),
  resend_id text,
  created_by uuid references public.benutzer(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists creator_anfrage_casting_idx on public.creator_anfrage (creator_auswahl_id);
create index if not exists creator_anfrage_management_idx on public.creator_anfrage (management_id);
create index if not exists creator_anfrage_creator_idx on public.creator_anfrage (creator_id);
create index if not exists creator_anfrage_ansprechpartner_idx on public.creator_anfrage (ansprechpartner_id);
create index if not exists creator_anfrage_vorlage_idx on public.creator_anfrage (vorlage_id);
create index if not exists creator_anfrage_created_by_idx on public.creator_anfrage (created_by);

create table if not exists public.creator_anfrage_eintrag (
  id uuid primary key default gen_random_uuid(),
  anfrage_id uuid not null references public.creator_anfrage(id) on delete cascade,
  item_id uuid not null references public.creator_auswahl_items(id) on delete cascade,
  creator_auswahl_id uuid not null references public.creator_auswahl(id) on delete cascade,
  antwort text check (antwort in ('interesse', 'kein_interesse')),
  nachricht text,
  beantwortet_am timestamptz,
  created_at timestamptz not null default now(),
  unique (anfrage_id, item_id)
);

create index if not exists creator_anfrage_eintrag_item_idx on public.creator_anfrage_eintrag (item_id);
create index if not exists creator_anfrage_eintrag_casting_idx on public.creator_anfrage_eintrag (creator_auswahl_id);

alter table public.management
  add column if not exists anfrage_ansprechpartner_id uuid references public.ansprechpartner(id) on delete set null;

create index if not exists management_anfrage_ansprechpartner_idx on public.management (anfrage_ansprechpartner_id);

alter table public.creator_anfrage enable row level security;
alter table public.creator_anfrage_eintrag enable row level security;

drop policy if exists creator_anfrage_select on public.creator_anfrage;
create policy creator_anfrage_select on public.creator_anfrage
  for select to authenticated
  using ((select is_admin_or_mitarbeiter()));

drop policy if exists creator_anfrage_eintrag_select on public.creator_anfrage_eintrag;
create policy creator_anfrage_eintrag_select on public.creator_anfrage_eintrag
  for select to authenticated
  using ((select is_admin_or_mitarbeiter()));

-- Realtime: Antworten aktualisieren den Indikator ohne Neuladen.
do $$
declare
  t text;
begin
  foreach t in array array['creator_anfrage', 'creator_anfrage_eintrag'] loop
    execute format('alter table public.%I replica identity full', t);
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Mailvorlagen: Standard je Dokument- und Empfaengertyp
alter table public.mailvorlage drop constraint if exists mailvorlage_dokument_typ_check;
alter table public.mailvorlage
  add constraint mailvorlage_dokument_typ_check
  check (dokument_typ in ('briefing', 'vertrag', 'skript', 'creator_anfrage', 'creator_nachfassen'));

drop index if exists uq_mailvorlage_standard_per_typ;
create unique index if not exists uq_mailvorlage_standard_per_typ
  on public.mailvorlage (dokument_typ, coalesce(empfaenger_typ, ''))
  where is_standard;

insert into public.mailvorlage (name, betreff, body, empfaenger_typ, is_standard, is_shared, dokument_typ)
select v.name, v.betreff, v.body, v.empfaenger_typ, true, true, v.dokument_typ
from (values
  (
    'Standard Creator',
    'Kooperationsanfrage: {{briefing}}',
    'Hallo {{vorname}},

wir suchen Creator für „{{briefing}}"{{#marke}} von {{marke}}{{/marke}} und würden dich gern dabei haben.

Über den Button siehst du das Briefing und kannst uns mit einem Klick sagen, ob du Interesse hast.

Viele Grüße
{{mitarbeiter}}',
    'creator',
    'creator_anfrage'
  ),
  (
    'Standard Management',
    'Kooperationsanfrage: {{briefing}}',
    'Hallo {{vorname}},

wir suchen Creator für „{{briefing}}"{{#marke}} von {{marke}}{{/marke}} und würden gern diese Creator aus eurem Management anfragen:

{{creator_liste}}

Über den Button seht ihr das Briefing und könnt je Creator mit einem Klick sagen, ob Interesse besteht.

Viele Grüße
{{mitarbeiter}}',
    'management',
    'creator_anfrage'
  ),
  (
    'Standard Nachfassen Creator',
    'Kurze Erinnerung: {{briefing}}',
    'Hallo {{vorname}},

wir hatten dich für „{{briefing}}" angefragt und wollten kurz nachhaken. Über den Button kannst du uns mit einem Klick antworten.

Viele Grüße
{{mitarbeiter}}',
    'creator',
    'creator_nachfassen'
  ),
  (
    'Standard Nachfassen Management',
    'Kurze Erinnerung: {{briefing}}',
    'Hallo {{vorname}},

wir hatten diese Creator für „{{briefing}}" angefragt und wollten kurz nachhaken:

{{creator_liste}}

Über den Button könnt ihr je Creator mit einem Klick antworten.

Viele Grüße
{{mitarbeiter}}',
    'management',
    'creator_nachfassen'
  )
) as v(name, betreff, body, empfaenger_typ, dokument_typ)
where not exists (
  select 1 from public.mailvorlage m
  where m.is_standard and m.dokument_typ = v.dokument_typ and m.empfaenger_typ = v.empfaenger_typ
);
