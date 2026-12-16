// Geteilte Liste für einen Link-Zugang: Kopf und Zeilen, sonst nichts.
// Die DB-Funktion share_liste_lesen liefert schon eine feste Spaltenliste; hier wird sie
// ein zweites Mal auf die erlaubten Felder gekürzt, damit eine Änderung an der SQL-Seite
// nie unbemerkt mehr nach außen gibt.

import { zeileBereinigen } from './zeile.ts';
import type { ListenZeile } from './zeile.ts';

export const LESBARE_TYPEN = ['creator_list', 'sourcing'] as const;
export type LesbarerTyp = typeof LESBARE_TYPEN[number];

export const MAX_ZEILEN = 500;

export interface GeteilteListe {
  art: LesbarerTyp;
  titel: string;
  beschreibung: string | null;
  unternehmen: string | null;
  zeilen: ListenZeile[];
}

export function istLesbar(entityType: string): entityType is LesbarerTyp {
  return (LESBARE_TYPEN as readonly string[]).includes(entityType);
}

export function listeBereinigen(
  art: LesbarerTyp,
  roh: Record<string, unknown> | null,
  { mitZeilenId = false }: { mitZeilenId?: boolean } = {},
): GeteilteListe | null {
  if (!roh) return null;
  const zeilen = Array.isArray(roh.zeilen) ? roh.zeilen : [];
  const kurz = (raw: unknown, max: number) => {
    const t = String(raw ?? '').trim();
    return t ? t.slice(0, max) : null;
  };
  return {
    art,
    titel: kurz(roh.titel, 160) || (art === 'creator_list' ? 'Masterliste' : 'Casting'),
    beschreibung: kurz(roh.beschreibung, 1000),
    unternehmen: kurz(roh.unternehmen, 160),
    zeilen: zeilen
      .slice(0, MAX_ZEILEN)
      .filter((z): z is Record<string, unknown> => Boolean(z) && typeof z === 'object')
      .map((z) => zeileBereinigen(z, mitZeilenId)),
  };
}
