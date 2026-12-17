// videoBrowserKalenderListe.js
// Ziehen an der Liste „Ohne Posting-Datum“ neben dem CalendarGrid (kampagne/kampagneKalender.js, auf der
// Kampagnenseite und im Videos-Tab): eine Karte auf einen Tag gezogen setzt das Posting-Datum (Drop im
// CalendarGrid), eine Kalenderkarte auf die Liste gezogen entfernt es.

import { getDragId, hasDragId, setDragId } from '../../core/components/calendarGridDnd.js';

// Zweiter Typ an Karten aus der Liste: im dragover sind nur Typen lesbar, nicht die ID
const LISTE_DRAG_TYPE = 'application/x-vb-kal-liste';

/**
 * Karten mit `data-vb-kal-card` sind ziehbar, eine Kalenderkarte auf der Liste ruft `onDrop(videoId)`.
 * @param {HTMLElement} el
 * @param {{ onDrop: (videoId: string) => (void|Promise<void>), cleanups: Array<() => void> }} opts
 */
export function bindKalenderListe(el, { onDrop, cleanups }) {
  const on = (type, fn) => {
    el.addEventListener(type, fn);
    cleanups.push(() => el.removeEventListener(type, fn));
  };
  const fromListe = (e) => Array.from(e.dataTransfer?.types || []).includes(LISTE_DRAG_TYPE);

  on('dragstart', (e) => {
    if (e.target.closest?.('a[href]')) {
      e.preventDefault();
      return;
    }
    const card = e.target.closest?.('[data-vb-kal-card]');
    if (!card) return;
    setDragId(e, card.dataset.vbKalCard);
    e.dataTransfer?.setData(LISTE_DRAG_TYPE, '1');
    card.classList.add('is-dragging');
  });
  on('dragend', (e) => {
    e.target.closest?.('[data-vb-kal-card]')?.classList.remove('is-dragging');
    el.classList.remove('is-drop');
  });
  on('dragover', (e) => {
    if (!hasDragId(e) || fromListe(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    el.classList.add('is-drop');
  });
  on('dragleave', (e) => {
    if (!el.contains(e.relatedTarget)) el.classList.remove('is-drop');
  });
  on('drop', (e) => {
    el.classList.remove('is-drop');
    if (fromListe(e)) return;
    const id = getDragId(e);
    if (!id) return;
    e.preventDefault();
    void onDrop(id);
  });
}
