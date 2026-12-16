// KategorienMenue.js
// „Kategorien“ als Menü am Auslöser, in derselben Hülle wie das Spalten-Menü: Kategorien am
// Griff sortieren, anlegen, umbenennen und löschen. Das Formular öffnet in derselben Hülle.
// Daten schreibt die Kategorienpflege der Tabelle (castingKategorienPflege,
// strategieKategorienPflege), Toasts und Rückfrage kommen von hier.

import { closeMenu, discardMenu } from '../animation/menu.js';
import { mitGehaltenemPortal, oeffneMenuPortal, positioniereAmAusloeser } from '../actions/menuPortal.js';
import { bindGripReorder } from '../list/gripReorder.js';
import { bindScrollleiste } from '../components/Scrollleiste.js';
import { KATEGORIE_ZEILE, renderKategorieFormular, renderKategorienListe } from './kategorienMenueRender.js';

const toast = (text, typ) => window.toastSystem?.show(text, typ);

/**
 * @typedef {object} KategorienPflege
 * @property {() => string[]} kategorien  in Anzeigereihenfolge
 * @property {(name: string, opts?: {ausser?: string}) => string|null} pruefe  Fehlertext oder null
 * @property {(name: string) => Promise<void>} anlegen
 * @property {(alt: string, neu: string) => Promise<void>} umbenennen
 * @property {(name: string) => Promise<void>} loeschen
 * @property {(namen: string[]) => Promise<void>} sortieren
 * @property {string} [loeschHinweis]  Satz in der Rückfrage, was mit den Einträgen passiert
 */

export class KategorienMenue {
  /**
   * @param {object} cfg
   * @param {KategorienPflege} cfg.pflege
   * @param {() => void} [cfg.onGeaendert]  Kategorien wurden geschrieben
   * @param {string} [cfg.titel]
   */
  constructor({ pflege, onGeaendert = null, titel = 'Kategorien' }) {
    this.pflege = pflege;
    this.onGeaendert = onGeaendert;
    this.titel = titel;
    this.portal = null;
    this.root = null;
    this._oeffnung = 0;
    this._formular = null;
    this._beschaeftigt = false;
    this._reihenfolge = [];
    this._reihenfolgeUnbind = null;
    this._scrollleiste = null;
  }

  istOffen() {
    return Boolean(this.portal?.isConnected && this.portal.dataset.menuState !== 'closing');
  }

  oeffne(toggle) {
    const oeffnung = ++this._oeffnung;
    this.portal = null;
    this.root = document.createElement('div');
    this.root.className = 'spalten-menue kategorien-menue';
    this.root.addEventListener('click', (e) => this._klick(e));
    this.root.addEventListener('keydown', (e) => this._taste(e));
    this._zeigeListe();
    this.portal = oeffneMenuPortal({
      toggle,
      inhalt: this.root,
      klasse: 'spalten-menue-portal kategorien-menue-portal',
      onClose: () => this._aufraeumen(oeffnung)
    });
    return this.portal;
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
    this._loesen();
    this._formular = null;
    this.portal = null;
    this.root = null;
  }

  _loesen() {
    this._reihenfolgeUnbind?.();
    this._reihenfolgeUnbind = null;
    this._scrollleiste?.destroy();
    this._scrollleiste = null;
  }

  _liste() {
    return this.root?.querySelector('.kategorien-menue__liste') || null;
  }

  _zeilen() {
    return [...(this._liste()?.querySelectorAll(KATEGORIE_ZEILE) || [])];
  }

  _zeigeListe({ fokus = null } = {}) {
    if (!this.root) return;
    this._loesen();
    this._formular = null;
    this.root.dataset.ansicht = 'liste';
    this.root.innerHTML = renderKategorienListe({ titel: this.titel, kategorien: this.pflege.kategorien() });
    this._reihenfolge = this._zeilen().map(row => row.dataset.kategorie);
    this._reihenfolgeUnbind = bindGripReorder(this._liste(), {
      rowSelector: KATEGORIE_ZEILE,
      handleSelector: '[data-kategorie-griff]',
      onCommit: () => this._reihenfolgeUebernehmen()
    });
    this._scrollleiste = bindScrollleiste(this.root.querySelector('.spalten-menue__scroll'));
    this._ausrichten();
    const zeile = fokus ? this._zeilen().find(row => row.dataset.kategorie === fokus) : null;
    if (zeile) {
      zeile.scrollIntoView?.({ block: 'nearest' });
      zeile.querySelector('[data-kategorie-bearbeiten]')?.focus();
    } else if (fokus !== null) {
      this.root.querySelector('[data-kategorie-hinzufuegen]')?.focus();
    }
  }

