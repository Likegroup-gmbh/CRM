// dashboardInsightsDrawer.js
// Drawer „Insights bearbeiten“ (Paper 06 · Insights · Bearbeiten): Link zum Post (nicht bei Stories),
// Screenshots ablegen und entfernen, Speichern. Screenshots gehen sofort hoch, am Post landen sie
// erst mit Speichern; was nicht mehr in der Liste steht, räumt der Server weg.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { datumKurz } from './dashboardUebersicht.js';
import { drawerHtml, oeffneDrawer } from './dashboardDrawer.js';
import {
  BILD_ACCEPT, MAX_SCREENSHOTS, SCREENSHOT_INHALT, groesseText, kopfZeile, linkFehler, screenshotFehler,
} from './dashboardInsightsModell.js';

function stueckHtml(z) {
  return `
    <div class="cdash-istueck">
      <span class="cdash-istueck__kopf">${escapeHtml(kopfZeile(z))}</span>
      ${z.titel ? `<span class="cdash-istueck__titel">${escapeHtml(z.titel)}</span>` : ''}
      ${z.postingDatum ? `<span class="cdash-istueck__datum">Posting-Datum ${escapeHtml(datumKurz(z.postingDatum))}</span>` : ''}
    </div>`;
}

function linkHtml(z) {
  if (z.nurScreenshots) return '';
  return `
    <div class="cdash-ilink">
      <label class="cdash-ilink__kopf" for="cdash-insights-link">
        <span class="cdash-ilink__label">Link zum Post</span>
        <span class="cdash-ilink__hilfe">Auch möglich, wenn schon Screenshots liegen.</span>
      </label>
      <span class="cdash-ilink__feld">
        ${icon('arrow-up-right', { size: 16 })}
        <input id="cdash-insights-link" type="url" data-link value="${escapeHtml(z.link || '')}"
               placeholder="https://www.instagram.com/reel/…" autocomplete="off" spellcheck="false">
      </span>
    </div>`;
}

const inhaltHtml = () => `
  <div class="cdash-iliste">
    <span class="cdash-ilink__label">Was auf die Screenshots gehört</span>
    <ul>${SCREENSHOT_INHALT.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
  </div>`;

const ablageHtml = () => `
  <div class="cdash-iablage" data-ablage>
    <input type="file" accept="${BILD_ACCEPT}" multiple hidden data-datei>
    <span class="cdash-iablage__icon">${icon('arrow-up-tray', { size: 20 })}</span>
    <span class="cdash-iablage__text">
      <span class="cdash-iablage__titel">Screenshots hierher ziehen</span>
      <span class="cdash-iablage__hinweis">JPG oder PNG, auch mehrere auf einmal</span>
    </span>
    <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-waehlen>${icon('arrow-up-tray', { size: 14 })}<span>Auswählen</span></button>
  </div>`;

function dateiHtml(d, i) {
  const stand = d.stand === 'laedt' ? 'Wird hochgeladen …'
    : d.stand === 'fehler' ? escapeHtml(d.fehler || 'Fehlgeschlagen')
      : [groesseText(d.groesse), 'hochgeladen'].filter(Boolean).join(' · ');
  return `
    <li class="cdash-idatei${d.stand === 'fehler' ? ' is-fehler' : ''}">
      <span class="cdash-idatei__icon">${icon('photo', { size: 20 })}</span>
      <span class="cdash-idatei__text">
        <span class="cdash-idatei__name">${escapeHtml(d.name)}</span>
        <span class="cdash-idatei__stand">${stand}</span>
      </span>
      <button type="button" class="cdash-idatei__weg" data-weg="${i}" aria-label="Entfernen"${d.stand === 'laedt' ? ' disabled' : ''}>${icon('trash', { size: 16 })}</button>
    </li>`;
}

/**
 * @param {object} zeile - Content-Stück aus der Edge Function (insights)
 * @param {{ ablegen: (postId, file) => Promise<{ ok, pfad?, groesse?, fehler? }>,
 *           speichern: (body) => Promise<{ fehler?: string }> }} opts
 * @returns {() => void} schließen
 */
