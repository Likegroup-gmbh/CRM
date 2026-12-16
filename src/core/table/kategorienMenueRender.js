// kategorienMenueRender.js
// HTML des Kategorien-Menüs: Liste (Griff, Name, Stift) mit fester Aktion „Kategorie hinzufügen“
// und Formular (Name, Löschen, Abbrechen/Speichern). Klassen wie Spalten-Menü und -Formular,
// damit beide Menüs gleich aussehen. Verhalten in KategorienMenue.js.

import { escapeHtml } from '../format.js';
import { icon } from '../icons/IconSystem.js';

export const KATEGORIE_ZEILE = '.kategorien-menue__zeile';

function renderZeile(name) {
  const wert = escapeHtml(name);
  return `
    <li class="spalten-menue__zeile kategorien-menue__zeile" data-kategorie="${wert}" draggable="false">
      <span class="spalten-menue__griff" data-kategorie-griff title="Ziehen zum Sortieren" aria-hidden="true">${icon('griff')}</span>
      <span class="spalten-menue__name kategorien-menue__name">${wert}</span>
      <button type="button" class="spalten-menue__bearbeiten" data-kategorie-bearbeiten="${wert}" aria-label="${wert} bearbeiten" title="Kategorie bearbeiten">${icon('bearbeiten')}</button>
    </li>`;
}

/**
 * @param {object} cfg
 * @param {string} cfg.titel
 * @param {string[]} cfg.kategorien
 */
export function renderKategorienListe({ titel, kategorien }) {
  const liste = kategorien.length
    ? `<div class="spalten-menue__scroll"><ul class="spalten-menue__liste kategorien-menue__liste" aria-labelledby="kategorien-menue-titel">${kategorien.map(renderZeile).join('')}</ul></div>`
    : '<p class="spalten-menue__notiz kategorien-menue__leer">Noch keine Kategorien</p>';
  return `
    <div class="spalten-menue__kopf">
      <span id="kategorien-menue-titel">${escapeHtml(titel)}</span>
      ${kategorien.length > 1 ? '<span class="spalten-menue__hinweis">Ziehen zum Sortieren</span>' : ''}
    </div>
    ${liste}
    <div class="spalten-menue__trenner" role="separator"></div>
    <button type="button" class="spalten-menue__hinzufuegen" data-kategorie-hinzufuegen>${icon('hinzufuegen')}<span>Kategorie hinzufügen</span></button>`;
}

/**
 * @param {object} z
 * @param {boolean} z.neu
 * @param {string} z.name
 */
export function renderKategorieFormular({ neu, name }) {
  return `
    <div class="spalten-formular kategorien-formular">
      <div class="spalten-formular__kopf">
        <button type="button" class="spalten-formular__zurueck" data-kategorie-formular="zurueck" aria-label="Zurück zu den Kategorien" title="Zurück">${icon('zurueck')}</button>
        <span class="spalten-formular__titel">${neu ? 'Neue Kategorie' : 'Kategorie bearbeiten'}</span>
      </div>
      <div class="spalten-formular__felder">
        <label class="spalten-formular__feld">
          <span class="spalten-formular__label">Name</span>
          <input type="text" class="spalten-formular__eingabe" data-kategorie-formular="name"
            value="${escapeHtml(name)}" placeholder="z. B. Reels, Stories" autocomplete="off" maxlength="80">
        </label>
      </div>
      <div class="spalten-formular__fuss">
        ${neu ? '' : '<button type="button" class="spalten-formular__loeschen" data-kategorie-formular="loeschen">Kategorie löschen</button>'}
        <span class="spalten-formular__luecke"></span>
        <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--cancel" data-kategorie-formular="abbrechen">Abbrechen</button>
        <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--create" data-kategorie-formular="speichern">${neu ? 'Anlegen' : 'Speichern'}</button>
      </div>
    </div>`;
}
