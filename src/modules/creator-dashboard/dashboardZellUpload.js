// dashboardZellUpload.js
// Upload aus einer Tabellenzelle (Paper 05 · Videos · Upload läuft und Fehler): Knopf öffnet die
// Dateiauswahl, die Zelle zeigt Dateiname, Balken und „Wird hochgeladen… 64 %“; bei Fehler roter
// Text und „Erneut versuchen“. Mehrere Dateien laufen nacheinander.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';

export function knopfHtml(label, { daten = '', klein = true } = {}) {
  return `<button type="button" class="mdc-btn mdc-btn--cancel${klein ? ' mdc-btn--sm' : ''}" ${daten}>${icon('arrow-up-tray', { size: 14 })}<span>${escapeHtml(label)}</span></button>`;
}

export function laufHtml(name, prozent) {
  return `
    <div class="cdash-vzelle__lauf">
      <span class="cdash-vzelle__name">${escapeHtml(name)}</span>
      <span class="cdash-vzelle__balken"><span style="width:${prozent}%"></span></span>
      <span class="cdash-vzelle__stand">Wird hochgeladen… ${prozent} %</span>
    </div>`;
}

export function fehlerHtml(name, text) {
  return `
    <div class="cdash-vzelle__lauf is-fehler">
      <span class="cdash-vzelle__name">${escapeHtml(name)}</span>
      <span class="cdash-vzelle__fehler">${icon('exclamation-circle', { size: 14 })}<span>${escapeHtml(text)}</span></span>
      <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-zelle-nochmal>${icon('arrow-path', { size: 14 })}<span>Erneut versuchen</span></button>
    </div>`;
}

/**
 * @param {HTMLElement} zelle - enthält [data-zelle-knopf]; wird während des Uploads überschrieben
 * @param {{ accept: string, mehrere?: boolean, pruefen: (file) => string|null,
 *           hochladen: (file, onProgress) => Promise<{ ok, fehler? }>, onFertig: () => void }} opts
 */
export function bindeZellUpload(zelle, { accept, mehrere = false, pruefen, hochladen, onFertig }) {
  const input = document.createElement('input');
  input.type = 'file';
  input.hidden = true;
  input.accept = accept;
  input.multiple = mehrere;
  zelle.appendChild(input);
  let warteschlange = [];
  let laeuft = false;

  const zeige = (html) => {
    zelle.querySelectorAll(':scope > :not(input)').forEach((el) => el.remove());
    zelle.insertAdjacentHTML('afterbegin', html);
    zelle.querySelector('[data-zelle-nochmal]')?.addEventListener('click', nochmal);
  };

  async function abarbeiten() {
    if (laeuft) return;
    laeuft = true;
    while (warteschlange.length) {
      const file = warteschlange[0];
      const problem = pruefen(file);
      if (problem) {
        zeige(fehlerHtml(file.name, problem));
        warteschlange = [];
        laeuft = false;
        return;
      }
      zeige(laufHtml(file.name, 0));
      const antwort = await hochladen(file, ({ loaded, total }) => {
        zeige(laufHtml(file.name, Math.min(99, Math.round((loaded / total) * 100))));
      });
      if (!antwort.ok) {
        zeige(fehlerHtml(file.name, antwort.fehler || 'Fehlgeschlagen — bitte erneut versuchen'));
        laeuft = false;
        return;
      }
      warteschlange.shift();
    }
    laeuft = false;
    onFertig();
  }

  function nochmal() {
    if (warteschlange.length && !pruefen(warteschlange[0])) abarbeiten();
    else input.click();
  }

  zelle.querySelector('[data-zelle-knopf]')?.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    warteschlange = [...(input.files || [])];
    input.value = '';
    abarbeiten();
  });
}
