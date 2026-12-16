// SpaltenMenue.js
// „Spalten“ als Menü am Auslöser (Hülle und Position wie ActionsDropdown): Spalten ein- und
// ausblenden, am Griff sortieren, eigene Spalten anlegen und bearbeiten. Das Formular öffnet
// in derselben Hülle, die Tabelle dahinter bleibt sichtbar.
// Die Tabelle liefert Spalten und Sichtbarkeit und speichert selbst (ADR 0098). Mit `laden`
// bleiben die Checkboxen gesperrt, bis der frische Stand da ist; liefert es false, bleiben sie es.

import { closeMenu, discardMenu } from '../animation/menu.js';
import { offenesMenuPortal, oeffneMenuPortal, positioniereAmAusloeser } from '../actions/menuPortal.js';
import { bindGripReorder } from '../list/gripReorder.js';
import { bindScrollleiste } from '../components/Scrollleiste.js';
import { SpaltenFormular } from '../customColumns/SpaltenFormular.js';
import {
  BEWEGLICHE_ZEILE,
  ZEILE,
  beweglicheReihenfolge,
  renderSpaltenListe,
  stelleReihenfolgeHer
} from './spaltenMenueListe.js';

export class SpaltenMenue {
  /**
   * @param {object} cfg
   * @param {() => import('./spaltenMenueListe.js').SpaltenMenueEintrag[]} cfg.spalten
   * @param {(id: string) => boolean} cfg.istSichtbar
   * @param {(id: string, sichtbar: boolean) => Promise<void>|void} cfg.onToggle  speichert und rollt selbst zurück
   * @param {(ids: string[]) => Promise<boolean|void>|boolean|void} [cfg.onReihenfolge]  false = verworfen; ohne: kein Griff
   * @param {() => Promise<boolean|void>} [cfg.laden]  frischer Stand beim Öffnen
   * @param {object} [cfg.pflege]  Spaltenpflege; ohne: keine eigenen Spalten
   * @param {() => void} [cfg.onSpaltenGeaendert]  eigene Spalten wurden geschrieben
   * @param {string} [cfg.titel]
   * @param {string} [cfg.notiz]  Satz unter der Liste
   */
  constructor({ spalten, istSichtbar, onToggle, onReihenfolge = null, laden = null, pflege = null, onSpaltenGeaendert = null, titel = 'Spalten', notiz = '' }) {
    this.spalten = spalten;
    this.istSichtbar = istSichtbar;
    this.onToggle = onToggle;
    this.onReihenfolge = onReihenfolge;
    this.laden = laden;
    this.pflege = pflege;
    this.onSpaltenGeaendert = onSpaltenGeaendert;
    this.titel = titel;
    this.notiz = notiz;
    this.portal = null;
    this.root = null;
    this._oeffnung = 0;
    this._bereit = !laden;
    this._formular = null;
    this._reihenfolgeUnbind = null;
    this._scrollleiste = null;
    this._reihenfolge = [];
  }

  istOffen() {
    return Boolean(this.portal?.isConnected && this.portal.dataset.menuState !== 'closing');
  }

  umschalten(toggle) {
    if (this.istOffen() && offenesMenuPortal(toggle) === this.portal) {
      this.schliesse();
      return;
    }
    this.oeffne(toggle);
  }

  oeffne(toggle) {
    const oeffnung = ++this._oeffnung;
    this._bereit = !this.laden;
    this.portal = null;
    this.root = document.createElement('div');
    this.root.className = 'spalten-menue';
    this.root.addEventListener('click', (e) => this._klick(e));
    this.root.addEventListener('change', (e) => this._wechsel(e));
    this._zeigeListe();
    this.portal = oeffneMenuPortal({
      toggle,
      inhalt: this.root,
      klasse: 'spalten-menue-portal',
      onClose: () => this._aufraeumen(oeffnung)
    });
    if (this.laden) this._ladeFrisch(oeffnung);
    return this.portal;
  }

  async _ladeFrisch(oeffnung) {
    let bereit = false;
    try {
      bereit = (await this.laden()) !== false;
    } catch (error) {
      console.error('Spalten-Stand laden fehlgeschlagen:', error);
    }
    if (oeffnung !== this._oeffnung) return;
    this._bereit = bereit;
    this.synchronisiere();
  }

  schliesse({ sofort = false } = {}) {
    const portal = this.portal;
    if (!portal) return;
    if (sofort) discardMenu(portal);
    else closeMenu(portal);
  }

  destroy() {
    this._oeffnung += 1;
    this.schliesse({ sofort: true });
    this._aufraeumen(this._oeffnung);
  }

  _aufraeumen(oeffnung) {
    if (oeffnung !== this._oeffnung) return;
    this._oeffnung += 1;
    this._formular?.destroy();
    this._formular = null;
    this._reihenfolgeUnbind?.();
    this._reihenfolgeUnbind = null;
    this._scrollleisteLoesen();
    this.portal = null;
    this.root = null;
  }

