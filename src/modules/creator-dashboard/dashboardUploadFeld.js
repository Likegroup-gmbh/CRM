// dashboardUploadFeld.js
// Upload-Feld des Dashboards (Paper: Upload / Feld): Datei hierher ziehen oder auswählen,
// dann Dateiname mit Fortschritt („Wird hochgeladen… 64 %“), bei Fehler roter Text und
// „Erneut versuchen“. Texte wie auf der Upload-Seite (creatorUploadSeite.js).

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';

export function uploadFeldHtml({ titel, hinweis, knopf, accept = '' }) {
  return `
    <div class="cdash-upload" data-upload>
      <input type="file" class="cdash-upload__input" data-upload-input${accept ? ` accept="${escapeHtml(accept)}"` : ''} hidden>
      <div class="cdash-upload__leer" data-upload-leer>
        <span class="cdash-upload__icon">${icon('arrow-up-tray', { size: 20 })}</span>
        <span class="cdash-upload__text">
          <span class="cdash-upload__titel">${escapeHtml(titel)}</span>
          <span class="cdash-upload__hinweis">${escapeHtml(hinweis)}</span>
        </span>
        <button type="button" class="mdc-btn mdc-btn--create mdc-btn--sm" data-upload-waehlen>
          ${icon('arrow-up-tray', { size: 14 })}<span>${escapeHtml(knopf)}</span>
        </button>
      </div>
      <div class="cdash-upload__lauf" data-upload-lauf hidden>
        <span class="cdash-upload__datei" data-upload-datei></span>
        <span class="cdash-upload__balken"><span data-upload-balken></span></span>
        <span class="cdash-upload__stand" data-upload-stand></span>
        <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-upload-nochmal hidden>
          ${icon('arrow-path', { size: 14 })}<span>Erneut versuchen</span>
        </button>
      </div>
    </div>`;
}

/**
 * @param {HTMLElement} feld - Element mit [data-upload]
 * @param {{ pruefen?: (file: File) => string|null, hochladen: (file: File, onProgress: Function) => Promise<{ ok: boolean, fehler?: string }> }} opts
 */
export function bindeUploadFeld(feld, { pruefen = () => null, hochladen }) {
  const input = feld.querySelector('[data-upload-input]');
  const leer = feld.querySelector('[data-upload-leer]');
  const lauf = feld.querySelector('[data-upload-lauf]');
  const name = feld.querySelector('[data-upload-datei]');
  const balken = feld.querySelector('[data-upload-balken]');
  const stand = feld.querySelector('[data-upload-stand]');
  const nochmal = feld.querySelector('[data-upload-nochmal]');
  let letzte = null;
  let laeuft = false;

  const zeigeFehler = (text) => {
    feld.classList.add('is-fehler');
    stand.innerHTML = `${icon('exclamation-circle', { size: 14 })}<span>${escapeHtml(text)}</span>`;
    nochmal.hidden = false;
  };

  const zeigeStand = (prozent) => {
    balken.style.width = `${prozent}%`;
    stand.textContent = `Wird hochgeladen… ${prozent} %`;
  };

  async function starte(file) {
    if (!file || laeuft) return;
    letzte = file;
    leer.hidden = true;
    lauf.hidden = false;
    nochmal.hidden = true;
    feld.classList.remove('is-fehler');
    name.textContent = file.name;
    const problem = pruefen(file);
    if (problem) {
      balken.style.width = '0%';
      zeigeFehler(problem);
      return;
    }
    laeuft = true;
    zeigeStand(0);
    const antwort = await hochladen(file, ({ loaded, total }) => zeigeStand(Math.min(99, Math.round((loaded / total) * 100))));
    laeuft = false;
    if (!antwort.ok) zeigeFehler(antwort.fehler || 'Fehlgeschlagen — bitte erneut versuchen');
  }

  feld.querySelector('[data-upload-waehlen]').addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    starte(input.files?.[0]);
    input.value = '';
  });
  nochmal.addEventListener('click', () => {
    if (letzte && !pruefen(letzte)) starte(letzte);
    else input.click();
  });
  feld.addEventListener('dragover', (e) => {
    e.preventDefault();
    feld.classList.add('is-ziel');
  });
  feld.addEventListener('dragleave', () => feld.classList.remove('is-ziel'));
  feld.addEventListener('drop', (e) => {
    e.preventDefault();
    feld.classList.remove('is-ziel');
    starte(e.dataTransfer?.files?.[0]);
  });
}
