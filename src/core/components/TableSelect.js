// TableSelect.js
// Wiederverwendbarer Spaltentyp "Select" fuer Tabellenzellen: Custom-Trigger statt
// nativem <select>, Optionsliste als Portal an document.body (Table-Container
// clippen sonst das Panel weg). HTML: tableSelectRender.js.
//
// Die Komponente persistiert nichts. Bei Auswahl feuert sie auf document ein
// CustomEvent 'table-select-change' mit { field, itemId, value, element } -
// jede Tabellenansicht haengt ihre eigene Speicherlogik daran.

import { HAKEN_ICON } from './tableSelectRender.js';

export { renderTableSelect } from './tableSelectRender.js';

function leseWerte(wrapper) {
  try {
    const werte = JSON.parse(wrapper.dataset.value || '[]');
    return Array.isArray(werte) ? werte.map(String) : [];
  } catch {
    return [];
  }
}

/**
 * Ob ein Select fuer den aktuellen Nutzer klickbar ist. Nicht pauschal per
 * Rolle sperren: die Call-Site sagt mit kundeDarfWaehlen explizit, ob der
 * Kunde das Feld setzen darf (z.B. Prio, Kundenfeedback). Default false.
 * canEdit (Default true = abwaertskompatibel) sperrt view-only Rollen wie
 * Investor — ausser der Kunde darf explizit waehlen (sein Feedback-Feld).
 */
export function tableSelectDisabled({ gastReadonly = false, isKunde = false, kundeDarfWaehlen = false, canEdit = true } = {}) {
  if (gastReadonly) return true;
  if (!canEdit && !(isKunde && kundeDarfWaehlen)) return true;
  if (isKunde && !kundeDarfWaehlen) return true;
  return false;
}

export class TableSelect {
  constructor() {
    this._abortController = null;
  }

