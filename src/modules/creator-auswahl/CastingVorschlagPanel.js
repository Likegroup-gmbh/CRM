// CastingVorschlagPanel.js
// Kopf + Job-Trigger fuer KI-Vorschlaege (ADR 0013). Die Pending-Zeilen
// selbst rendert die Casting-Tabelle (virtuelle Items). Gaeste und Kunden
// sehen den Block nie.

import { CastingVorschlagService } from './CastingVorschlagService.js';
import { icon } from '../../core/icons/IconSystem.js';

// Pausiert (ADR 0073): das Briefing ist keine Grundlage mehr fuers Casting.
// Bestehende Vorschlaege bleiben in der Tabelle; leer ('') schaltet wieder frei.
const PAUSIERT = 'Casting-Vorschläge sind pausiert: das Briefing ist keine Grundlage mehr fürs Casting.';

// Vorerst ausgeblendet: Button bleibt verborgen, bestehender Code und
// DB-Daten bleiben erhalten (false schaltet den Button wieder frei).
export const VORSCHLAEGE_BUTTON_AUSGEBLENDET = true;

function esc(value) {
  const div = document.createElement('div');
  div.textContent = value ?? '';
  return div.innerHTML;
}

export class CastingVorschlagPanel {
  constructor(detail) {
    this.detail = detail;
    this.vorschlaege = [];
    this.laeuft = false;
    this.fortschritt = '';
    this._token = 0;
    this._onProgress = null;
    this._onFinished = null;
    // Eigener Listener-Lifecycle: der Shared-Cleanup in
    // CreatorAuswahlDetail.bindEvents() wuerde einen dort registrierten
    // Handler sofort wieder entfernen (init: render() vor bindEvents()).
    this._clickHandler = null;
    this._boundBlock = null;
    this._vorgeladen = false;
  }

  /** Im init() parallel zu den anderen Daten: der erste mount() rendert dann ohne Nachladen. */
  async vorladen(listeId) {
    this._vorgeladen = false;
    if (!this.sichtbar) return;
    try {
      this.vorschlaege = await CastingVorschlagService.loadVorschlaege(listeId);
      this._vorgeladen = true;
    } catch (error) {
      console.error('Fehler beim Laden der Casting-Vorschläge:', error);
    }
  }

  get sichtbar() {
    if (!this.detail || this.detail.isKunde) return false;
    if (window.isGastReadonly?.()) return false;
    return true;
  }

  _getBlock() {
    return this.detail?._q?.('#casting-vorschlag-block')
      || document.getElementById('casting-vorschlag-block');
  }

  async mount() {
    const block = this._getBlock();
    if (!block) return;
    if (!this.sichtbar) {
      block.remove();
      return;
    }
    const token = ++this._token;
    this.render();
    this.bind();
    if (this._vorgeladen) {
      this._vorgeladen = false;
      return;
    }
    try {
      const vorschlaege = await CastingVorschlagService.loadVorschlaege(this.detail.listeId);
      if (token !== this._token) return;
      const vorher = this.vorschlaege.length;
      this.vorschlaege = vorschlaege;
      this.render();
      // Kompletter Tabellen-Render nur, wenn sich an den Vorschlagszeilen etwas aendern kann
      if (vorher || vorschlaege.length) this.syncTable();
    } catch (error) {
      if (token !== this._token) return;
      console.error('Fehler beim Laden der Casting-Vorschläge:', error);
      window.toastSystem?.show('Vorschläge konnten nicht geladen werden.', 'error');
    }
  }

  unmount() {
    this._token++;
    this.unbindProgress();
    this.unbindClick();
  }

  unbindClick() {
    if (this._boundBlock && this._clickHandler) {
      this._boundBlock.removeEventListener('click', this._clickHandler);
    }
    this._boundBlock = null;
    this._clickHandler = null;
  }

  // --- Rendering ---

  render() {
    const block = this._getBlock();
    if (!block || !this.sichtbar) return;

    if (VORSCHLAEGE_BUTTON_AUSGEBLENDET && !this.laeuft) {
      block.innerHTML = '';
      return;
    }

    const count = this.vorschlaege.length;
    const hatListeBriefing = !!this.detail.liste?.briefing_id;
    let btnTitle = '';
    if (PAUSIERT) btnTitle = ` disabled title="${esc(PAUSIERT)}"`;
    else if (!hatListeBriefing) btnTitle = ' disabled title="Casting ohne Briefing: ohne Bedarf kein Lauf"';
    block.innerHTML = this.laeuft
      ? `<span class="casting-vorschlag__progress">${esc(this.fortschritt || 'Läuft…')}</span>`
      : `<button type="button" class="mdc-btn mdc-btn--secondary" id="btn-casting-vorschlag-holen"${btnTitle}>
          ${icon('ideen-vorschlagen')}
          ${count ? 'Neu vorschlagen' : 'Vorschläge holen'}
        </button>`;
  }

