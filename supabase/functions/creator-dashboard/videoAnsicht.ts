// Tab Videos in Creator-Sprache (PRD 3.5): Zustand je Content-Stück, Upload-Spalten nach Lieferart,
// Rohmaterial-Liste. Ohne I/O und ohne URL-Importe, damit vitest die Datei lädt.
//
// Der Creator sieht nur Dateien, die er selbst im Dashboard hochgeladen hat (sichtung gesetzt).
// Team-Uploads (sichtung leer) gehören zum Schnitt und zur Kundenrunde, nicht zu seiner Abgabe.

export type Lieferart = 'fertig' | 'raw_cut' | 'rohmaterial';
export type StueckZustand =
  | 'offen' | 'sichtung' | 'neu' | 'ueberarbeitung' | 'kunde' | 'freigegeben' | 'rawcut_uebernommen' | 'roh_uebernommen';
export type DateiArt = 'video' | 'rawcut' | 'still' | 'story' | 'roh';

export interface Datei {
  id: string;
  art: DateiArt;
  videoId: string | null;
  name: string;
  original: string | null;
  groesse: number | null;
  am: string;
  sichtung: 'in_sichtung' | 'angenommen' | null;
  version: number;
  ersetzenGrund?: string | null;
  bezeichnung?: string | null;
  laufnummer?: number | null;
}

export interface Rueckmeldung {
  videoId: string;
  art: 'rueckmeldung' | 'zurueck';
  text: string;
  ueberarbeitung: boolean;
  am: string;
}

export interface VideoRow {
  id: string;
  position: number | null;
  titel: string | null;
  thema: string | null;
  video_name: string | null;
  content_format: string[] | null;
  content_art: string | null;
  content_deadline: string | null;
  posting_datum: string | null;
  freigabe: boolean | null;
}

/** Zustände, in denen der Creator dran ist (Zahl am Tab). */
export const DRAN: StueckZustand[] = ['offen', 'neu', 'ueberarbeitung'];
export const MAX_SCHLEIFE = 3;

/** Zahl am Tab: Stücke, bei denen der Creator dran ist, plus Rohmaterial mit „Bitte ersetzen“. */
export function anzahlDran(stuecke: { zustand: StueckZustand }[], roh: { ersetzenGrund?: string | null }[]): number {
  return stuecke.filter((s) => DRAN.includes(s.zustand)).length + roh.filter((d) => !!d.ersetzenGrund).length;
}

export function lieferartVon(lieferungArt: string | null | undefined): Lieferart {
  if (lieferungArt === 'raw_cut') return 'raw_cut';
  if (lieferungArt === 'rohmaterial') return 'rohmaterial';
  return 'fertig';
}

/** Die Datei, die der Creator je Content-Stück abgibt: fertiges Video, Raw Cut oder Rohmaterial. */
export function hauptArt(l: Lieferart): DateiArt {
  return l === 'fertig' ? 'video' : l === 'raw_cut' ? 'rawcut' : 'roh';
}

export const formatVon = (v: VideoRow): string =>
  (v.content_format ?? []).filter(Boolean).join(' · ') || v.content_art || '';

export const istStory = (v: VideoRow): boolean => {
  const formate = (v.content_format ?? []).filter(Boolean);
  if (formate.length) return formate.every((f) => /story/i.test(f));
  return /story/i.test(String(v.content_art ?? ''));
};

export const titelVon = (v: VideoRow): string => v.titel || v.thema || v.video_name || '';

const spaeter = (a: string | null | undefined, b: string | null | undefined) => !!a && (!b || a > b);
const neueste = (liste: { am: string }[]) => liste.reduce<string | null>((m, d) => (!m || d.am > m ? d.am : m), null);

/** Feedbackschleife des nächsten Uploads: jede angefragte Überarbeitung öffnet die nächste. */
export function schleifeVon(rms: Rueckmeldung[]): number {
  return Math.min(MAX_SCHLEIFE, 1 + rms.filter((r) => r.ueberarbeitung).length);
}

/**
 * Zustand eines Content-Stücks. `dateien` sind die Creator-Dateien dieses Stücks,
 * `rms` seine Rückmeldungen (beliebige Reihenfolge).
 */
