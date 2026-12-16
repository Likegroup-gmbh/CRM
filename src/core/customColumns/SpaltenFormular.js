// SpaltenFormular.js
// Formular „Neue Spalte" / „Spalte bearbeiten" im Spalten-Menü. Läuft in der Hülle des
// Menüs (kein zweites Menü, kein Drawer). Daten schreibt die Spaltenpflege der Tabelle
// (kampagneSpaltenPflege, entitySpaltenPflege), Toasts und Rückfrage kommen von hier.
// Optionen werden gesammelt und erst beim Speichern abgeglichen, Abbrechen ändert nichts.

import { bindGripReorder } from '../list/gripReorder.js';
import { bindSegmentSwitches } from '../components/SegmentSwitch.js';
import { mitGehaltenemPortal } from '../actions/menuPortal.js';
import { kundeDarfAusfuellen, waehlbareTypen } from './spaltenFeldtypen.js';
import { optionenAbgleichen, sortierteOptionen } from './spaltenOptionen.js';
import {
  EBENE_ATTR,
  renderFormularFelder,
  renderOptionZeilen,
  renderSpaltenFormular
} from './spaltenFormularRender.js';

const toast = (text, typ) => window.toastSystem?.show(text, typ);
let neuerSchluessel = 0;

export class SpaltenFormular {
  /**
   * @param {object} cfg
   * @param {HTMLElement} cfg.host
   * @param {object} cfg.pflege  Spaltenpflege der Tabelle
   * @param {string|null} [cfg.spalteId]  null = neue Spalte
   * @param {() => HTMLElement|null} [cfg.portal]  Menü-Hülle, bleibt während der Rückfrage offen
   * @param {() => void} [cfg.onGroesse]  Inhalt hat die Höhe geändert
   * @param {() => void} [cfg.onGeaendert]  Spalten wurden geschrieben
   * @param {(ergebnis: {geaendert: boolean, spalteId?: string}) => void} cfg.onFertig
   */
  constructor({ host, pflege, spalteId = null, portal, onGroesse, onGeaendert, onFertig }) {
    this.host = host;
    this.pflege = pflege;
    this.portal = portal || (() => null);
    this.onGroesse = onGroesse || (() => {});
    this.onGeaendert = onGeaendert || (() => {});
    this.onFertig = onFertig;
    this._cleanups = [];
    this._optionenUnbind = null;
    this._beschaeftigt = false;
    this.z = this._startZustand(spalteId ? pflege.spalte(spalteId) : null);
  }

  _startZustand(spalte) {
    const ebenen = this.pflege.ebenen || null;
    return {
      neu: !spalte,
      spalteId: spalte?.id || null,
      name: spalte?.name || '',
      typ: spalte?.field_type || 'text',
      typen: waehlbareTypen(this.pflege.typen, spalte),
      optionen: sortierteOptionen(spalte).map(opt => ({ key: opt.id, id: opt.id, label: opt.label })),
      ebenen,
      ebene: spalte?.entity_type || ebenen?.[0]?.value || null,
      kunden: this.pflege.kunden !== false,
      kundeFuellt: Boolean(this.pflege.kundeFuellt),
      sichtbar: Boolean(spalte?.visible_for_kunden),
      fuellt: Boolean(spalte?.editable_by_kunden)
    };
  }

  mount() {
    this.host.innerHTML = renderSpaltenFormular(this.z);
    this.root = this.host.querySelector('.spalten-formular');
    const on = (type, fn) => {
      this.root.addEventListener(type, fn);
      this._cleanups.push(() => this.root.removeEventListener(type, fn));
    };
    on('click', (e) => this._klick(e));
    on('input', (e) => this._eingabe(e));
    on('change', (e) => this._wechsel(e));
    on('keydown', (e) => this._taste(e));
    this._cleanups.push(bindSegmentSwitches(this.root, (_id, value) => this._ebeneWaehlen(value), { attr: EBENE_ATTR }));
    this._felderGebunden();
    this.feld('name')?.focus();
  }

  destroy() {
    this._optionenUnbind?.();
    this._cleanups.forEach(fn => fn());
    this._cleanups = [];
  }

  feld(name) {
    return this.root?.querySelector(`[data-formular="${name}"]`);
  }

