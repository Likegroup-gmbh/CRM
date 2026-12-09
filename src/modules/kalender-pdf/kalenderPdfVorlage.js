// kalenderPdfVorlage.js
// Vorlage des Kalender-PDF (ADR 0080): der Zeitraum der Kalenderansicht als Raster auf einer
// Seite A4 quer, im Monat kompakt (Titel, Creator · Format wie die Kompakt-Karte des Kalenders), in der
// Woche als Karten mit Poster oder kompakt. Passt ein Tag nicht in seine Zelle, wird er einzeilig, dann
// steht im Tageskopf „+N weitere“ und die übrigen Videos folgen auf Seiten
// „Weitere Videos“, damit das PDF vollständig bleibt. Reine Funktion ohne DOM wie reportPdfVorlage.

import { escapeHtml as esc } from '../../core/format.js';
import { bildUrl, fussHtml, kopfHtml, pdfDokument } from '../report-pdf/pdfRahmen.js';
import { FARBEN, KALENDER_PDF_CSS, MASSE as M, OHNE_FARBE } from './kalenderPdfStil.js';

const SPALTEN_JE_SEITE = 2;

const mm = (v) => Math.round(v * 100) / 100;
const farbStil = (index) => {
  const f = (Number.isInteger(index) && FARBEN[index]) || OHNE_FARBE;
  return `--kp-bg:${f.bg};--kp-dot:${f.dot};--kp-text:${f.text}`;
};

/** Höhe einer Wochenzeile in mm: das Raster teilt sich auf die Wochen auf. */
export function zeilenHoehe(wochen) {
  const n = Math.max(1, wochen);
  return mm((M.raster - M.wochentage - n * M.linie) / n);
}

const FORMEN = {
  karten: [M.karte, M.karteGap],
  kompakt: [M.eintrag, M.eintragGap],
  zeile: [M.zeile, M.eintragGap]
};

/** Wie viele Einträge der Form (`karten`, `kompakt` zweizeilig, `zeile` einzeilig) eine Tageszelle fasst. */
export function kapazitaet(zeile, form) {
  const [hoehe, gap] = FORMEN[form] || FORMEN.kompakt;
  return Math.max(1, Math.floor((zeile - 2 * M.tagPad - M.tagKopf) / (hoehe + gap)));
}

/**
 * Je Tag Form, sichtbare Einträge und der Rest für die Seiten „Weitere Videos“. Kompakt wird ein voller
 * Tag einzeilig, bevor etwas überläuft; „+N weitere“ steht im Tageskopf und kostet keinen Platz.
 */
function aufteilen(wochen, zeile, dichte) {
  const formen = dichte === 'karten' ? ['karten'] : ['kompakt', 'zeile'];
  const rest = [];
  const raster = wochen.map(w => w.map((tag) => {
    const alle = tag.eintraege || [];
    const form = formen.find(f => alle.length <= kapazitaet(zeile, f)) || formen[formen.length - 1];
    const kap = kapazitaet(zeile, form);
    if (alle.length <= kap) return { tag, form, zeigen: alle, mehr: 0 };
    rest.push({ tag, eintraege: alle.slice(kap) });
    return { tag, form, zeigen: alle.slice(0, kap), mehr: alle.length - kap };
  }));
  return { raster, rest };
}

/** Zeilen der Seiten „Weitere Videos“ in Spalten fester Höhe; ein Tagkopf steht nie allein unten. */
export function spaltenAus(gruppen) {
  const spalten = [];
  let frei = 0;
  const neu = () => { spalten.push([]); frei = M.spalte; };
  const setze = (zeile, hoehe) => { spalten[spalten.length - 1].push(zeile); frei -= hoehe; };
  gruppen.forEach(({ tag, eintraege }) => {
    if (frei < M.listeTag + M.listeZeile) neu();
    setze({ tag }, M.listeTag);
    eintraege.forEach((e) => {
      if (frei < M.listeZeile) {
        neu();
        setze({ tag, fortsetzung: true }, M.listeTag);
      }
      setze({ e }, M.listeZeile);
    });
  });
  return spalten;
}

const titelOder = (e, klasse) => (e.titel
  ? `<span class="${klasse}">${esc(e.titel)}</span>`
  : `<span class="${klasse} is-leer">Ohne Titel</span>`);

const produktionHtml = (e) => `<span class="kp-eintrag__produktion">${esc(e.produktion)}</span>`;

/**
 * Wie die Kompakt-Karte des Kalenders: Initial, Titel, darunter Produktion · Creator, wenn das PDF mehrere
 * Produktionen zeigt, sonst Creator · Format.
 */
function eintragHtml(e, { mitProduktion }) {
  const creator = `<span class="kp-eintrag__creator">${esc(e.creator)}</span>`;
  const meta = mitProduktion ? `${produktionHtml(e)}${creator}` : `${creator}<span class="kp-eintrag__format">${esc(e.format)}</span>`;
  return `<div class="kp-eintrag" style="${farbStil(e.farbe)}"><span class="kp-avatar">${esc(e.initial)}</span><span class="kp-eintrag__text">${titelOder(e, 'kp-eintrag__titel')}<span class="kp-eintrag__meta">${meta}</span></span></div>`;
}

/** Voller Tag: eine Zeile, Titel (sonst Creator) und Produktion bzw. Creator oder Format. */
function zeileHtml(e, { mitProduktion }) {
  const haupt = e.titel || e.creator;
  const neben = mitProduktion
    ? produktionHtml(e)
    : `<span class="kp-eintrag__creator">${esc(e.titel ? e.creator : e.format)}</span>`;
  return `<div class="kp-eintrag kp-eintrag--zeile" style="${farbStil(e.farbe)}"><span class="kp-dot"></span><span class="kp-eintrag__titel">${esc(haupt)}</span><span class="kp-eintrag__meta">${neben}</span></div>`;
}

