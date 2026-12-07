// Volles Auslesen eines neu angelegten Produkts, angewendet auf dem Server (ADR 0092):
// der Job trägt die Produkt-ID, site-extract-background schreibt leere Spalten und Bilder
// selbst ins Produkt. Der Browser wartet nur noch, um die Tabelle nachzuziehen; schließt der
// Tab vorher, läuft das Befüllen trotzdem zu Ende.

import { requestExtractJob } from '../../core/form/ai/SiteExtractHandler.js';
import { ladeProdukt } from '../briefing/create/briefingProduktSync.js';

/**
 * @param {string} produktId
 * @param {string} url
 * @returns {Promise<{ produkt: object|null, angewendet: { felder: string[], bilder: number }|null }>}
 */
export async function liesProduktAufServerAus(produktId, url) {
  const ergebnis = await requestExtractJob({ entity: 'produkt', url, entityId: produktId });
  const produkt = await ladeProdukt(produktId).catch(() => null);
  return { produkt, angewendet: ergebnis?.angewendet || null };
}
