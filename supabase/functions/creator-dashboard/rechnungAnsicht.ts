// Rechnungen in Creator-Sprache (PRD 3.7): Sperrgrund, Angaben zum Abschreiben, Zustand je Rechnung.
// Ohne I/O und ohne URL-Importe, damit vitest die Datei lädt.

export type RechnungSperre = 'vertrag' | 'vertrag_pruefung' | 'anlieferung';
export type RechnungZustand = 'pruefung' | 'zurueckgewiesen' | 'angenommen' | 'bezahlt';

export const LIKEGROUP_EMPFAENGER = 'LikeGroup GmbH';
export const LIKEGROUP_ADRESSE = 'Jakob-Latscha-Straße 3, 60314 Frankfurt am Main';

/** Sperrgrund aus rechnung_sperren; ein Vertrag Zur Prüfung bekommt einen eigenen Text. */
export function sperreAnsicht(sperre: string | null, vertragZustand: string | null): RechnungSperre | null {
  if (sperre === 'vertrag') return vertragZustand === 'pruefung' ? 'vertrag_pruefung' : 'vertrag';
  if (sperre === 'anlieferung') return 'anlieferung';
  return null;
}

/** Offen, Rückfrage und die Qonto-Status sieht der Creator als Angenommen. */
export function rechnungZustand(status: string | null): RechnungZustand {
  if (status === 'Zur Prüfung') return 'pruefung';
  if (status === 'Zurückgewiesen') return 'zurueckgewiesen';
  if (status === 'Bezahlt') return 'bezahlt';
  return 'angenommen';
}

/** "https://www.instagram.com/julia/" → "@julia"; ein Handle bleibt ein Handle. */
export function kanalHandle(wert: string | null | undefined): string | null {
  const text = String(wert ?? '').trim();
  if (!text) return null;
  const url = /^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com|tiktok\.com|youtube\.com)\/@?([^/?#\s]+)/i.exec(text);
  const name = (url ? url[1] : text).replace(/^@/, '');
  return name ? `@${name}` : null;
}

const MEHRZAHL: Record<string, string> = {
  'UGC-Video': 'UGC-Videos', Video: 'Videos', Reel: 'Reels', 'Feed-Post': 'Feed-Posts', Story: 'Storys', Foto: 'Fotos',
};

/** "4 UGC-Videos inkl. Rohmaterial" aus dem gebuchten Content des Vertrags. */
export function gebuchterContentText(gebucht: { art: string; anzahl: number }[], rohmaterial: boolean): string | null {
  const teile = gebucht.map((z) => `${z.anzahl} ${z.anzahl === 1 ? z.art : (MEHRZAHL[z.art] ?? z.art)}`);
  if (!teile.length) return null;
  const liste = teile.length > 1 ? `${teile.slice(0, -1).join(', ')} und ${teile[teile.length - 1]}` : teile[0];
  return rohmaterial ? `${liste} inkl. Rohmaterial` : liste;
}

/** "30_tage" → 30; ohne Angabe null. */
export function zahlungsTage(zahlungsziel: string | null): number | null {
  const m = /^(\d+)_tage$/.exec(String(zahlungsziel ?? ''));
  return m ? Number(m[1]) : null;
}

export interface RechnungRow {
  id: string;
  rechnung_nr: string | null;
  gestellt_am: string | null;
  nettobetrag: number | string | null;
  status: string | null;
  eingereicht_werte: { rechnungsdatum?: string | null; betraege?: { nettobetrag?: number | null } } | null;
  zurueckgewiesen_grund: string | null;
  created_at: string | null;
}

/** Zeile der Tabelle „Deine Rechnungen“. Bis zum Bestätigen stehen Datum und Betrag nur in eingereicht_werte. */
export function rechnungZeile(r: RechnungRow) {
  const zustand = rechnungZustand(r.status);
  const betrag = r.nettobetrag ?? r.eingereicht_werte?.betraege?.nettobetrag ?? null;
  return {
    id: r.id,
    nummer: r.rechnung_nr || null,
    datum: r.gestellt_am || r.eingereicht_werte?.rechnungsdatum || null,
    betrag: betrag === null || betrag === '' ? null : Number(betrag),
    zustand,
    grund: zustand === 'zurueckgewiesen' ? (r.zurueckgewiesen_grund || null) : null,
  };
}

export interface AngabenQuelle {
  brand: string | null;
  po: string | null;
  gebucht: string | null;
  kanal: string | null;
  agentur: string | null;
  creatorName: string | null;
}

/** Schritt 1 „Rechnung schreiben“. Agentur und Creator-Name nur, wenn ein Management dazwischen ist. */
export function rechnungsAngaben(q: AngabenQuelle): { label: string; wert: string }[] {
  return [
    { label: 'Empfänger', wert: LIKEGROUP_EMPFAENGER },
    { label: 'Adresse', wert: LIKEGROUP_ADRESSE },
    q.agentur ? { label: 'Agentur', wert: q.agentur } : null,
    q.agentur && q.creatorName ? { label: 'Creator', wert: q.creatorName } : null,
    q.brand ? { label: 'Brand', wert: q.brand } : null,
    q.po ? { label: 'PO-Nummer', wert: q.po } : null,
    q.gebucht ? { label: 'Gebuchter Content', wert: q.gebucht } : null,
    q.kanal ? { label: 'Kanalname', wert: q.kanal } : null,
  ].filter(Boolean) as { label: string; wert: string }[];
}
