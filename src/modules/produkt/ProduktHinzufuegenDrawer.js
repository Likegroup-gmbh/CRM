// Drawer "Produkt hinzufügen" aus der Kooperationstabelle: ein Produkt aus dem Produktbestand
// des Unternehmens wählen oder mit Name und Link neu anlegen. Neu angelegt gilt die
// Dubletten-Regel aus dem Briefing (ADR 0074); der Scraper füllt danach im Hintergrund die
// leeren Felder und die Bilder. Das Produkt hängt an der Kooperation und an ihrer Linie.

import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml as esc } from '../../core/format.js';
import { DRAWER_EXIT_MS } from '../../core/animation/drawer.js';
import { ProduktService } from './ProduktService.js';
import { addBriefingProdukte } from '../briefing/BriefingProdukte.js';
import { syncEintrag, liesProduktAusMitBildern, wendeAuslesenAn } from '../briefing/create/briefingProduktSync.js';
import { produktVerknuepfen } from '../kampagne/kooperationProdukte.js';

const DRAWER_ID = 'produkt-hinzufuegen-drawer';
const SUCH_PAUSE_MS = 250;

/**
 * @param {{ kooperationId: string, unternehmenId: string, markeId?: string|null, briefingId?: string|null,
 *           verknuepftIds?: string[], onDone?: (link: object) => void, onAusgelesen?: () => void }} opts
 */
export function openProduktHinzufuegenDrawer(opts) {
  return new ProduktHinzufuegenDrawer(opts).open();
}

export class ProduktHinzufuegenDrawer {
  constructor({ kooperationId, unternehmenId, markeId = null, briefingId = null, verknuepftIds = [], onDone = null, onAusgelesen = null }) {
    this.kooperationId = kooperationId;
    this.unternehmenId = unternehmenId;
    this.markeId = markeId;
    this.briefingId = briefingId;
    this.verknuepftIds = verknuepftIds;
    this.onDone = onDone;
    this.onAusgelesen = onAusgelesen;
    this.busy = false;
  }

  open() {
    if (!this.unternehmenId) {
      window.toastSystem?.show('Kein Unternehmen an der Kampagne – Produkt kann nicht angelegt werden', 'error');
      return;
    }
    this.removeDrawer();
    const overlay = document.createElement('div');
    overlay.className = 'drawer-overlay';
    overlay.id = `${DRAWER_ID}-overlay`;
    const panel = document.createElement('div');
    panel.setAttribute('role', 'dialog');
    panel.className = 'drawer-panel produkt-hinzufuegen-drawer';
    panel.id = DRAWER_ID;
    panel.innerHTML = this.html();
    overlay.addEventListener('click', () => this.close());
    document.body.append(overlay, panel);
    this.bind(panel);
    requestAnimationFrame(() => panel.classList.add('show'));
    void this.suche('');
  }

  html() {
    return `
      <div class="drawer-header">
        <div>
          <span class="drawer-title">Produkt hinzufügen</span>
          <p class="drawer-subtitle">Aus dem Produktbestand wählen oder neu anlegen</p>
        </div>
        <button type="button" class="drawer-close-btn" aria-label="Schließen">&times;</button>
      </div>
      <div class="drawer-body produkt-hinzufuegen">
        <section class="produkt-hinzufuegen__bestand">
          <label class="form-label" for="${DRAWER_ID}-suche">Produktbestand</label>
          <input type="search" id="${DRAWER_ID}-suche" class="form-input" placeholder="Produkt suchen" autocomplete="off">
          <div class="produkt-hinzufuegen__liste" data-liste><div class="drawer-loading-state">Lade Produkte …</div></div>
        </section>
        <section class="produkt-hinzufuegen__neu">
          <span class="form-label">Neues Produkt</span>
          <input type="text" class="form-input" data-neu="name" placeholder="Name">
          <input type="url" class="form-input" data-neu="url" placeholder="Link zur Produktseite">
          <p class="hint">Was die Produktseite hergibt (Beschreibung, Preise, Bilder), wird im Hintergrund ausgelesen.</p>
        </section>
      </div>
      <div class="drawer-footer">
        <button type="button" class="mdc-btn mdc-btn--cancel" data-action="close">
          <span class="mdc-btn__icon" aria-hidden="true">${icon('x-circle-filled')}</span>
          <span class="mdc-btn__label">Abbrechen</span>
        </button>
        <button type="button" class="mdc-btn mdc-btn--create" data-action="anlegen" disabled>
          <span class="mdc-btn__icon mdc-btn__icon--check" aria-hidden="true">${icon('check-filled')}</span>
          <span class="mdc-btn__label">Anlegen</span>
        </button>
      </div>`;
  }

