// filterTags.js
// Aktive Filter als Tags im Filter-Button (Paper „Filter & Sortierung“, Entwurf E2).
// Die zwei zuerst gesetzten Filter stehen im Button, jeder mit ×. Ab drei kommt „+N“
// dazu und öffnet eine Liste aller aktiven Filter. Es gibt keine Chips-Zeile neben oder
// über der Liste, das Layout verschiebt sich beim Filtern nicht.
// Gilt für beide Filtersysteme: Filterspalte (bindFilterColumn) und FilterDropdown.
// Entfernen, Zurücksetzen und Öffnen meldet bindFilterTags über Callbacks zurück.

import { escapeHtml } from '../format.js';
import { formatFilterValue } from '../filters/FilterDropdownFormatApply.js';
import { icon } from '../icons/IconSystem.js';
import { isActive } from './filterColumnValues.js';
import { placePanel } from './sortTool.js';

export const TAGS_IM_BUTTON = 2;

/** Hülle um einen Filter-Button: Tags daneben, Liste für „+N“ als festes Panel. */
export function renderFilterTrigger(key, toggleHtml) {
  const k = escapeHtml(key);
  return `
    <span class="filter-trigger" data-filter-trigger="${k}">
      ${toggleHtml}
      <span class="filter-trigger__tags" data-filter-tags></span>
      <div class="filter-select__panel filter-tags__liste" id="${k}-filter-liste" role="dialog" aria-label="Aktive Filter" hidden></div>
    </span>`;
}

/**
 * Hält die Reihenfolge, in der Filter gesetzt wurden: entfernte fallen raus,
 * neue kommen ans Ende (in der Reihenfolge der Filterdefinitionen).
 */
export function aktiveReihenfolge(filters, values, order = []) {
  const aktiv = filters.filter((filter) => isActive(values?.[filter.id])).map((filter) => filter.id);
  const gesetzt = new Set(aktiv);
  const bleibt = order.filter((id) => gesetzt.has(id));
  const neu = aktiv.filter((id) => !bleibt.includes(id));
  order.splice(0, order.length, ...bleibt, ...neu);
  return order;
}

/** @param {Map} [cache] Anzeigewerte je Filter und Wert, spart Label-Abfragen beim Neuzeichnen */
export async function tagEintraege(filters, values, order = [], cache = null) {
  const byId = new Map(filters.map((filter) => [filter.id, filter]));
  const eintraege = [];
  for (const id of aktiveReihenfolge(filters, values, order)) {
    const filter = byId.get(id);
    const key = `${id}:${JSON.stringify(values[id])}`;
    let wert = cache?.get(key);
    if (wert === undefined) {
      wert = await formatFilterValue(filter, values[id]);
      cache?.set(key, wert);
    }
    eintraege.push({ id, label: filter.label, wert });
  }
  return eintraege;
}

function entfernenHtml(eintrag, klasse) {
  return `<button type="button" class="${klasse}" data-filter-remove="${escapeHtml(eintrag.id)}" aria-label="Filter ${escapeHtml(eintrag.label)} entfernen">${icon('x-mark')}</button>`;
}

function tagHtml(eintrag) {
  return `
    <span class="filter-tag" data-filter-id="${escapeHtml(eintrag.id)}">
      <button type="button" class="filter-tag__open" data-filter-open="${escapeHtml(eintrag.id)}" title="${escapeHtml(`${eintrag.label}: ${eintrag.wert}`)}">
        <span class="filter-tag__name">${escapeHtml(eintrag.label)}</span>
        <span class="filter-tag__wert">${escapeHtml(eintrag.wert)}</span>
      </button>
      ${entfernenHtml(eintrag, 'filter-tag__remove')}
    </span>`;
}

/** Tags im Button: die zuerst gesetzten zwei, dahinter „+N“ für den Rest. */
export function tagsHtml(eintraege, { listeId = '', offen = false } = {}) {
  const sichtbar = eintraege.slice(0, TAGS_IM_BUTTON);
  const rest = eintraege.length - sichtbar.length;
  const mehr = rest > 0
    ? `<button type="button" class="filter-tag-mehr" aria-haspopup="dialog" aria-expanded="${offen}"${listeId ? ` aria-controls="${escapeHtml(listeId)}"` : ''} aria-label="Alle ${eintraege.length} aktiven Filter anzeigen">
        <span>+${rest}</span>${icon('chevron-down')}
      </button>`
    : '';
  return `${sichtbar.map(tagHtml).join('')}${mehr}`;
}

