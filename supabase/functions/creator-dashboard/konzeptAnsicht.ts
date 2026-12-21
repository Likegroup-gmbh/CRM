// Tab Konzepte, reine Funktionen: Zustand einer Einreichung in Creator-Sprache, Liste für den Creator
// und Prüfen eines neuen Konzepts. Ohne Deno-Importe, damit Vitest sie testet.

import { bereinigeKonzept, pruefeEinreichung } from '../einladung/felder.ts';

export type KonzeptZustand = 'eingereicht' | 'abstimmung' | 'freigegeben' | 'abgelehnt';

export interface EinreichungRow {
  id: string;
  status: 'offen' | 'angelegt' | 'verworfen';
  payload: { formData?: Record<string, unknown> } | null;
  created_at: string;
  strategie_item_id: string | null;
  rueckmeldung: string | null;
}

export interface IdeeStand {
  id: string;
  skript_freigabe: boolean | null;
  nicht_umsetzen: boolean | null;
}

export interface ContentStueck {
  id: string;
  position: number | null;
  strategie_item_id?: string | null;
}

/** Felder, die der Creator im Dashboard sieht (Paper 04 · Konzept einreichen). */
export const SHEET_FELDER = [
  'arbeitstitel', 'idee', 'hook', 'hook_alternative_1', 'hook_alternative_2', 'ablauf', 'marke_integration',
  'eigenes_video_url', 'eigenes_video_relevanz', 'referenz_video_url', 'referenz_aufgreifen', 'alternative_idee',
  'content_stueck',
] as const;

/**
 * Eingereicht, solange das Team prüft. Angelegt ist die Idee in Abstimmung mit dem Kunden, bis die
 * Videoidee freigegeben oder auf „Nicht umsetzen“ steht. Verworfen heißt abgelehnt.
 */
export function konzeptZustand(e: Pick<EinreichungRow, 'status'>, idee: IdeeStand | null): KonzeptZustand {
  if (e.status === 'offen') return 'eingereicht';
  if (e.status === 'verworfen') return 'abgelehnt';
  if (idee?.skript_freigabe) return 'freigegeben';
  if (idee?.nicht_umsetzen) return 'abgelehnt';
  return 'abstimmung';
}

export const stueckLabel = (s: Pick<ContentStueck, 'position'>) => `Video ${s.position ?? '–'}`;

const text = (v: unknown) => String(v ?? '').trim();

/** Content-Stück: das gewählte, sonst das Video, an dem die angelegte Idee hängt. */
function stueckZu(form: Record<string, unknown>, e: EinreichungRow, stuecke: ContentStueck[]): string | null {
  const gewaehlt = stuecke.find((s) => s.id === form.kooperation_video_id);
  if (gewaehlt) return stueckLabel(gewaehlt);
  const verknuepft = e.strategie_item_id ? stuecke.find((s) => s.strategie_item_id === e.strategie_item_id) : null;
  if (verknuepft) return stueckLabel(verknuepft);
  return text(form.content_stueck) || null;
}

export function konzeptListe(rows: EinreichungRow[], ideen: IdeeStand[], stuecke: ContentStueck[]) {
  const ideeNachId = new Map(ideen.map((i) => [i.id, i]));
  return [...rows]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((e) => {
      const form = e.payload?.formData ?? {};
      const zustand = konzeptZustand(e, e.strategie_item_id ? ideeNachId.get(e.strategie_item_id) ?? null : null);
      const sheet: Record<string, string> = {};
      for (const name of SHEET_FELDER) if (text(form[name])) sheet[name] = text(form[name]);
      const contentStueck = stueckZu(form, e, stuecke);
      if (contentStueck) sheet.content_stueck = contentStueck;
      return {
        id: e.id,
        titel: text(form.arbeitstitel) || text(form.idee),
        kurz: text(form.arbeitstitel) ? text(form.idee) : '',
        zustand,
        am: e.created_at,
        contentStueck,
        rueckmeldung: zustand === 'abgelehnt' ? text(e.rueckmeldung) || null : null,
        sheet,
      };
    });
}

/** Pflicht im Dashboard: Arbeitstitel, Idee, Hook, Ablauf. Liefert die Felder fürs Payload oder einen Fehler. */
export function pruefeKonzept(eingabe: unknown, stuecke: ContentStueck[]):
  { formData: Record<string, unknown> } | { fehler: string } {
  const roh = (eingabe && typeof eingabe === 'object' ? eingabe : {}) as Record<string, unknown>;
  const { formData } = bereinigeKonzept({ ...roh, content_stueck: undefined });
  if (String(formData.arbeitstitel ?? '').length < 2) return { fehler: 'Bitte einen Arbeitstitel eintragen.' };
  const fehler = pruefeEinreichung('konzept', formData);
  if (fehler) return { fehler: fehler.replace(/ \(0\d\)\.$/, '.') };

  const stueckId = text(roh.kooperation_video_id);
  if (stueckId) {
    const stueck = stuecke.find((s) => s.id === stueckId);
    if (!stueck) return { fehler: 'Dieses Content-Stück gehört nicht zu deiner Kooperation.' };
    formData.kooperation_video_id = stueck.id;
    formData.content_stueck = stueckLabel(stueck);
  }
  return { formData };
}
