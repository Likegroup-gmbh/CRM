// Drawer "Skripte als PDF": Skripte einer Produktion (sonst Kampagne) je Creator wählen
// und als eine PDF im Anschreiben-Layout herunterladen. Auswahl und Items in skriptPdfAuswahl.

import { DRAWER_EXIT_MS } from '../../core/animation/drawer.js';
import { escapeHtml } from '../../core/format.js';
import { downloadBlob } from '../../core/downloadBlob.js';
import { loadSkriptPdfItems } from '../../core/anschreiben/typen/skript.js';
import { createSkriptAnhang } from './SkriptPdf.js';
import { skripteService } from './SkripteService.js';
import { STATUS_LABELS } from './SkripteUtils.js';
import {
  auswahlKey, gewaehlteInGruppe, keysFuerSkript, pdfAuswahlDateiname, pdfAuswahlGruppen, pdfItemsAusAuswahl
} from './skriptPdfAuswahl.js';

const DRAWER_ID = 'skript-pdf-auswahl-drawer';

function anzahlText(n) {
  return n === 1 ? '1 Skript' : `${n} Skripte`;
}

export class SkriptPdfAuswahlDrawer {
  constructor() {
    this.panel = null;
    this.overlay = null;
    this.gruppen = [];
    this.anzeige = new Map();
    this.gewaehlt = new Set();
    this.scopeName = '';
    this._laeuft = false;
  }

  /**
   * @param {{ kampagneId: string, produktionId?: string|null, scopeName?: string, vorauswahlSkriptId?: string|null }} opts
   */
  async open({ kampagneId, produktionId = null, scopeName = '', vorauswahlSkriptId = null } = {}) {
    if (!window.isInternal?.()) return;
    if (!kampagneId && !produktionId) {
      window.toastSystem?.warning('Mehrere Skripte als PDF gibt es nur für Skripte mit Kampagne.');
      return;
    }
    this.close();
    this.gruppen = [];
    this.anzeige = new Map();
    this.gewaehlt = new Set();
    this.scopeName = scopeName;
    this.renderShell();
    try {
      await this.laden({ kampagneId, produktionId });
      if (vorauswahlSkriptId) keysFuerSkript(this.gruppen, vorauswahlSkriptId).forEach((k) => this.gewaehlt.add(k));
      this.renderBody();
    } catch (err) {
      window.toastSystem?.error(err.message || 'Skripte konnten nicht geladen werden.');
      this.close();
    }
  }

  async laden({ kampagneId, produktionId }) {
    const anhang = produktionId
      ? { umfang: 'produktion', produktionId }
      : { umfang: 'kampagne', kampagneId };
    const [liste, items] = await Promise.all([
      skripteService.loadSkripte({ kampagneId: kampagneId || undefined, produktionId }),
      loadSkriptPdfItems(window.supabase, { dokumentId: null, anhang }).catch((err) => {
        if (err?.message === 'Skript nicht gefunden') return [];
        throw err;
      })
    ]);
    this.anzeige = new Map((liste || []).map((s) => [s.id, s]));
    this.gruppen = pdfAuswahlGruppen(items, (liste || []).map((s) => s.id));
  }

  renderShell() {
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
          <span class="drawer-title">Skripte als PDF</span>
          <p class="drawer-subtitle">${escapeHtml(this.scopeName || 'Kampagne')}</p>
        </div>
        <button type="button" class="drawer-close-btn" data-action="close" aria-label="Schließen">&times;</button>
      </div>
      <div class="drawer-body" id="${DRAWER_ID}-body">
        <p class="share-dialog-empty">Skripte werden geladen …</p>
      </div>
      <div class="drawer-footer">
        <button type="button" class="mdc-btn mdc-btn--secondary" data-action="close">Schließen</button>
        <button type="button" id="${DRAWER_ID}-submit" class="mdc-btn mdc-btn--create" disabled>PDF herunterladen</button>
      </div>`;
    overlay.addEventListener('click', () => this.close());
    panel.querySelectorAll('[data-action="close"]').forEach((btn) => btn.addEventListener('click', () => this.close()));
    panel.querySelector(`#${DRAWER_ID}-submit`).addEventListener('click', () => this.herunterladen());
    document.body.appendChild(overlay);
    document.body.appendChild(panel);
    this.overlay = overlay;
    this.panel = panel;
    requestAnimationFrame(() => panel.classList.add('show'));
  }

  zeileHtml(gruppe, item) {
    const key = auswahlKey(item.id, gruppe.key);
    const zeile = this.anzeige.get(item.id);
    const nr = zeile?.skript_nr;
    const andere = (item.creators || [])
      .filter((c) => c.id && c.id !== gruppe.creatorId)
      .map((c) => [c.vorname, c.nachname].filter(Boolean).join(' '))
      .filter(Boolean);
    const meta = [
      STATUS_LABELS[zeile?.status] || zeile?.status || '',
      andere.length ? `auch bei ${andere.join(', ')}` : ''
    ].filter(Boolean).join(' · ');
    return `
      <label class="checkbox-label skript-paket-zeile">
        <input type="checkbox" data-key="${escapeHtml(key)}" ${this.gewaehlt.has(key) ? 'checked' : ''}>
        <span>${nr != null ? `${escapeHtml(String(nr))}. ` : ''}${escapeHtml(item.titel || 'Skript')}</span>
        ${meta ? `<span class="skript-paket-zeile-meta">${escapeHtml(meta)}</span>` : ''}
      </label>`;
  }

