/**
 * Creator-Anfrage (ADR 0086): wer die Mail bekommt, wie gebündelt wird, welcher
 * Status folgt. Rein und ohne Laufzeit-Globals: läuft in Netlify (über
 * netlify/functions/_shared/creator-anfrage-regeln.js), im Browser und in Vitest.
 */

export type ZielTyp = 'creator' | 'management';

export interface AnfrageItem {
  id: string;
  name?: string | null;
  creator_id?: string | null;
  email?: string | null;
  management_id?: string | null;
  [flag: string]: unknown;
}

export interface Kontext {
  creators: Record<string, { id: string; vorname?: string | null; nachname?: string | null; mail?: string | null }>;
  /** Aktive Managements je Creator, neueste Verknüpfung zuerst. */
  creatorManagements: Record<string, string[]>;
  managements: Record<string, { id: string; firmenname?: string | null; email?: string | null; anfrage_ansprechpartner_id?: string | null }>;
  ansprechpartner: Record<string, { id: string; vorname?: string | null; nachname?: string | null; email?: string | null; management_id?: string | null }>;
}

export interface Ziel {
  typ: ZielTyp | null;
  email: string;
  /** Anzeigename des Empfängers: Creator oder Management. */
  name: string;
  vorname: string;
  quelle?: 'creator' | 'eintrag';
  managementId?: string;
  managementName?: string;
  ansprechpartnerId?: string | null;
  /** Alle aktiven Managements, wenn es mehrere gibt. */
  managementOptionen?: string[];
}

/** Wahl im Drawer: Management je Eintrag, Ansprechpartner je Management ('' = allgemeine Adresse). */
export interface Wahl {
  management?: Record<string, string>;
  ansprechpartner?: Record<string, string>;
}

function clean(value: unknown): string {
  return String(value ?? '').trim();
}

function personName(p: { vorname?: string | null; nachname?: string | null } | undefined): string {
  return [clean(p?.vorname), clean(p?.nachname)].filter(Boolean).join(' ');
}

export function eintragVorname(item: AnfrageItem, ctx: Kontext): string {
  const creator = item.creator_id ? ctx.creators[item.creator_id] : undefined;
  return clean(creator?.vorname) || clean(item.name).split(/\s+/)[0] || '';
}

export function eintragName(item: AnfrageItem, ctx: Kontext): string {
  const creator = item.creator_id ? ctx.creators[item.creator_id] : undefined;
  return personName(creator) || clean(item.name) || 'Creator';
}

/** Adresse eines Managements: gewählter oder gemerkter Ansprechpartner, sonst die allgemeine Mail. */
export function managementAdresse(managementId: string, ctx: Kontext, wahl: Wahl = {}) {
  const management = ctx.managements[managementId];
  const gewaehlt = wahl.ansprechpartner && managementId in wahl.ansprechpartner
    ? wahl.ansprechpartner[managementId]
    : clean(management?.anfrage_ansprechpartner_id);
  const person = gewaehlt ? ctx.ansprechpartner[gewaehlt] : undefined;
  if (person && clean(person.email) && person.management_id === managementId) {
    return { email: clean(person.email), vorname: clean(person.vorname), ansprechpartnerId: person.id, person: personName(person) };
  }
  return { email: clean(management?.email), vorname: '', ansprechpartnerId: null, person: '' };
}

function managementVon(item: AnfrageItem, ctx: Kontext, wahl: Wahl): { id: string; optionen?: string[] } | null {
  if (item.management_id && ctx.managements[item.management_id]) return { id: item.management_id };
  const aktive = (item.creator_id ? ctx.creatorManagements[item.creator_id] : undefined) || [];
  const vorhanden = aktive.filter((id) => ctx.managements[id]);
  if (!vorhanden.length) return null;
  const gewaehlt = wahl.management?.[item.id];
  const id = gewaehlt && vorhanden.includes(gewaehlt) ? gewaehlt : vorhanden[0];
  return vorhanden.length > 1 ? { id, optionen: vorhanden } : { id };
}

/**
 * Empfänger eines Eintrags. Reihenfolge: Management am Eintrag, aktives Management
 * des Creators, Mail des Creators, Mail am Eintrag. Ein Management ohne Adresse
 * ergibt typ 'management' mit leerer Mail: die Mail gehört dann ans Management.
 */
export function zielFuerEintrag(item: AnfrageItem, ctx: Kontext, wahl: Wahl = {}): Ziel {
  const management = managementVon(item, ctx, wahl);
  if (management) {
    const adresse = managementAdresse(management.id, ctx, wahl);
    const firma = clean(ctx.managements[management.id]?.firmenname) || 'Management';
    return {
      typ: 'management',
      email: adresse.email,
      name: firma,
      vorname: adresse.vorname,
      managementId: management.id,
      managementName: firma,
      ansprechpartnerId: adresse.ansprechpartnerId,
      ...(management.optionen ? { managementOptionen: management.optionen } : {}),
    };
  }
  const creator = item.creator_id ? ctx.creators[item.creator_id] : undefined;
  const name = eintragName(item, ctx);
  const vorname = eintragVorname(item, ctx);
  if (clean(creator?.mail)) return { typ: 'creator', email: clean(creator?.mail), name, vorname, quelle: 'creator' };
  if (clean(item.email)) return { typ: 'creator', email: clean(item.email), name, vorname, quelle: 'eintrag' };
  return { typ: null, email: '', name, vorname };
}

// ─── Status ─────────────────────────────────────────────────

const STATUS_PRIORITY = ['absage', 'gebucht', 'on_hold', 'zusage', 'preis_zugesagt', 'in_verhandlung', 'angefragt'];

