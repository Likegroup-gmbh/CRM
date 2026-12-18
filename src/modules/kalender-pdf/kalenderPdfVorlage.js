// kalenderPdfVorlage.js
// Vorlage des Kalender-PDF (ADR 0080): der Zeitraum der Kalenderansicht als Raster A4 quer, im Monat kompakt
// (Avatar mit Profilbild, Titel, Creator, Plattform · Typ wie die Kompakt-Karte des Kalenders), in der Woche als
// Karten mit Poster oder kompakt. Nichts wird abgeschnitten und nichts ausgelagert: Texte brechen um, die Höhe
// eines Eintrags folgt dem Text (kalenderPdfZeilen.js), jedes Video steht in seiner Tageszelle und die Wochenzeilen
// wachsen mit. Wird es zu voll, läuft das Raster auf weiteren Seiten weiter (kalenderPdfSeiten.js).
// Beim freien Zeitraum läuft ein Raster über alle Monate; jede Seite nennt im Titel die Monate ihrer Tage,
// am Ersten eines Monats steht „1. Jan.“ in der Zelle.
// Reine Funktion ohne DOM wie reportPdfVorlage.

import { escapeHtml as esc } from '../../core/format.js';
import { fussHtml, kopfHtml, pdfDokument } from '../report-pdf/pdfRahmen.js';
import { eintragHtml, farbStil, karteHtml } from './kalenderPdfEintrag.js';
import { seitenAus } from './kalenderPdfSeiten.js';
import { KALENDER_PDF_CSS, MASSE as M } from './kalenderPdfStil.js';
import { hoeheEintrag, hoeheKarte } from './kalenderPdfZeilen.js';

function kopfText(tag, modus) {
  if (modus === 'woche') return tag.kurz;
  if (modus === 'zeitraum' && tag.ersterTag) return tag.kurz;
  return tag.tag;
}

function tagHtml({ tag, eintraege, fortsetzung }, { vm, karten, opts }) {
  const hinweis = fortsetzung && eintraege.length ? '<span class="kp-forts">Fortsetzung</span>' : '';
  const eintrag = karten ? karteHtml : eintragHtml;
  return `
        <div class="kp-tag${tag.imZeitraum ? '' : ' is-aussen'}">
          <div class="kp-tag__kopf"><span>${esc(kopfText(tag, vm.modus))}</span>${hinweis}</div>${eintraege.map(e => eintrag(e, opts)).join('')}
        </div>`;
}

function legendeHtml(vm) {
  const chips = (vm.produktionen || []).map(p => `
        <span class="kp-chip" style="${farbStil(p.farbe)}" title="${esc(p.name)}"><span class="kp-dot"></span><span class="kp-chip__name">${esc(p.kurz)}</span><span class="kp-chip__zahl">${Number(p.anzahl) || 0}</span></span>`).join('');
  return `<div class="kp-legende">${chips}<span class="kp-zaehler">${esc(vm.zaehler)}</span></div>`;
}

const kopf = (vm) => kopfHtml({ kunde: vm.kunde, meta: [vm.titel, vm.untertitel].filter(Boolean).join(' · ') });
const MODUS_LABEL = { woche: 'Woche', monat: 'Monat' };

/** Monate der Tage einer Seite in ihrer Reihenfolge (Fülltage vor dem ersten Monat tragen keinen). */
const monateDerSeite = ({ zeilen }) => [...new Set(zeilen.flatMap(z => z.tage).map(t => t.tag.monat).filter(Boolean))];

/** Titel und Label je Seite: im Zeitraum die Monate der Seite, sonst der Zeitraum der Ansicht. */
function seitenKoepfe(vm, seiten) {
  if (vm.modus !== 'zeitraum') {
    return seiten.map((_, i) => ({
      titel: vm.zeitraum,
      label: ['Kalender', MODUS_LABEL[vm.modus] || 'Monat', i ? 'Fortsetzung' : ''].filter(Boolean).join(' · ')
    }));
  }
  const monate = seiten.map(monateDerSeite);
  return monate.map((m, i) => ({
    titel: m.length > 1 ? `${m[0]} – ${m[m.length - 1]}` : m[0] || vm.zeitraum,
    label: ['Kalender', vm.zeitraum, i && m[0] && m[0] === monate[i - 1].at(-1) ? 'Fortsetzung' : ''].filter(Boolean).join(' · ')
  }));
}

function rasterSeiteHtml(vm, { zeilen, hoehen }, { nr, gesamt, karten, opts, kopfzeile }) {
  return `
  <section class="rp-seite kp-kalender">
    ${kopf(vm)}
    <div class="kp-titelzeile">
      <div>
        <div class="rp-label">${esc(kopfzeile.label)}</div>
        <h1 class="kp-titel">${esc(kopfzeile.titel)}<span class="rp-punkt">.</span></h1>
      </div>
      ${legendeHtml(vm)}
    </div>
    <div class="kp-raster${karten ? ' kp-raster--karten' : ''}" style="--zeilen: ${hoehen.map(z => `minmax(${z}mm, auto)`).join(' ')}">
      ${(vm.wochentage || []).map(wt => `<div class="kp-wt">${esc(wt)}</div>`).join('')}${zeilen.flatMap(z => z.tage).map(t => tagHtml(t, { vm, karten, opts })).join('')}
    </div>
    ${fussHtml(nr, gesamt)}
  </section>`;
}

/**
 * @param {ReturnType<import('./kalenderPdfModell.js').kalenderPdfVm>} vm
 * @param {{ fontCss?: string }} [opts] - fontCss aus schriftCss()
 * @returns {string} HTML-Dokument
 */
export function renderKalenderPdf(vm, { fontCss = '' } = {}) {
  const v = { ...vm, wochen: vm?.wochen || [] };
  const karten = v.dichte === 'karten';
  const opts = { mitProduktion: (v.produktionen || []).length > 1 };
  const seiten = seitenAus(v.wochen, karten
    ? { hoehe: hoeheKarte, gap: M.karteGap }
    : { hoehe: e => hoeheEintrag(e, opts), gap: M.eintragGap });
  const koepfe = seitenKoepfe(v, seiten);

  return pdfDokument({
    titel: [v.titel, v.zeitraum].filter(Boolean).join(' – ') || 'Kalender',
    css: KALENDER_PDF_CSS,
    fontCss,
    seiten: seiten.map((seite, i) => rasterSeiteHtml(v, seite, {
      nr: i + 1, gesamt: seiten.length, karten, opts, kopfzeile: koepfe[i]
    }))
  });
}