export function listeHtml(eintraege, { oeffnenLabel = 'Filterspalte öffnen' } = {}) {
  const zeilen = eintraege.map((eintrag) => `
    <div class="filter-tags__eintrag" data-filter-id="${escapeHtml(eintrag.id)}">
      <button type="button" class="filter-tags__open" data-filter-open="${escapeHtml(eintrag.id)}">
        <span class="filter-tags__name">${escapeHtml(eintrag.label)}</span>
        <span class="filter-tags__wert">${escapeHtml(eintrag.wert)}</span>
      </button>
      ${entfernenHtml(eintrag, 'filter-tags__remove')}
    </div>`).join('');
  return `
    <div class="filter-tags__kopf">${eintraege.length} aktive Filter</div>
    <div class="filter-tags__eintraege">${zeilen}</div>
    <div class="filter-tags__fuss">
      <button type="button" class="filter-tags__aktion" data-filter-reset>Alle zurücksetzen</button>
      <button type="button" class="filter-tags__aktion filter-tags__aktion--stark" data-filter-open="">${escapeHtml(oeffnenLabel)}</button>
    </div>`;
}

/**
 * Verdrahtet die Tags eines Filter-Buttons (Hülle aus renderFilterTrigger).
 * @param {object} o
 * @param {Element} o.trigger
 * @param {Array} o.filters
 * @param {string[]} [o.order]            Reihenfolge, über Neuzeichnen hinweg geteilt
 * @param {(id: string) => void} o.onOpenField  Filter öffnen, bei id an diesem Feld
 * @param {(id: string) => void} o.onRemove     einen Filter entfernen
 * @param {() => void} o.onReset                alle Filter entfernen
 * @param {string} [o.oeffnenLabel]       Text der Aktion unten rechts in der Liste
 * @param {AbortSignal} [o.signal]
 * @returns {{ render: (values: object) => Promise<void>, close: () => void }}
 */
export function bindFilterTags({ trigger, filters, order = [], onOpenField, onRemove, onReset, oeffnenLabel, signal }) {
  const host = trigger.querySelector('[data-filter-tags]');
  const liste = trigger.querySelector('.filter-tags__liste');
  const toggle = trigger.querySelector('.filter-trigger__toggle');
  const labels = new Map();
  let eintraege = [];
  let req = 0;

  const isOpen = () => Boolean(liste && !liste.hidden);
  const mehrButton = () => host?.querySelector('.filter-tag-mehr') || null;

  const close = ({ focus = false } = {}) => {
    if (!isOpen()) return;
    liste.hidden = true;
    liste.classList.remove('is-open');
    mehrButton()?.setAttribute('aria-expanded', 'false');
    if (focus) mehrButton()?.focus();
  };

  const open = () => {
    const mehr = mehrButton();
    if (!liste || !mehr) return;
    liste.innerHTML = listeHtml(eintraege, { oeffnenLabel });
    liste.hidden = false;
    liste.classList.add('is-open');
    mehr.setAttribute('aria-expanded', 'true');
    placePanel(mehr, liste);
  };

  const render = async (values) => {
    const mine = ++req;
    const next = await tagEintraege(filters, values || {}, order, labels);
    if (mine !== req) return;
    eintraege = next;
    const anzahl = eintraege.length;
    trigger.classList.toggle('has-tags', anzahl > 0);
    if (anzahl) toggle?.setAttribute('aria-label', `Filter, ${anzahl} aktiv`);
    else toggle?.removeAttribute('aria-label');
    const offen = isOpen() && anzahl > TAGS_IM_BUTTON;
    if (host) host.innerHTML = tagsHtml(eintraege, { listeId: liste?.id || '', offen });
    if (!offen) {
      close();
      return;
    }
    liste.innerHTML = listeHtml(eintraege, { oeffnenLabel });
    placePanel(mehrButton(), liste);
  };

  trigger.addEventListener('click', (event) => {
    if (event.target.closest('.filter-tag-mehr')) {
      event.preventDefault();
      if (isOpen()) close();
      else open();
      return;
    }
    const remove = event.target.closest('[data-filter-remove]');
    if (remove) {
      event.preventDefault();
      onRemove?.(remove.dataset.filterRemove);
      return;
    }
    if (event.target.closest('[data-filter-reset]')) {
      event.preventDefault();
      close();
      onReset?.();
      return;
    }
    const ziel = event.target.closest('[data-filter-open]');
    if (!ziel) return;
    event.preventDefault();
    close();
    onOpenField?.(ziel.dataset.filterOpen);
  }, { signal });

  document.addEventListener('pointerdown', (event) => {
    if (isOpen() && !trigger.contains(event.target)) close();
  }, { signal });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen()) return;
    event.stopPropagation();
    close({ focus: true });
  }, { signal, capture: true });

  window.addEventListener('scroll', (event) => {
    if (isOpen() && !liste.contains(event.target)) placePanel(mehrButton(), liste);
  }, { signal, capture: true });
  window.addEventListener('resize', () => close(), { signal });
  signal?.addEventListener('abort', () => close());

  return { render, close };
}
