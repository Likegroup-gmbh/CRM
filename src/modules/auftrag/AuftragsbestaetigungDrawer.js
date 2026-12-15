// AuftragsbestaetigungDrawer.js
// Drawer aus der Auftragsliste: Auftragsbestätigungen eines Auftrags hochladen und
// (nur Admin) entfernen. Unternehmen und Auftrag kommen fest aus der Zeile.

import { UploaderField } from '../../core/form/fields/UploaderField.js';
import {
  uploadAuftragsbestaetigungen,
  deleteAuftragsbestaetigung
} from '../../core/AuftragsbestaetigungUploader.js';
import { dokumentQuelle } from '../../core/ablage/dokumentAblage.js';
import { getCurrentBenutzerId } from '../auth/CurrentUser.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { DRAWER_EXIT_MS } from '../../core/animation/drawer.js';
import {
  ladeAuftragsbestaetigungen,
  darfAuftragsbestaetigungenLoeschen
} from './logic/auftragsbestaetigungen.js';

export const AB_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
export const AB_MAX_SIZE = 25 * 1024 * 1024;

const DRAWER_ID = 'auftragsbestaetigung-drawer';

function auftragLabel(auftrag) {
  return [auftrag.angebotsnummer, auftrag.auftragsname].filter(Boolean).join(' · ') || 'Auftrag';
}

function gesperrtesFeld(label, herkunft, wert) {
  return `
    <div class="form-field">
      <label>${label} <span class="required">*</span> <span class="prefill-badge">(${herkunft})</span></label>
      <div class="ab-drawer__gesperrt" aria-readonly="true">
        <span class="ab-drawer__gesperrt-wert">${escapeHtml(wert || '-')}</span>
        ${icon('lock-closed', { className: 'ab-drawer__schloss' })}
      </div>
    </div>`;
}

function alsBestehendeDatei(dok) {
  return {
    id: dok.id,
    name: dok.dateiname || 'Datei',
    url: dokumentQuelle('auftragsdokument', dok)?.url || '',
    size: dok.dateigroesse ?? null
  };
}

export class AuftragsbestaetigungDrawer {
  constructor() {
    this.auftrag = null;
    this.onGespeichert = null;
    this.uploader = null;
    this.speichert = false;
    this._schliessTimer = null;
  }

  /**
   * @param {object} auftrag Zeile der Auftragsliste inkl. auftragsbestaetigungen
   * @param {(dokumente: object[]) => void} onGespeichert neue Liste nach jedem Speichern
   */
  open(auftrag, onGespeichert) {
    clearTimeout(this._schliessTimer);
    this.auftrag = auftrag;
    this.onGespeichert = onGespeichert;
    this.speichert = false;
    this.render();
    this.mountUploader();
    this.bind();
  }

  el(suffix) {
    return document.getElementById(suffix ? `${DRAWER_ID}-${suffix}` : DRAWER_ID);
  }

  render() {
    this.entfernen();
    const unternehmen = this.auftrag.unternehmen?.firmenname || '';
    const loeschen = darfAuftragsbestaetigungenLoeschen();

    const overlay = document.createElement('div');
    overlay.className = 'drawer-overlay';
    overlay.id = `${DRAWER_ID}-overlay`;

    const panel = document.createElement('div');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', `${DRAWER_ID}-titel`);
    panel.className = `drawer-panel ab-drawer${loeschen ? '' : ' ab-drawer--ohne-loeschen'}`;
    panel.id = DRAWER_ID;
    panel.innerHTML = `
      <div class="drawer-header">
        <div>
          <span class="drawer-title" id="${DRAWER_ID}-titel">PDF hinzufügen</span>
          <p class="drawer-subtitle">Für diesen Auftrag</p>
        </div>
        <button type="button" class="drawer-close-btn" aria-label="Schließen">&times;</button>
      </div>
      <div class="drawer-body">
        ${gesperrtesFeld('Unternehmen', 'aus Auftrag', unternehmen)}
        ${gesperrtesFeld('Auftrag', 'aus Zeile', auftragLabel(this.auftrag))}
        <div class="form-field">
          <label>Datei(en) auswählen <span class="required">*</span></label>
          <div id="${DRAWER_ID}-uploader" class="uploader uploader--auftragsbestaetigung" data-name="auftragsbestaetigungen"></div>
          <small class="form-hint">PDF, JPG oder PNG (max. 25 MB pro Datei). Mehrfach-Upload möglich.</small>
        </div>
        <div class="upload-error-msg" id="${DRAWER_ID}-fehler" role="alert" hidden></div>
      </div>
      <div class="drawer-footer">
        <button type="button" class="mdc-btn mdc-btn--cancel" id="${DRAWER_ID}-abbrechen">Abbrechen</button>
        <button type="button" class="mdc-btn mdc-btn--create" id="${DRAWER_ID}-speichern" disabled>
          <span class="mdc-btn__icon" aria-hidden="true">${icon('upload')}</span>
          <span class="mdc-btn__label">Speichern</span>
        </button>
      </div>
    `;

    document.body.appendChild(overlay);
    document.body.appendChild(panel);
    requestAnimationFrame(() => panel.classList.add('show'));
  }

  mountUploader() {
    const root = this.el('uploader');
    if (!root) return;
    this.uploader = new UploaderField({
      multiple: true,
      accept: AB_ACCEPT,
      maxFileSize: AB_MAX_SIZE,
      onFilesChanged: () => this.aktualisiereSpeichern()
    });
    this.uploader.mount(root);
    this.uploader.setExistingFiles((this.auftrag.auftragsbestaetigungen || []).map(alsBestehendeDatei));
  }