  _klick(e) {
    const ziel = e.target.closest('[data-formular], [data-typ], [data-option-entfernen]');
    if (!ziel || !this.root.contains(ziel)) return;
    if (ziel.dataset.typ) return this._typWaehlen(ziel.dataset.typ);
    if (ziel.hasAttribute('data-option-entfernen')) return this._optionEntfernen(ziel);
    const aktion = ziel.dataset.formular;
    if (aktion === 'zurueck' || aktion === 'abbrechen') return this.onFertig({ geaendert: false });
    if (aktion === 'option-hinzufuegen') return this._optionHinzufuegen();
    if (aktion === 'speichern') return this.speichern();
    if (aktion === 'loeschen') return this.loeschen();
  }

  _eingabe(e) {
    if (e.target.dataset.formular === 'name') this.z.name = e.target.value;
    if (e.target.hasAttribute('data-option-label')) {
      const key = e.target.closest('[data-option-key]')?.dataset.optionKey;
      const opt = this.z.optionen.find(o => o.key === key);
      if (opt) opt.label = e.target.value;
    }
  }

  _wechsel(e) {
    const feld = e.target.dataset.formular;
    if (feld === 'sichtbar') {
      this.z.sichtbar = e.target.checked;
      if (!this.z.sichtbar) this.z.fuellt = false;
      this._felderNeu(`[data-formular="sichtbar"]`);
    }
    if (feld === 'fuellt') this.z.fuellt = e.target.checked;
  }

  _taste(e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    const feld = e.target.dataset.formular;
    if (feld === 'option-neu') {
      e.preventDefault();
      this._optionHinzufuegen();
    } else if (feld === 'name') {
      e.preventDefault();
      this.speichern();
    } else if (e.target.hasAttribute('data-option-label')) {
      e.preventDefault();
      this.feld('option-neu')?.focus();
    }
  }

  _typWaehlen(typ) {
    if (typ === this.z.typ) return;
    this.z.typ = typ;
    this._felderNeu(`[data-typ="${typ}"]`);
  }

  _ebeneWaehlen(value) {
    this.z.ebene = value;
    const ebene = this.z.ebenen?.find(e => e.value === value);
    const hinweis = this.feld('ebene-hinweis');
    if (ebene && hinweis) hinweis.textContent = `${ebene.hinweis} Später nicht änderbar.`;
  }

  /** Felder neu bauen (Typ, Kunden-Schalter), Fokus auf `fokus` zurücksetzen. */
  _felderNeu(fokus) {
    const felder = this.feld('felder');
    if (!felder) return;
    felder.innerHTML = renderFormularFelder(this.z);
    this._felderGebunden();
    if (fokus) this.root.querySelector(fokus)?.focus();
    this.onGroesse();
  }

  _felderGebunden() {
    if (!this.z.neu) {
      this.root.querySelectorAll(`[${EBENE_ATTR}-opt]`).forEach(btn => { btn.disabled = true; });
    }
    this._optionenBinden();
  }

  _optionenBinden() {
    this._optionenUnbind?.();
    this._optionenUnbind = bindGripReorder(this.feld('optionen'), {
      rowSelector: '.spalten-formular__option',
      handleSelector: '[data-option-griff]',
      onCommit: () => {
        const keys = [...this.feld('optionen').querySelectorAll('[data-option-key]')].map(row => row.dataset.optionKey);
        const nachKey = new Map(this.z.optionen.map(opt => [opt.key, opt]));
        this.z.optionen = keys.map(key => nachKey.get(key)).filter(Boolean);
      }
    });
  }

  _optionenNeu() {
    const liste = this.feld('optionen');
    if (!liste) return;
    liste.innerHTML = renderOptionZeilen(this.z.optionen);
    this._optionenBinden();
    this.onGroesse();
  }

  _doppelt(label, ausser = null) {
    return this.z.optionen.some(opt => opt !== ausser && opt.label.trim() === label);
  }

  /** @returns {boolean} false, wenn die Eingabe stehen bleibt (doppelt) */
  _optionHinzufuegen() {
    const eingabe = this.feld('option-neu');
    const label = eingabe?.value.trim();
    if (!label) return true;
    if (this._doppelt(label)) {
      toast('Option existiert bereits', 'warning');
      return false;
    }
    this.z.optionen.push({ key: `neu-${++neuerSchluessel}`, id: null, label });
    eingabe.value = '';
    this._optionenNeu();
    eingabe.focus();
    return true;
  }