export function oeffneBearbeiten(zeile, { ablegen, speichern }) {
  const postId = zeile.postId || crypto.randomUUID();
  const dateien = (zeile.screenshots || []).map((s) => ({ ...s, stand: 'fertig' }));
  const { el, schliessen } = oeffneDrawer(drawerHtml({
    titel: 'Insights bearbeiten',
    sub: zeile.nurScreenshots ? 'Screenshots ablegen oder entfernen.' : 'Screenshots entfernen oder einen Link zum Post hinzufügen.',
    inhalt: `${stueckHtml(zeile)}${linkHtml(zeile)}${inhaltHtml()}${ablageHtml()}<ul class="cdash-idateien" data-dateien></ul>`,
    fuss: `
      <p class="cdash-drawer__fehler" data-fehler hidden></p>
      <button type="button" class="mdc-btn mdc-btn--cancel" data-schliessen>Abbrechen</button>
      <button type="button" class="mdc-btn" data-speichern><span>Speichern</span></button>`,
  }));
  const liste = el.querySelector('[data-dateien]');
  const knopf = el.querySelector('[data-speichern]');
  const fehler = el.querySelector('[data-fehler]');
  const input = el.querySelector('[data-datei]');
  const ablage = el.querySelector('[data-ablage]');
  let sendet = false;

  const zeigeFehler = (text) => { fehler.textContent = text || ''; fehler.hidden = !text; };
  const zeichne = () => {
    liste.innerHTML = dateien.map(dateiHtml).join('');
    liste.querySelectorAll('[data-weg]').forEach((b) => b.addEventListener('click', () => {
      dateien.splice(Number(b.dataset.weg), 1);
      zeichne();
    }));
    knopf.disabled = sendet || dateien.some((d) => d.stand === 'laedt');
  };

  async function hoch(file) {
    const d = { name: file.name, groesse: file.size, stand: 'laedt' };
    const problem = screenshotFehler(file);
    if (problem) Object.assign(d, { stand: 'fehler', fehler: problem });
    dateien.push(d);
    zeichne();
    if (problem) return;
    const antwort = await ablegen(postId, file);
    Object.assign(d, antwort.ok ? { stand: 'fertig', pfad: antwort.pfad, groesse: antwort.groesse } : { stand: 'fehler', fehler: antwort.fehler });
    if (el.isConnected) zeichne();
  }

  const nimm = (files) => {
    zeigeFehler('');
    const frei = MAX_SCREENSHOTS - dateien.filter((d) => d.stand !== 'fehler').length;
    const neu = [...(files || [])];
    if (neu.length > frei) zeigeFehler(`Höchstens ${MAX_SCREENSHOTS} Screenshots je Content-Stück.`);
    neu.slice(0, Math.max(0, frei)).forEach(hoch);
  };

  el.querySelector('[data-waehlen]').addEventListener('click', () => input.click());
  input.addEventListener('change', () => { nimm(input.files); input.value = ''; });
  ablage.addEventListener('dragover', (e) => { e.preventDefault(); ablage.classList.add('is-ziel'); });
  ablage.addEventListener('dragleave', () => ablage.classList.remove('is-ziel'));
  ablage.addEventListener('drop', (e) => {
    e.preventDefault();
    ablage.classList.remove('is-ziel');
    nimm(e.dataTransfer?.files);
  });

  knopf.addEventListener('click', async () => {
    const link = el.querySelector('[data-link]')?.value.trim() || '';
    const falsch = linkFehler(link);
    if (falsch) return zeigeFehler(falsch);
    zeigeFehler('');
    sendet = true;
    zeichne();
    knopf.querySelector('span').textContent = link && link !== (zeile.link || '') ? 'Zahlen werden abgerufen …' : 'Wird gespeichert …';
    const antwort = await speichern({
      videoId: zeile.id, postId, link, pfade: dateien.filter((d) => d.stand === 'fertig').map((d) => d.pfad),
    });
    sendet = false;
    knopf.querySelector('span').textContent = 'Speichern';
    zeichne();
    if (antwort?.fehler) return zeigeFehler(antwort.fehler);
    schliessen();
    return undefined;
  });

  zeichne();
  el.querySelector('.cdash-drawer__panel').focus();
  return schliessen;
}
