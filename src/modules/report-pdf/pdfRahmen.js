// pdfRahmen.js
// Gemeinsamer Rahmen der PDF-Vorlagen (ADR 0080): Seite A4 quer, Kopf mit Logo-Lockup und Meta,
// Fuß mit Anschrift und Seitenzahl, dazu das Grund-Stylesheet. Reine Funktionen ohne DOM, weil
// sie auch in report-pdf-background laufen.

import { escapeHtml as esc } from '../../core/format.js';
import { LIKEGROUP, LIKEGROUP_LOGO_SVG } from '../../core/pdf/PdfBrand.js';

const LOGO_SRC = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LIKEGROUP_LOGO_SVG)}`;
const ANSCHRIFT = `${LIKEGROUP.name} · ${LIKEGROUP.street} · ${LIKEGROUP.zip} ${LIKEGROUP.city}`;

// Chromium in der Function lädt nur, was hier durchkommt (dazu die Request-Sperre dort)
const SICHER = /^(https:\/\/|data:image\/)/i;
export const bildUrl = (url) => (typeof url === 'string' && SICHER.test(url) ? url : '');

// Verlinkt wird nur zu Webseiten, nie zu javascript:, data: oder file:
const WEB_LINK = /^https?:\/\//i;
export const linkUrl = (url) => (typeof url === 'string' && WEB_LINK.test(url.trim()) ? url.trim() : '');

function lockupHtml(kunde) {
  const lg = `<img class="rp-lockup__lg" src="${LOGO_SRC}" alt="LikeGroup">`;
  if (!kunde) return lg;
  const logo = bildUrl(kunde.logoUrl);
  const links = logo
    ? `<img class="rp-lockup__kunde" src="${esc(logo)}" alt="${esc(kunde.name)}">`
    : `<span class="rp-lockup__name">${esc(kunde.name)}</span>`;
  if (!logo && !kunde.name) return lg;
  return `${links}<span class="rp-lockup__x">×</span>${lg}`;
}

/** @param {{ kunde?: { name?: string, logoUrl?: string|null }|null, meta?: string }} kopf */
export function kopfHtml({ kunde = null, meta = '' } = {}) {
  return `
    <header class="rp-kopf">
      <div class="rp-lockup">${lockupHtml(kunde)}</div>
      <div class="rp-kopf__meta">${esc(meta)}</div>
    </header>`;
}

export const fussHtml = (nr, gesamt) => `
    <footer class="rp-fuss"><span>${esc(ANSCHRIFT)}</span><span>Seite ${nr} von ${gesamt}</span></footer>`;

/**
 * @param {{ titel: string, css: string, fontCss?: string, bodyStyle?: string, seiten: string[] }} dok
 * @returns {string} HTML-Dokument
 */
export function pdfDokument({ titel, css, fontCss = '', bodyStyle = '', seiten }) {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>${esc(titel)}</title>
<style>${fontCss}${css}</style>
</head>
<body${bodyStyle ? ` style="${bodyStyle}"` : ''}>${seiten.join('')}
</body>
</html>`;
}

export const PDF_RAHMEN_CSS = `
@page { size: 297mm 210mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
:root {
  --akzent: rgb(243 11 97);
  --text: #111827;
  --leise: #6b7280;
  --linie: #e5e7eb;
  --grund: #f6f6f7;
  --rahmen: #ececee;
}
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body {
  font-family: 'Geist', 'Helvetica Neue', Arial, sans-serif;
  font-size: 9pt;
  line-height: 1.3;
  color: var(--text);
  -webkit-font-smoothing: antialiased;
}

.rp-seite {
  width: 297mm;
  height: 210mm;
  padding: 12mm 14mm 9mm;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--grund);
  break-after: page;
  page-break-after: always;
}
.rp-seite:last-child { break-after: auto; page-break-after: auto; }

.rp-kopf {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 4mm;
  margin-bottom: 7mm;
  border-bottom: 0.3mm solid var(--linie);
}
.rp-lockup { display: flex; align-items: center; gap: 2.5mm; height: 9mm; }
.rp-lockup__kunde { display: block; max-height: 9mm; max-width: 32mm; object-fit: contain; }
.rp-lockup__name { font-size: 10pt; font-weight: 600; }
.rp-lockup__x { font-size: 9pt; color: var(--leise); }
.rp-lockup__lg { display: block; height: 7mm; width: auto; }
.rp-kopf__meta {
  font-size: 8pt;
  font-weight: 500;
  text-transform: uppercase;
  color: var(--leise);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 150mm;
}

.rp-label {
  display: flex;
  align-items: center;
  gap: 3mm;
  font-size: 7.5pt;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--akzent);
}
.rp-label::before { content: ''; width: 7mm; height: 0.35mm; background: var(--akzent); }
.rp-punkt { color: var(--akzent); }

.rp-fuss {
  flex: none;
  margin-top: auto;
  padding-top: 4mm;
  display: flex;
  justify-content: space-between;
  font-size: 6.5pt;
  color: var(--leise);
}

/* Vorschau im Browser: Seiten untereinander, die PDF (print) bleibt unberührt */
@media screen {
  html { background: transparent; }
  body { padding: 8mm; }
  .rp-seite { margin: 0 auto 8mm; box-shadow: 0 1mm 4mm rgb(0 0 0 / 0.12); }
  .rp-seite:last-child { margin-bottom: 0; }
}
`;
