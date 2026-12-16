// sortTool.js
// Sortierung als eigener Button links neben dem Filter-Button der Werkzeugleiste
// (Paper „Components – Filter & Sortierung“). Die Standard-Sortierung zeigt „Sortierung“,
// jede andere ihren Namen in der Aktiv-Optik (durchgezogen, weiß). Das Panel nutzt die
// Optik der Filter-Selects (filter-select.css) und öffnet 4 px unter dem Button.
// bindSortTool kennt keine Tabelle, es meldet nur die gewählte Sortier-ID.

import { escapeHtml } from '../format.js';
import { icon } from '../icons/IconSystem.js';
import { HAKEN_ICON } from '../components/tableSelectRender.js';

export const SORT_LABEL = 'Sortierung';
const PANEL_GAP = 4;
const EDGE = 8;

function toggleHtml({ label, active, key = '' }) {
  const attrs = key ? ` id="${escapeHtml(key)}-sort-toggle" aria-haspopup="listbox" aria-expanded="false" aria-controls="${escapeHtml(key)}-sort-panel"` : '';
  return `
    <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--dashed filter-sort-toggle${active ? ' is-active' : ''}"${attrs}>
      ${icon('sortierung')}
      <span class="filter-sort-toggle__label" data-sort-label>${escapeHtml(label)}</span>
    </button>`;
}

function labelFor(sorts, sort, defaultSort) {
  if (sort === defaultSort) return SORT_LABEL;
  return sorts.find((entry) => entry.id === sort)?.label || SORT_LABEL;
}

function itemHtml(entry, sort) {
  return `
    <button type="button" class="table-select__item filter-select__item" role="option" data-value="${escapeHtml(entry.id)}" aria-selected="${entry.id === sort}">
      <span class="table-select__haken filter-select__check">${HAKEN_ICON}</span>
      <span class="table-select__item-label">${escapeHtml(entry.label)}</span>
    </button>`;
}

/** Button mit Panel; sorts: [{ id, label }]. */
export function renderSortTool({ key, sorts, sort, defaultSort }) {
  const label = labelFor(sorts, sort, defaultSort);
  return `
    <span class="filter-sort" data-filter-sort="${escapeHtml(key)}">
      ${toggleHtml({ label, active: sort !== defaultSort, key })}
      <div class="filter-select__panel filter-sort__panel" id="${escapeHtml(key)}-sort-panel" role="listbox" aria-label="${SORT_LABEL}" hidden>
        <div class="filter-select__options">${sorts.map((entry) => itemHtml(entry, sort)).join('')}</div>
      </div>
    </span>`;
}

/** Nur der Button, ohne Panel und IDs: für das Gerüst der Werkzeugleiste (workflowChromeGeruest.js). */
export function renderSortToolGeruest() {
  return `<span class="filter-sort">${toggleHtml({ label: SORT_LABEL, active: false })}</span>`;
}

/** Panel 4 px unter (oder über) dem Auslöser, innerhalb des Fensters. Auch für die Filter-Tags. */
export function placePanel(toggle, panel) {
  const rect = toggle.getBoundingClientRect();
  panel.style.left = `${Math.max(EDGE, Math.min(rect.left, window.innerWidth - panel.offsetWidth - EDGE))}px`;
  const below = window.innerHeight - rect.bottom;
  const openUp = below < panel.offsetHeight + EDGE && rect.top > below;
  panel.style.top = openUp
    ? `${Math.max(EDGE, rect.top - panel.offsetHeight - PANEL_GAP)}px`
    : `${rect.bottom + PANEL_GAP}px`;
}

/**
 * @param {Element} wrap  das Element von renderSortTool
 * @param {object} o
 * @param {Array<{id: string, label: string}>} o.sorts
 * @param {string} o.defaultSort
 * @param {() => string} o.getSort
 * @param {(sortId: string) => void} o.onSort
 * @param {AbortSignal} o.signal
 * @returns {{ paint: () => void }}
 */
export function bindSortTool(wrap, { sorts, defaultSort, getSort, onSort, signal }) {
  const toggle = wrap.querySelector('.filter-sort-toggle');
  const panel = wrap.querySelector('.filter-sort__panel');
  const isOpen = () => !panel.hidden;

  const paint = () => {
    const sort = getSort();
    const label = labelFor(sorts, sort, defaultSort);
    toggle.classList.toggle('is-active', sort !== defaultSort);
    toggle.querySelector('[data-sort-label]').textContent = label;
    toggle.title = sort !== defaultSort ? label : '';
    panel.querySelectorAll('.filter-select__item').forEach((item) => {
      item.setAttribute('aria-selected', String(item.dataset.value === sort));
    });
  };

  const close = ({ focus = false } = {}) => {
    if (!isOpen()) return;
    panel.hidden = true;
    panel.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    if (focus) toggle.focus();
  };

  const open = () => {
    panel.hidden = false;
    panel.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    placePanel(toggle, panel);
    (panel.querySelector('[aria-selected="true"]') || panel.querySelector('.filter-select__item'))?.focus();
  };

  toggle.addEventListener('click', (event) => {
    event.preventDefault();
    if (isOpen()) close();
    else open();
  }, { signal });

  panel.addEventListener('click', (event) => {
    const item = event.target.closest('.filter-select__item');
    if (!item) return;
    const changed = item.dataset.value !== getSort();
    close({ focus: true });
    if (changed) onSort(item.dataset.value);
    paint();
  }, { signal });

  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [...panel.querySelectorAll('.filter-select__item')];
    const next = items.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1);
    items[(next + items.length) % items.length]?.focus();
  }, { signal });

  document.addEventListener('pointerdown', (event) => {
    if (isOpen() && !wrap.contains(event.target)) close();
  }, { signal });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen()) return;
    event.stopPropagation();
    close({ focus: true });
  }, { signal, capture: true });

  window.addEventListener('scroll', (event) => {
    if (isOpen() && !panel.contains(event.target)) placePanel(toggle, panel);
  }, { signal, capture: true });
  window.addEventListener('resize', () => close(), { signal });
  signal?.addEventListener('abort', () => close());

  paint();
  return { paint };
}