  bind(panel) {
    panel.querySelector('.drawer-close-btn').addEventListener('click', () => this.close());
    panel.querySelector('[data-action="close"]').addEventListener('click', () => this.close());
    const suche = panel.querySelector(`#${DRAWER_ID}-suche`);
    suche.addEventListener('input', () => {
      clearTimeout(this._suchTimer);
      this._suchTimer = setTimeout(() => this.suche(suche.value), SUCH_PAUSE_MS);
    });
    panel.querySelector('[data-liste]').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-produkt-id]');
      if (btn) void this.vorhandenesNehmen(btn.dataset.produktId);
    });
    const anlegen = panel.querySelector('[data-action="anlegen"]');
    const felder = panel.querySelectorAll('[data-neu]');
    felder.forEach(f => f.addEventListener('input', () => {
      anlegen.disabled = this.busy || ![...felder].some(x => x.value.trim());
    }));
    anlegen.addEventListener('click', () => this.neuAnlegen());
  }

  async suche(term) {
    const liste = document.querySelector(`#${DRAWER_ID} [data-liste]`);
    if (!liste) return;
    try {
      const treffer = await ProduktService.searchByName(this.unternehmenId, term, { excludeIds: this.verknuepftIds, limit: 20 });
      if (!document.getElementById(DRAWER_ID)) return;
      liste.innerHTML = treffer.length
        ? treffer.map(p => `
          <button type="button" class="produkt-hinzufuegen__treffer" data-produkt-id="${esc(p.id)}">
            <span class="produkt-hinzufuegen__name">${esc(p.name || 'Ohne Namen')}</span>
            ${p.kurzbeschreibung ? `<span class="produkt-hinzufuegen__info">${esc(p.kurzbeschreibung)}</span>` : ''}
          </button>`).join('')
        : `<p class="hint">${term ? 'Kein Treffer.' : 'Noch kein weiteres Produkt im Bestand.'}</p>`;
    } catch (error) {
      console.error('Produktbestand nicht geladen:', error);
      liste.innerHTML = '<p class="hint">Produktbestand konnte nicht geladen werden.</p>';
    }
  }

  async verknuepfe(produktId) {
    const link = await produktVerknuepfen(this.kooperationId, produktId);
    if (this.briefingId) {
      try {
        await addBriefingProdukte(this.briefingId, [produktId]);
      } catch (error) {
        console.warn('Produkt nicht an die Linie gehängt:', error);
      }
    }
    return link;
  }

  async vorhandenesNehmen(produktId) {
    if (this.busy) return;
    this.busy = true;
    try {
      const link = await this.verknuepfe(produktId);
      window.toastSystem?.show('Produkt hinzugefügt', 'success');
      this.close();
      this.onDone?.(link);
    } catch (error) {
      console.error('Produkt nicht verknüpft:', error);
      window.toastSystem?.show(error.message || 'Produkt konnte nicht hinzugefügt werden', 'error');
      this.busy = false;
    }
  }

  async neuAnlegen() {
    const panel = document.getElementById(DRAWER_ID);
    const name = panel?.querySelector('[data-neu="name"]')?.value.trim() || '';
    const url = panel?.querySelector('[data-neu="url"]')?.value.trim() || '';
    if (this.busy || (!name && !url)) return;
    this.busy = true;
    const btn = panel.querySelector('[data-action="anlegen"]');
    btn.disabled = true;
    try {
      const ergebnis = await syncEintrag({ name, url }, { unternehmenId: this.unternehmenId, markeId: this.markeId });
      if (!ergebnis) throw new Error('Produkt konnte nicht angelegt werden');
      const link = await this.verknuepfe(ergebnis.id);
      window.toastSystem?.show(ergebnis.art === 'angelegt' ? 'Produkt angelegt' : 'Vorhandenes Produkt verknüpft', 'success');
      this.close();
      this.onDone?.(link);
      if (url && (ergebnis.art === 'angelegt' || ergebnis.urlNeu)) this.auslesenImHintergrund(ergebnis.id, url);
    } catch (error) {
      console.error('Produkt nicht angelegt:', error);
      window.toastSystem?.show(error.message || 'Produkt konnte nicht angelegt werden', 'error');
      this.busy = false;
      btn.disabled = false;
    }
  }

  auslesenImHintergrund(produktId, url) {
    liesProduktAusMitBildern({ url })
      .then(({ fields, images }) => wendeAuslesenAn(produktId, fields, images))
      .then(() => this.onAusgelesen?.())
      .catch(error => {
        console.warn('Produktseite nicht ausgelesen:', error);
        window.toastSystem?.show('Produktseite konnte nicht ausgelesen werden – Daten bitte am Produkt ergänzen', 'warning');
      });
  }

  close() {
    const panel = document.getElementById(DRAWER_ID);
    if (!panel) return;
    panel.classList.remove('show');
    setTimeout(() => this.removeDrawer(), DRAWER_EXIT_MS);
  }

  removeDrawer() {
    document.getElementById(`${DRAWER_ID}-overlay`)?.remove();
    document.getElementById(DRAWER_ID)?.remove();
  }
}
