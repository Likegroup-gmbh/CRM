// Vertrag in Creator-Sprache (PRD 3.2): welcher Vertrag deckt die Kooperation, in welchem
// Zustand ist er, was ist gebucht. Ohne I/O und ohne URL-Importe, damit vitest die Datei lädt.

export interface VertragRow {
  id: string;
  name: string | null;
  typ: string | null;
  status: string | null;
  is_draft: boolean | null;
  created_at: string | null;
  anzahl_videos: number | null;
  anzahl_fotos: number | null;
  anzahl_storys: number | null;
  anzahl_reels: number | null;
  anzahl_feed_posts: number | null;
  rohmaterial_enthalten: boolean | null;
  untertitel: boolean | null;
  lieferung_art: string | null;
  korrekturschleifen: number | null;
  zahlungsziel: string | null;
  content_deadline: string | null;
  ehg_felder: Record<string, unknown> | null;
  datei_url: string | null;
  eingereicht_path: string | null;
  eingereicht_am: string | null;
  dropbox_file_path: string | null;
  unterschriebener_vertrag_path: string | null;
  bestaetigt_am: string | null;
  updated_at: string | null;
  zurueckgewiesen_am: string | null;
  zurueckgewiesen_grund: string | null;
  dashboard_heruntergeladen_am: string | null;
}

export const VERTRAG_SPALTEN = [
  'id', 'name', 'typ', 'status', 'is_draft', 'created_at', 'updated_at',
  'anzahl_videos', 'anzahl_fotos', 'anzahl_storys', 'anzahl_reels', 'anzahl_feed_posts',
  'rohmaterial_enthalten', 'untertitel', 'lieferung_art', 'korrekturschleifen', 'zahlungsziel',
  'content_deadline', 'ehg_felder', 'datei_url', 'eingereicht_path', 'eingereicht_am',
  'dropbox_file_path', 'unterschriebener_vertrag_path', 'bestaetigt_am',
  'zurueckgewiesen_am', 'zurueckgewiesen_grund', 'dashboard_heruntergeladen_am',
].join(', ');

export type VertragZustand = 'herunterladen' | 'unterschreiben' | 'erneut' | 'pruefung' | 'unterschrieben';

const RANG: Record<string, number> = { unterschrieben: 4, zur_pruefung: 3, verzoegert: 2, gesendet: 2, erstellt: 1 };

/** Der Vertrag, den der Creator sieht: kein Entwurf, nicht abgelehnt, der am weitesten gediehene. */
export function waehleVertrag(liste: VertragRow[]): VertragRow | null {
  const sichtbar = liste.filter((v) => !v.is_draft && RANG[String(v.status)] && v.datei_url);
  sichtbar.sort((a, b) => (RANG[String(b.status)] - RANG[String(a.status)])
    || String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
  return sichtbar[0] ?? null;
}

export function vertragZustand(v: VertragRow): VertragZustand {
  if (v.status === 'unterschrieben') return 'unterschrieben';
  if (v.status === 'zur_pruefung') return 'pruefung';
  if (v.zurueckgewiesen_grund) return 'erneut';
  return v.dashboard_heruntergeladen_am ? 'unterschreiben' : 'herunterladen';
}

export const vertragOffen = (z: VertragZustand | null) => z === 'herunterladen' || z === 'unterschreiben' || z === 'erneut';

const dateiname = (pfad: string | null) => (pfad ? String(pfad).split('/').pop() || null : null);

const GEBUCHT: [keyof VertragRow, string][] = [
  ['anzahl_videos', 'Video'],
  ['anzahl_reels', 'Reel'],
  ['anzahl_feed_posts', 'Feed-Post'],
  ['anzahl_storys', 'Story'],
  ['anzahl_fotos', 'Foto'],
];

/** Gebuchter Content als Zeilen; UGC heißt das Video „UGC-Video“. */
export function gebuchterContent(v: VertragRow): { art: string; anzahl: number }[] {
  return GEBUCHT
    .map(([spalte, art]) => ({
      art: spalte === 'anzahl_videos' && v.typ === 'UGC' ? 'UGC-Video' : art,
      anzahl: Number(v[spalte]) || 0,
    }))
    .filter((z) => z.anzahl > 0);
}

/** "Anlieferung in 9:16 und 4:5" (EHG-Vertrag) → "9:16 und 4:5". */
export function anlieferung(v: VertragRow): string | null {
  const text = String((v.ehg_felder as { technische_vorgaben?: unknown } | null)?.technische_vorgaben ?? '').trim();
  return text ? text.replace(/^anlieferung\s+(in\s+)?/i, '') : null;
}

export function zahlungszielText(wert: string | null): string | null {
  const m = /^(\d+)_tage$/.exec(String(wert ?? ''));
  return m ? `${m[1]} Tage` : null;
}

export function vertragAnsicht(v: VertragRow) {
  const zustand = vertragZustand(v);
  const signiert = dateiname(v.dropbox_file_path) || dateiname(v.unterschriebener_vertrag_path);
  return {
    id: v.id,
    name: v.name || 'Vertrag',
    typ: v.typ,
    vom: v.created_at,
    zustand,
    datei: zustand === 'pruefung'
      ? { name: dateiname(v.eingereicht_path) || 'Vertrag.pdf', am: v.eingereicht_am }
      : zustand === 'unterschrieben'
        ? { name: signiert || 'Vertrag.pdf', am: v.bestaetigt_am || v.updated_at }
        : null,
    rueckmeldung: zustand === 'erneut' ? { text: v.zurueckgewiesen_grund, am: v.zurueckgewiesen_am } : null,
    gebucht: gebuchterContent(v),
    rohmaterial: v.rohmaterial_enthalten === true,
    contentAbgabe: v.content_deadline,
    lieferart: v.lieferung_art,
    untertitel: v.typ === 'UGC' ? v.untertitel === true : null,
    korrekturschleifen: v.korrekturschleifen,
    anlieferung: anlieferung(v),
    zahlungsziel: zahlungszielText(v.zahlungsziel),
  };
}