  syncTable() {
    this.detail?.rerenderTable?.();
  }

  // --- Events ---

  bind() {
    const block = this._getBlock();
    if (!block) return;
    // Alter Block (falls noch referenziert) loest seinen Handler selbst;
    // der neue Block bekommt genau einen. Das Shared-Set des Details wird
    // bewusst nicht benutzt (siehe Constructor-Kommentar).
    this.unbindClick();
    this._boundBlock = block;
    this._clickHandler = (e) => this.handleClick(e);
    block.addEventListener('click', this._clickHandler);
  }

  bindProgress() {
    this.unbindProgress();
    this._onProgress = (e) => {
      this.fortschritt = e.detail?.label || 'Läuft…';
      this.render();
    };
    this._onFinished = () => {
      this.laeuft = false;
      this.fortschritt = '';
      this.render();
      this.neuLaden();
    };
    document.addEventListener('castingVorschlagProgress', this._onProgress);
    document.addEventListener('castingVorschlagFinished', this._onFinished);
  }

  unbindProgress() {
    if (this._onProgress) document.removeEventListener('castingVorschlagProgress', this._onProgress);
    if (this._onFinished) document.removeEventListener('castingVorschlagFinished', this._onFinished);
    this._onProgress = null;
    this._onFinished = null;
  }

  async handleClick(e) {
    const holenBtn = e.target.closest('#btn-casting-vorschlag-holen');
    if (holenBtn && !holenBtn.disabled) {
      e.preventDefault();
      await this.holen();
    }
  }

  async holen() {
    if (this.laeuft || PAUSIERT) return;
    this.laeuft = true;
    this.fortschritt = 'Vorschläge sind unterwegs…';
    this.bindProgress();
    this.render();
    try {
      await CastingVorschlagService.starteJob({ castingId: this.detail.listeId, input: {} });
    } catch (error) {
      console.error('Fehler bei den Casting-Vorschlägen:', error);
      this.laeuft = false;
      this.fortschritt = '';
      this.unbindProgress();
      this.render();
      window.toastSystem?.show(error.message || 'Generierung fehlgeschlagen.', 'error');
      return;
    }
    // Erfolgspfad: _onFinished setzt laeuft zurueck und laedt neu
    if (!this.laeuft) return;
  }

  async neuLaden() {
    const token = ++this._token;
    try {
      const vorschlaege = await CastingVorschlagService.loadVorschlaege(this.detail.listeId);
      if (token !== this._token) return;
      this.vorschlaege = vorschlaege;
      this.render();
      this.syncTable();
    } catch (error) {
      if (token !== this._token) return;
      console.error('Fehler beim Neuladen der Casting-Vorschläge:', error);
    }
  }

  async aktivieren(vorschlagId) {
    const vorschlag = this.vorschlaege.find(v => v.id === vorschlagId);
    if (!vorschlag) return;
    try {
      const item = await CastingVorschlagService.aktivieren(vorschlag, {
        listeId: this.detail.listeId,
        listeTyp: this.detail.liste?.liste_typ
      });
      this.vorschlaege = this.vorschlaege.filter(v => v.id !== vorschlagId);
      this.detail.items.push(item);
      window.toastSystem?.show('Vorschlag als Eintrag übernommen', 'success');
      this.render();
      this.syncTable();
    } catch (error) {
      console.error('Fehler beim Aktivieren:', error);
      window.toastSystem?.show(error.message || 'Aktivieren fehlgeschlagen', 'error');
    }
  }

  async verwerfen(vorschlagId) {
    try {
      await CastingVorschlagService.verwerfen(vorschlagId);
      this.vorschlaege = this.vorschlaege.filter(v => v.id !== vorschlagId);
      this.render();
      this.syncTable();
    } catch (error) {
      console.error('Fehler beim Verwerfen:', error);
      window.toastSystem?.show(error.message || 'Verwerfen fehlgeschlagen', 'error');
    }
  }
}
