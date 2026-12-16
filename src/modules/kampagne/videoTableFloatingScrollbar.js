// videoTableFloatingScrollbar.js
// Schwebende waagerechte Leiste der Kampagnen-Video-Tabelle. Sie springt nur ein,
// wenn die native Leiste am unteren Rand von .grid-wrapper nicht zu sehen ist
// (unter dem Bildschirmrand oder hinter den klebenden Offen/Abgeschlossen-Reitern),
// und sitzt dann direkt über den Reitern.
//
// Es steht immer genau eine Leiste im Bild: Solange die schwebende sichtbar ist,
// trägt .grid-wrapper die Klasse SCHWEBT_KLASSE und blendet die native aus (tabellen.css).
// Ein veralteter Messwert zeigt dann höchstens die schwebende an der falschen Stelle,
// nie zwei Leisten übereinander.

const BAR_ID = 'floating-scrollbar-kampagne';
const SCHWEBT_KLASSE = 'grid-wrapper--leiste-schwebt';
/** Rundungsspielraum: Wrapper und Reiter liegen sonst um Bruchteile eines Pixels versetzt. */
const TOLERANZ_PX = 1;

function ensureBar() {
  let bar = document.getElementById(BAR_ID);
  if (!bar) {
    bar = document.createElement('div');
    bar.id = BAR_ID;
    bar.className = 'floating-scrollbar-kampagne';
    const inner = document.createElement('div');
    inner.className = 'floating-scrollbar-inner';
    bar.appendChild(inner);
    document.body.appendChild(bar);
  }
  return bar;
}

/** Unterkante des freien Bereichs: Oberkante der Reiter, sonst der Bildschirmrand. */
function sichtbareUnterkante(gridWrapper) {
  const tabs = gridWrapper.closest('.workflow-pane')?.querySelector('.kampagne-filter-tabs');
  const tabsRect = tabs?.getBoundingClientRect();
  if (!tabsRect || tabsRect.height === 0) return { kante: window.innerHeight, ueberReitern: false };
  return { kante: Math.min(window.innerHeight, tabsRect.top), ueberReitern: true };
}

export function installFloatingScrollbar(proto) {
  proto.initFloatingScrollbar = function initFloatingScrollbar() {
    this.destroyFloatingScrollbar();
    const controller = new AbortController();
    this._scrollbarAbort = controller;
    const abortSignal = controller.signal;

    const gridWrapper = document.querySelector('.grid-wrapper');
    const tableEl = document.querySelector('.kooperation-video-grid');
    const mainWrapper = document.querySelector('.main-wrapper');
    if (!gridWrapper || !tableEl || !mainWrapper) return;

    const floatingScrollbar = ensureBar();
    const inner = floatingScrollbar.querySelector('.floating-scrollbar-inner');
    // Scrollweite des Wrappers, nicht der Tabelle: Nur sie entspricht dem, was die native Leiste
    // erreicht. Ragt Inhalt über die Tabelle hinaus, käme die schwebende sonst nicht ans Ende.
    const scrollBreite = () => Math.max(gridWrapper.scrollWidth, tableEl.scrollWidth);
    const updateWidth = () => { inner.style.width = scrollBreite() + 'px'; };
    const updatePosition = (unterkante) => {
      const rect = gridWrapper.getBoundingClientRect();
      floatingScrollbar.style.left = rect.left + 'px';
      floatingScrollbar.style.width = rect.width + 'px';
      floatingScrollbar.style.bottom = unterkante.ueberReitern
        ? `${window.innerHeight - unterkante.kante}px`
        : '';
    };

    const toggleVisibility = () => {
      const rect = gridWrapper.getBoundingClientRect();
      const unterkante = sichtbareUnterkante(gridWrapper);
      const needsScroll = scrollBreite() > gridWrapper.clientWidth;
      const tabelleImBild = rect.top < unterkante.kante && rect.bottom > 0;
      const nativeLeisteVerdeckt = rect.bottom - unterkante.kante > TOLERANZ_PX;
      const schwebt = gridWrapper.isConnected && needsScroll && tabelleImBild && nativeLeisteVerdeckt;

      if (schwebt) updatePosition(unterkante);
      floatingScrollbar.classList.toggle('visible', schwebt);
      gridWrapper.classList.toggle(SCHWEBT_KLASSE, schwebt);
    };

    updateWidth();
    toggleVisibility();

    const resizeObserver = new ResizeObserver(() => { updateWidth(); toggleVisibility(); });
    resizeObserver.observe(tableEl);
    resizeObserver.observe(gridWrapper);
    resizeObserver.observe(mainWrapper);
    // Reiter und Pane ändern ihre Lage, ohne dass sich der Wrapper ändert (Zähler laden,
    // Filter-Chips erscheinen). Ohne sie bliebe der Messwert von vorhin stehen.
    const pane = gridWrapper.closest('.workflow-pane');
    if (pane) resizeObserver.observe(pane);
    const reiter = pane?.querySelector('.kampagne-filter-tabs');
    if (reiter) resizeObserver.observe(reiter);
    // Nach dem ersten Layout (Spaltenbreiten, Reiter-Zähler) noch einmal messen.
    window.requestAnimationFrame?.(() => { if (!abortSignal.aborted) { updateWidth(); toggleVisibility(); } });

    let syncFromFloating = false;
    let syncFromTable = false;

    const onFloatingScroll = () => {
      if (syncFromTable) return;
      syncFromFloating = true;
      gridWrapper.scrollLeft = floatingScrollbar.scrollLeft;
      requestAnimationFrame(() => { syncFromFloating = false; });
    };
    floatingScrollbar.addEventListener('scroll', onFloatingScroll, { signal: abortSignal });

    const onTableScroll = () => {
      if (syncFromFloating) return;
      syncFromTable = true;
      floatingScrollbar.scrollLeft = gridWrapper.scrollLeft;
      requestAnimationFrame(() => { syncFromTable = false; });
    };
    gridWrapper.addEventListener('scroll', onTableScroll, { signal: abortSignal });

    window.addEventListener('scroll', toggleVisibility, { signal: abortSignal });
    mainWrapper.addEventListener('scroll', toggleVisibility, { signal: abortSignal, passive: true });
    window.addEventListener('resize', toggleVisibility, { signal: abortSignal });

    const cleanup = () => {
      floatingScrollbar.classList.remove('visible');
      gridWrapper.classList.remove(SCHWEBT_KLASSE);
      resizeObserver.disconnect();
      controller.abort();
      if (this._scrollbarAbort === controller) this._scrollbarAbort = null;
    };

    document.addEventListener('tab-changed', cleanup, { signal: abortSignal });
    window.addEventListener('popstate', () => {
      if (!gridWrapper.isConnected) {
        cleanup();
        floatingScrollbar.remove();
      }
    }, { signal: abortSignal });

    this.table.cleanupFloatingScrollbar = cleanup;
  };

  proto.destroyFloatingScrollbar = function destroyFloatingScrollbar() {
    this._scrollbarAbort?.abort();
    this._scrollbarAbort = null;
    if (this.table.cleanupFloatingScrollbar) {
      this.table.cleanupFloatingScrollbar();
      this.table.cleanupFloatingScrollbar = null;
    }
  };
}
