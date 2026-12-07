// uploadBausteine.js
// HTML-Bausteine des Upload-Drawers. Eine Datei wird als Eintrag beschrieben und als Zeile
// (Liste) oder Kachel (Raster) gezeigt:
// { art: 'neu'|'bestand'|'laeuft'|'wartet'|'fertig'|'fehler'|'leer', key, name, metaHtml,
//   poster, posterKey, typIcon, format, dauer, tags, chips, knopf, aktionen, fortschritt }
// Chips sind Standard-Selects, siehe chipHtml.

import { escapeHtml as esc } from '../../../core/format.js';
import { icon } from '../../../core/icons/IconSystem.js';
import { renderTableSelect } from '../../../core/components/TableSelect.js';
import { mdcBtnIcon, ICON_UPLOAD_16 } from '../../../core/VideoUploadUtils.js';

export const tagHtml = (t) => `<span class="ud-tag ud-tag--${t.ton || 'neutral'}">${esc(t.text)}</span>`;

/**
 * Chip als Standard-Select (TableSelect): kurzes Label am Trigger, ausführliches Menü.
 * Die Wahl kommt als `table-select-change` an (Feld = `feld`, Eintrag = `itemId`, siehe uploadPane.js).
 * `variante` ('final', 'final-aktiv') färbt den Trigger, `icon` steht vor dem Label,
 * `menueTitel` und `hinweis` bilden den Kopf des Menüs.
 * Optionen: { value, label, selected, disabled, pille, zusatz, zusatzTon, aktion } oder { trenner: true }.
 */
export function chipHtml({ feld, itemId, label, optionen, titel = '', variante = '', icon: triggerIcon = '', menueTitel = '', hinweis = '' }) {
  const aktiv = optionen.find(o => o.selected);
  const options = optionen.map(({ selected, ...o }) => ({
    ...o,
    triggerLabel: aktiv && o.value === aktiv.value ? label : undefined,
  }));
  const select = renderTableSelect({
    field: feld,
    itemId: String(itemId),
    value: aktiv?.value ?? '',
    options,
    placeholder: label,
    triggerIcon,
    titel: menueTitel,
    hinweis,
  });
  return `<span class="ud-chip${variante ? ` ud-chip--${variante}` : ''}"${titel ? ` title="${esc(titel)}"` : ''}>${select}</span>`;
}

const aktionHtml = (a) => `
  <button type="button" class="ud-icon-btn${a.klasse ? ` ${a.klasse}` : ''}" data-aktion="${a.aktion}"${a.attrs || ''}
    title="${esc(a.titel)}" aria-label="${esc(a.titel)}">${icon(a.icon, { size: 14 })}</button>`;

const knopfHtml = (k) => `
  <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm ud-knopf" data-aktion="${k.aktion}"${k.attrs || ''}>${esc(k.label)}</button>`;

function vorschauHtml(z, groesse) {
  const bild = z.poster ? `<img src="${esc(z.poster)}" alt="" decoding="async">` : '';
  const posterAttr = z.posterKey ? ` data-poster="${esc(z.posterKey)}"` : '';
  return `<span class="ud-vorschau"${posterAttr}>${icon(z.typIcon || 'film', { size: groesse === 'zeile' ? 14 : 20 })}${bild}</span>`;
}

export function fortschrittHtml({ prozent, text }) {
  return `
    <span class="ud-balken"><span class="ud-balken__fuellung" style="width:${Math.round(prozent)}%"></span></span>
    <span class="ud-zeile__meta ud-fortschritt__text">${esc(text)}</span>`;
}

