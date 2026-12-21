// SkriptCreatorRueckfragen.js
// Tab "Creator" der rechten Editor-Spalte: Rückfragen der Creator aus dem Creator-Dashboard.
// Gleiche Threads wie die Kommentare, aber nur für das Team. Ein Klick aufs Zitat hebt die
// Stelle im Skript hervor. Ohne Realtime: die Liste lädt mit dem Skript.

import { skriptRueckfragenService, rueckfrageAutor } from '../SkriptRueckfragenService.js';
import { gruppiereThreads, threadHtml } from './SkriptFeedbackRenderer.js';
import { findeStelle, hebeHervor, zeigeStelle } from '../../creator-dashboard/dashboardSkriptStelle.js';

const LEER_HTML = `
  <div class="skripte-editor-chat-empty">
    <p>Noch keine Rückfragen.</p>
    <p class="skripte-hint">Creator stellen Rückfragen im Creator-Dashboard, sobald das Skript freigegeben ist.</p>
  </div>
`;

export class SkriptCreatorRueckfragen {
  constructor(view) {
    this.view = view;
    this.rows = [];
    this.aufgeklappt = new Set();
  }

  get erlaubt() {
    return Boolean(window.isInternal?.());
  }

  async load(skriptId) {
    this.reset();
    if (!this.erlaubt || !skriptId) return;
    try {
      this.rows = await skriptRueckfragenService.load(skriptId);
    } catch (err) {
      console.warn('Rückfragen konnten nicht geladen werden:', err.message);
    }
  }

  threads() {
    return gruppiereThreads(this.rows).map((t) => ({ ...t, author_name: rueckfrageAutor(t) }));
  }

  offenAnzahl() {
    return this.rows.filter((r) => !r.parent_id && !r.erledigt_at).length;
  }

  render(el) {
    const threads = this.threads();
    el.innerHTML = threads.length
      ? threads.map((t) => threadHtml(t, {
        kannErledigen: this.view.kannErledigen,
        kannAntworten: this.view.kannErledigen,
        aufgeklappt: this.aufgeklappt.has(t.id),
      })).join('')
      : LEER_HTML;

    el.querySelectorAll('[data-thread] > .skripte-editor-msg-quote').forEach((quote) => {
      quote.classList.add('is-stelle');
      quote.title = 'Stelle im Skript zeigen';
      quote.addEventListener('click', () => this.zeige(quote.closest('[data-thread]').dataset.thread));
    });
  }

  zeige(threadId) {
    const thread = this.rows.find((r) => r.id === threadId);
    const root = document.getElementById('ed-doc');
    if (!thread?.selektion_text || !root) return;
    const range = findeStelle(root, {
      zitat: thread.selektion_text, sektion: thread.sektion, istVisuell: thread.ist_visuell,
    });
    hebeHervor(range);
    if (range) zeigeStelle(range);
    else window.toastSystem?.info('Die Stelle steht so nicht mehr im Skript.');
  }

  /** @returns {boolean} ob die Aktion hierher gehörte */
  handleAction(action, id, rerender) {
    if (action === 'aufklappen') {
      this.aufgeklappt.add(id);
      rerender();
      return true;
    }
    if (action === 'erledigt') {
      this.toggleErledigt(id, rerender);
      return true;
    }
    if (action === 'antworten') {
      this.antworten(id, rerender);
      return true;
    }
    return false;
  }

  async antworten(threadId, rerender) {
    const input = document.querySelector(`[data-fb-reply-input="${threadId}"]`);
    const text = input?.value.trim();
    const thread = this.rows.find((r) => r.id === threadId);
    if (!text || !thread) return;
    input.disabled = true;
    try {
      this.rows = [...this.rows, await skriptRueckfragenService.antworten(thread, text)];
      rerender();
    } catch (err) {
      input.disabled = false;
      window.toastSystem?.error(`Antwort konnte nicht gespeichert werden: ${err.message}`);
    }
  }

  async toggleErledigt(threadId, rerender) {
    if (!this.view.kannErledigen) return;
    const thread = this.rows.find((r) => r.id === threadId);
    if (!thread) return;
    const vorher = thread.erledigt_at;
    const neuErledigt = !vorher;
    thread.erledigt_at = neuErledigt ? new Date().toISOString() : null;
    if (neuErledigt) this.aufgeklappt.delete(threadId);
    rerender();
    try {
      await skriptRueckfragenService.setErledigt(threadId, neuErledigt);
    } catch (err) {
      thread.erledigt_at = vorher;
      rerender();
      window.toastSystem?.error(`Status konnte nicht gesetzt werden: ${err.message}`);
    }
  }

  reset() {
    this.rows = [];
    this.aufgeklappt.clear();
    hebeHervor(null);
  }
}
