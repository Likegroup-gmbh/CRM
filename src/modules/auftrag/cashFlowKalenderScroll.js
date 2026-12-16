// cashFlowKalenderScroll.js
// Horizontales Scrollen des Cashflow-Kalenders: schwebende Scrollbar am unteren Fensterrand
// (Klasse der Kampagnen-Tabellen) und Ziehen mit der Maus. Die Monatsfelder bleiben klickbar.

const SCROLLBAR_ID = 'floating-scrollbar-cashflow';

export function installCashFlowScroll(proto) {
  proto.initFloatingScrollbar = function() {
    this._floatingResizeObserver?.disconnect();
    this._floatingResizeObserver = null;
    this._floatingAbortController?.abort();
    this._floatingAbortController = new AbortController();
    const { signal } = this._floatingAbortController;

    document.getElementById(SCROLLBAR_ID)?.remove();

    const tableContainer = this.container?.querySelector('.cash-flow-table-container');
    const table = this.container?.querySelector('.cash-flow-table');
    if (!tableContainer || !table) return;

    const floatingScrollbar = document.createElement('div');
    floatingScrollbar.id = SCROLLBAR_ID;
    floatingScrollbar.className = 'floating-scrollbar-kampagne';
    const scrollbarInner = document.createElement('div');
    scrollbarInner.className = 'floating-scrollbar-inner';
    floatingScrollbar.appendChild(scrollbarInner);
    document.body.appendChild(floatingScrollbar);

    const updatePosition = () => {
      const rect = tableContainer.getBoundingClientRect();
      scrollbarInner.style.width = `${table.scrollWidth}px`;
      floatingScrollbar.style.left = `${rect.left}px`;
      floatingScrollbar.style.width = `${rect.width}px`;
    };

    const toggle = () => {
      const rect = tableContainer.getBoundingClientRect();
      const sichtbar = rect.top < window.innerHeight && rect.bottom > 0;
      const mussScrollen = table.scrollWidth > tableContainer.clientWidth;
      // Native Leiste bleibt sichtbar. Die schwebende nur, wenn die native
      // unter dem Bildschirmrand liegt. Philip Mayer, ADR 0098.
      const nativeVerdeckt = rect.bottom > window.innerHeight + 1;
      if (tableContainer.isConnected && mussScrollen && sichtbar && nativeVerdeckt) {
        updatePosition();
        floatingScrollbar.classList.add('visible');
      } else {
        floatingScrollbar.classList.remove('visible');
      }
    };

    this._floatingResizeObserver = new ResizeObserver(() => {
      updatePosition();
      toggle();
    });
    this._floatingResizeObserver.observe(table);
    this._floatingResizeObserver.observe(tableContainer);

    let syncVonLeiste = false;
    let syncVonTabelle = false;

    floatingScrollbar.addEventListener('scroll', () => {
      if (syncVonTabelle) return;
      syncVonLeiste = true;
      tableContainer.scrollLeft = floatingScrollbar.scrollLeft;
      requestAnimationFrame(() => { syncVonLeiste = false; });
    }, { signal });

    tableContainer.addEventListener('scroll', () => {
      if (syncVonLeiste) return;
      syncVonTabelle = true;
      floatingScrollbar.scrollLeft = tableContainer.scrollLeft;
      requestAnimationFrame(() => { syncVonTabelle = false; });
    }, { signal });

    toggle();
    window.addEventListener('scroll', toggle, { signal, capture: true, passive: true });
    window.addEventListener('resize', toggle, { signal });
    window.addEventListener('popstate', () => floatingScrollbar.classList.remove('visible'), { signal });
  };

  proto.bindDragToScroll = function() {
    this._dragAbort?.abort();
    const container = this.container?.querySelector('.cash-flow-table-container');
    if (!container) return;

    this._dragAbort = new AbortController();
    const { signal } = this._dragAbort;
    let isDragging = false;
    let startX = 0;
    let scrollLeft = 0;

    container.addEventListener('mousedown', (e) => {
      if (e.target.closest('a, button, select, .cash-flow-cell')) return;
      isDragging = true;
      startX = e.pageX - container.offsetLeft;
      scrollLeft = container.scrollLeft;
      container.style.cursor = 'grabbing';
      container.style.userSelect = 'none';
      e.preventDefault();
    }, { signal });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      e.preventDefault();
      const x = e.pageX - container.offsetLeft;
      container.scrollLeft = scrollLeft - (x - startX) * 1.5;
    }, { signal });

    const stop = () => {
      if (!isDragging) return;
      isDragging = false;
      container.style.cursor = 'grab';
      container.style.userSelect = '';
    };
    document.addEventListener('mouseup', stop, { signal });
    document.addEventListener('mouseleave', stop, { signal });

    container.style.cursor = 'grab';
  };

  proto.destroyScroll = function() {
    this._dragAbort?.abort();
    this._dragAbort = null;
    this._floatingResizeObserver?.disconnect();
    this._floatingResizeObserver = null;
    this._floatingAbortController?.abort();
    this._floatingAbortController = null;
    document.getElementById(SCROLLBAR_ID)?.remove();
  };
}
