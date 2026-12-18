/**
 * Lädt, was die Regeln der Creator-Anfrage brauchen. Nimmt nur einen Supabase-Client:
 * im Browser der Client des Mitarbeiters, im Server die Service-Role.
 */

import type { AnfrageItem, Kontext, Ziel } from './regeln.ts';

// deno-lint-ignore no-explicit-any
type Db = any;

export const ITEM_SPALTEN = 'id, name, creator_id, email, management_id, creator_auswahl_id, '
  + 'angefragt, in_verhandlung, preis_zugesagt, zusage, on_hold, gebucht, absage, abgelehnt';

function unique(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v)))];
}

async function rows(query: Promise<{ data: unknown[] | null; error: unknown }>) {
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as Array<Record<string, any>>;
}

/** Namen für die Platzhalter: Casting, Briefing, Marke, Unternehmen. */
export async function ladeBasis(db: Db, castingId: string) {
  const { data: casting, error } = await db
    .from('creator_auswahl')
    .select('id, name, briefing_id, marke:marke_id(markenname), unternehmen:unternehmen_id(firmenname)')
    .eq('id', castingId)
    .maybeSingle();
  if (error) throw error;
  if (!casting) return null;
  let briefing = '';
  if (casting.briefing_id) {
    const { data } = await db.from('campaign_briefings').select('aktivierung_name').eq('id', casting.briefing_id).maybeSingle();
    briefing = data?.aktivierung_name || '';
  }
  return {
    casting: casting.name || '',
    briefing,
    marke: casting.marke?.markenname || '',
    unternehmen: casting.unternehmen?.firmenname || '',
  };
}

export async function ladeKontext(db: Db, items: AnfrageItem[]): Promise<Kontext> {
  const creatorIds = unique(items.map((item) => item.creator_id));
  const [creators, links] = await Promise.all([
    creatorIds.length
      ? rows(db.from('creator').select('id, vorname, nachname, mail').in('id', creatorIds))
      : [],
    creatorIds.length
      ? rows(db.from('creator_management').select('creator_id, management_id, created_at')
        .in('creator_id', creatorIds).eq('ist_aktiv', true).order('created_at', { ascending: false }))
      : [],
  ]);

  const creatorManagements: Kontext['creatorManagements'] = {};
  for (const link of links) {
    const list = (creatorManagements[link.creator_id] ||= []);
    if (link.management_id && !list.includes(link.management_id)) list.push(link.management_id);
  }

  const managementIds = unique([...items.map((item) => item.management_id), ...links.map((l) => l.management_id)]);
  const [managements, personen] = await Promise.all([
    managementIds.length
      ? rows(db.from('management').select('id, firmenname, email, anfrage_ansprechpartner_id').in('id', managementIds))
      : [],
    managementIds.length
      ? rows(db.from('ansprechpartner').select('id, vorname, nachname, email, management_id')
        .in('management_id', managementIds).order('nachname'))
      : [],
  ]);

  return {
    creators: Object.fromEntries(creators.map((row) => [row.id, row])),
    creatorManagements,
    managements: Object.fromEntries(managements.map((row) => [row.id, row])),
    ansprechpartner: Object.fromEntries(personen.map((row) => [row.id, row])),
  };
}

export interface LetzteAnfrage {
  anfrageId: string;
  datum: string;
  typ: 'creator' | 'management';
  email: string;
  creatorId: string | null;
  managementId: string | null;
  managementName: string;
  ansprechpartnerId: string | null;
}

export interface AnfrageStand {
  anzahl: number;
  letzte: LetzteAnfrage;
  antwort: { antwort: 'interesse' | 'kein_interesse'; nachricht: string; am: string } | null;
}

/** Stand je Casting-Eintrag: letzte Anfrage und letzte Antwort. */
export async function ladeAnfrageStand(db: Db, castingId: string): Promise<Record<string, AnfrageStand>> {
  const eintraege = await rows(db.from('creator_anfrage_eintrag')
    .select('item_id, antwort, nachricht, beantwortet_am, created_at, '
      + 'anfrage:anfrage_id(id, empfaenger_typ, email, creator_id, management_id, ansprechpartner_id, created_at, '
      + 'management:management_id(firmenname))')
    .eq('creator_auswahl_id', castingId)
    .order('created_at', { ascending: true }));

  const stand: Record<string, AnfrageStand> = {};
  for (const row of eintraege) {
    const anfrage = row.anfrage;
    if (!anfrage) continue;
    const letzte: LetzteAnfrage = {
      anfrageId: anfrage.id,
      datum: anfrage.created_at || row.created_at,
      typ: anfrage.empfaenger_typ,
      email: anfrage.email,
      creatorId: anfrage.creator_id || null,
      managementId: anfrage.management_id || null,
      managementName: anfrage.management?.firmenname || '',
      ansprechpartnerId: anfrage.ansprechpartner_id || null,
    };
    const vorher = stand[row.item_id];
    const antwort = row.antwort
      ? { antwort: row.antwort, nachricht: row.nachricht || '', am: row.beantwortet_am || '' }
      : null;
    stand[row.item_id] = {
      anzahl: (vorher?.anzahl || 0) + 1,
      letzte,
      antwort: antwort && (!vorher?.antwort || antwort.am >= vorher.antwort.am) ? antwort : vorher?.antwort || null,
    };
  }
  return stand;
}

/** Nachfassen geht an dieselbe Adresse wie die letzte Anfrage. */
export function zielAusLetzterAnfrage(item: AnfrageItem, letzte: LetzteAnfrage, ctx: Kontext, name: string): Ziel {
  if (letzte.typ === 'management') {
    const person = letzte.ansprechpartnerId ? ctx.ansprechpartner[letzte.ansprechpartnerId] : undefined;
    const firma = letzte.managementName || ctx.managements[letzte.managementId || '']?.firmenname || 'Management';
    return {
      typ: 'management',
      email: letzte.email,
      name: firma,
      vorname: String(person?.vorname || '').trim(),
      managementId: letzte.managementId || undefined,
      managementName: firma,
      ansprechpartnerId: letzte.ansprechpartnerId,
    };
  }
  const creator = item.creator_id ? ctx.creators[item.creator_id] : undefined;
  return {
    typ: 'creator',
    email: letzte.email,
    name,
    vorname: String(creator?.vorname || '').trim() || String(item.name || '').trim().split(/\s+/)[0] || '',
    quelle: letzte.creatorId ? 'creator' : 'eintrag',
  };
}
