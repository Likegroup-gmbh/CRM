// „Skripte auswählen“ für den Zugang einer Kampagne, in jedem Status. Ohne Creator ist es das
// Kampagnen-Paket (z. B. Kunden-Feedback), mit Creator nur dessen Skripte.
// Nur die Auswahl: Zugang, Link, Code und Mails macht das Teilen-Dropdown (skriptPaketTeilen.js).
// Formular in skriptPaketDrawerView.

import { DRAWER_EXIT_MS } from '../../core/animation/drawer.js';
import { escapeHtml } from '../../core/format.js';
import {
  loadKampagneSkripteFuerPaket, loadSkriptPaket, ensureSkriptPaket, setPaketSkripte
} from './skriptPaketApi.js';
import { paketAuswahl, creatorAnzeigeName } from './skriptPaketModel.js';
import { renderPaketForm } from './skriptPaketDrawerView.js';

const DRAWER_ID = 'skript-paket-drawer';

export class SkriptPaketDrawer {
  constructor() {
    this.overlay = null;
    this.panel = null;
    this._abort = null;
    this.kampagneId = null;
    this.kampagneName = '';
    this.creatorId = null;
    this.skripte = [];
    this.checked = new Set();
    this.paket = null;
    this.hatZugang = false;
    this.onGespeichert = null;
    this._sending = false;
    this._onPick = null;
  }

  /** `onGespeichert({ paket, creatorId, titel })` läuft nach dem Speichern, der Drawer ist dann zu. */
  async open({ kampagneId, kampagneName = '', creatorId = null, onGespeichert = null } = {}) {
    if (!window.isInternal?.()) return;
    if (!kampagneId) {
      window.toastSystem?.warning('Teilen gibt es nur für Skripte mit Kampagne.');
      return;
    }
    this.close();
    this.kampagneId = kampagneId;
    this.kampagneName = kampagneName;
    this.creatorId = creatorId;
    this.onGespeichert = onGespeichert;
    this.skripte = [];
    this.checked = new Set();
    this.paket = null;
    this.renderShell();
    try {
      this.skripte = await loadKampagneSkripteFuerPaket(kampagneId);
      await this.applyCreator(this.creatorId);
    } catch (err) {
      window.toastSystem?.error(err.message || 'Skripte konnten nicht geladen werden.');
      this.close();
    }
  }

  close() {
    this._abort?.abort();
    this._abort = null;
    if (this._onPick) {
      document.removeEventListener('table-select-change', this._onPick);
      this._onPick = null;
    }
    const { panel, overlay } = this;
    this.panel = null;
    this.overlay = null;
    if (!panel && !overlay) return;
    panel?.classList.remove('show');
    setTimeout(() => {
      overlay?.remove();
      panel?.remove();
    }, DRAWER_EXIT_MS);
  }

  renderShell() {
    document.getElementById(`${DRAWER_ID}-overlay`)?.remove();
    document.getElementById(DRAWER_ID)?.remove();
    this._abort?.abort();
    this._abort = new AbortController();

    const overlay = document.createElement('div');
    overlay.className = 'drawer-overlay';
    overlay.id = `${DRAWER_ID}-overlay`;
    const panel = document.createElement('div');
    panel.className = 'drawer-panel share-list-drawer skript-paket-drawer';
    panel.id = DRAWER_ID;
    panel.setAttribute('role', 'dialog');
    panel.innerHTML = `
      <div class="drawer-header">
        <div>
          <span class="drawer-title">Skripte auswählen</span>
          <p class="drawer-subtitle">${escapeHtml(this.kampagneName || 'Kampagne')}</p>
        </div>
        <button type="button" class="drawer-close-btn" data-action="close" aria-label="Schließen">&times;</button>
      </div>
      <div class="drawer-body" id="skript-paket-body">
        <p class="share-dialog-empty">Skripte werden geladen …</p>
      </div>
      <div class="drawer-footer">
        <button type="button" class="mdc-btn mdc-btn--secondary" data-action="close">Abbrechen</button>
        <button type="button" id="skript-paket-submit" class="mdc-btn mdc-btn--create">Auswahl speichern</button>
      </div>`;
    document.body.appendChild(overlay);
    document.body.appendChild(panel);
    this.overlay = overlay;
    this.panel = panel;
    requestAnimationFrame(() => panel.classList.add('show'));

    const { signal } = this._abort;
    overlay.addEventListener('click', () => this.close(), { signal });
    panel.querySelectorAll('[data-action="close"]').forEach((btn) => {
      btn.addEventListener('click', () => this.close(), { signal });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        this.submit();
      }
    }, { signal });
    panel.querySelector('#skript-paket-submit').addEventListener('click', () => this.submit(), { signal });
    this._onPick = (e) => this.onPick(e);
    document.addEventListener('table-select-change', this._onPick);
  }

  async applyCreator(creatorId) {
    this.creatorId = creatorId || null;
    const stand = await loadSkriptPaket(this.kampagneId, this.creatorId);
    this.paket = stand.paket;
    this.hatZugang = Boolean(stand.share) || stand.skriptIds.length > 0;
    const auswahl = paketAuswahl({
      skripte: this.skripte,
      creatorId: this.creatorId,
      gespeichertIds: stand.skriptIds,
      hatZugang: this.hatZugang
    });
    this.checked = new Set(auswahl.checkedIds);
    renderPaketForm(this);
  }

  currentCreator() {
    if (!this.creatorId) return null;
    for (const skript of this.skripte) {
      const creator = (skript.creators || [skript.creator]).find((c) => c?.id === this.creatorId);
      if (creator) return creator;
    }
    return null;
  }

  standardName() {
    const creator = this.currentCreator();
    if (creator) return creatorAnzeigeName(creator);
    return this.kampagneName || 'Alle Skripte';
  }

  onPick(e) {
    const { field, value, element } = e.detail || {};
    if (!this.panel?.contains(element)) return;
    if (field === 'paket-creator') this.applyCreator(value);
  }

  titelDerAuswahl() {
    const ids = new Set(this.checked);
    return this.skripte.filter((s) => ids.has(s.id)).map((s) => s.titel);
  }

  async submit() {
    if (this._sending || !this.panel) return;
    const ids = [...this.checked];
    if (!ids.length) {
      window.toastSystem?.warning('Wähle mindestens ein Skript.');
      return;
    }
    const btn = this.panel.querySelector('#skript-paket-submit');
    this._sending = true;
    btn.disabled = true;
    try {
      const paket = await ensureSkriptPaket(this.kampagneId, this.creatorId);
      this.paket = paket;
      await setPaketSkripte(paket.id, ids);
      const ergebnis = { paket, creatorId: this.creatorId, titel: this.titelDerAuswahl() };
      const weiter = this.onGespeichert;
      this.close();
      window.toastSystem?.success('Auswahl gespeichert.');
      weiter?.(ergebnis);
    } catch (err) {
      window.toastSystem?.error(err.message || 'Speichern fehlgeschlagen.');
    } finally {
      this._sending = false;
      if (btn?.isConnected) btn.disabled = false;
    }
  }
}

export const skriptPaketDrawer = new SkriptPaketDrawer();
if (typeof window !== 'undefined') window.skriptPaketDrawer = skriptPaketDrawer;