  /** Bindet die delegierten Listener einmalig. Weitere Aufrufe sind No-Ops. */
  init() {
    if (this._abortController) return;
    this._abortController = new AbortController();
    const { signal } = this._abortController;

    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('.table-select__trigger');
      if (trigger && !trigger.classList.contains('table-select__trigger--disabled')) {
        e.preventDefault();
        e.stopPropagation();
        this.toggle(trigger.closest('.table-select'));
        return;
      }

      // Mehrfachauswahl: die Checkbox schaltet nativ, das Panel bleibt offen
      if (e.target.closest('.table-select__portal[data-multiple]')) return;

      const item = e.target.closest('.table-select__portal .table-select__item');
      if (item) {
        e.preventDefault();
        e.stopPropagation();
        this.select(item);
        return;
      }

      if (!e.target.closest('.table-select')) this.closeAll();
    }, { signal });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      // Escape gehört dem offenen Menü: Drawer und Dialoge prüfen defaultPrevented und bleiben offen
      if (document.querySelector('.table-select__portal')) e.preventDefault();
      this.closeAll();
    }, { signal });

    window.addEventListener('scroll', (e) => {
      // Lange Listen scrollen im Panel selbst, das darf es nicht schliessen
      if (e.target instanceof Element && e.target.closest('.table-select__portal')) return;
      if (document.querySelector('.table-select__portal')) this.closeAll();
    }, { capture: true, signal });

    window.addEventListener('resize', () => this.closeAll(), { signal });
  }

  closeAll() {
    const aenderungen = [];
    document.querySelectorAll('.table-select__portal').forEach((p) => {
      const aenderung = this.mehrfachAenderung(p);
      if (aenderung) aenderungen.push(aenderung);
      p.remove();
    });
    document.querySelectorAll('.table-select.show').forEach(w => {
      w.classList.remove('show');
      w.querySelector('.table-select__trigger')?.setAttribute('aria-expanded', 'false');
    });
    aenderungen.forEach(detail => {
      document.dispatchEvent(new CustomEvent('table-select-change', { bubbles: true, detail }));
    });
  }

  /** Auswahl eines Mehrfach-Portals; null, wenn nichts geaendert wurde. */
  mehrfachAenderung(portal) {
    const wrapper = portal._sourceWrapper;
    if (!wrapper?.hasAttribute('data-multiple')) return null;
    const werte = [...portal.querySelectorAll('input[type="checkbox"]:checked')].map(i => i.value);
    const vorher = leseWerte(wrapper);
    if (werte.length === vorher.length && werte.every(v => vorher.includes(v))) return null;

    wrapper.dataset.value = JSON.stringify(werte);
    wrapper.querySelectorAll('.table-select__panel input[type="checkbox"]').forEach((i) => {
      i.defaultChecked = werte.includes(i.value);
    });
    return { field: wrapper.dataset.field, itemId: wrapper.dataset.itemId, value: werte, element: wrapper };
  }

  toggle(wrapper) {
    const isOpen = wrapper?.classList.contains('show');
    this.closeAll();
    if (!wrapper || isOpen) return;
    this.open(wrapper);
  }

  open(wrapper) {
    const source = wrapper.querySelector('.table-select__panel');
    const trigger = wrapper.querySelector('.table-select__trigger');
    if (!source || !trigger) return null;

    const portal = source.cloneNode(true);
    portal.classList.remove('table-select__panel');
    portal.classList.add('table-select__portal');
    portal._sourceWrapper = wrapper;
    if (wrapper.hasAttribute('data-multiple')) portal.setAttribute('data-multiple', '');

    document.body.appendChild(portal);
    this.position(trigger, portal);

    wrapper.classList.add('show');
    trigger.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => portal.classList.add('show'));
    return portal;
  }

  position(trigger, portal) {
    const rect = trigger.getBoundingClientRect();
    if (portal._sourceWrapper?.hasAttribute('data-match-width')) {
      portal.classList.add('table-select__portal--match');
      portal.style.width = rect.width + 'px';
      portal.style.minWidth = rect.width + 'px';
    }
    const portalHeight = portal.offsetHeight || portal.scrollHeight || 240;
    const portalWidth = portal.offsetWidth || 180;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < portalHeight + 8 && rect.top > spaceBelow;
    // Reicht der Platz rechts nicht, schliesst das Panel buendig mit der rechten Trigger-Kante ab
    const nachRechts = rect.left + portalWidth <= window.innerWidth - 8;

    portal.style.top = (openUp ? Math.max(8, rect.top - portalHeight - 4) : rect.bottom + 4) + 'px';
    portal.style.left = Math.max(8, nachRechts ? rect.left : rect.right - portalWidth) + 'px';
    portal.style.transformOrigin = `${openUp ? 'bottom' : 'top'} ${nachRechts ? 'left' : 'right'}`;
  }

  select(item) {
    const portal = item.closest('.table-select__portal');
    const wrapper = portal?._sourceWrapper;
    const value = item.dataset.value ?? '';

    this.closeAll();
    if (!wrapper) return;
    if (String(wrapper.dataset.value ?? '') === String(value)) return;

    this.syncForm(wrapper, item, value);

    document.dispatchEvent(new CustomEvent('table-select-change', {
      bubbles: true,
      detail: {
        field: wrapper.dataset.field,
        itemId: wrapper.dataset.itemId,
        value,
        element: wrapper
      }
    }));
  }

  /**
   * Formular-Modus (hidden input vorhanden): Wert, Label und Haken direkt am
   * Wrapper nachziehen, damit Formulare nichts neu rendern muessen. Tabellen
   * ohne Input bleiben bei ihrem Re-Render.
   */
  syncForm(wrapper, item, value) {
    const input = wrapper.querySelector('input[data-table-select-input]');
    if (!input) return;

    input.value = value;
    wrapper.dataset.value = value;

    const label = item.querySelector('.table-select__item-label')?.textContent ?? '';
    const trigger = wrapper.querySelector('.table-select__trigger');
    const labelEl = trigger?.querySelector('.table-select__label');
    if (labelEl) labelEl.textContent = label;
    trigger?.classList.toggle('table-select__trigger--empty', value === '');

    wrapper.querySelectorAll('.table-select__panel .table-select__item').forEach(el => {
      const aktiv = (el.dataset.value ?? '') === value;
      el.classList.toggle('is-active', aktiv);
      el.setAttribute('aria-selected', String(aktiv));
      const haken = el.querySelector('.table-select__haken');
      if (haken) haken.innerHTML = aktiv ? HAKEN_ICON : '';
    });
  }

  destroy() {
    this.closeAll();
    this._abortController?.abort();
    this._abortController = null;
  }
}

export const tableSelect = new TableSelect();
