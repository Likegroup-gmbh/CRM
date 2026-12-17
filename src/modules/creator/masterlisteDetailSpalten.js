// Masterliste-Detail: Reihenfolge per Ziehen und sichtbare Spalten.

import { ANCHOR_COLUMNS, ANCHOR_LABELS, canManageMasterliste, resolveHidden, spalteSichtbar } from './masterliste.js';
import { SpaltenMenue } from '../../core/table/SpaltenMenue.js';
import { umschalteTabellenMenue } from '../../core/table/tabellenMenueKnopf.js';
import { menuAnker, offenesMenuPortal } from '../../core/actions/menuPortal.js';
import { entitySpaltenPflege } from '../../core/customColumns/entitySpaltenPflege.js';
import { sichtbarkeitsPatch } from '../../core/table/spaltenSichtbarkeit.js';
import { ladeSichtbarkeit, toggleMitRollback } from '../../core/table/spaltenSichtbarkeitSpeichern.js';

/** Satz unter der Spaltenliste: Geteilte Zugänge folgen der Auswahl (ADR 0103). */
const GAST_NOTIZ = 'Geteilte Links und Zugänge zeigen dieselben Standardspalten. Eigene Spalten sehen Kunden nur mit „Für Kunden sichtbar“.';

export function installMasterlisteSpalten(proto) {
  Object.assign(proto, {
    bindTableScroll(signal) {
      const container = document.querySelector('#masterliste-page .creator-pool-table-container');
      const scroller = document.querySelector('.main-wrapper') || container;
      if (!container || !scroller) return;
      container.classList.add('drag-scroll-enabled');
      const state = { active: false, moved: false, x: 0, left: 0 };
      const block = 'a, button, input, textarea, select, .drag-handle, .actions-dropdown-container';

      container.addEventListener('mousedown', (event) => {
        if (event.button !== 0 || event.target.closest(block)) return;
        if (scroller.scrollWidth <= scroller.clientWidth + 1) return;
        state.active = true;
        state.moved = false;
        state.x = event.pageX;
        state.left = scroller.scrollLeft;
      }, { signal });

      window.addEventListener('mousemove', (event) => {
        if (!state.active) return;
        const dx = event.pageX - state.x;
        if (Math.abs(dx) < 4) return;
        state.moved = true;
        container.classList.add('is-grabbing');
        scroller.scrollLeft = state.left - dx;
        event.preventDefault();
      }, { signal });

      window.addEventListener('mouseup', () => {
        state.active = false;
        container.classList.remove('is-grabbing');
      }, { signal });

      container.addEventListener('click', (event) => {
        if (!state.moved) return;
        state.moved = false;
        event.preventDefault();
        event.stopPropagation();
      }, { signal, capture: true });
    },

    bindRowDrag() {
      const tbody = document.getElementById('masterliste-body');
      if (!tbody) return;
      const signal = this._abortController?.signal;
      let dragged = null;

      tbody.querySelectorAll('tr[data-member-id]').forEach(row => {
        const handle = row.querySelector('.drag-handle');
        if (!handle) return;
        handle.addEventListener('mousedown', () => row.setAttribute('draggable', 'true'), { signal });
        row.addEventListener('dragstart', (event) => {
          dragged = row;
          row.classList.add('is-dragging');
          event.dataTransfer.effectAllowed = 'move';
        }, { signal });
        row.addEventListener('dragend', () => {
          row.classList.remove('is-dragging');
          row.setAttribute('draggable', 'false');
          dragged = null;
        }, { signal });
        row.addEventListener('dragover', (event) => {
          if (!dragged || dragged === row) return;
          event.preventDefault();
          const rect = row.getBoundingClientRect();
          const after = event.clientY > rect.top + rect.height / 2;
          tbody.insertBefore(dragged, after ? row.nextSibling : row);
        }, { signal });
        row.addEventListener('drop', (event) => {
          event.preventDefault();
          this.persistOrder();
        }, { signal });
      });
    },

    async persistOrder() {
      const tbody = document.getElementById('masterliste-body');
      if (!tbody) return;
      const ids = [...tbody.querySelectorAll('tr[data-member-id]')].map(row => row.dataset.memberId);
      const byId = new Map(this.members.map(member => [member.memberId, member]));
      this.members = ids.map((id, index) => {
        const member = byId.get(id);
        if (member) member.position = index;
        return member;
      }).filter(Boolean);

      const results = await Promise.all(ids.map((id, index) =>
        window.supabase.from('creator_list_member').update({ position: index }).eq('id', id)
      ));
      if (results.some(result => result.error)) {
        window.toastSystem?.show('Reihenfolge konnte nicht gespeichert werden.', 'error');
      }
    },

    /** „Spalten“ umschalten. Öffnet erst, wenn der frische Stand geladen ist. */
    async zeigeSpaltenMenue(button) {
      if (!canManageMasterliste()) return;
      const anker = menuAnker(button);
      if (this._spaltenMenue?.istOffen() && offenesMenuPortal(anker) === this._spaltenMenue.portal) {
        this._spaltenMenue.schliesse();
        return;
      }
      if (!this._spaltenGeladen) {
        if (this._spaltenLaedt) return;
        this._spaltenLaedt = true;
        try {
          this.uebernehmeSpalten(await ladeSichtbarkeit('creator_list', this.listId));
          this._spaltenGeladen = true;
        } catch (error) {
          console.error('Spalten der Masterliste konnten nicht geladen werden:', error);
          window.toastSystem?.show('Spalten-Einstellungen konnten nicht geladen werden', 'error');
          return;
        } finally {
          this._spaltenLaedt = false;
        }
        if (!anker.isConnected) return;
      }
      this.closeDrawers(true);
      umschalteTabellenMenue(this, '_spaltenMenue', () => new SpaltenMenue({
        spalten: () => [
          ...ANCHOR_COLUMNS.map(key => ({ id: key, label: ANCHOR_LABELS[key] })),
          ...this.customColumns.getOrderedColumns().map(col => ({ id: `custom:${col.id}`, label: col.name, eigeneId: col.id }))
        ],
        istSichtbar: (key) => spalteSichtbar(this.hidden, key),
        onToggle: (key, sichtbar) => this.toggleSpalte(key, sichtbar),
        pflege: this.customColumns?.dataLoader ? entitySpaltenPflege(this.customColumns) : null,
        onSpaltenGeaendert: () => this.renderTable(),
        notiz: GAST_NOTIZ
      }), button);
    },

    /** Ein Schalter, ein Patch per RPC (ADR 0098). */
    toggleSpalte(key, sichtbar) {
      return toggleMitRollback({
        lesen: () => this.hidden,
        setzen: (liste) => this.uebernehmeSpalten(liste),
        tabelle: 'creator_list',
        id: this.listId,
        patch: sichtbarkeitsPatch(key, sichtbar)
      });
    },

    uebernehmeSpalten(liste) {
      const neu = resolveHidden(liste);
      if (neu.join('|') === (this.hidden || []).join('|')) return;
      this.hidden = neu;
      if (this.list) this.list.hidden_columns = neu;
      this._spaltenMenue?.synchronisiere();
      this.renderTable();
    }
  });
}
