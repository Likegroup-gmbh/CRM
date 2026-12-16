// CastingDetailTableUx.js
// Drag-and-drop, Sortierung und horizontaler Scroll (Prototype-Mixin von CreatorAuswahlDetail)

import { creatorAuswahlService } from './CreatorAuswahlService.js';
import { applyGroupToItem } from './castingKategorien.js';
import { bindZeilenZiehen, kopiereZelle } from '../../core/list/zeilenZiehVorschau.js';

function schreibeCastingNummern(table) {
  let n = 0;
  table.querySelectorAll('tr.item-row .casting-nr').forEach((nr) => {
    n += 1;
    nr.textContent = String(n);
    const row = nr.closest('tr');
    if (row) row.dataset.nr = String(n);
  });
}

export function bindDragAndDropEvents() {
  const table = this._q('.creator-pool-table');
  if (!table) return;
  const stop = bindZeilenZiehen(table, {
    rowSelector: 'tr.item-row.draggable',
    onVerschoben: (gezogen, host) => {
      schreibeCastingNummern(table);
      kopiereZelle(host, gezogen, '.casting-nr');
    },
    onCommit: () => { void this.handleSortUpdate(); },
    onHeaderDrop: (header, itemId) => {
      const groupKey = header.dataset.groupKey;
      if (!groupKey || !itemId) return false;
      void this.handleKategorieChange(itemId, groupKey);
      return true;
    }
  });
  this._boundEventListeners.add(stop);
}

export async function handleSortUpdate() {
  const table = this._q('.creator-pool-table');
  if (!table) return;
  const rows = Array.from(table.querySelectorAll('.item-row'));
  const hatGruppen = this._q('.kategorie-header-row');

  // Sichtbare (im aktiven Reiter gefilterte) Zeilen mit neuer Reihenfolge/Gruppe aus dem DOM
  const visibleItems = rows.map((row) => {
    const itemId = row.dataset.itemId;
    const item = this.items.find(i => i.id === itemId);
    if (!item) return null;

    if (!hatGruppen) return { ...item };

    let currentHeader = row.previousElementSibling;
    while (currentHeader && !currentHeader.classList.contains('kategorie-header-row')) {
      currentHeader = currentHeader.previousElementSibling;
    }
    if (!currentHeader?.dataset.groupKey) return { ...item };
    return applyGroupToItem(item, currentHeader.dataset.groupKey);
  }).filter(Boolean);

  // Nicht sichtbare Items (andere Reiter) behalten ihre Position:
  // Gesamtreihenfolge = bisherige Reihenfolge, sichtbare Items in neuer DOM-Reihenfolge eingesetzt
  const visibleIds = new Set(visibleItems.map(i => i.id));
  const sortedAll = [...this.items].sort((a, b) => (a.sortierung ?? 0) - (b.sortierung ?? 0));
  let visibleIndex = 0;
  const updatedItems = sortedAll
    .map(item => (visibleIds.has(item.id) ? visibleItems[visibleIndex++] : item))
    .map((item, index) => ({ ...item, sortierung: index }));

  try {
    await creatorAuswahlService.updateItemsSortierungWithKategorie(updatedItems);
    this.items = updatedItems;
    window.toastSystem?.show('Sortierung gespeichert', 'success');
  } catch (error) {
    console.error('Fehler beim Speichern der Sortierung:', error);
    window.toastSystem?.show('Fehler beim Speichern der Sortierung', 'error');
  }
}

const FLOATING_SCROLLBAR_ID = 'floating-scrollbar-creator-auswahl';

