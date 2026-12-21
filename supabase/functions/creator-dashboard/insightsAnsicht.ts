// Tab Insights (PRD 3.6), rein: je Content-Stück der Zustand aus seinen Posts (ADR 0078).
// Offen ohne Post, Eingereicht mit Entwurf, Bestätigt sobald ein Post bestätigt ist. Ein bestätigter
// Post sperrt das Stück für den Creator; Änderungen laufen dann über das Team.

export type InsightZustand = 'offen' | 'eingereicht' | 'bestaetigt';

export interface InsightStueck {
  id: string;
  position: number | null;
  titel: string | null;
  thema: string | null;
  video_name: string | null;
  content_format: string[] | null;
  posting_datum: string | null;
}

export interface InsightPost {
  id: string;
  video_id: string | null;
  link: string | null;
  status: 'draft' | 'confirmed';
  screenshot_pfade: string[] | null;
  dashboard_eingereicht_at: string | null;
  updated_at: string | null;
}

export interface Screenshot {
  pfad: string;
  name: string;
  groesse: number | null;
}

const PLATTFORM_FORMATE = ['Instagram Reel', 'Instagram Story', 'TikTok', 'YouTube Long', 'YouTube Short'];
const PAID = 'paid_creator_ads';

const plattformFormate = (cf: string[] | null) => (cf || []).filter((f) => PLATTFORM_FORMATE.includes(f));

/** „Instagram Reel“, bei mehreren „Instagram Reel · TikTok“; ohne Plattform-Format null. */
export const formatText = (cf: string[] | null): string | null => plattformFormate(cf).join(' · ') || null;

/** Stories liefern keinen abrufbaren Link: nur Screenshots. */
export function nurScreenshots(cf: string[] | null): boolean {
  const formate = plattformFormate(cf);
  return formate.length > 0 && formate.every((f) => f === 'Instagram Story');
}

/** Paid-Linien erwarten keinen Post (ADR 0076); ohne Linie wird gepostet. */
export const insightsErwartet = (bereich: string | null | undefined) => bereich !== PAID;

export function insightZustand(posts: InsightPost[]): InsightZustand {
  if (posts.some((p) => p.status === 'confirmed')) return 'bestaetigt';
  return posts.length ? 'eingereicht' : 'offen';
}

/** Der Entwurf, den der Creator bearbeitet: sein eigener, sonst der jüngste. Nach Bestätigung keiner. */
export function bearbeitbarerPost(posts: InsightPost[]): InsightPost | null {
  if (posts.some((p) => p.status === 'confirmed')) return null;
  const neu = [...posts].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  return neu.find((p) => p.dashboard_eingereicht_at) || neu[0] || null;
}

/** Dateiname ohne den Zeitstempel davor, den der Upload setzt. */
export const screenshotName = (pfad: string) => pfad.split('/').pop()!.replace(/^\d{10,}-/, '');

export interface InsightKontext {
  postingFallback: string | null;
  groessen: Map<string, number>;
}

export function insightZeile(s: InsightStueck, posts: InsightPost[], k: InsightKontext) {
  const zustand = insightZustand(posts);
  const bestaetigt = posts.find((p) => p.status === 'confirmed') || null;
  const entwurf = bearbeitbarerPost(posts);
  const gezeigt = bestaetigt || entwurf;
  const pfade = gezeigt?.screenshot_pfade || [];
  return {
    id: s.id,
    label: `Video ${s.position ?? '–'}`,
    titel: s.titel || s.thema || s.video_name || '',
    format: formatText(s.content_format),
    postingDatum: s.posting_datum || k.postingFallback,
    nurScreenshots: nurScreenshots(s.content_format),
    zustand,
    postId: entwurf?.id ?? null,
    bearbeitbar: zustand !== 'bestaetigt',
    link: gezeigt?.link || null,
    screenshots: pfade.map((pfad): Screenshot => ({ pfad, name: screenshotName(pfad), groesse: k.groessen.get(pfad) ?? null })),
    am: gezeigt ? (gezeigt.dashboard_eingereicht_at || gezeigt.updated_at) : null,
  };
}

export type InsightZeile = ReturnType<typeof insightZeile>;

/** Zahl am Tab: offene Stücke, deren Posting-Datum erreicht ist. */
export function insightsDran(zeilen: Pick<InsightZeile, 'zustand' | 'postingDatum'>[], heute: string): number {
  return zeilen.filter((z) => z.zustand === 'offen' && z.postingDatum && z.postingDatum <= heute).length;
}
