// pdfVorlagen.js
// Alle PDF-Vorlagen, die report-pdf-background druckt (ADR 0080). Der Job nennt die Vorlage in
// `eingabe.vorlage` (fehlt sie, ist es das Report-PDF); `gueltig` prüft das View-Model, bevor
// Chromium startet. PDF-Vorlagen im Accounting zeigt dieselbe Liste als Umschalter.
// `rollen`: wer die Vorlage drucken darf (Rolle des Benutzers); ohne Angabe jeder freigeschaltete Nutzer.
// Das View-Model kommt vom Client, die Function druckt nur, was der Aufrufer selbst gebaut hat. Das
// Report-PDF dürfen deshalb Team und Kunden drucken (ADR 0096), Gäste und andere Rollen nicht.

import { renderKalenderPdf } from '../kalender-pdf/kalenderPdfVorlage.js';
import { renderReportPdf } from './reportPdfVorlage.js';

export const STANDARD_VORLAGE = 'report';

const TEAM_UND_KUNDE = ['admin', 'mitarbeiter', 'kunde', 'kunde_editor'];

export const PDF_VORLAGEN = {
  report: {
    label: 'Auswertung',
    rollen: TEAM_UND_KUNDE,
    render: renderReportPdf,
    gueltig: (vm) => Array.isArray(vm?.kacheln)
  },
  kalender: {
    label: 'Kalender',
    rollen: null,
    render: renderKalenderPdf,
    gueltig: (vm) => Array.isArray(vm?.wochen)
  }
};

/** @returns {typeof PDF_VORLAGEN[keyof typeof PDF_VORLAGEN] | null} */
export function pdfVorlage(id = STANDARD_VORLAGE) {
  return Object.hasOwn(PDF_VORLAGEN, id) ? PDF_VORLAGEN[id] : null;
}

/** Darf ein Benutzer mit dieser Rolle die Vorlage drucken? */
export function darfVorlageDrucken(vorlage, rolle) {
  return !!vorlage && (!vorlage.rollen || vorlage.rollen.includes(rolle));
}
