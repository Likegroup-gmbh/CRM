// switcherPortal.js
// Popover zum Wechseln zwischen Geschwister-Entitäten (Suche, Liste, Tastatur).
// Genutzt vom letzten Breadcrumb und vom Seitentitel. Die Einträge kommen aus
// loadSwitcherItems (breadcrumbSwitcher.js), der Kontext bestimmt Tabelle und Scope.

import { loadSwitcherItems } from './breadcrumbSwitcher.js';
import { escapeHtml } from './format.js';

const SWITCHER_DEBOUNCE_MS = 200;

export class SwitcherPortal {
  /** @param {{ onSelect?: (item: {id, label, route}) => void }} [options] */
  constructor({ onSelect = () => {} } = {}) {
    this.onSelect = onSelect;
    this._portal = null;
    this._trigger = null;
    this._context = null;
    this._abort = null;
    this._searchTimer = null;
    this._items = [];
    this._focusedIndex = -1;
    this._query = '';
  }

  get isOpen() {
    return Boolean(this._portal);
  }

  toggle(trigger, context) {
    if (this._portal) {
      this.close();
      return;
    }
    this.open(trigger, context);
  }

  open(trigger, context) {
    if (!context || !trigger) return;
    this._trigger = trigger;
    this._context = context;

    this._portal = document.createElement('div');
    this._portal.className = 'breadcrumb-switcher-portal';
    this._portal.innerHTML = `
      <div class="breadcrumb-switcher-search">
        <input type="search" class="breadcrumb-switcher-input" placeholder="Suchen…" autocomplete="off">
      </div>
      <div class="breadcrumb-switcher-list" role="listbox"></div>
    `;
    document.body.appendChild(this._portal);
    trigger.setAttribute('aria-expanded', 'true');
    this._position();
    this._bindChrome();

    this._portal.querySelector('.breadcrumb-switcher-input')?.focus();
    this._query = '';
    this._loadAndRender('');
  }

  close() {
    clearTimeout(this._searchTimer);
    this._searchTimer = null;
    this._abort?.abort();
    this._abort = null;
    this._portal?.remove();
    this._portal = null;
    this._items = [];
    this._focusedIndex = -1;
    this._query = '';
    this._trigger?.setAttribute('aria-expanded', 'false');
  }

  _bindChrome() {
    this._abort = new AbortController();
    const { signal } = this._abort;
    const trigger = this._trigger;
    const input = this._portal.querySelector('.breadcrumb-switcher-input');

    input?.addEventListener('input', (e) => {
      this._query = e.target.value;
      clearTimeout(this._searchTimer);
      this._searchTimer = setTimeout(() => this._loadAndRender(this._query), SWITCHER_DEBOUNCE_MS);
    }, { signal });

    document.addEventListener('click', (e) => {
      if (this._portal?.contains(e.target) || trigger.contains(e.target)) return;
      this.close();
    }, { signal });

    document.addEventListener('keydown', (e) => this._onKeydown(e), { signal });
    window.addEventListener('resize', () => this._position(), { signal });
  }

  _position() {
    if (!this._portal || !this._trigger) return;
    const rect = this._trigger.getBoundingClientRect();
    const width = Math.min(360, Math.max(rect.width, 240));
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    this._portal.style.minWidth = `${width}px`;
    this._portal.style.maxWidth = '360px';
    this._portal.style.left = `${left}px`;

    const spaceBelow = window.innerHeight - rect.bottom;
    const portalHeight = this._portal.offsetHeight || 280;
    if (spaceBelow < portalHeight && rect.top > portalHeight) {
      this._portal.style.top = 'auto';
      this._portal.style.bottom = `${window.innerHeight - rect.top + 4}px`;
    } else {
      this._portal.style.bottom = 'auto';
      this._portal.style.top = `${rect.bottom + 4}px`;
    }
  }

  async _loadAndRender(query) {
    if (!this._portal || !this._context) return;
    const list = this._portal.querySelector('.breadcrumb-switcher-list');
    list.innerHTML = `<div class="breadcrumb-switcher-status">Laden…</div>`;

    const { items, error } = await loadSwitcherItems({
      segment: this._context.segment,
      query,
      context: this._context
    });

    if (!this._portal) return;
    if (error) {
      window.toastSystem?.show('Einträge konnten nicht geladen werden.', 'error');
    }

    this._items = items;
    this._focusedIndex = items.length ? 0 : -1;
    this._renderItems();
    this._position();
  }

  _renderItems() {
    const list = this._portal?.querySelector('.breadcrumb-switcher-list');
    if (!list) return;

    if (!this._items.length) {
      list.innerHTML = `<div class="breadcrumb-switcher-status">Keine Treffer.</div>`;
      return;
    }

    const currentId = this._context?.id;
    list.innerHTML = this._items.map((item, index) => {
      const classes = ['breadcrumb-switcher-item'];
      if (String(item.id) === String(currentId)) classes.push('is-active');
      if (index === this._focusedIndex) classes.push('is-focused');
      return `
        <button type="button" class="${classes.join(' ')}" role="option" data-index="${index}" data-id="${escapeHtml(item.id)}" data-route="${escapeHtml(item.route)}">
          ${escapeHtml(item.label)}
        </button>
      `;
    }).join('');

    list.querySelectorAll('.breadcrumb-switcher-item').forEach((button) => {
      button.addEventListener('click', (e) => {
        e.preventDefault();
        this._select(Number(button.dataset.index));
      });
    });
  }

  _select(index) {
    const item = this._items[index];
    if (!item) return;
    const currentId = this._context?.id;
    this.close();
    if (String(item.id) === String(currentId)) return;
    this.onSelect(item);
    if (item.route && window.navigateTo) window.navigateTo(item.route);
  }

  _onKeydown(e) {
    if (!this._portal) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      const trigger = this._trigger;
      this.close();
      trigger?.focus();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this._moveFocus(1);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      this._moveFocus(-1);
      return;
    }
    if (e.key === 'Enter' && this._focusedIndex >= 0) {
      e.preventDefault();
      this._select(this._focusedIndex);
    }
  }

  _moveFocus(delta) {
    if (!this._items.length) return;
    this._focusedIndex = (this._focusedIndex + delta + this._items.length) % this._items.length;
    this._renderItems();
    this._portal?.querySelector('.breadcrumb-switcher-item.is-focused')?.scrollIntoView({ block: 'nearest' });
  }
}
