// VideoRowHeightSync
// Gleicht in der Kooperations-Video-Tabelle die Hoehe der gestapelten
// Video-Felder pro Video-Index ueber alle Spalten an. Da jede Spalte
// (.video-stack-cell) pro Video genau einen .video-field-wrapper[data-video-id]
// rendert, bekommt jede "Video-Reihe" innerhalb einer Kooperation in jeder
// Spalte dieselbe Hoehe (= hoechster Wrapper der Gruppe). So entsteht kein
// Weissraum unter kurzen Feldern (Videonummer, Kosten, ...), wenn das Feedback
// in derselben Reihe lang ist.
//
// min-height allein reicht nicht: ist die Kooperation hoeher als die Summe
// der Videos, verteilt flex-grow den Rest auf die Inhaltshoehe jeder Spalte.
// Kurze Spalten (Schalter) und hohe (Upload & Feedback) laufen dann auseinander
// und die Trennlinien stehen schief. flex-basis auf dieselbe Hoehe legt die
// gemeinsame Startlinie, der Rest wird gleichmaessig aufgeteilt.
//
// Mess-/Schreibphasen sind getrennt (reset -> measure -> apply) und per
// requestAnimationFrame gebuendelt, um Reflow-Stuerme zu vermeiden.

import { fitCustomTextareas } from '../../core/table/fitTextareaHeight.js';

// Schaltet das Auffuellen bis zur Zellenhoehe (flex-grow, tabellen.css) waehrend
// der Messung ab, sonst gehen gestreckte Wrapper als Inhaltshoehe in den Angleich.
const MESS_KLASSE = 'is-hoehen-messung';

export class VideoRowHeightSync {
  /** @param {HTMLElement} container - Element, das die .kooperation-row Zeilen enthaelt */
  constructor(container) {
    this.container = container || null;
    this._rafId = null;
    this._resizeObserver = null;
    this._onInput = null;
    this._onResize = null;
    // Zeilen, die im naechsten Frame gescoped neu gemessen werden. Leer +
    // _globalPending=true heisst: voller Sync (Realtime, Erst-Render).
    this._pendingScopes = new Set();
    this._globalPending = false;
    this._lastWidth = 0;
  }

  /**
   * Gebuendelter Re-Sync im naechsten Frame (mehrfach-aufruf-sicher).
   * Mit scope (eine .kooperation-row) wird nur diese Zeile angeglichen -
   * der Rest der Tabelle behaelt seine min-heights, nichts kollabiert
   * ueber der Scrollposition. Ohne scope: globaler Sync.
   * @param {HTMLElement} [scope]
   */
  schedule(scope) {
    if (scope) this._pendingScopes.add(scope);
    else this._globalPending = true;
    if (this._rafId != null) return;
    this._rafId = requestAnimationFrame(() => {
      this._rafId = null;
      if (this._globalPending) {
        this._pendingScopes.clear();
        this._globalPending = false;
        this.sync();
        return;
      }
      const scopes = [...this._pendingScopes];
      this._pendingScopes.clear();
      scopes.forEach(s => this.sync(s));
    });
  }

  /**
   * Hoehen angleichen. Optional auf eine einzelne Zeile begrenzen (z. B. nach
   * Realtime-Update einer Kooperation).
   * @param {HTMLElement} [scope] - eine .kooperation-row oder ein Subtree
   */
  sync(scope) {
    if (!this.container) return;
    const root = scope || this.container;
    fitCustomTextareas(root);
    const rows = root.classList?.contains('kooperation-row')
      ? [root]
      : Array.from(root.querySelectorAll('.kooperation-row'));
    if (rows.length === 0) return;

    const rowWrappers = rows.map(row => Array.from(row.querySelectorAll('.video-field-wrapper')));

    // Phase 1 (write): min-height und flex-basis zuruecksetzen, damit die
    // Messung die Inhaltshoehe sieht und Schrumpfen moeglich bleibt.
    for (const row of rows) row.classList.add(MESS_KLASSE);
    for (const wrappers of rowWrappers) {
      for (const w of wrappers) {
        w.style.minHeight = '';
        w.style.flexBasis = '';
      }
    }

    // Phase 2 (read): pro Zeile je data-video-id die groesste Hoehe ermitteln.
    const plans = rowWrappers.map(wrappers => {
      const maxByVideo = new Map();
      for (const w of wrappers) {
        if (!this._isVisible(w)) continue;
        const id = w.dataset.videoId || '';
        const h = w.getBoundingClientRect().height;
        if (h > (maxByVideo.get(id) || 0)) maxByVideo.set(id, h);
      }
      return maxByVideo;
    });

    // Phase 3 (write): allen Wrappern einer Gruppe dieselbe Basis geben.
    for (const row of rows) row.classList.remove(MESS_KLASSE);
    rowWrappers.forEach((wrappers, i) => {
      const maxByVideo = plans[i];
      for (const w of wrappers) {
        if (!this._isVisible(w)) continue;
        const max = maxByVideo.get(w.dataset.videoId || '');
        if (max && max > 0) {
          const px = `${Math.ceil(max)}px`;
          w.style.minHeight = px;
          w.style.flexBasis = px;
        }
      }
    });
  }

  // Versteckte Spalten (display:none) -> offsetParent null -> nicht messen/setzen.
  _isVisible(el) {
    return el.offsetParent !== null;
  }

  /** Live-Trigger: ResizeObserver (nur Container-BREITE), Tippen im Feedback, Window-Resize. */
  observe() {
    if (!this.container) return;

    this._onInput = (e) => {
      const ta = e.target?.closest?.('.stacked-video-textarea');
      if (ta) this.schedule(ta.closest('.kooperation-row'));
    };
    this.container.addEventListener('input', this._onInput);

    if (typeof ResizeObserver !== 'undefined') {
      this._lastWidth = this.container.getBoundingClientRect().width;
      // Nur Breitenwechsel (Spalten-Resize) rechtfertigt einen globalen Sync.
      // Hoehenwechsel sind tipp-/sync-induziert und wuerden sonst bei jedem
      // Tastendruck erneut die ganze Tabelle vermessen.
      this._resizeObserver = new ResizeObserver(() => {
        const w = this.container.getBoundingClientRect().width;
        if (w === this._lastWidth) return;
        this._lastWidth = w;
        this.schedule();
      });
      this._resizeObserver.observe(this.container);
    }

    this._onResize = () => this.schedule();
    window.addEventListener('resize', this._onResize);
  }

  disconnect() {
    if (this._rafId != null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._onInput && this.container) {
      this.container.removeEventListener('input', this._onInput);
    }
    this._resizeObserver?.disconnect();
    if (this._onResize) {
      window.removeEventListener('resize', this._onResize);
    }
    this._onInput = null;
    this._onResize = null;
    this._resizeObserver = null;
  }
}
