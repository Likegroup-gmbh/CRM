// kampagneKalenderRender.js
// Markup des Kalenders (Sicht „Kalender“ der Kampagnenseite und Videos-Tab, Paper „12 · Videos · Kalender ·
// V7“): Werkzeugleiste (Suche, Karten | Kompakt, Produktions-Chips, Zähler, Platzhalter „PDF-Export“), links die Liste
// „Ohne Posting-Datum“ (nur Team), rechts das CalendarGrid im Layout „band“.
// Karte: Poster mit Creator-Bubble, Titel, Creator, Format · Video, Produktion in ihrer Farbe.

import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { renderEmptyState } from '../../core/components/EmptyState.js';
import { SearchInput } from '../../core/components/SearchInput.js';
import { renderSegmentSwitch } from '../../core/components/SegmentSwitch.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { peekPoster } from '../../core/media/PosterCache.js';

export const SUCHE_ID = 'kampagne-kalender';
export const DICHTE_ATTR = 'data-kk-dichte-seg';
export const DICHTEN = ['karten', 'kompakt'];

const farbStil = (farbe) => `--kk-bg:${farbe.bg};--kk-dot:${farbe.dot};--kk-text:${farbe.text}`;

/** Platzhalter: sieht aus wie ein Seiten-Button (Ghost), ohne Funktion, bis der PDF-Export kommt. Steht ganz rechts in der Leiste. */
const pdfExportHtml = () => renderSeitenButton({
  icon: 'herunterladen', label: 'PDF-Export', title: 'Kalender als PDF exportieren', attrs: { 'data-kk-pdf': '' }
});

/** `suche: false`: die Suche sitzt beim Aufrufer (Videos-Tab), die Leiste hat kein eigenes Feld. */
export function kalenderPaneHtml({ team, dichte, suche = true }) {
  return `
    <div class="kampagne-werkzeugleiste kk-leiste">
      <div class="kampagne-werkzeugleiste__links">
        ${suche ? SearchInput.render(SUCHE_ID, { placeholder: 'Suchen…' }) : ''}
        ${renderSegmentSwitch({ id: 'dichte', options: [{ value: 'karten', label: 'Karten' }, { value: 'kompakt', label: 'Kompakt' }], value: dichte, attr: DICHTE_ATTR })}
        <div class="kk-chips" data-kk-chips></div>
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

/** Chips je Produktion mit Anzahl. Klick blendet die Produktion aus und wieder ein. */
export function chipsHtml(produktionen, ausgeblendet) {
  if (!produktionen.length) return '';
  return `<span class="kk-chips__label">Produktionen</span>${produktionen.map((p) => {
    const an = !ausgeblendet.has(p.id);
    return `
      <button type="button" class="kk-chip${an ? '' : ' is-aus'}" data-kk-chip="${esc(p.id ?? '')}" aria-pressed="${an}"
        title="${esc(p.name)} · ${an ? 'Ausblenden' : 'Einblenden'}" style="${farbStil(p.farbe)}">
        <span class="kk-chip__dot" aria-hidden="true"></span>
        <span class="kk-chip__name">${esc(p.kurz)}</span>
        <span class="kk-chip__zahl">${p.anzahl}</span>
      </button>`;
  }).join('')}`;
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

function formatZeile(e) {
  const text = [e.format?.label, e.label].filter(Boolean).join(' · ');
  return `<span class="kk-karte__format">${e.format?.icon ? icon(e.format.icon) : ''}<span>${esc(text)}</span></span>`;
}

const titelHtml = (e) => (e.titel
  ? `<span class="kk-karte__titel">${esc(e.titel)}</span>`
  : '<span class="kk-karte__titel is-leer">Ohne Titel</span>');

/** Inhalt einer Karte. Den Rahmen (ziehbar, Klick) setzt CalendarGrid bzw. die Liste. */
export function karteHtml(e, dichte = 'karten') {
  if (dichte === 'kompakt') {
    return `
      <span class="kk-karte kk-karte--kompakt" style="${farbStil(e.produktion.farbe)}">
        ${bubbleHtml(e, 'kk-karte__avatar')}
        <span class="kk-karte__angaben">
          ${titelHtml(e)}
          <span class="kk-karte__format">${e.format?.icon ? icon(e.format.icon) : ''}<span>${esc(e.creator)}</span></span>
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
        <span class="kk-karte__creator">${esc(e.creator)}</span>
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