  bind() {
    this.el('overlay')?.addEventListener('click', () => this.close());
    this.el()?.querySelector('.drawer-close-btn')?.addEventListener('click', () => this.close());
    this.el('abbrechen')?.addEventListener('click', () => this.close());
    this.el('speichern')?.addEventListener('click', () => this.speichern());
    this._onKey = (e) => { if (e.key === 'Escape') this.close(); };
    document.addEventListener('keydown', this._onKey);
  }

  zuLoeschen() {
    return darfAuftragsbestaetigungenLoeschen() ? (this.uploader?.getDeletedFileIds() || []) : [];
  }

  hatAenderungen() {
    return (this.uploader?.files?.length || 0) > 0 || this.zuLoeschen().length > 0;
  }

  aktualisiereSpeichern() {
    const btn = this.el('speichern');
    if (btn) btn.disabled = this.speichert || !this.hatAenderungen();
  }

  setzeBeschaeftigt(an) {
    this.speichert = an;
    const btn = this.el('speichern');
    const label = btn?.querySelector('.mdc-btn__label');
    if (label) label.textContent = an ? 'Wird gespeichert…' : 'Speichern';
    const abbrechen = this.el('abbrechen');
    if (abbrechen) abbrechen.disabled = an;
    this.aktualisiereSpeichern();
  }

  async speichern() {
    if (this.speichert || !this.hatAenderungen()) return;
    const auftragId = this.auftrag.id;
    const loeschIds = this.zuLoeschen();
    const neue = [...(this.uploader?.files || [])];
    const fehler = [];
    let fehlgeschlagen = [];

    this.setzeBeschaeftigt(true);
    this.zeigeFehler('');

    for (const id of loeschIds) {
      try {
        await deleteAuftragsbestaetigung(id);
      } catch (err) {
        console.error('[AuftragsbestaetigungDrawer] Löschen fehlgeschlagen:', err);
        const name = (this.auftrag.auftragsbestaetigungen || []).find((d) => d.id === id)?.dateiname;
        fehler.push(`${name || 'Datei'} konnte nicht entfernt werden`);
      }
    }

    let hochgeladen = [];
    if (neue.length) {
      try {
        const uploadedById = await getCurrentBenutzerId();
        const { successes, errors } = await uploadAuftragsbestaetigungen(neue, { auftragId, uploadedById });
        hochgeladen = successes;
        const namen = new Set(errors.map((e) => e.fileName));
        fehlgeschlagen = neue.filter((f) => namen.has(f.name));
        errors.forEach((e) => fehler.push(`${e.fileName}: ${e.error}`));
      } catch (err) {
        console.error('[AuftragsbestaetigungDrawer] Upload fehlgeschlagen:', err);
        fehlgeschlagen = neue;
        fehler.push(err?.message || 'Upload fehlgeschlagen');
      }
    }

    const dokumente = await this.ladeStand(loeschIds, hochgeladen);
    this.auftrag.auftragsbestaetigungen = dokumente;
    this.onGespeichert?.(dokumente);
    this.setzeBeschaeftigt(false);

    if (fehler.length === 0) {
      if (hochgeladen.length) window.toastSystem?.show(`${hochgeladen.length} Datei(en) hochgeladen`, 'success');
      else window.toastSystem?.show('Auftragsbestätigungen gespeichert', 'success');
      this.close();
      return;
    }

    // Erfolgreiche Dateien nicht erneut hochladen: nur Fehlschläge bleiben in der Auswahl.
    if (this.uploader) {
      this.uploader.files = fehlgeschlagen;
      this.uploader.setExistingFiles(dokumente.map(alsBestehendeDatei));
    }
    this.aktualisiereSpeichern();
    this.zeigeFehler(fehler.join('\n'));
    window.toastSystem?.show('Nicht alle Dateien konnten gespeichert werden', 'error');
  }

  async ladeStand(geloeschteIds, hochgeladen) {
    try {
      const map = await ladeAuftragsbestaetigungen([this.auftrag.id]);
      return map.get(this.auftrag.id) || [];
    } catch (err) {
      console.warn('[AuftragsbestaetigungDrawer] Stand konnte nicht geladen werden:', err);
      const weg = new Set(geloeschteIds);
      const neu = hochgeladen.map((s) => ({
        id: s.id,
        auftrag_id: this.auftrag.id,
        dateiname: s.dateiname,
        dropbox_file_url: s.fileUrl,
        dropbox_file_path: s.filePath
      }));
      return [...(this.auftrag.auftragsbestaetigungen || []).filter((d) => !weg.has(d.id)), ...neu];
    }
  }

  zeigeFehler(text) {
    const el = this.el('fehler');
    if (!el) return;
    el.textContent = text;
    el.hidden = !text;
  }

  close() {
    if (this.speichert) return;
    this.el()?.classList.remove('show');
    this.el('overlay')?.classList.remove('show');
    clearTimeout(this._schliessTimer);
    this._schliessTimer = setTimeout(() => this.entfernen(), DRAWER_EXIT_MS);
  }

  entfernen() {
    if (this._onKey) document.removeEventListener('keydown', this._onKey);
    this._onKey = null;
    this.uploader?.releaseObjectUrls?.();
    this.uploader = null;
    this.el('overlay')?.remove();
    this.el()?.remove();
  }

  destroy() {
    clearTimeout(this._schliessTimer);
    this.speichert = false;
    this.entfernen();
  }
}
