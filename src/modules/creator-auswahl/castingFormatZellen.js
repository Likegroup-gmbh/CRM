// castingFormatZellen.js
// Zellen der Formatzeilen: je Plattform ein Block, darin eine Zeile je Format
// (castingFormate.js). Follower und Engagement gelten fuer die ganze Plattform
// und reichen ueber den Block; alles andere steht je Format.
//
// Die Zeilen nutzen das Raster der Plattformzellen (.plattform-zeilen in
// tables.css): gleich viele Rasterzeilen in jeder Zelle, Bloecke spannen ueber
// ihre Formate. So bleiben die Hoehen ueber alle Spalten gleich.

import { escapeHtml } from '../../core/format.js';
import { formatCompactNumber, formatExactNumber } from '../../core/format/compactNumber.js';
import { renderTableSelect, tableSelectDisabled } from '../../core/components/TableSelect.js';
import { INSTAGRAM_ICON, TIKTOK_ICON } from './sourcingIcons.js';
import { STORY_STATUS_OPTIONS, sichtbareFormatBloecke, storyStatus } from './castingFormate.js';
import { formatEuro, formatProzent, formatWerte, storyWertFehlt } from './castingFormatKennzahlen.js';
import { renderLinkInstagramInhalt, renderLinkTiktokInhalt } from './castingPlattformZellen.js';
import {
  beschreibeAusreisser, renderAutoViewsInhalt, renderPreisFreitextInhalt, rowCanWrite
} from './castingPreisZellen.js';
import { renderEngagementInhalt, renderFollowerInhalt } from './castingItemZellen.js';
import { tiktokEngagement } from './castingEngagement.js';

const PLATTFORMEN = {
  instagram: { icon: INSTAGRAM_ICON, name: 'Instagram', link: renderLinkInstagramInhalt, follower: 'follower_instagram', stats: 'ig_stats' },
  tiktok: { icon: TIKTOK_ICON, name: 'TikTok', link: renderLinkTiktokInhalt, follower: 'follower_tiktok', stats: 'tt_stats' }
};

/** Berechnete Spalten: werden nach einer Eingabe in der Zeile neu gezeichnet */
export const FORMAT_KENNZAHL_SPALTEN = ['cp-col-prognose-cpm-12', 'cp-col-prognose-cpm-30', 'cp-col-link-ctr'];

const FEHLT = '<span class="tag tag--leer tag--nowrap format-fehlt">Fehlt</span>';
const LEER = '<div class="cell-text-readonly format-leer">–</div>';

function zeile({ plattform, format, inhalt, span = 1, blockStart = false, mitIcon = false }) {
  const klassen = ['plattform-zeile', 'format-zeile', blockStart ? 'format-zeile--block-start' : ''].filter(Boolean).join(' ');
  const style = span > 1 ? ` style="grid-row: span ${span}"` : '';
  const { icon, name } = PLATTFORMEN[plattform];
  const marke = mitIcon
    ? `<span class="plattform-zeile__icon" title="${name}" role="img" aria-label="${name}">${icon}</span>`
    : '';
  const formatAttr = format ? ` data-format="${format}"` : '';
  return `<div class="${klassen}" data-plattform="${plattform}"${formatAttr}${style}>${marke}<div class="plattform-zeile__inhalt">${inhalt}</div></div>`;
}

function td(spalte, zeilen, { hide, klassen = '' }) {
  return `
      <td class="${klassen ? `${klassen} ` : ''}plattform-zelle format-zelle ${spalte}" style="${hide(spalte)}">
        <div class="plattform-zeilen">${zeilen.join('')}</div>
      </td>
  `;
}

/**
 * Zelle mit einer Zeile je Format.
 * @param {(format: object, ersteImBlock: boolean) => string|null} inhaltFuer HTML der Zeile
 */
export function renderFormatZelle(ctx, spalte, inhaltFuer, { hide, klassen = '', mitIcon = false }) {
  const zeilen = sichtbareFormatBloecke(ctx.hiddenColumns).flatMap((block, b) =>
    block.formate.map((format, index) => zeile({
      plattform: block.plattform,
      format: format.key,
      inhalt: inhaltFuer(format, index === 0) ?? '',
      blockStart: b > 0 && index === 0,
      mitIcon: mitIcon && index === 0
    }))
  );
  return td(spalte, zeilen, { hide, klassen });
}

