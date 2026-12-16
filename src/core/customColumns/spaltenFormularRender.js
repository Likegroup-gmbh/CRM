// spaltenFormularRender.js
// HTML des Spalten-Formulars im Spalten-Menü (Neue Spalte / Spalte bearbeiten).
// Reiner Renderer: Zustand rein, String raus. Verhalten in SpaltenFormular.js.

import { escapeHtml } from '../format.js';
import { icon } from '../icons/IconSystem.js';
import { renderSegmentSwitch } from '../components/SegmentSwitch.js';
import { feldtypLabel, kundeDarfAusfuellen, TEXT_ARTIGE_TYPEN } from './spaltenFeldtypen.js';

export const EBENE_ATTR = 'data-spalten-ebene';

function renderName(z) {
  return `
    <label class="spalten-formular__feld">
      <span class="spalten-formular__label">Name</span>
      <input type="text" class="spalten-formular__eingabe" data-formular="name"
        value="${escapeHtml(z.name)}" placeholder="z. B. Notiz, Bewertung" autocomplete="off" maxlength="80">
    </label>`;
}

function typHinweis(z) {
  if (z.neu) return '';
  if (TEXT_ARTIGE_TYPEN.includes(z.typ)) return 'Wechsel nur zwischen Text, Kommentar und Link.';
  return `Bei ${feldtypLabel(z.typ)} nicht mehr änderbar.`;
}

function renderTyp(z) {
  const gesperrt = z.typen.length < 2;
  const chips = z.typen.map(typ => {
    const aktiv = typ.value === z.typ;
    return `<button type="button" role="radio" class="spalten-formular__chip${aktiv ? ' is-aktiv' : ''}"
      data-typ="${escapeHtml(typ.value)}" aria-checked="${aktiv}"${gesperrt ? ' disabled' : ''}>${escapeHtml(typ.label)}</button>`;
  }).join('');
  const hinweis = typHinweis(z);
  return `
    <div class="spalten-formular__feld">
      <span class="spalten-formular__label" id="spalten-formular-typ">Typ</span>
      <div class="spalten-formular__chips${gesperrt ? ' is-gesperrt' : ''}" role="radiogroup" aria-labelledby="spalten-formular-typ">${chips}</div>
      ${hinweis ? `<p class="spalten-formular__hinweis">${hinweis}</p>` : ''}
    </div>`;
}

export function renderOptionZeilen(optionen) {
  return optionen.map(opt => `
    <div class="spalten-formular__option" data-option-key="${escapeHtml(opt.key)}" draggable="false">
      <span class="spalten-formular__griff" data-option-griff title="Ziehen zum Sortieren" aria-hidden="true">${icon('griff')}</span>
      <input type="text" class="spalten-formular__option-text" data-option-label value="${escapeHtml(opt.label)}" aria-label="Option" autocomplete="off">
      <button type="button" class="spalten-formular__option-weg" data-option-entfernen aria-label="Option ${escapeHtml(opt.label)} entfernen">${icon('entfernen')}</button>
    </div>`).join('');
}

function renderOptionen(z) {
  if (z.typ !== 'dropdown') return '';
  return `
    <div class="spalten-formular__feld">
      <span class="spalten-formular__label">Optionen</span>
      <div class="spalten-formular__optionen" data-formular="optionen">${renderOptionZeilen(z.optionen)}</div>
      <div class="spalten-formular__option-neu">
        <input type="text" class="spalten-formular__eingabe" data-formular="option-neu" placeholder="Option eingeben…" autocomplete="off" aria-label="Neue Option">
        <button type="button" class="spalten-formular__icon-btn" data-formular="option-hinzufuegen" aria-label="Option hinzufügen" title="Option hinzufügen">${icon('hinzufuegen')}</button>
      </div>
    </div>`;
}

function renderEbene(z) {
  if (!z.ebenen) return '';
  const gewaehlt = z.ebenen.find(e => e.value === z.ebene) || z.ebenen[0];
  const hinweis = z.neu ? `${gewaehlt.hinweis} Später nicht änderbar.` : 'Lässt sich nachträglich nicht ändern.';
  return `
    <div class="spalten-formular__feld${z.neu ? '' : ' is-gesperrt'}">
      ${renderSegmentSwitch({ id: 'ebene', label: 'Ebene', options: z.ebenen, value: gewaehlt.value, attr: EBENE_ATTR })}
      <p class="spalten-formular__hinweis" data-formular="ebene-hinweis">${hinweis}</p>
    </div>`;
}

function renderSchalter(feld, text, an) {
  return `
    <label class="spalten-formular__schalter">
      <span>${text}</span>
      <span class="toggle-switch">
        <input type="checkbox" data-formular="${feld}"${an ? ' checked' : ''}>
        <span class="toggle-slider"></span>
      </span>
    </label>`;
}

function renderKunden(z) {
  if (!z.kunden) return '';
  const fuellen = z.kundeFuellt && kundeDarfAusfuellen({ field_type: z.typ, visible_for_kunden: z.sichtbar });
  return `
    <div class="spalten-formular__kunden">
      ${renderSchalter('sichtbar', 'Für Kunden sichtbar', z.sichtbar)}
      ${fuellen ? renderSchalter('fuellt', 'Kunde darf ausfüllen', z.fuellt) : ''}
    </div>`;
}

function renderFuss(z) {
  return `
    <div class="spalten-formular__fuss">
      ${z.neu ? '' : '<button type="button" class="spalten-formular__loeschen" data-formular="loeschen">Spalte löschen</button>'}
      <span class="spalten-formular__luecke"></span>
      <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--cancel" data-formular="abbrechen">Abbrechen</button>
      <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--create" data-formular="speichern">${z.neu ? 'Anlegen' : 'Speichern'}</button>
    </div>`;
}

/** Felder ohne Kopf und Fuß, damit Typ- und Sichtbarkeitswechsel nur diesen Teil neu bauen. */
export function renderFormularFelder(z) {
  return `${renderName(z)}${renderTyp(z)}${renderOptionen(z)}${renderEbene(z)}${renderKunden(z)}`;
}

export function renderSpaltenFormular(z) {
  return `
    <div class="spalten-formular">
      <div class="spalten-formular__kopf">
        <button type="button" class="spalten-formular__zurueck" data-formular="zurueck" aria-label="Zurück zur Spaltenliste" title="Zurück">${icon('zurueck')}</button>
        <span class="spalten-formular__titel">${z.neu ? 'Neue Spalte' : 'Spalte bearbeiten'}</span>
      </div>
      <div class="spalten-formular__felder" data-formular="felder">${renderFormularFelder(z)}</div>
      ${renderFuss(z)}
    </div>`;
}