export function stueckZustand(l: Lieferart, freigabe: boolean, dateien: Datei[], rms: Rueckmeldung[]): StueckZustand {
  if (freigabe) return 'freigegeben';
  if (dateien.some((d) => d.sichtung === 'in_sichtung')) return 'sichtung';
  const sortiert = [...rms].sort((a, b) => b.am.localeCompare(a.am));
  const letzte = sortiert[0];
  if (letzte?.art === 'zurueck' && spaeter(letzte.am, neueste(dateien))) return 'neu';
  const haupt = dateien.filter((d) => d.art === hauptArt(l));
  const ueberarbeitung = sortiert.find((r) => r.ueberarbeitung);
  if (ueberarbeitung && spaeter(ueberarbeitung.am, neueste(haupt))) return 'ueberarbeitung';
  if (haupt.some((d) => d.sichtung === 'angenommen')) {
    if (l === 'raw_cut') return 'rawcut_uebernommen';
    if (l === 'rohmaterial') return 'roh_uebernommen';
    return 'kunde';
  }
  return 'offen';
}

/** Rückmeldung in der Spalte: die neueste, solange danach nichts hochgeladen wurde. */
export function sichtbareRueckmeldung(dateien: Datei[], rms: Rueckmeldung[]): Rueckmeldung | null {
  const letzte = [...rms].sort((a, b) => b.am.localeCompare(a.am))[0];
  return letzte && spaeter(letzte.am, neueste(dateien)) ? letzte : null;
}

const knopfVon = (z: StueckZustand) => (z === 'ueberarbeitung' ? 'ueberarbeitung' : z === 'neu' ? 'neu' : 'auswaehlen');

const dateiAnsicht = (d: Datei) => ({
  id: d.id,
  name: d.original || d.name,
  groesse: d.groesse,
  am: d.am,
  sichtung: d.sichtung,
});

/** Die aktuelle Runde einer Spalte: Dateien der höchsten Feedbackschleife. */
function aktuelleRunde(dateien: Datei[]): Datei[] {
  if (!dateien.length) return [];
  const max = Math.max(...dateien.map((d) => d.version || 1));
  return dateien.filter((d) => (d.version || 1) === max).sort((a, b) => b.am.localeCompare(a.am));
}

/**
 * Hauptdatei hochladen (wie dashboard/medienRegeln.js hauptSperre): nicht während sie in Sichtung ist
 * und nicht, wenn sie angenommen ist und danach keine Überarbeitung kam.
 */
export function hauptOffen(l: Lieferart, freigabe: boolean, dateien: Datei[], rms: Rueckmeldung[]): boolean {
  if (freigabe) return false;
  const haupt = dateien.filter((d) => d.art === hauptArt(l));
  if (haupt.some((d) => d.sichtung === 'in_sichtung')) return false;
  const neu = neueste(haupt);
  const ueberarbeitung = rms.some((r) => r.ueberarbeitung && spaeter(r.am, neu));
  return !haupt.some((d) => d.sichtung === 'angenommen') || ueberarbeitung;
}

export function stueckAnsicht(l: Lieferart, v: VideoRow, dateien: Datei[], rms: Rueckmeldung[], contentAbgabe: string | null) {
  const freigabe = v.freigabe === true;
  const zustand = stueckZustand(l, freigabe, dateien, rms);
  const spalte = (art: DateiArt, darf: boolean) => ({
    dateien: aktuelleRunde(dateien.filter((d) => d.art === art)).map(dateiAnsicht),
    darfHochladen: darf,
  });
  const rm = sichtbareRueckmeldung(dateien, rms);
  return {
    id: v.id,
    nummer: v.position ?? null,
    titel: titelVon(v),
    format: formatVon(v),
    contentAbgabe: v.content_deadline || contentAbgabe,
    postingDatum: v.posting_datum,
    zustand,
    rueckmeldung: rm ? { text: rm.text, am: rm.am, art: rm.art } : null,
    haupt: l === 'rohmaterial' ? null : { ...spalte(hauptArt(l), hauptOffen(l, freigabe, dateien, rms)), knopf: knopfVon(zustand) },
    bilder: spalte('still', !freigabe),
    stories: istStory(v) ? null : spalte('story', !freigabe),
  };
}

// ─── Rohmaterial ─────────────────────────────────────────────────────────────
// Den Namen (Creator_Video-N_Bezeichnung_Laufnummer) vergibt der Netlify-Upload (dashboard/rohName.js).

export function rohAnsicht(d: Datei, videos: Map<string, VideoRow>) {
  const v = d.videoId ? videos.get(d.videoId) : null;
  return {
    id: d.id,
    name: d.name,
    original: d.original,
    videoId: d.videoId,
    videoNummer: v?.position ?? null,
    videoTitel: v ? titelVon(v) : null,
    groesse: d.groesse,
    am: d.am,
    sichtung: d.sichtung,
    bezeichnung: d.bezeichnung ?? null,
    laufnummer: d.laufnummer ?? null,
    ersetzenGrund: d.ersetzenGrund ?? null,
  };
}