/** Zelle mit einer Zeile je Plattform, so hoch wie deren Formate. */
export function renderPlattformBlockZelle(ctx, spalte, inhaltFuer, { hide, klassen = '' }) {
  const zeilen = sichtbareFormatBloecke(ctx.hiddenColumns).map((block, b) => zeile({
    plattform: block.plattform,
    inhalt: inhaltFuer(block.plattform) ?? '',
    span: block.formate.length,
    blockStart: b > 0
  }));
  return td(spalte, zeilen, { hide, klassen: `${klassen} format-zelle--block`.trim() });
}

function renderStoryStatus(ctx, item, format) {
  if (ctx.isKunde) return '';
  const value = storyStatus(item, format);
  if (!rowCanWrite(ctx, item)) {
    const option = STORY_STATUS_OPTIONS.find(o => o.value === value);
    return `<span class="tag tag--nowrap format-status-tag" style="--table-select-farbe: ${option.color}">${escapeHtml(option.label)}</span>`;
  }
  return renderTableSelect({
    field: format.status,
    itemId: item.id,
    value,
    options: STORY_STATUS_OPTIONS,
    variant: 'tag',
    disabled: tableSelectDisabled({ gastReadonly: !!ctx.gastReadonly || !!item.isVorschlag, canEdit: ctx.canEdit ?? true })
  });
}

function renderFormatTags(ctx, item, format) {
  if (format.nurLink) return '';
  const label = `<span class="tag tag--format tag--nowrap">${escapeHtml(format.label)}</span>`;
  const status = format.story ? renderStoryStatus(ctx, item, format) : '';
  return `<div class="format-zeile__tags">${label}${status}</div>`;
}

/** Plattform: in der ersten Zeile des Blocks der Link, dazu Format und Story-Status nebeneinander. */
export function renderPlattformFormatZelle(ctx, item, { hide }) {
  const canWrite = rowCanWrite(ctx, item);
  return renderFormatZelle(ctx, 'cp-col-plattform', (format, ersteImBlock) => {
    const link = ersteImBlock ? PLATTFORMEN[format.plattform].link(item, canWrite) : '';
    const tags = renderFormatTags(ctx, item, format);
    return `<div class="format-plattform${link ? '' : ' format-plattform--ohne-link'}">${link}${tags}</div>`;
  }, { hide, mitIcon: true, klassen: 'format-zelle--plattform' });
}

export function renderFormatFollowerZelle(ctx, item, { hide }) {
  return renderPlattformBlockZelle(ctx, 'cp-col-follower',
    plattform => renderFollowerInhalt(ctx, item, PLATTFORMEN[plattform].follower), { hide });
}

export function renderFormatEngagementZelle(ctx, item, { hide }) {
  return renderPlattformBlockZelle(ctx, 'cp-col-engagement',
    plattform => renderEngagementInhalt(item, plattform === 'tiktok' ? tiktokEngagement(item) : undefined), { hide });
}

/**
 * Story-Zahl (Reichweite, Klicks) von Hand: Eingabe mit kompakter Anzeige wie bei den Followern.
 * @param {number|null} [fallback] Wert ohne eigenen Eintrag (Reichweite aus reichweite_story)
 */
function renderStoryZahl(ctx, item, format, field, label, fallback = null) {
  const value = item[field] ?? fallback;
  const fehlt = storyWertFehlt(item, format, value ?? null);
  const compact = formatCompactNumber(value);
  const exact = formatExactNumber(value);
  if (!rowCanWrite(ctx, item)) {
    if (fehlt) return `<div class="cell-number__static">${FEHLT}</div>`;
    return `<div class="cell-number__static" title="${exact}">${compact || '–'}</div>`;
  }
  const leer = fehlt ? 'Fehlt' : '–';
  return `
      <div class="cell-number">
        <input type="text" inputmode="numeric" class="cell-number__input"
               data-field="${field}" data-item-id="${item.id}" value="${value ?? ''}"
               aria-label="${escapeHtml(label)}">
        <span class="cell-number__display${fehlt && !compact ? ' is-fehlt' : ''}" data-number-display data-number-leer="${leer}" title="${exact}">${compact || leer}</span>
      </div>
  `;
}

