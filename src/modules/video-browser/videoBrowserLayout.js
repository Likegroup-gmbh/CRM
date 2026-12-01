// videoBrowserLayout.js
// Layout des Spaltenbrowsers als Mixin für den VideoBrowser-Controller: Spalten rendern, Pfadleiste
// ein- und ausblenden, Breite des Linien-Dropdowns in der Tab-Zeile an die erste Spalte koppeln.

import { cssEscape } from './videoBrowserLogic.js';
import { renderColumns } from './videoBrowserRender.js';
import { sucheOrdner } from './videoBrowserSucheAnsicht.js';

export function installLayout(proto) {
  Object.assign(proto, {
    _fit() {
      // Höhe kommt aus dem Flex-Layout (video-browser.css). Hier nur die
      // Pfadleiste, die von der Spaltenbreite abhängt.
      const apply = () => {
        if (this.destroyed || !this.root?.isConnected) return;
        this._syncLayout();
      };
      apply();
      window.addEventListener('resize', apply);
      this.cleanups.push(() => window.removeEventListener('resize', apply));
      document.fonts?.ready?.then(apply);
    },

    /**
     * Die Pfadleiste zeigt dasselbe wie die Spaltenköpfe. Sie erscheint nur, wenn die Spalten
     * horizontal scrollen (dann ist der Anfang nicht mehr zu sehen).
     */
    _syncLayout() {
      if (!this.root) return;
      // Außerhalb des Ordners sind Pfadleiste und Spalten ausgeblendet (Breite 0): nichts messen.
      // Im Kalender übernimmt die Liste links (nur Team) die Rolle der ersten Spalte.
      if (this.view !== 'ordner') {
        this.root.classList.remove('vb--path');
        this._syncLinienWidth(this.view === 'kalender' ? this.kalListeEl : null);
        return;
      }
      // offsetWidth statt scrollWidth: Einblend-Animationen verschieben Spalten per transform.
      const scrolls = !!this.colsEl
        && [...this.colsEl.children].reduce((sum, col) => sum + col.offsetWidth, 0) > this.colsEl.clientWidth + 1;
      this.root.classList.toggle('vb--path', scrolls);
      this._syncLinienWidth(this.colsEl?.querySelector('.vb-col'));
      this._syncKoopSegment();
    },

    /** Indikator des Umschalters Creator | Linie auf den aktiven Wert setzen (nach Render und Resize). */
    _syncKoopSegment() {
      const seg = this.colsEl?.querySelector('[data-vb-seg="koopgruppe"]');
      if (seg) this.motion?.tabIndicator(seg, { animate: false });
    },

    /**
     * Linien-Dropdown der Tab-Zeile endet bündig mit `spalte` (erste Spalte bzw. Kalender-Liste, beide am
     * linken Rand von `.vb`): seine Trennlinie liegt auf der Spaltenkante darunter. Die Breite der Spalte ist
     * flexibel, deshalb wird sie gemessen (CSS-Variable `--vb-linie-w` an der Tab-Zeile, video-browser.css).
     */
    _syncLinienWidth(spalte) {
      const bar = this._linienBar();
      if (!bar) return;
      if (!spalte) {
        this._setLinienWidth(null);
        return;
      }
      const offset = this.root.getBoundingClientRect().left - bar.getBoundingClientRect().left;
      this._setLinienWidth(spalte.offsetWidth + offset);
    },

    _linienBar() {
      return this.pane.closest('.kampagne-detail-body')?.querySelector('.kampagne-workflow-tabs') || null;
    },

    /**
     * null = keine Spalte, das Dropdown sieht aus wie in den anderen Tabs.
     * destroy() lässt den Wert bewusst stehen: beim nächsten Öffnen des Tabs hat das Dropdown
     * sofort die Spaltenbreite, statt bis zum Ende des Ladens anders auszusehen. Außerhalb des
     * Videos-Tabs greift er nicht (video-browser.css).
     */
    _setLinienWidth(px) {
      const bar = this._linienBar();
      if (!bar) return;
      if (px == null) {
        bar.style.removeProperty('--vb-linie-w');
        delete bar.dataset.vbLinie;
        return;
      }
      bar.style.setProperty('--vb-linie-w', `${px}px`);
      bar.dataset.vbLinie = '';
    },

    _renderColumns(ctx, { fromDepth = null } = {}) {
      const scrolls = new Map([...this.colsEl.querySelectorAll('.vb-col')].map(c => [c.dataset.depth, c.querySelector('[data-vb-body]')?.scrollTop || 0]));
      const badgesBefore = new Map([...this.colsEl.querySelectorAll('[data-badge-key]')].map(b => [b.dataset.badgeKey, b.textContent]));
      // Gruppenköpfe haben keine Auswahl, an der _applyFocus den Fokus wiederfinden könnte
      const focusedHead = document.activeElement?.closest?.('[data-vb-koopgroup]')?.dataset.vbKoopgroup;

      this.colsEl.innerHTML = renderColumns(ctx).join('');
      sucheOrdner(this);
      this._syncKoopSegment();
      if (focusedHead) this.colsEl.querySelector(`[data-vb-koopgroup="${cssEscape(focusedHead)}"]`)?.focus({ preventScroll: true });
      const cols = [...this.colsEl.querySelectorAll('.vb-col')];
      cols.forEach((col) => {
        const body = col.querySelector('[data-vb-body]');
        if (body) body.scrollTop = scrolls.get(col.dataset.depth) || 0;
      });

      if (fromDepth !== null) {
        this.motion.columnsIn(cols, { fromDepth, scroller: this.colsEl });
      } else {
        // A11: Zähler, die sich ändern
        this.colsEl.querySelectorAll('[data-badge-key]').forEach((b) => {
          const was = badgesBefore.get(b.dataset.badgeKey);
          if (was !== undefined && was !== b.textContent) this.motion.badgeBump(b);
        });
      }
    }
  });
}