export function initFloatingScrollbar() {
  if (this.cleanupFloatingScrollbar) {
    this.cleanupFloatingScrollbar();
    this.cleanupFloatingScrollbar = null;
  }
  // Die Bar haengt an body und ueberlebt so ihre Instanz. Eine zerstoerte
  // Instanz baut keine neue (und nimmt der lebenden ihre nicht weg), eine
  // lebende ersetzt eine verwaiste.
  if (this._tornDown) return;
  document.getElementById(FLOATING_SCROLLBAR_ID)?.remove();

  const tableWrapper = this._q('.table-container');
  if (!tableWrapper) return;

  const scrollTarget = this._getHScrollTarget(tableWrapper);

  const floatingScrollbar = document.createElement('div');
  floatingScrollbar.id = FLOATING_SCROLLBAR_ID;
  floatingScrollbar.className = 'floating-scrollbar-kampagne';

  const scrollbarInner = document.createElement('div');
  scrollbarInner.className = 'floating-scrollbar-inner';
  floatingScrollbar.appendChild(scrollbarInner);

  document.body.appendChild(floatingScrollbar);

  const updateScrollbarSize = () => {
    const table = tableWrapper.querySelector('table');
    if (table) scrollbarInner.style.width = table.scrollWidth + 'px';
    const wrapperRect = scrollTarget.getBoundingClientRect();
    floatingScrollbar.style.left = wrapperRect.left + 'px';
    floatingScrollbar.style.width = wrapperRect.width + 'px';
  };

  updateScrollbarSize();

  const handleFloatingScroll = () => {
    if (this._isScrollingFromTable) return;
    this._isScrollingFromFloating = true;
    scrollTarget.scrollLeft = floatingScrollbar.scrollLeft;
    requestAnimationFrame(() => { this._isScrollingFromFloating = false; });
  };

  floatingScrollbar.addEventListener('scroll', handleFloatingScroll);

  const handleTableScroll = () => {
    if (this._isScrollingFromFloating) return;
    this._isScrollingFromTable = true;
    floatingScrollbar.scrollLeft = scrollTarget.scrollLeft;
    requestAnimationFrame(() => { this._isScrollingFromTable = false; });
  };

  scrollTarget.addEventListener('scroll', handleTableScroll);

  const toggleFloatingScrollbar = () => {
    const wrapperRect = tableWrapper.getBoundingClientRect();
    const scrollRect = scrollTarget.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const isTableVisible = wrapperRect.top < viewportHeight && wrapperRect.bottom > 0;
    const table = tableWrapper.querySelector('table');
    const needsScroll = table && table.scrollWidth > scrollTarget.clientWidth;
    // Native Leiste sitzt an der Unterkante des Scrollcontainers. Liegt die im
    // Bild, keine zweite Leiste. Philip Mayer, ADR 0098.
    const nativeVerdeckt = scrollRect.bottom > viewportHeight + 1;

    if (isTableVisible && needsScroll && nativeVerdeckt) {
      floatingScrollbar.classList.add('visible');
      updateScrollbarSize();
    } else {
      floatingScrollbar.classList.remove('visible');
    }
  };

  toggleFloatingScrollbar();
  window.addEventListener('scroll', toggleFloatingScrollbar);
  const resizeHandler = () => {
    updateScrollbarSize();
    toggleFloatingScrollbar();
  };
  window.addEventListener('resize', resizeHandler);

  this.cleanupFloatingScrollbar = () => {
    floatingScrollbar.classList.remove('visible');
    window.removeEventListener('scroll', toggleFloatingScrollbar);
    window.removeEventListener('resize', resizeHandler);
    floatingScrollbar.removeEventListener('scroll', handleFloatingScroll);
    scrollTarget.removeEventListener('scroll', handleTableScroll);
    if (floatingScrollbar.parentNode) floatingScrollbar.parentNode.removeChild(floatingScrollbar);
  };
}

export function bindDragToScroll() {
  const container = this._q('.table-container');
  if (!container) return;

  const scrollTarget = this._getHScrollTarget(container);

  if (this._dragMouseDown) {
    container.removeEventListener('mousedown', this._dragMouseDown);
    document.removeEventListener('mousemove', this._dragMouseMove);
    document.removeEventListener('mouseup', this._dragMouseUp);
  }

  this._dragMouseDown = (e) => {
    if (
      e.target.tagName === 'TEXTAREA' ||
      e.target.tagName === 'SELECT' ||
      e.target.tagName === 'INPUT' ||
      e.target.tagName === 'BUTTON' ||
      e.target.tagName === 'A' ||
      e.target.closest('a') ||
      e.target.closest('.actions-dropdown-container') ||
      e.target.closest('.drag-handle') ||
      // Hand-Griff eigener Spalten: sonst blockiert preventDefault den HTML5-Drag
      e.target.closest('.entity-custom-col-grip')
    ) {
      return;
    }

    this.isDragging = true;
    this.startX = e.pageX - scrollTarget.offsetLeft;
    this.scrollLeft = scrollTarget.scrollLeft;

    container.style.cursor = 'grabbing';
    container.style.userSelect = 'none';
    e.preventDefault();
  };

  this._dragMouseMove = (e) => {
    if (!this.isDragging) return;
    e.preventDefault();
    const x = e.pageX - scrollTarget.offsetLeft;
    const walk = (x - this.startX) * 1.5;
    scrollTarget.scrollLeft = this.scrollLeft - walk;
  };

  this._dragMouseUp = () => {
    if (this.isDragging) {
      this.isDragging = false;
      container.style.cursor = 'grab';
      container.style.userSelect = '';
    }
  };

  container.addEventListener('mousedown', this._dragMouseDown);
  document.addEventListener('mousemove', this._dragMouseMove);
  document.addEventListener('mouseup', this._dragMouseUp);

  container.classList.add('drag-scroll-enabled');
  container.style.cursor = 'grab';
}

export const castingDetailTableUxMethods = {
  bindDragAndDropEvents,
  handleSortUpdate,
  initFloatingScrollbar,
  bindDragToScroll
};