  _zeigeFormular(alt) {
    if (!this.root) return;
    this._loesen();
    this._formular = { neu: alt === null, alt, name: alt || '' };
    this.root.dataset.ansicht = 'formular';
    this.root.innerHTML = renderKategorieFormular(this._formular);
    this._ausrichten();
    const name = this._feld('name');
    name?.focus();
    name?.select?.();
  }

  _feld(name) {
    return this.root?.querySelector(`[data-kategorie-formular="${name}"]`);
  }

  _ausrichten() {
    if (this.portal) positioniereAmAusloeser(this.portal);
  }

  _klick(e) {
    const bearbeiten = e.target.closest('[data-kategorie-bearbeiten]');
    if (bearbeiten) return this._zeigeFormular(bearbeiten.dataset.kategorieBearbeiten);
    if (e.target.closest('[data-kategorie-hinzufuegen]')) return this._zeigeFormular(null);
    const aktion = e.target.closest('[data-kategorie-formular]')?.dataset.kategorieFormular;
    if (aktion === 'zurueck' || aktion === 'abbrechen') return this._zeigeListe({ fokus: this._formular?.alt || '' });
    if (aktion === 'speichern') return this.speichern();
    if (aktion === 'loeschen') return this.loeschen();
  }

  _taste(e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    if (e.target.dataset.kategorieFormular !== 'name') return;
    e.preventDefault();
    this.speichern();
  }

  /** Name aus dem Formular anlegen oder umbenennen. */
  async speichern() {
    const f = this._formular;
    if (!f || this._beschaeftigt) return;
    const name = (this._feld('name')?.value || '').trim();
    if (!f.neu && name === f.alt) return this._zeigeListe({ fokus: f.alt });
    const fehler = this.pflege.pruefe(name, f.neu ? {} : { ausser: f.alt });
    if (fehler) {
      toast(fehler, 'warning');
      this._feld('name')?.focus();
      return;
    }
    await this._schreibe(
      () => (f.neu ? this.pflege.anlegen(name) : this.pflege.umbenennen(f.alt, name)),
      f.neu ? `Kategorie „${name}" angelegt` : `Kategorie „${f.alt}" umbenannt`,
      f.neu ? 'Fehler beim Anlegen der Kategorie' : 'Fehler beim Umbenennen der Kategorie',
      name
    );
  }

  async loeschen() {
    const f = this._formular;
    if (!f || f.neu || this._beschaeftigt) return;
    const hinweis = this.pflege.loeschHinweis ? ` ${this.pflege.loeschHinweis}` : '';
    const { confirmed } = await mitGehaltenemPortal(this.portal, () => window.confirmationModal?.open({
      title: 'Kategorie löschen',
      message: `Kategorie „${f.alt}" wirklich löschen?${hinweis}`,
      confirmText: 'Löschen',
      cancelText: 'Abbrechen',
      danger: true
    })) || {};
    if (!confirmed) return;
    await this._schreibe(
      () => this.pflege.loeschen(f.alt),
      `Kategorie „${f.alt}" gelöscht`,
      'Fehler beim Löschen der Kategorie',
      ''
    );
  }

  async _schreibe(fn, erfolg, fehlerText, fokus) {
    this._beschaeftigt = true;
    this._feld('speichern')?.setAttribute('disabled', '');
    try {
      await fn();
      toast(erfolg, 'success');
      this.onGeaendert?.();
      this._zeigeListe({ fokus });
    } catch (error) {
      console.error(`${fehlerText}:`, error);
      toast(fehlerText, 'error');
      this.onGeaendert?.();
    } finally {
      this._beschaeftigt = false;
      this._feld('speichern')?.removeAttribute('disabled');
    }
  }

  async _reihenfolgeUebernehmen() {
    const neu = this._zeilen().map(row => row.dataset.kategorie);
    const vorher = this._reihenfolge;
    if (neu.join('\0') === vorher.join('\0')) return;
    this._reihenfolge = neu;
    try {
      await this.pflege.sortieren(neu);
      this.onGeaendert?.();
    } catch (error) {
      console.error('Kategorien sortieren fehlgeschlagen:', error);
      toast('Reihenfolge konnte nicht gespeichert werden', 'error');
      this._reihenfolge = vorher;
      this._zeigeListe();
    }
  }
}
