// Spalten einer geteilten Liste.
// Masterliste: dieselben Standardspalten wie im Team, so wie das Team sie ein- und ausgeblendet hat
// (creator_list.hidden_columns), dazu die eigenen Spalten mit „Für Kunden sichtbar“. Die DB-Funktion
// masterliste_liste_lesen entscheidet und lässt ausgeblendete Felder gar nicht erst in die Zeile;
// hier wird dieselbe Auswahl ein zweites Mal durchgesetzt.
// Casting hat keine Spaltenauswahl und bleibt bei seinen festen Spalten.
// Ohne URL-Importe, damit vitest die Datei direkt laden kann.

/** Standardspalten der Masterliste (Schlüssel wie in MASTERLISTE_SPALTEN, ohne Name, Aktionen, Feedback). */
export const STANDARD_SPALTEN = [
  'ml-col-ig',
  'ml-col-follower-ig',
  'ml-col-engagement',
  'ml-col-tt',
  'ml-col-follower-tt',
  'ml-col-ort',
  'ml-col-branchen',
  'ml-col-art',
  'ml-col-sprachen',
  'ml-col-mail',
  'ml-col-telefon',
] as const;

export type StandardSpalte = typeof STANDARD_SPALTEN[number];

/** Casting kennt keine Spaltenauswahl: immer diese Spalten, wie bisher. */
export const CASTING_SPALTEN: readonly StandardSpalte[] = STANDARD_SPALTEN.slice(0, 7);

/** Eine eigene Spalte darf hinter diesen Spalten stehen (ml-col-bild: alter Name von ml-col-ig). */
const ANKER = new Set<string>([...STANDARD_SPALTEN, 'ml-col-feedback', 'ml-col-bild']);

export const EIGENE_TYPEN = ['text', 'link', 'date', 'boolean', 'dropdown', 'number'] as const;
export type EigenerTyp = typeof EIGENE_TYPEN[number];

export const MAX_EIGENE_SPALTEN = 30;

export interface EigeneSpalte {
  id: string;
  name: string;
  typ: EigenerTyp;
  /** Standardspalte, hinter der die Spalte steht; null = am Ende. */
  anker: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(raw: unknown, max: number): string {
  return String(raw ?? '').trim().slice(0, max);
}

/**
 * Sichtbare Standardspalten aus der Antwort der DB, in fester Reihenfolge, ohne Unbekanntes.
 * Kein Array heißt: die DB kennt noch keine Spaltenauswahl, es gilt der Stand von früher (null).
 */
export function spaltenBereinigen(roh: unknown): StandardSpalte[] | null {
  if (!Array.isArray(roh)) return null;
  const da = new Set(roh.map((s) => String(s)));
  return STANDARD_SPALTEN.filter((s) => da.has(s));
}

export function eigeneSpaltenBereinigen(roh: unknown): EigeneSpalte[] {
  if (!Array.isArray(roh)) return [];
  const gesehen = new Set<string>();
  const ergebnis: EigeneSpalte[] = [];
  for (const eintrag of roh) {
    if (!eintrag || typeof eintrag !== 'object') continue;
    const e = eintrag as Record<string, unknown>;
    const id = String(e.id ?? '').trim().toLowerCase();
    const typ = String(e.typ ?? '');
    if (!UUID.test(id) || gesehen.has(id) || !(EIGENE_TYPEN as readonly string[]).includes(typ)) continue;
    gesehen.add(id);
    const anker = String(e.anker ?? '');
    ergebnis.push({
      id,
      name: text(e.name, 80) || 'Spalte',
      typ: typ as EigenerTyp,
      anker: ANKER.has(anker) ? anker : null,
    });
    if (ergebnis.length >= MAX_EIGENE_SPALTEN) break;
  }
  return ergebnis;
}

/** Nur http(s) ohne Zugangsdaten. Ohne Schema wird https angenommen („www.beispiel.de“). */
function webUrl(raw: string): string | null {
  if (raw.length > 2048) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    const ok = (url.protocol === 'https:' || url.protocol === 'http:')
      && !url.username && !url.password && url.hostname.includes('.');
    return ok ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Wert einer eigenen Spalte, je Typ geprüft; null = leer oder nicht darstellbar.
 * Ergebnis ist Text: Links als http(s)-URL, Datum als JJJJ-MM-TT, Haken als „true“/„false“.
 */
export function eigenenWert(typ: EigenerTyp, raw: unknown): string | null {
  const t = String(raw ?? '').trim();
  if (!t) return null;
  switch (typ) {
    case 'link':
      return webUrl(t);
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(`${t}T00:00:00Z`)) ? t : null;
    case 'boolean':
      return t === 'true' || t === 'false' ? t : null;
    case 'number':
      return t.length <= 40 && Number.isFinite(Number(t.replace(',', '.'))) ? t : null;
    default:
      return t.slice(0, 2000);
  }
}
