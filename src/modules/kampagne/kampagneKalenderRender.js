// kampagneKalenderRender.js
// Markup des Kalenders (Sicht „Kalender“ der Kampagnenseite und Videos-Tab, Paper „Kampagne · 00 Übersicht ·
// Kalender“): Werkzeugleiste (Suche, Mit Vorschau | Nur Text, Produktionen, Zähler, „PDF-Export“), links die
// Liste „Ohne Posting-Datum“ (nur Team), rechts das CalendarGrid im Layout „band“. Die Popover der Leiste
// bauen kampagneKalenderProduktionen.js und kampagneKalenderPdf.js.
// Karte: Poster mit Creator-Bubble, Titel, Creator, Plattform · Typ, Produktion in ihrer Farbe.
// Kein Text wird abgeschnitten, lange Namen brechen um.

import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { renderEmptyState } from '../../core/components/EmptyState.js';
import { SearchInput } from '../../core/components/SearchInput.js';
import { renderSegmentSwitch } from '../../core/components/SegmentSwitch.js';
import { peekPoster } from '../../core/media/PosterCache.js';
import { formatText } from './kampagneKalenderModell.js';
import { pdfExportHtml } from './kampagneKalenderPdf.js';
import { produktionenKnopfHtml } from './kampagneKalenderProduktionen.js';

export const SUCHE_ID = 'kampagne-kalender';
export const DICHTE_ATTR = 'data-kk-dichte-seg';
export const DICHTEN = ['karten', 'kompakt'];

const farbStil = (farbe) => `--kk-bg:${farbe.bg};--kk-dot:${farbe.dot};--kk-text:${farbe.text}`;

// Werte bleiben „karten“ | „kompakt“ (URL ?dichte=, PDF), nur die Beschriftung folgt Paper
const DICHTE_OPTIONEN = [
  { value: 'karten', label: 'Mit Vorschau', icon: 'vorschau' },
  { value: 'kompakt', label: 'Nur Text', icon: 'text' }
];

/** `suche: false`: die Suche sitzt beim Aufrufer (Videos-Tab), die Leiste hat kein eigenes Feld. */
export function kalenderPaneHtml({ team, dichte, suche = true }) {
  return `
    <div class="kampagne-werkzeugleiste kk-leiste">
      <div class="kampagne-werkzeugleiste__links">
        ${suche ? SearchInput.render(SUCHE_ID, { placeholder: 'Video suchen…' }) : ''}
        ${renderSegmentSwitch({ id: 'Ansicht', options: DICHTE_OPTIONEN, value: dichte, attr: DICHTE_ATTR })}
        ${produktionenKnopfHtml()}
      </div>
      <div class="kampagne-werkzeugleiste__rechts" data-kk-rechts>
        <span class="kk-zaehler" data-kk-zaehler></span>
        ${pdfExportHtml()}
      </div>
    </div>
    <section class="kk-kalender${team ? ' kk-kalender--liste' : ''}" aria-label="Kalender">
      ${team ? `
        <aside class="kk-liste" data-kk-liste aria-label="Videos ohne Posting-Datum">
          <div class="kk-liste__kopf">Ohne Posting-Datum <span class="kk-liste__zahl" data-kk-liste-zahl>0</span></div>
          <div class="kk-liste__body" data-kk-liste-body></div>
        </aside>` : ''}
      <div class="kk-grid" data-kk-grid></div>
    </section>`;
}

function initial(name) {
  return esc(String(name || '?').trim().charAt(0).toUpperCase() || '?');
}

function bubbleHtml(e, klasse) {
  const bild = e.creatorBild ? ` style="background-image:url('${esc(e.creatorBild)}')"` : '';
  return `<span class="${klasse}"${bild} aria-hidden="true">${e.creatorBild ? '' : initial(e.creator)}</span>`;
}

const posterItem = (datei) => (datei ? { type: 'video', asset: datei } : null);

/** Poster-Fläche: fertiges Poster sofort, sonst Platzhalter, den `fuellePoster` nachlädt. */
function posterHtml(e) {
  const item = posterItem(e.datei);
  const url = item ? peekPoster(item) : null;
  const attr = item && !url ? ` data-kk-poster="${esc(e.id)}"` : '';
  return `
    <span class="kk-karte__poster"${attr}>
      ${url ? `<img src="${esc(url)}" alt="" decoding="async">` : icon('play')}
    </span>`;
}

