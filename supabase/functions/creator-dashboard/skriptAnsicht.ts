// Tab Skripte (PRD 3.4): freigegebene Skripte an den Content-Stücken einer Kooperation, ohne interne
// Blöcke, und die Rückfragen dieser Kooperation. Ohne I/O und ohne URL-Importe, damit vitest die Datei lädt.

export const SEKTIONEN = ['hook', 'hauptteil', 'cta'] as const;
export type Sektion = typeof SEKTIONEN[number];

export const RUECKFRAGE_MAX = 2000;
export const ZITAT_MAX = 500;

type Zeile = Record<string, unknown>;

export interface VideoMitSkript {
  position: number | null;
  skript: { id: string; titel: string | null; status: string | null; video_laenge: string | null } | null;
}

export interface SkriptEintrag {
  id: string;
  titel: string;
  videos: number[];
  laenge: string | null;
}

/** Je freigegebenem Skript ein Eintrag mit den Video-Nummern, sortiert nach dem ersten Video. */
export function skriptListe(videos: VideoMitSkript[]): SkriptEintrag[] {
  const nachId = new Map<string, SkriptEintrag>();
  for (const v of videos) {
    const s = v.skript;
    if (!s || s.status !== 'freigegeben') continue;
    const eintrag = nachId.get(s.id) ?? { id: s.id, titel: String(s.titel ?? '').trim() || 'Skript', videos: [], laenge: s.video_laenge ?? null };
    if (v.position != null && !eintrag.videos.includes(v.position)) eintrag.videos.push(v.position);
    nachId.set(s.id, eintrag);
  }
  const liste = [...nachId.values()];
  for (const e of liste) e.videos.sort((a, b) => a - b);
  return liste.sort((a, b) => (a.videos[0] ?? 999) - (b.videos[0] ?? 999) || a.titel.localeCompare(b.titel, 'de'));
}

/** Freie Blöcke ohne die internen: die verlassen den Server nie. */
export function oeffentlicheBloecke(raw: unknown): Zeile[] | null {
  if (!Array.isArray(raw)) return null;
  return (raw as Zeile[]).filter((b) => b && typeof b === 'object' && b.intern !== true);
}

export interface RueckfrageRow {
  id: string;
  parent_id: string | null;
  sektion: string | null;
  ist_visuell: boolean | null;
  selektion_text: string | null;
  inhalt: string;
  author_name: string | null;
  created_by: string | null;
  created_at: string;
  erledigt_at: string | null;
}

export interface Rueckfrage {
  id: string;
  sektion: Sektion | null;
  istVisuell: boolean;
  zitat: string | null;
  text: string;
  name: string;
  am: string;
  erledigt: boolean;
  antworten: { id: string; text: string; name: string; am: string }[];
}

/**
 * Threads für den Creator: seine Rückfragen chronologisch, Antworten darunter. Antworten tragen
 * nur „LikeBase-Team“, Namen der Mitarbeiter verlassen den Server nicht.
 */
export function rueckfragenAnsicht(rows: RueckfrageRow[]): Rueckfrage[] {
  const antworten = new Map<string, Rueckfrage['antworten']>();
  for (const r of rows) {
    if (!r.parent_id) continue;
    const liste = antworten.get(r.parent_id) ?? [];
    liste.push({ id: r.id, text: r.inhalt, name: 'LikeBase-Team', am: r.created_at });
    antworten.set(r.parent_id, liste);
  }
  return rows
    .filter((r) => !r.parent_id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((r) => ({
      id: r.id,
      sektion: (SEKTIONEN as readonly string[]).includes(String(r.sektion)) ? r.sektion as Sektion : null,
      istVisuell: r.ist_visuell === true,
      zitat: r.selektion_text || null,
      text: r.inhalt,
      name: r.author_name || '',
      am: r.created_at,
      erledigt: Boolean(r.erledigt_at),
      antworten: (antworten.get(r.id) ?? []).sort((a, b) => a.am.localeCompare(b.am)),
    }));
}

export interface NeueRueckfrage {
  text: string;
  zitat: string | null;
  sektion: Sektion | null;
  istVisuell: boolean;
}

/**
 * Eingabe aus dem Dashboard prüfen. Ohne Zitat ist es eine Frage zum ganzen Skript; Sektion und
 * „Was zu sehen ist“ gelten nur mit Zitat. Zitate aus freien Blöcken haben keine Sektion.
 */
export function pruefeRueckfrage(body: Zeile): NeueRueckfrage | { fehler: string } {
  const text = String(body.text ?? '').trim();
  if (!text) return { fehler: 'Bitte schreib deine Rückfrage.' };
  if (text.length > RUECKFRAGE_MAX) return { fehler: `Die Rückfrage ist zu lang (höchstens ${RUECKFRAGE_MAX} Zeichen).` };
  const zitat = String(body.zitat ?? '').trim().slice(0, ZITAT_MAX) || null;
  const sektion = zitat && (SEKTIONEN as readonly string[]).includes(String(body.sektion)) ? body.sektion as Sektion : null;
  return { text, zitat, sektion, istVisuell: Boolean(sektion) && body.istVisuell === true };
}