  _optionEntfernen(knopf) {
    const key = knopf.closest('[data-option-key]')?.dataset.optionKey;
    this.z.optionen = this.z.optionen.filter(opt => opt.key !== key);
    this._optionenNeu();
    this.feld('option-neu')?.focus();
  }

  /** Optionen fürs Speichern: leere fallen weg, doppelte halten an. */
  _optionenEntwurf() {
    const entwurf = this.z.optionen
      .map(opt => ({ id: opt.id, label: opt.label.trim() }))
      .filter(opt => opt.label);
    const labels = entwurf.map(opt => opt.label);
    const doppelt = labels.find((label, i) => labels.indexOf(label) !== i);
    if (doppelt) {
      toast(`Option „${doppelt}" gibt es zweimal`, 'warning');
      return null;
    }
    return entwurf;
  }

  _daten() {
    const z = this.z;
    const daten = { name: z.name.trim(), field_type: z.typ };
    if (z.kunden) daten.visible_for_kunden = z.sichtbar;
    if (z.kundeFuellt) {
      daten.editable_by_kunden = z.fuellt && kundeDarfAusfuellen({ field_type: z.typ, visible_for_kunden: z.sichtbar });
    }
    if (z.neu && z.ebenen) daten.entity_type = z.ebene;
    return daten;
  }

  async speichern() {
    if (this._beschaeftigt) return;
    const daten = this._daten();
    if (!daten.name) {
      toast('Bitte einen Namen eingeben', 'warning');
      this.feld('name')?.focus();
      return;
    }
    const dropdown = daten.field_type === 'dropdown';
    if (dropdown && !this._optionHinzufuegen()) return;
    const optionen = dropdown ? this._optionenEntwurf() : [];
    if (!optionen) return;

    this._beschaeftigt = true;
    this.feld('speichern')?.setAttribute('disabled', '');
    let spalteId = this.z.spalteId;
    let geschrieben = false;
    try {
      if (this.z.neu) {
        spalteId = (await this.pflege.anlegen(daten)).id;
      } else {
        await this.pflege.speichern(spalteId, daten);
      }
      geschrieben = true;
      if (dropdown) await optionenAbgleichen(this.pflege.spalte(spalteId), optionen, this.pflege.optionApi(spalteId));
      toast(`Spalte „${daten.name}" ${this.z.neu ? 'angelegt' : 'gespeichert'}`, 'success');
      this.onGeaendert();
      this.onFertig({ geaendert: true, spalteId });
    } catch (error) {
      console.error('Spalte speichern fehlgeschlagen:', error);
      if (geschrieben) {
        toast('Optionen konnten nicht gespeichert werden', 'error');
        this.onGeaendert();
        if (this.z.neu) this.onFertig({ geaendert: true, spalteId });
      } else {
        toast(this.z.neu ? 'Fehler beim Anlegen der Spalte' : 'Fehler beim Speichern der Spalte', 'error');
      }
    } finally {
      this._beschaeftigt = false;
      this.feld('speichern')?.removeAttribute('disabled');
    }
  }

  async loeschen() {
    if (this._beschaeftigt || this.z.neu) return;
    const name = this.pflege.spalte(this.z.spalteId)?.name || this.z.name;
    const { confirmed } = await mitGehaltenemPortal(this.portal(), () => window.confirmationModal.open({
      title: 'Spalte löschen',
      message: `Spalte „${name}" wirklich löschen? Alle eingegebenen Werte gehen verloren.`,
      confirmText: 'Löschen',
      cancelText: 'Abbrechen',
      danger: true
    })) || {};
    if (!confirmed) return;
    this._beschaeftigt = true;
    try {
      await this.pflege.loeschen(this.z.spalteId);
      toast(`Spalte „${name}" gelöscht`, 'success');
      this.onGeaendert();
      this.onFertig({ geaendert: true });
    } catch (error) {
      console.error('Spalte löschen fehlgeschlagen:', error);
      toast('Fehler beim Löschen', 'error');
    } finally {
      this._beschaeftigt = false;
    }
  }
}
