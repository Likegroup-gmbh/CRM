// kalenderPdfQuelle.js
// Echte Daten des Kalender-PDF für PDF-Vorlagen: dieselbe Abfrage wie der Kalender der
// Kampagnenseite (ladeKampagnenKalender) und dasselbe Modell. Ohne Produktion zeigt das Modell die
// ganze Kampagne (Sicht „Kalender“ der Kampagnenseite), mit Produktion deren Umfang (Videos-Tab).
// Poster kommen wie beim Report-PDF als frische Signed URLs von poster-urls. Der Export aus dem Kalender
// selbst (kalenderPdfExport.js) braucht hier nur den Kopf: Modell und Ansicht hat der Kalender schon.

import { ladeKampagnenKalender } from '../kampagne/kampagneKalenderDaten.js';
import { kalenderModell } from '../kampagne/kampagneKalenderModell.js';
import { kundeVon, logoDataUrl, posterLinks } from '../report-pdf/reportPdfQuelle.js';

const KAMPAGNEN_LIMIT = 20;
const KAMPAGNE_SELECT = 'id, kampagnenname, unternehmen:unternehmen_id(firmenname, logo_url), marke:marke_id(markenname, logo_url)';

/** Kampagnen nach Name, ohne Suchtext die neuesten. */
export async function sucheKalenderKampagnen(text = '') {
  let query = window.supabase.from('kampagne').select(KAMPAGNE_SELECT)
    .order('created_at', { ascending: false }).limit(KAMPAGNEN_LIMIT);
  const such = String(text).trim();
  if (such) query = query.ilike('kampagnenname', `%${such}%`);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/** Kunde fürs Logo-Lockup im Kopf; ohne lesbares Logo steht dort der Name. */
async function kundeMitLogo(kampagne) {
  const kunde = kundeVon(kampagne);
  const logoUrl = await logoDataUrl(kunde.logoQuelle).catch(() => null);
  return { name: kunde.name, logoUrl };
}

/**
 * Kampagne und Kunde für den Kopf des PDF (Export aus dem Kalender, der nur die Kampagnen-ID kennt).
 * @returns {Promise<{ kampagne: object, kunde: { name: string, logoUrl: string|null } }>}
 */
export async function ladeKalenderKopf(kampagneId) {
  const { data: kampagne, error } = await window.supabase.from('kampagne').select(KAMPAGNE_SELECT)
    .eq('id', kampagneId).single();
  if (error) throw error;
  return { kampagne, kunde: await kundeMitLogo(kampagne) };
}

/**
 * Videos, Poster-Dateien und Produktionen der Kampagne, dazu das Kundenlogo.
 * @returns {Promise<{ rows: object[], dateien: Map<string, object>, produktionen: object[],
 *   kunde: { name: string, logoUrl: string|null } }>}
 */
export async function ladeKalenderDaten(kampagne) {
  const [daten, kunde] = await Promise.all([
    ladeKampagnenKalender(kampagne.id, { mitProduktionen: true }),
    kundeMitLogo(kampagne)
  ]);
  return { ...daten, produktionen: daten.produktionen || [], kunde };
}

/** Modell der ganzen Kampagne oder, mit `produktionId`, einer Produktion. */
export function kalenderModellFuer(daten, produktionId = '') {
  const scope = produktionId ? { umfang: 'auswahl', produktionId } : { umfang: 'kampagne' };
  return kalenderModell(daten?.rows || [], { produktionen: daten?.produktionen || [], dateien: daten?.dateien, scope });
}

/**
 * Signierte Poster-Links je Video (nur Einträge mit Datei).
 * @param {object[]} eintraege - aus kalenderModell
 * @returns {Promise<Map<string, string>>} Video-ID → URL
 */
export function kalenderPosterLinks(eintraege) {
  const refs = new Map();
  (eintraege || []).forEach((e) => {
    if (e.datei?.id) refs.set(e.id, { typ: 'video', id: e.datei.id });
  });
  return refs.size ? posterLinks(refs) : Promise.resolve(new Map());
}