/** Gespiegelt aus getSourcingStatus (src/modules/creator-auswahl/sourcingStatusOptions.js). */
export function prozessStatus(item: AnfrageItem | null | undefined): string {
  if (!item) return 'offen';
  return STATUS_PRIORITY.find((flag) => item[flag]) || 'offen';
}

const GESPERRT = new Set(['preis_zugesagt', 'on_hold', 'zusage', 'gebucht']);

/** Antwort änderbar, bis das Team den Status über In Verhandlung hinaus setzt. */
export function antwortGesperrt(item: AnfrageItem | null | undefined): boolean {
  return GESPERRT.has(prozessStatus(item));
}

/** Teilmenge von buildSourcingStatusUpdates: genau ein Prozess-Flag, Feedback bleibt. */
export function statusUpdates(value: 'angefragt' | 'in_verhandlung' | 'absage', now: Date | string = new Date()) {
  const timestamp = now instanceof Date ? now.toISOString() : now;
  const updates: Record<string, unknown> = {
    angefragt: false,
    in_verhandlung: false,
    preis_zugesagt: false,
    zusage: false,
    on_hold: false,
    on_hold_am: null,
    gebucht: false,
    absage: false,
    absage_am: null,
  };
  if (value === 'angefragt') {
    updates.angefragt = true;
    updates.angefragt_am = timestamp;
  } else if (value === 'in_verhandlung') {
    updates.in_verhandlung = true;
    updates.in_verhandlung_am = timestamp;
  } else if (value === 'absage') {
    updates.absage = true;
    updates.absage_am = timestamp;
  }
  return updates;
}

export function antwortStatus(antwort: string): 'in_verhandlung' | 'absage' | null {
  if (antwort === 'interesse') return 'in_verhandlung';
  if (antwort === 'kein_interesse') return 'absage';
  return null;
}

// ─── Vorauswahl ─────────────────────────────────────────────

/** Neue Anfrage: Adresse da, Status Offen, nie angefragt, Kunde hat nicht abgelehnt. */
export function vorausgewaehlt(item: AnfrageItem, ziel: Ziel, bereitsAngefragt: boolean): boolean {
  return Boolean(ziel.typ && ziel.email) && !bereitsAngefragt && !item.abgelehnt && prozessStatus(item) === 'offen';
}

/** Nachfassen: angefragt, ohne Antwort, noch nicht weiter im Prozess. */
export function nachfassenKandidat(item: AnfrageItem, hatAnfrage: boolean, hatAntwort: boolean): boolean {
  return hatAnfrage && !hatAntwort && !item.abgelehnt && ['offen', 'angefragt'].includes(prozessStatus(item));
}

// ─── Bündelung ──────────────────────────────────────────────

export interface Mail {
  key: string;
  typ: ZielTyp;
  email: string;
  name: string;
  vorname: string;
  creatorId: string | null;
  managementId: string | null;
  ansprechpartnerId: string | null;
  items: Array<{ id: string; name: string }>;
}

/** Eine Mail je Management (alle seine Einträge) bzw. je Creator. Einträge ohne Adresse fallen raus. */
export function buendeln(zeilen: Array<{ item: AnfrageItem; ziel: Ziel; name: string }>): Mail[] {
  const mails = new Map<string, Mail>();
  for (const { item, ziel, name } of zeilen) {
    if (!ziel.typ || !ziel.email) continue;
    const key = ziel.typ === 'management' ? `management:${ziel.managementId}` : `item:${item.id}`;
    let mail = mails.get(key);
    if (!mail) {
      mail = {
        key,
        typ: ziel.typ,
        email: ziel.email,
        name: ziel.name,
        vorname: ziel.vorname,
        creatorId: ziel.typ === 'creator' ? (item.creator_id || null) : null,
        managementId: ziel.managementId || null,
        ansprechpartnerId: ziel.ansprechpartnerId || null,
        items: [],
      };
      mails.set(key, mail);
    }
    if (!mail.items.some((row) => row.id === item.id)) mail.items.push({ id: item.id, name });
  }
  return [...mails.values()];
}

// ─── Text ───────────────────────────────────────────────────

export const PLATZHALTER = ['vorname', 'name', 'briefing', 'casting', 'marke', 'unternehmen', 'mitarbeiter', 'creator_liste'];

export function creatorListe(namen: string[]): string {
  return namen.map((name) => `- ${name}`).join('\n');
}

/** Platzhalter einer Mail. Ohne Ansprechpartner grüßt die Management-Mail „zusammen“. */
export function mailVariablen(mail: Mail, basis: { briefing?: string; casting?: string; marke?: string; unternehmen?: string; mitarbeiter?: string }) {
  const anrede = mail.vorname || (mail.typ === 'management' ? 'zusammen' : mail.name);
  return {
    vorname: anrede,
    name: mail.name,
    briefing: clean(basis.briefing) || clean(basis.casting),
    casting: clean(basis.casting),
    marke: clean(basis.marke),
    unternehmen: clean(basis.unternehmen),
    mitarbeiter: clean(basis.mitarbeiter),
    creator_liste: creatorListe(mail.items.map((row) => row.name)),
  };
}

/** Mini-Mustache als Klartext: {{var}} und {{#var}}…{{/var}}. Unbekanntes bleibt stehen. */
export function renderText(template: string, vars: Record<string, string>): string {
  let out = String(template || '');
  out = out.replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_m, key, inner) =>
    clean(vars[key]) ? inner : '');
  return out.replace(/\{\{(\w+)\}\}/g, (m, key) => (key in vars ? String(vars[key] ?? '') : m));
}