  gruppeHtml(gruppe, index) {
    const anzahl = gewaehlteInGruppe(gruppe, this.gewaehlt).length;
    const alle = anzahl === gruppe.skripte.length;
    return `
      <section class="share-drawer-abschnitt" data-gruppe="${index}">
        <div class="skript-paket-liste-kopf">
          <h4 class="drawer-section-title">${escapeHtml(gruppe.name)}
            <span class="skript-paket-anzahl">${anzahl} von ${gruppe.skripte.length}</span>
          </h4>
          ${gruppe.skripte.length > 1
            ? `<button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-alle="${index}">${alle ? 'Keine' : 'Alle'}</button>`
            : ''}
        </div>
        <div class="skript-paket-liste">
          ${gruppe.skripte.map((item) => this.zeileHtml(gruppe, item)).join('')}
        </div>
      </section>`;
  }

  renderBody() {
    const body = this.panel?.querySelector(`#${DRAWER_ID}-body`);
    if (!body) return;
    if (!this.gruppen.length) {
      body.innerHTML = '<p class="share-dialog-empty">Hier gibt es noch keine Skripte.</p>';
      this.updateSubmit();
      return;
    }
    body.innerHTML = `
      <p class="share-plan-note">Wähle je Creator die Skripte, die in die PDF sollen. Jedes Skript bekommt eine eigene Seite mit der Creator-Karte.</p>
      ${this.gruppen.map((gruppe, index) => this.gruppeHtml(gruppe, index)).join('')}`;
    body.querySelectorAll('input[data-key]').forEach((box) => {
      box.addEventListener('change', () => {
        if (box.checked) this.gewaehlt.add(box.dataset.key);
        else this.gewaehlt.delete(box.dataset.key);
        this.updateGruppe(Number(box.closest('[data-gruppe]')?.dataset.gruppe));
      });
    });
    body.querySelectorAll('[data-alle]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleGruppe(Number(btn.dataset.alle)));
    });
    this.updateSubmit();
  }

  toggleGruppe(index) {
    const gruppe = this.gruppen[index];
    if (!gruppe) return;
    const an = gewaehlteInGruppe(gruppe, this.gewaehlt).length < gruppe.skripte.length;
    for (const item of gruppe.skripte) {
      const key = auswahlKey(item.id, gruppe.key);
      if (an) this.gewaehlt.add(key);
      else this.gewaehlt.delete(key);
    }
    const section = this.panel?.querySelector(`[data-gruppe="${index}"]`);
    section?.querySelectorAll('input[data-key]').forEach((box) => { box.checked = an; });
    this.updateGruppe(index);
  }

  updateGruppe(index) {
    const gruppe = this.gruppen[index];
    const section = this.panel?.querySelector(`[data-gruppe="${index}"]`);
    if (gruppe && section) {
      const anzahl = gewaehlteInGruppe(gruppe, this.gewaehlt).length;
      section.querySelector('.skript-paket-anzahl').textContent = `${anzahl} von ${gruppe.skripte.length}`;
      const btn = section.querySelector('[data-alle]');
      if (btn) btn.textContent = anzahl === gruppe.skripte.length ? 'Keine' : 'Alle';
    }
    this.updateSubmit();
  }

  updateSubmit() {
    const submit = this.panel?.querySelector(`#${DRAWER_ID}-submit`);
    if (!submit) return;
    const n = pdfItemsAusAuswahl(this.gruppen, this.gewaehlt).length;
    submit.disabled = this._laeuft || n === 0;
    submit.textContent = n ? `${anzahlText(n)} als PDF herunterladen` : 'PDF herunterladen';
  }

  async herunterladen() {
    const items = pdfItemsAusAuswahl(this.gruppen, this.gewaehlt);
    if (!items.length || this._laeuft) return;
    const submit = this.panel?.querySelector(`#${DRAWER_ID}-submit`);
    this._laeuft = true;
    submit?.classList.add('is-loading');
    this.updateSubmit();
    try {
      const dateiname = pdfAuswahlDateiname(this.gruppen, this.gewaehlt, this.scopeName);
      const pdf = await createSkriptAnhang(items, { dateiname });
      downloadBlob(pdf.blob, pdf.dateiname);
    } catch (err) {
      window.toastSystem?.error(err.message || 'PDF konnte nicht erstellt werden.');
    } finally {
      this._laeuft = false;
      submit?.classList.remove('is-loading');
      this.updateSubmit();
    }
  }

  close() {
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
}

export const skriptPdfAuswahlDrawer = new SkriptPdfAuswahlDrawer();

/** Aus dem Skript-Editor: Produktion des Skripts, sonst seine Kampagne. */
export function oeffnePdfAuswahlFuerSkript(skript, { vorauswahl = true } = {}) {
  const kampagneName = skript?.kampagne?.kampagnenname || skript?.kampagne?.eigener_name || '';
  return skriptPdfAuswahlDrawer.open({
    kampagneId: skript?.kampagne_id || null,
    produktionId: skript?.produktion_id || null,
    scopeName: (skript?.produktion_id && skript?.produktion?.name) || kampagneName,
    vorauswahlSkriptId: vorauswahl ? skript?.id : null
  });
}
