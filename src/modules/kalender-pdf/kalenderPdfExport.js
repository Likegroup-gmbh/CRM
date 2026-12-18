// kalenderPdfExport.js
// Eine Strecke für jedes Kalender-PDF (ADR 0080): Kopf (Titel, Untertitel), frische Poster, View-Model,
// Dateiname und Job. Der Button „PDF-Export“ im Kalender (Kampagnenseite und Videos-Tab, beide
// kampagneKalender.js) und PDF-Vorlagen gehen hier durch, damit PDF und Probe-PDF nicht auseinanderlaufen.

import { dateinameFuer, erzeugePdf } from '../report-pdf/reportPdfJob.js';
import { imZeitraum, kalenderPdfVm } from './kalenderPdfModell.js';
import { kalenderPosterLinks } from './kalenderPdfQuelle.js';

/**
 * Ganze Kampagne oder eine Produktion (Umfang im Videos-Tab), mit Linie, wenn nur eine gezeigt wird.
 * @param {{ kampagne?: { kampagnenname?: string }|null, produktion?: { name?: string }|null, linie?: string }} umfang
 * @returns {{ titel: string, untertitel: string }}
 */
export function kalenderKopf({ kampagne = null, produktion = null, linie = '' } = {}) {
  const kampagnenname = kampagne?.kampagnenname || '';
  if (!produktion) return { titel: kampagnenname || 'Kampagne', untertitel: 'Alle Produktionen' };
  const titel = [produktion.name || 'Produktion', linie].filter(Boolean).join(' · ');
  return { titel, untertitel: kampagnenname };
}

/** Poster zeigt die Vorlage nur in der Woche als Karten (kalenderPdfVm.dichte), nie im freien Zeitraum. */
export const mitPostern = ({ modus, dichte }) => modus === 'woche' && dichte !== 'kompakt';

/**
 * Signed URLs leben nur Minuten: direkt vor dem Druck für die Videos im Zeitraum holen.
 * @param {object} modell - kalenderModell
 * @param {{ modus: string, anker: Date|string, dichte?: string, suche?: string, ausgeblendet?: Set }} ansicht
 * @returns {Promise<Map<string, string>>}
 */
export async function frischePoster(modell, ansicht) {
  if (!mitPostern(ansicht)) return new Map();
  const mitDatei = imZeitraum(modell, ansicht).filter(e => e.datei);
  return kalenderPosterLinks(mitDatei).catch((e) => {
    console.warn('Kalender-PDF: Poster nicht abrufbar', e);
    return new Map();
  });
}

/** „Kalender Herbst-Kampagne – November 2026.pdf“ */
export const kalenderDateiname = (vm) => dateinameFuer([vm?.titel, vm?.zeitraum].filter(Boolean).join(' – '), 'Kalender');

/** Fertiges View-Model drucken und herunterladen. */
export function druckeKalenderPdf(vm, onSchritt) {
  return erzeugePdf({ vorlage: 'kalender', vm, dateiname: kalenderDateiname(vm), onSchritt });
}

/**
 * Den Zeitraum so drucken, wie der Kalender ihn zeigt.
 * @param {{ modell: object, ansicht: object, kopf: { titel: string, untertitel: string },
 *   kunde?: { name?: string, logoUrl?: string|null }|null, onSchritt?: (schritt: string) => void }} auftrag
 */
export async function exportiereKalenderPdf({ modell, ansicht, kopf, kunde = null, onSchritt }) {
  const posterUrls = await frischePoster(modell, ansicht);
  const vm = kalenderPdfVm(modell, { ...ansicht, ...kopf, kunde, posterUrls });
  return druckeKalenderPdf(vm, onSchritt);
}
