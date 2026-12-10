// reportPdfVorlage.js
// Vorlage des Report-PDF (ADR 0080): ein vollständiges HTML-Dokument aus dem View-Model
// (reportPdfModell). Läuft unverändert im Browser (Vorschau in PDF-Vorlagen) und in der Function
// report-pdf-background (Chromium page.pdf), deshalb nur reine Imports ohne DOM.
// Jede Seite ist ein fester Block A4 quer; umbrochen wird hier, nicht von Chrome.

import { escapeHtml as esc } from '../../core/format.js';
import { bildUrl, fussHtml, kopfHtml as rahmenKopfHtml, linkUrl, pdfDokument } from './pdfRahmen.js';
import { MAX_JE_SEITE, seitenAus, spaltenFuer } from './reportPdfSeiten.js';
import { REPORT_PDF_CSS } from './reportPdfStil.js';

const SEITE_BREITE_MM = 297;
const RAND_X_MM = 14;
const LUECKE_MM = 5;
// Höher passt der Text der Kachel nicht mehr auf die Seite
const BILD_MAX_MM = 100;
// Zeile „Ist-CPM“ unter den Werten (.rp-kachel__cpm), um so viel wird das Poster kürzer
const CPM_ZEILE_MM = 10;

const mm = (v) => Math.round(v * 10) / 10;

/** Kachelbreite und Posterhöhe in mm: 9:16, höchstens BILD_MAX_MM hoch (mit Ist-CPM weniger). */
export function kachelMasse(spalten, { mitCpm = false } = {}) {
  const breite = (SEITE_BREITE_MM - 2 * RAND_X_MM - (spalten - 1) * LUECKE_MM) / spalten;
  const max = BILD_MAX_MM - (mitCpm ? CPM_ZEILE_MM : 0);
  return { breite: mm(breite), bild: mm(Math.min((breite * 16) / 9, max)) };
}

const kopfHtml = (vm) => rahmenKopfHtml({ kunde: vm.kunde, meta: [vm.titel, vm.zeitraum].filter(Boolean).join(' · ') });

/** Stufe des Ist-CPM (Top … Sehr teuer) als Tag links vom Wert, leer ohne Stufe. */
const tagHtml = (stufe) => (stufe ? `<span class="rp-tag rp-tag--${esc(stufe.ton)}">${esc(stufe.text)}</span>` : '');

function kennzahlHtml(k) {
  return `
        <div class="rp-kennzahl">
          <div class="rp-kennzahl__label">${esc(k.label)}</div>
          <div class="rp-kennzahl__wert">${tagHtml(k.stufe)}<span>${esc(k.wert)}</span></div>
          <div class="rp-kennzahl__sub">${esc(k.sub)}</div>
        </div>`;
}

function deckblattHtml(vm, gesamt) {
  return `
  <section class="rp-seite rp-deckblatt">
    ${kopfHtml(vm)}
    <div class="rp-deckblatt__inhalt">
      <div class="rp-deckblatt__text">
        <div class="rp-label">Auswertung</div>
        <h1 class="rp-titel">${esc(vm.titel)}<span class="rp-punkt">.</span></h1>
        ${vm.untertitel ? `<p class="rp-untertitel">${esc(vm.untertitel)}</p>` : ''}
        <p class="rp-intro">${esc(vm.intro)}</p>
      </div>
      <div class="rp-kennzahlen${vm.mitCpm ? ' rp-kennzahlen--3' : ''}">${(vm.kennzahlen || []).map(kennzahlHtml).join('')}
      </div>
    </div>
    ${fussHtml(1, gesamt)}
  </section>`;
}

function kachelHtml(k) {
  const poster = bildUrl(k.posterUrl);
  const bild = poster
    ? `<img src="${esc(poster)}" alt="">`
    : '<span class="rp-kachel__ohne">Kein Poster</span>';
  const werte = (k.werte || []).map(w => `
            <div class="rp-wert"><span class="rp-wert__zahl">${esc(w.wert)}</span><span class="rp-wert__label">${esc(w.label)}</span></div>`).join('');
  // Die ganze Kachel ist der Link, ohne Icon, Hinweis oder Rahmen; ohne gültigen Link bleibt sie ein <article>
  const href = linkUrl(k.link);
  const tag = href ? 'a' : 'article';
  const attrs = href ? ` href="${esc(href)}" target="_blank" rel="noopener noreferrer"` : '';
  return `
      <${tag} class="rp-kachel"${attrs}>
        <div class="rp-kachel__bild">${bild}</div>
        <div class="rp-kachel__text">
          <div class="rp-kachel__plattform">${esc(k.plattform)}</div>
          <div class="rp-kachel__name">${esc(k.creator)}</div>
          <div class="rp-kachel__sub">${esc(k.unterzeile)}</div>
          <div class="rp-kachel__werte">${werte}
          </div>${k.cpm == null ? '' : `
          <div class="rp-kachel__cpm"><span class="rp-wert__label">Ist-CPM</span><span class="rp-kachel__cpm-wert">${tagHtml(k.cpmStufe)}<span class="rp-wert__zahl">${esc(k.cpm)}</span></span></div>`}
        </div>
      </${tag}>`;
}

function kachelSeiteHtml(vm, kacheln, { von, gesamtPosts, nr, gesamt }) {
  const bis = von + kacheln.length - 1;
  const bereich = von === bis ? `Post ${von}` : `Posts ${von}–${bis}`;
  return `
  <section class="rp-seite rp-kachelseite">
    ${kopfHtml(vm)}
    <div class="rp-label">${esc(`${bereich} von ${gesamtPosts}`)}</div>
    <div class="rp-reihe">${kacheln.map(kachelHtml).join('')}
    </div>
    ${fussHtml(nr, gesamt)}
  </section>`;
}

/**
 * @param {ReturnType<import('./reportPdfModell.js').reportPdfVm>} vm
 * @param {{ maxJeSeite?: number, fontCss?: string }} [opts] - fontCss aus schriftCss()
 * @returns {string} HTML-Dokument
 */
export function renderReportPdf(vm, { maxJeSeite = MAX_JE_SEITE, fontCss = '' } = {}) {
  const kacheln = vm?.kacheln || [];
  const seiten = seitenAus(kacheln, maxJeSeite);
  const gesamt = 1 + seiten.length;
  const { breite, bild } = kachelMasse(spaltenFuer(kacheln.length, maxJeSeite), { mitCpm: vm?.mitCpm === true });
  let von = 1;
  const kachelSeiten = seiten.map((seite, i) => {
    const html = kachelSeiteHtml(vm, seite, { von, gesamtPosts: kacheln.length, nr: i + 2, gesamt });
    von += seite.length;
    return html;
  });
  return pdfDokument({
    titel: vm?.titel || 'Report',
    css: REPORT_PDF_CSS,
    fontCss,
    bodyStyle: `--kachel-breite: ${breite}mm; --bild-hoehe: ${bild}mm; --luecke: ${LUECKE_MM}mm`,
    seiten: [deckblattHtml(vm || {}, gesamt), ...kachelSeiten]
  });
}
