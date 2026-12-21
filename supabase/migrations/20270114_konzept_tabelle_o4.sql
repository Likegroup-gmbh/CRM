-- Konzept-Tabelle nach Entwurf O4: Hook-Varianten, Entscheidung mit Name und Datum,
-- Kundenfeedback als Verlauf statt einem einzelnen Anmerkungsfeld.
-- kunde_anmerkung bleibt unverändert stehen (Spalte „Anmerkung Kunde“ ist nur ausgeblendet).

alter table public.strategie_items
  add column if not exists hook_varianten jsonb not null default '[]'::jsonb,
  add column if not exists entscheidung_von_name text,
  add column if not exists entscheidung_am timestamptz;

alter table public.strategie_items
  drop constraint if exists strategie_items_hook_varianten_array;
alter table public.strategie_items
  add constraint strategie_items_hook_varianten_array check (jsonb_typeof(hook_varianten) = 'array');

comment on column public.strategie_items.hook_varianten is
  'Weitere Hook-Formulierungen als Array von Strings. Der Haupt-Hook steht in beschreibung_struktur.hook.';
comment on column public.strategie_items.entscheidung_von_name is
  'Wer zuletzt freigegeben oder auf „Nicht umsetzen“ gesetzt hat (Anzeigename, Gast mit Zusatz).';

create table if not exists public.strategie_item_feedback (
  id uuid primary key default gen_random_uuid(),
  strategie_item_id uuid not null references public.strategie_items(id) on delete cascade,
  strategie_id uuid not null references public.strategie(id) on delete cascade,
  author_id uuid default auth.uid(),
  author_name text not null,
  ist_kunde boolean not null default false,
  text text not null check (char_length(btrim(text)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists strategie_item_feedback_strategie_idx
  on public.strategie_item_feedback (strategie_id, created_at);
create index if not exists strategie_item_feedback_item_idx
  on public.strategie_item_feedback (strategie_item_id);

-- strategie_id kommt immer vom Item, nie vom Client.
create or replace function public.strategie_item_feedback_set_strategie()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select si.strategie_id into new.strategie_id
  from public.strategie_items si
  where si.id = new.strategie_item_id;
  if new.strategie_id is null then
    raise exception 'Konzept nicht gefunden';
  end if;
  return new;
end;
$$;

drop trigger if exists strategie_item_feedback_set_strategie on public.strategie_item_feedback;
create trigger strategie_item_feedback_set_strategie
  before insert on public.strategie_item_feedback
  for each row execute function public.strategie_item_feedback_set_strategie();

alter table public.strategie_item_feedback enable row level security;

-- Lesen wie strategie_items
create policy strategie_item_feedback_select on public.strategie_item_feedback
  for select using (
    (select is_admin_or_mitarbeiter())
    or (select is_investor())
    or ((select get_current_user_rolle()) = 'kunde'
        and (select private.kunde_has_strategie_item_access(strategie_item_feedback.strategie_id)))
    or ((select current_role_is_gast()) and gast_has_share('strategie', strategie_id, false))
  );

-- Schreiben: Team, Kunde mit Zugriff, Gast mit Feedback-Recht. Immer als sich selbst.
create policy strategie_item_feedback_insert on public.strategie_item_feedback
  for insert with check (
    author_id is not distinct from auth.uid()
    and (
      (select is_admin_or_mitarbeiter())
      or ((select get_current_user_rolle()) = 'kunde'
          and (select private.kunde_has_strategie_item_access(strategie_item_feedback.strategie_id)))
      or gast_has_share('strategie', strategie_id, true)
    )
  );

create policy strategie_item_feedback_delete on public.strategie_item_feedback
  for delete using (
    (select is_admin_or_mitarbeiter())
    or (author_id is not null and author_id = auth.uid())
  );

create policy agent_nur_lesen_insert on public.strategie_item_feedback
  as restrictive for insert with check (not (select is_agent()));
create policy agent_nur_lesen_delete on public.strategie_item_feedback
  as restrictive for delete using (not (select is_agent()));
create policy archiv_kein_zugriff_select on public.strategie_item_feedback
  as restrictive for select using (not (select is_archiv()));
create policy archiv_kein_zugriff_insert on public.strategie_item_feedback
  as restrictive for insert with check (not (select is_archiv()));
create policy archiv_kein_zugriff_delete on public.strategie_item_feedback
  as restrictive for delete using (not (select is_archiv()));
create policy testunternehmen_hide on public.strategie_item_feedback
  as restrictive for all
  using (
    (select is_admin())
    or not (strategie_id = any ((select private.rls_test_strategie_ids())::uuid[]))
  )
  with check ((select testunternehmen_ok_strategie(strategie_item_feedback.strategie_id)));

grant select, insert, delete on public.strategie_item_feedback to authenticated;

alter publication supabase_realtime add table public.strategie_item_feedback;