function viewsInhalt(ctx, item, format, fenster) {
  if (format.nurLink) return '';
  if (format.story) {
    if (fenster === 30) return LEER;
    return renderStoryZahl(ctx, item, format, format.reichweite,
      `Reichweite ${PLATTFORMEN[format.plattform].name} Story`, formatWerte(item, format).views12);
  }
  const stats = item[PLATTFORMEN[format.plattform].stats];
  const einheit = format.plattform === 'tiktok' ? 'Video' : 'Reel';
  const views = item[fenster === 12 ? format.views12 : format.views30];
  const ohneTrials = format.plattform === 'instagram' ? stats?.ohne_trials?.[`views_${fenster}`] : null;
  return renderAutoViewsInhalt(views, beschreibeAusreisser(stats, fenster, einheit), ohneTrials);
}

export function renderFormatViewsZelle(ctx, item, fenster, { hide }) {
  return renderFormatZelle(ctx, `cp-col-views-${fenster}`,
    format => viewsInhalt(ctx, item, format, fenster), { hide, klassen: 'cell-textarea' });
}

export function renderFormatPreisZelle(ctx, item, { hide }) {
  return renderFormatZelle(ctx, 'cp-col-preis-stueck', (format) => {
    if (format.nurLink) return '';
    const fehlt = storyWertFehlt(item, format, item[format.preis] || null);
    if (!rowCanWrite(ctx, item) && fehlt) return `<div class="cell-text-readonly">${FEHLT}</div>`;
    return renderPreisFreitextInhalt(ctx, item, format.preis);
  }, { hide, klassen: 'cell-textarea' });
}

function kennzahl(wert, { fehlt, text, title = '' }) {
  if (wert == null) return fehlt ? `<div class="cell-text-readonly">${FEHLT}</div>` : LEER;
  return `<div class="cell-text-readonly cpm-auto-value"${title ? ` title="${escapeHtml(title)}"` : ''}><div class="cpm-auto-price">${text(wert)}</div></div>`;
}

function cpmInhalt(item, format, fenster) {
  if (format.nurLink) return '';
  if (format.story && fenster === 30) return LEER;
  const werte = formatWerte(item, format);
  const views = fenster === 12 ? werte.views12 : werte.views30;
  const cpm = fenster === 12 ? werte.cpm12 : werte.cpm30;
  const title = cpm != null
    ? `${formatEuro(werte.preis)} / ${Number(views).toLocaleString('de-DE')} ${format.story ? 'Reichweite' : 'Views'} × 1.000`
    : '';
  return kennzahl(cpm, {
    fehlt: storyWertFehlt(item, format, cpm),
    text: formatEuro,
    title
  });
}

export function renderFormatCpmZelle(ctx, item, fenster, { hide }) {
  return renderFormatZelle(ctx, `cp-col-prognose-cpm-${fenster}`,
    format => cpmInhalt(item, format, fenster), { hide, klassen: 'cell-textarea' });
}

export function renderFormatKlicksZelle(ctx, item, { hide }) {
  return renderFormatZelle(ctx, 'cp-col-link-klicks', (format) => {
    if (format.nurLink) return '';
    if (!format.story) return LEER;
    return renderStoryZahl(ctx, item, format, format.klicks, `Link-Klicks ${PLATTFORMEN[format.plattform].name} Story`);
  }, { hide, klassen: 'cell-textarea' });
}

function ctrInhalt(item, format) {
  if (format.nurLink) return '';
  if (!format.story) return LEER;
  const { ctr, klicks, views12 } = formatWerte(item, format);
  return kennzahl(ctr, {
    fehlt: storyWertFehlt(item, format, ctr),
    text: formatProzent,
    title: ctr != null ? `${klicks} Klicks / ${Number(views12).toLocaleString('de-DE')} Reichweite` : ''
  });
}

export function renderFormatCtrZelle(ctx, item, { hide }) {
  return renderFormatZelle(ctx, 'cp-col-link-ctr', format => ctrInhalt(item, format), { hide, klassen: 'cell-textarea' });
}

/** Berechnete Zellen einer Zeile, nach Schluessel der Spalte */
export function renderFormatKennzahlZellen(ctx, item, { hide }) {
  return {
    'cp-col-prognose-cpm-12': renderFormatCpmZelle(ctx, item, 12, { hide }),
    'cp-col-prognose-cpm-30': renderFormatCpmZelle(ctx, item, 30, { hide }),
    'cp-col-link-ctr': renderFormatCtrZelle(ctx, item, { hide })
  };
}
