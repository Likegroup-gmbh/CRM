// kampagneKalenderWeitere.js
// Popover „+N weitere“ der Sicht Kalender (Paper „V5 · Karten · +2 weitere geöffnet“): alle Videos des
// Tages über dem Knopf, sonst darunter. Fürs Team lassen sich die Karten von dort auf einen anderen Tag
// ziehen; beim Ziehen wird das Popover durchlässig, damit die Tage darunter das Drop bekommen.
// Klick daneben, Escape oder jedes neue Rendern schließt es.

import { setDragId } from '../../core/components/calendarGridDnd.js';
import { weitereHtml } from './kampagneKalenderRender.js';

const ABSTAND = 4;
const RAND = 8;

export function installKalenderWeitere(proto) {
  Object.assign(proto, {
    _zeigeWeitere({ iso, events, anchorEl }) {
      this._schliesseWeitere();
      const el = document.createElement('div');
      el.className = 'kk-weitere';
      el.setAttribute('role', 'dialog');
      el.innerHTML = weitereHtml(iso, events.map(ev => ev.eintrag), { team: this.team });
      this.pane.appendChild(el);
      this._platziere(el, anchorEl);
      this._bindeWeitere(el);
      this.weitere = el;
      this.fuellePoster(el);
    },

    /** Scrollt der Pane selbst (Videos-Tab), zählen sein Scroll-Versatz und seine sichtbare Oberkante. */
    _platziere(el, anchorEl) {
      const { pane } = this;
      const p = pane.getBoundingClientRect();
      const a = (anchorEl || pane).getBoundingClientRect();
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const left = Math.min(Math.max(a.left - p.left + a.width / 2 - w / 2, RAND), p.width - w - RAND);
      const oben = a.top - h - ABSTAND >= Math.max(p.top, 0) + RAND;
      const top = oben ? a.top - p.top - h - ABSTAND : a.bottom - p.top + ABSTAND;
      el.style.left = `${Math.round(left + pane.scrollLeft)}px`;
      el.style.top = `${Math.round(top + pane.scrollTop)}px`;
    },

    _bindeWeitere(el) {
      const ac = new AbortController();
      const { signal } = ac;
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-kk-pop-zu]')) { this._schliesseWeitere(); return; }
        if (e.target.closest('a[href]')) return;
        const card = e.target.closest('[data-kk-pop-card]');
        if (card) this.oeffne(card.dataset.kkPopCard);
      }, { signal });
      el.addEventListener('dragstart', (e) => {
        if (e.target.closest?.('a[href]')) {
          e.preventDefault();
          return;
        }
        const card = e.target.closest?.('[data-kk-pop-card][draggable="true"]');
        if (!card) return;
        setDragId(e, card.dataset.kkPopCard);
        // Erst nach dem Start durchlässig, sonst fehlt dem Browser das Drag-Bild
        requestAnimationFrame(() => el.classList.add('is-ziehend'));
      }, { signal });
      el.addEventListener('dragend', () => el.classList.remove('is-ziehend'), { signal });
      document.addEventListener('click', (e) => {
        if (!el.contains(e.target)) this._schliesseWeitere();
      }, { signal, capture: true });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') this._schliesseWeitere();
      }, { signal });
      this._weitereAbort = ac;
    },

    _schliesseWeitere() {
      this._weitereAbort?.abort();
      this._weitereAbort = null;
      this.weitere?.remove();
      this.weitere = null;
    }
  });
}