export function zeileHtml(z) {
  const lead = z.format && !z.chips?.length ? `<span class="ud-format">${esc(z.format)}</span>` : vorschauHtml(z, 'zeile');
  return `
    <div class="ud-zeile ud-zeile--${z.art}" data-key="${esc(z.key)}">
      ${lead}
      <div class="ud-zeile__text">
        <span class="ud-zeile__name">${esc(z.name)}</span>
        ${z.fortschritt ? fortschrittHtml(z.fortschritt) : (z.metaHtml ? `<span class="ud-zeile__meta">${z.metaHtml}</span>` : '')}
      </div>
      ${(z.tags || []).map(tagHtml).join('')}
      ${(z.chips || []).map(chipHtml).join('')}
      ${z.knopf ? knopfHtml(z.knopf) : ''}
      ${(z.aktionen || []).map(aktionHtml).join('')}
    </div>`;
}

export function kachelHtml(z, { quadrat = false } = {}) {
  const leer = z.art === 'leer' && z.knopf
    ? `<button type="button" class="ud-kachel__leer" data-aktion="${z.knopf.aktion}"${z.knopf.attrs || ''}>${icon('plus', { size: 16 })}<span>${esc(z.knopf.label)}</span></button>`
    : '';
  const oben = [...(z.tags || []).map(tagHtml), z.format ? `<span class="ud-tag ud-tag--dunkel">${esc(z.format)}</span>` : ''].join('');
  return `
    <div class="ud-kachel ud-kachel--${z.art}" data-key="${esc(z.key)}">
      <div class="ud-kachel__bild${quadrat ? ' ud-kachel__bild--quadrat' : ''}">
        ${z.art === 'leer' ? '' : vorschauHtml(z, 'kachel')}
        ${leer}
        ${oben ? `<div class="ud-kachel__oben">${oben}</div>` : ''}
        ${z.dauer ? `<span class="ud-kachel__dauer">${esc(z.dauer)}</span>` : ''}
        ${z.aktionen?.length ? `<div class="ud-kachel__aktionen">${z.aktionen.map(aktionHtml).join('')}</div>` : ''}
        ${z.fortschritt ? `<div class="ud-kachel__fortschritt">${fortschrittHtml(z.fortschritt)}</div>` : ''}
        ${z.chips?.length ? `<div class="ud-kachel__chips">${z.chips.map(chipHtml).join('')}</div>` : ''}
      </div>
      <div class="ud-kachel__text">
        <span class="ud-zeile__name">${esc(z.name)}</span>
        ${z.metaHtml && !z.fortschritt ? `<span class="ud-zeile__meta">${z.metaHtml}</span>` : ''}
      </div>
    </div>`;
}

/** Einträge als Zeilen oder als Raster (Kacheln). */
export function eintraegeHtml(eintraege, ansicht, { quadrat = false, id = '' } = {}) {
  const idAttr = id ? ` id="${id}"` : '';
  if (ansicht === 'raster') {
    return `<div class="ud-raster${quadrat ? ' ud-raster--quadrat' : ''}"${idAttr}>${eintraege.map(z => kachelHtml(z, { quadrat })).join('')}</div>`;
  }
  return `<div class="ud-liste"${idAttr}>${eintraege.map(zeileHtml).join('')}</div>`;
}

export function gruppeHtml({ schluessel, titel, punkt = 'alt', badge = null, zaehler = '', offen = true, inhalt = '' }) {
  return `
    <section class="ud-gruppe${offen ? '' : ' is-zu'}" data-gruppe="${esc(schluessel)}">
      <button type="button" class="ud-gruppe__kopf" data-aktion="gruppe" data-gruppe="${esc(schluessel)}" aria-expanded="${offen}">
        <span class="ud-punkt ud-punkt--${punkt}" aria-hidden="true"></span>
        <span class="ud-gruppe__titel">${esc(titel)}</span>
        ${badge ? tagHtml(badge) : ''}
        <span class="ud-gruppe__zaehler">${esc(zaehler)}</span>
        ${icon('chevron-down', { size: 14, className: 'ud-gruppe__pfeil' })}
      </button>
      ${offen ? `<div class="ud-gruppe__inhalt">${inhalt}</div>` : ''}
    </section>`;
}