const EINTRAG = { karten: karteHtml, kompakt: eintragHtml, zeile: zeileHtml };

function karteHtml(e) {
  const poster = bildUrl(e.posterUrl);
  const titel = titelOder(e, 'kp-karte__titel');
  return `
          <div class="kp-karte" style="${farbStil(e.farbe)}">
            <div class="kp-karte__poster">${poster ? `<img src="${esc(poster)}" alt="">` : esc(e.initial)}</div>
            <div class="kp-karte__text">
              ${titel}
              <div class="kp-karte__creator">${esc(e.creator)}</div>
              <div class="kp-karte__format">${esc(e.format)}</div>
              <div class="kp-karte__produktion"><span class="kp-dot"></span><span>${esc(e.produktion)}</span></div>
            </div>
          </div>`;
}

function tagHtml({ tag, form, zeigen, mehr }, { vm, seiteVon }) {
  const kopf = vm.modus === 'woche' ? tag.kurz : tag.tag;
  const verweis = mehr ? `<span class="kp-mehr">+${mehr} weitere · S. ${seiteVon.get(tag.iso)}</span>` : '';
  const opts = { mitProduktion: (vm.produktionen || []).length > 1 };
  return `
        <div class="kp-tag${tag.imZeitraum ? '' : ' is-aussen'}">
          <div class="kp-tag__kopf"><span>${esc(kopf)}</span>${verweis}</div>${zeigen.map(e => EINTRAG[form](e, opts)).join('')}
        </div>`;
}

function legendeHtml(vm) {
  const chips = (vm.produktionen || []).map(p => `
        <span class="kp-chip" style="${farbStil(p.farbe)}" title="${esc(p.name)}"><span class="kp-dot"></span><span class="kp-chip__name">${esc(p.kurz)}</span><span class="kp-chip__zahl">${Number(p.anzahl) || 0}</span></span>`).join('');
  return `<div class="kp-legende">${chips}<span class="kp-zaehler">${esc(vm.zaehler)}</span></div>`;
}

const kopf = (vm) => kopfHtml({ kunde: vm.kunde, meta: [vm.titel, vm.untertitel].filter(Boolean).join(' · ') });
const modusLabel = (vm) => `Kalender · ${vm.modus === 'woche' ? 'Woche' : 'Monat'}`;

function rasterSeiteHtml(vm, { raster, zeile, seiteVon, gesamt }) {
  return `
  <section class="rp-seite kp-kalender">
    ${kopf(vm)}
    <div class="kp-titelzeile">
      <div>
        <div class="rp-label">${esc(modusLabel(vm))}</div>
        <h1 class="kp-titel">${esc(vm.zeitraum)}<span class="rp-punkt">.</span></h1>
      </div>
      ${legendeHtml(vm)}
    </div>
    <div class="kp-raster${vm.dichte === 'karten' ? ' kp-raster--karten' : ''}" style="--zeile: ${zeile}mm">
      ${(vm.wochentage || []).map(wt => `<div class="kp-wt">${esc(wt)}</div>`).join('')}${raster.flat().map(z => tagHtml(z, { vm, seiteVon })).join('')}
    </div>
    ${fussHtml(1, gesamt)}
  </section>`;
}

function listeZeileHtml(z) {
  if (z.tag) return `<div class="kp-liste-tag">${esc(z.tag.datum)}${z.fortsetzung ? ' <span>(Fortsetzung)</span>' : ''}</div>`;
  const { e } = z;
  return `<div class="kp-liste-zeile" style="${farbStil(e.farbe)}"><span class="kp-dot"></span>${titelOder(e, 'kp-liste-zeile__titel')}<span class="kp-liste-zeile__creator">${esc(e.creator)}</span><span class="kp-liste-zeile__format">${esc(e.format)}</span><span class="kp-liste-zeile__produktion">${esc(e.produktion)}</span></div>`;
}

function weitereSeiteHtml(vm, spalten, { nr, gesamt }) {
  return `
  <section class="rp-seite kp-weitere">
    ${kopf(vm)}
    <div class="rp-label">${esc(`Weitere Videos · ${vm.zeitraum}`)}</div>
    <div class="kp-spalten">${spalten.map(s => `
      <div class="kp-spalte">${s.map(listeZeileHtml).join('')}</div>`).join('')}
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
  const zeile = zeilenHoehe(v.wochen.length);
  const { raster, rest } = aufteilen(v.wochen, zeile, v.dichte);
  const spalten = spaltenAus(rest);
  const seiten = [];
  for (let i = 0; i < spalten.length; i += SPALTEN_JE_SEITE) seiten.push(spalten.slice(i, i + SPALTEN_JE_SEITE));
  const gesamt = 1 + seiten.length;

  const seiteVon = new Map();
  seiten.forEach((seite, i) => seite.flat().forEach((z) => {
    if (z.tag && !seiteVon.has(z.tag.iso)) seiteVon.set(z.tag.iso, i + 2);
  }));

  return pdfDokument({
    titel: [v.titel, v.zeitraum].filter(Boolean).join(' – ') || 'Kalender',
    css: KALENDER_PDF_CSS,
    fontCss,
    seiten: [
      rasterSeiteHtml(v, { raster, zeile, seiteVon, gesamt }),
      ...seiten.map((spaltenDerSeite, i) => weitereSeiteHtml(v, spaltenDerSeite, { nr: i + 2, gesamt }))
    ]
  });
}
