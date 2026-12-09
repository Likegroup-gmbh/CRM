// pdfVorlagen.js
// Alle PDF-Vorlagen, die report-pdf-background druckt (ADR 0080). Der Job nennt die Vorlage in
// `eingabe.vorlage` (fehlt sie, ist es das Report-PDF); `gueltig` prüft das View-Model, bevor
// Chromium startet. PDF-Vorlagen im Accounting zeigt dieselbe Liste als Umschalter.
// `nurAdmin`: das View-Model kommt vom Client, also nur Vorlagen ohne Zahlen, die als Beleg gelten, für
// alle freigeschalteten Nutzer (Kalender). Das Report-PDF bleibt beim Admin, bis die Function die
// Daten selbst lädt (ADR 0080, Folgen).

import { renderKalenderPdf } from '../kalender-pdf/kalenderPdfVorlage.js';
import { renderReportPdf } from './reportPdfVorlage.js';

export const STANDARD_VORLAGE = 'report';

export const PDF_VORLAGEN = {
  report: {
    label: 'Auswertung',
    nurAdmin: true,
    render: renderReportPdf,
    gueltig: (vm) => Array.isArray(vm?.kacheln)
  },
  kalender: {
    label: 'Kalender',
    nurAdmin: false,
    render: renderKalenderPdf,
    gueltig: (vm) => Array.isArray(vm?.wochen)
  }
};

/** @returns {typeof PDF_VORLAGEN[keyof typeof PDF_VORLAGEN] | null} */
export function pdfVorlage(id = STANDARD_VORLAGE) {
  return Object.hasOwn(PDF_VORLAGEN, id) ? PDF_VORLAGEN[id] : null;
}