/** Dropzone; der zweite Titel erscheint, solange eine Datei über dem Drawer gezogen wird. */
export function dropzoneHtml({ id, was, hinweis, iconName = 'upload' }) {
  return `
    <div class="ud-drop" id="${id}" data-aktion="waehlen" role="button" tabindex="0">
      <span class="ud-drop__zeile">
        ${icon(iconName, { size: 16 })}
        <span class="ud-drop__titel">${esc(was)} hierher ziehen oder <span class="ud-drop__link">auswählen</span></span>
        <span class="ud-drop__titel ud-drop__titel--ziehen">Loslassen zum Hinzufügen</span>
      </span>
      <span class="ud-drop__hinweis">${esc(hinweis)}</span>
    </div>`;
}

export function aktionsZeileHtml({ aktion, iconName, text }) {
  return `<button type="button" class="ud-aktionszeile" data-aktion="${aktion}">${icon(iconName, { size: 14 })}<span>${esc(text)}</span></button>`;
}

/** Meldung in der Gruppe: Fehler (rot) oder Hinweis (amber), optional mit Knöpfen. */
export function meldungHtml({ ton, titel, text, knoepfe = [], schliessen = null }) {
  const knoepfeHtml = knoepfe.map(k => `
    <button type="button" class="mdc-btn mdc-btn--sm ${k.primaer ? 'mdc-btn--secondary' : 'ud-text-btn'}" data-aktion="${k.aktion}"${k.attrs || ''}>${esc(k.label)}</button>`).join('');
  return `
    <div class="ud-meldung ud-meldung--${ton}" role="${ton === 'fehler' ? 'alert' : 'status'}">
      ${icon(ton === 'fehler' ? 'exclamation-circle' : 'exclamation-triangle', { size: 16 })}
      <div class="ud-meldung__text">
        <strong>${esc(titel)}</strong>
        <span>${esc(text)}</span>
        ${knoepfeHtml ? `<div class="ud-meldung__knoepfe">${knoepfeHtml}</div>` : ''}
      </div>
      ${schliessen ? aktionHtml({ titel: 'Ausblenden', icon: 'x-mark', ...schliessen }) : ''}
    </div>`;
}

export function paneHtml({ tab, prefix, aktiv, inputId, accept }) {
  return `
    <div class="ud-pane" id="upload-tab-${tab}" data-pane="${tab}"${aktiv ? '' : ' hidden'}>
      <div class="ud-pane__body" data-pane-body></div>
      <div class="ud-footer">
        <span class="ud-footer__status" data-footer-status></span>
        <button type="button" class="mdc-btn mdc-btn--cancel" id="${prefix}-upload-cancel-btn" data-aktion="abbrechen">Abbrechen</button>
        <button type="button" class="mdc-btn mdc-btn--create" id="${prefix}-upload-submit-btn" data-aktion="hochladen" disabled>
          ${mdcBtnIcon(ICON_UPLOAD_16)}<span class="mdc-btn__label">Hochladen</span>
        </button>
      </div>
      <input type="file" id="${inputId}" accept="${accept}" multiple hidden/>
    </div>`;
}

/**
 * @param {HTMLElement|null} pane
 * @param {{ status: string, primaer: { label: string, aktion: 'hochladen'|'schliessen', disabled?: boolean }, abbrechen: boolean }} zustand
 */
export function footerSetzen(pane, { status, primaer, abbrechen }) {
  if (!pane) return;
  const statusEl = pane.querySelector('[data-footer-status]');
  const cancel = pane.querySelector('[data-aktion="abbrechen"]');
  const submit = pane.querySelector('.ud-footer .mdc-btn--create');
  if (statusEl) statusEl.textContent = status;
  if (cancel) cancel.hidden = !abbrechen;
  if (!submit) return;
  submit.dataset.aktion = primaer.aktion;
  submit.disabled = !!primaer.disabled;
  submit.classList.toggle('mdc-btn--disabled', !!primaer.disabled);
  const iconEl = submit.querySelector('.mdc-btn__icon');
  if (iconEl) iconEl.hidden = primaer.aktion !== 'hochladen';
  const label = submit.querySelector('.mdc-btn__label');
  if (label) label.textContent = primaer.label;
}