  /** Checkboxen auf den aktuellen Stand setzen (nach Laden, Rollback oder Fremdänderung). */
  synchronisiere() {
    this.root?.querySelectorAll('[data-spalte-toggle]').forEach(input => {
      input.checked = this.istSichtbar(input.dataset.spalteToggle);
      input.disabled = !this._bereit;
    });
  }

  /** Liste neu aufbauen, wenn sich Spalten außerhalb des Menüs geändert haben. */
  aktualisiere() {
    if (this.root?.dataset.ansicht === 'liste') this._zeigeListe();
  }

  _liste() {
    return this.root?.querySelector('.spalten-menue__liste') || null;
  }

  _zeigeListe({ fokus = null } = {}) {
    if (!this.root) return;
    this._formular?.destroy();
    this._formular = null;
    const spalten = this.spalten();
    this.root.dataset.ansicht = 'liste';
    this.root.innerHTML = renderSpaltenListe({
      titel: this.titel,
      spalten,
      istSichtbar: this.istSichtbar,
      bereit: this._bereit,
      sortierbar: Boolean(this.onReihenfolge),
      bearbeitbar: Boolean(this.pflege),
      notiz: this.notiz
    });
    this._reihenfolge = beweglicheReihenfolge(this._liste());
    this._reihenfolgeBinden();
    this._scrollleisteLoesen();
    this._scrollleiste = bindScrollleiste(this.root.querySelector('.spalten-menue__scroll'));
    this._ausrichten();
    if (fokus) this._fokussiere(fokus);
  }

  _fokussiere({ spalteId, ziel }) {
    const zeile = spalteId
      ? [...this.root.querySelectorAll('[data-spalte-bearbeiten]')]
        .find(knopf => knopf.dataset.spalteBearbeiten === spalteId)?.closest(ZEILE)
      : null;
    if (zeile) {
      zeile.scrollIntoView?.({ block: 'nearest' });
      zeile.querySelector(ziel === 'stift' ? '[data-spalte-bearbeiten]' : '[data-spalte-toggle]')?.focus();
      return;
    }
    this.root.querySelector('[data-spalte-hinzufuegen]')?.focus();
  }

  _zeigeFormular(spalteId) {
    if (!this.pflege || !this.root) return;
    this._reihenfolgeUnbind?.();
    this._reihenfolgeUnbind = null;
    this._scrollleisteLoesen();
    this.root.dataset.ansicht = 'formular';
    this._formular = new SpaltenFormular({
      host: this.root,
      pflege: this.pflege,
      spalteId,
      portal: () => this.portal,
      onGroesse: () => this._ausrichten(),
      onGeaendert: () => this.onSpaltenGeaendert?.(),
      onFertig: ({ geaendert, spalteId: neueId }) => this._zeigeListe({
        fokus: { spalteId: neueId || spalteId, ziel: geaendert ? 'checkbox' : 'stift' }
      })
    });
    this._formular.mount();
    this._ausrichten();
  }

  _scrollleisteLoesen() {
    this._scrollleiste?.destroy();
    this._scrollleiste = null;
  }

  _ausrichten() {
    if (this.portal) positioniereAmAusloeser(this.portal);
  }

  _klick(e) {
    const bearbeiten = e.target.closest('[data-spalte-bearbeiten]');
    if (bearbeiten) {
      e.preventDefault();
      this._zeigeFormular(bearbeiten.dataset.spalteBearbeiten);
      return;
    }
    if (e.target.closest('[data-spalte-hinzufuegen]')) this._zeigeFormular(null);
  }

  async _wechsel(e) {
    const input = e.target.closest('[data-spalte-toggle]');
    if (!input) return;
    const sichtbar = input.checked;
    if (!this._bereit) {
      input.checked = !sichtbar;
      return;
    }
    try {
      await this.onToggle(input.dataset.spalteToggle, sichtbar);
    } finally {
      this.synchronisiere();
    }
  }

  _reihenfolgeBinden() {
    this._reihenfolgeUnbind?.();
    this._reihenfolgeUnbind = this.onReihenfolge
      ? bindGripReorder(this._liste(), {
        rowSelector: BEWEGLICHE_ZEILE,
        handleSelector: '[data-spalte-griff]',
        onCommit: () => this._reihenfolgeUebernehmen()
      })
      : null;
  }

  async _reihenfolgeUebernehmen() {
    const liste = this._liste();
    const neu = beweglicheReihenfolge(liste);
    const vorher = this._reihenfolge;
    if (neu.join('|') === vorher.join('|')) return;
    this._reihenfolge = neu;
    try {
      const ok = await this.onReihenfolge(neu);
      if (ok !== false) return;
    } catch (error) {
      console.error('Spalten-Reihenfolge speichern fehlgeschlagen:', error);
      window.toastSystem?.show('Reihenfolge konnte nicht gespeichert werden', 'error');
    }
    this._reihenfolge = vorher;
    stelleReihenfolgeHer(liste, vorher);
  }
}