/** Plattform und Typ aus dem Content-Format („Reel · UGC“), mit Icon der Plattform. Ohne Format keine Zeile. */
function formatZeile(e) {
  const text = formatText(e);
  if (!text) return '';
  return `<span class="kk-karte__format">${e.format?.icon ? icon(e.format.icon) : ''}<span>${esc(text)}</span></span>`;
}

const titelHtml = (e) => (e.titel
  ? `<span class="kk-karte__titel">${esc(e.titel)}</span>`
  : '<span class="kk-karte__titel is-leer">Ohne Titel</span>');

/** Name als Link aufs Instagram-Profil. Ohne Account bleibt er Text. */
function creatorHtml(e) {
  const name = esc(e.creator);
  if (!e.instagramUrl) return name;
  return `<a href="${esc(e.instagramUrl)}" target="_blank" rel="noopener noreferrer" draggable="false">${name}</a>`;
}

/** Inhalt einer Karte. Den Rahmen (ziehbar, Klick) setzt CalendarGrid bzw. die Liste. */
export function karteHtml(e, dichte = 'karten') {
  if (dichte === 'kompakt') {
    return `
      <span class="kk-karte kk-karte--kompakt" style="${farbStil(e.produktion.farbe)}">
        ${bubbleHtml(e, 'kk-karte__avatar')}
        <span class="kk-karte__angaben">
          ${titelHtml(e)}
          <span class="kk-karte__creator">${creatorHtml(e)}</span>
          ${formatZeile(e)}
        </span>
      </span>`;
  }
  return `
    <span class="kk-karte" style="${farbStil(e.produktion.farbe)}">
      <span class="kk-karte__medien">
        ${posterHtml(e)}
        ${bubbleHtml(e, 'kk-karte__bubble')}
      </span>
      <span class="kk-karte__angaben">
        ${titelHtml(e)}
        <span class="kk-karte__creator">${creatorHtml(e)}</span>
        ${formatZeile(e)}
        <span class="kk-karte__produktion"><span class="kk-karte__dot" aria-hidden="true"></span><span title="${esc(e.produktion.name)}">${esc(e.produktion.kurz)}</span></span>
      </span>
    </span>`;
}

const ziehbarHtml = (e, attr, inner) => `<div class="kk-ziehbar" draggable="true" ${attr}="${esc(e.id)}"${e.titel ? ` title="${esc(e.titel)}"` : ''}>${inner}</div>`;

export function listeHtml({ geladen, alle, treffer }) {
  if (!geladen) return '<p class="kk-liste__hinweis">Lädt …</p>';
  if (!alle) return renderEmptyState({ icon: 'calendar', title: 'Alle Videos haben ein Posting-Datum', size: 'small' });
  if (!treffer.length) return renderEmptyState({ icon: 'search', title: 'Keine Treffer', size: 'small' });
  return `${treffer.map(e => ziehbarHtml(e, 'data-vb-kal-card', karteHtml(e))).join('')}
    <p class="kk-liste__hinweis">Auf einen Tag ziehen, um das Posting-Datum zu setzen</p>`;
}

/** Popover „+N weitere“: alle Videos des Tages, fürs Team ziehbar auf einen anderen Tag. */
export function weitereHtml(iso, eintraege, { team }) {
  const datum = new Date(`${iso}T00:00:00`).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const karten = eintraege.map(e => (team
    ? ziehbarHtml(e, 'data-kk-pop-card', karteHtml(e))
    : `<div class="kk-ziehbar is-static" data-kk-pop-card="${esc(e.id)}">${karteHtml(e)}</div>`)).join('');
  return `
    <div class="kk-weitere__kopf">
      <span class="kk-weitere__titel">${esc(datum)}</span>
      <span class="kk-weitere__zahl">${eintraege.length} Videos</span>
      <button type="button" class="kk-weitere__zu" data-kk-pop-zu aria-label="Schließen">${icon('x-mark')}</button>
    </div>
    <div class="kk-weitere__body">${karten}</div>
    ${team ? '<p class="kk-weitere__hinweis">Karten lassen sich von hier auf einen anderen Tag ziehen.</p>' : ''}`;
}
