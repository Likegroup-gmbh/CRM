// auswertungPdfKnopf.js
// Knopf „PDF-Export“ rechts neben den Filtern der Posts (Ghost wie im Kalender). Die Tabelle zeichnet
// ihn bei jedem Kategorie- oder Ebenenwechsel neu; ob gerade ein PDF läuft, steht deshalb hier und
// nicht am Element. Popover und Job: auswertungPdf.js.

import { renderSeitenButton } from '../../core/components/SeitenButton.js';

export const PDF_KNOPF = 'data-auswertung-pdf';
const LABEL = 'PDF-Export';
const LABEL_LAEUFT = 'PDF wird erstellt …';

let laeuft = false;

export const pdfLaeuft = () => laeuft;

export function pdfExportHtml() {
  return renderSeitenButton({
    icon: 'herunterladen',
    label: laeuft ? LABEL_LAEUFT : LABEL,
    title: 'Auswertung als PDF exportieren',
    disabled: laeuft,
    attrs: { [PDF_KNOPF]: '', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-busy': String(laeuft) }
  });
}

/** Zustand setzen und jeden Knopf auf der Seite nachziehen. */
export function setzePdfLaeuft(wert) {
  laeuft = wert;
  document.querySelectorAll(`[${PDF_KNOPF}]`).forEach((knopf) => {
    knopf.disabled = wert;
    if (wert) knopf.setAttribute('aria-disabled', 'true');
    else knopf.removeAttribute('aria-disabled');
    knopf.setAttribute('aria-busy', String(wert));
    const label = knopf.querySelector('span');
    if (label) label.textContent = wert ? LABEL_LAEUFT : LABEL;
  });
}
