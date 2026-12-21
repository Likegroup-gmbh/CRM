// videoBrowserSichtungDrawer.js
// Drawer der Sichtung (Paper 09 · Sichtung · Zurück an Creator, 09 · Rückmeldung an Creator):
// "Zurück an Creator" mit Dateiauswahl (bei mehreren Dateien ist keine vorausgewählt) und
// Pflichtkommentar, "Rückmeldung an Creator" mit optionaler Überarbeitung.

import { openDrawer } from '../creator/creatorDrawer.js';
import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml as esc } from '../../core/format.js';
import { resolveStreamUrl } from '../../core/media/mediaSrc.js';
import { lookupFor } from '../../core/media/player/mediaIdentity.js';
import { ueberarbeitungHinweis, zurueckKnopfText } from './videoBrowserSichtung.js';

const TYP_ICON = { video: 'film', story: 'film', roh: 'film', still: 'photo' };

const untertitel = (z) => esc([z.label, z.titel].filter(Boolean).join(' · '));

function fussHtml(text) {
  return `
    <div class="drawer-footer vb-sichtung__fuss">
      <button type="button" class="mdc-btn mdc-btn--secondary" data-sichtung-abbrechen>Abbrechen</button>
      <button type="button" class="mdc-btn mdc-btn--create" data-sichtung-senden disabled>${icon('arrow-up')}<span>${esc(text)}</span></button>
    </div>`;
}

function dateiHtml(d, { auswahl }) {
  const knopf = d.type === 'still' ? 'Ansehen' : 'Abspielen';
  const check = auswahl ? `<input type="checkbox" class="vb-sichtung__check" data-sichtung-datei="${esc(d.id)}" aria-label="${esc(d.name)} zurückgeben">` : '';
  return `
    <li class="vb-sichtung__datei">
      ${check}
      <span class="vb-sichtung__icon" aria-hidden="true">${icon(TYP_ICON[d.type] || 'document', { size: 16 })}</span>
      <span class="vb-sichtung__text">
        <span class="vb-sichtung__name" title="${esc(d.name)}">${esc(d.name)}</span>
        <span class="vb-sichtung__meta">${esc([d.art, d.meta].filter(Boolean).join(' · '))}</span>
      </span>
      <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-sichtung-ansehen="${esc(d.id)}">${icon(d.type === 'still' ? 'eye' : 'play', { size: 14 })}<span>${knopf}</span></button>
    </li>`;
}

const hinweisHtml = (text) => `<p class="vb-sichtung__hinweis">${icon('information-circle', { size: 16 })}<span>${esc(text)}</span></p>`;

function kommentarHtml(label, hilfe, placeholder = '') {
  return `
    <label class="vb-sichtung__feld">
      <span class="vb-sichtung__label">${esc(label)}</span>
      ${hilfe ? `<span class="vb-sichtung__hilfe">${esc(hilfe)}</span>` : ''}
      <textarea class="vb-sichtung__textarea" rows="4" data-sichtung-text placeholder="${esc(placeholder)}"></textarea>
    </label>`;
}

/** Datei in einem neuen Tab öffnen; das Fenster entsteht im Klick, sonst blockt der Browser es. */
async function ansehen(d) {
  const fenster = window.open('', '_blank');
  try {
    const url = await resolveStreamUrl(lookupFor(d.asset, d.type));
    if (!url) throw new Error('Keine Adresse');
    if (fenster) fenster.location.href = url;
    else window.open(url, '_blank', 'noopener');
  } catch (err) {
    fenster?.close();
    console.error('Sichtung: Datei nicht abrufbar', err);
    window.toastSystem?.show('Datei konnte nicht geöffnet werden.', 'error');
  }
}

function schale({ id, title, z, body, knopf }) {
  const handle = openDrawer({ id, title, subtitle: untertitel(z), panelClass: 'vb-sichtung', resizable: false, body });
  handle.body.insertAdjacentHTML('afterend', fussHtml(knopf));
  handle.panel.setAttribute('aria-modal', 'true');
  const senden = handle.panel.querySelector('[data-sichtung-senden]');
  const text = handle.panel.querySelector('[data-sichtung-text]');
  handle.panel.querySelector('[data-sichtung-abbrechen]').addEventListener('click', handle.close);
  return { ...handle, senden, text };
}

async function absenden(h, aktion) {
  h.senden.disabled = true;
  h.senden.setAttribute('aria-busy', 'true');
  try {
    if (await aktion()) h.close();
  } catch (err) {
    console.error('Sichtung: Speichern fehlgeschlagen', err);
    window.toastSystem?.show(`Fehler: ${err.message || 'Speichern fehlgeschlagen'}`, 'error');
  } finally {
    h.senden.removeAttribute('aria-busy');
    h.senden.disabled = false;
  }
}

/**
 * @param {{ z: object, dateien: object[], senden: (gewaehlt: object[], text: string) => Promise<boolean> }} opts
 * `senden` gibt true zurück, wenn der Drawer zugehen soll.
 */
export function oeffneZurueckDrawer({ z, dateien, senden }) {
  const mehrere = dateien.length > 1;
  const vorname = z.koop?.vorname || 'Der Creator';
  const auswahlKopf = mehrere ? `
    <div class="vb-sichtung__kopf">
      <div>
        <h4 class="drawer-section-title">Welche Dateien gehen zurück?</h4>
        <p class="vb-sichtung__hilfe" data-sichtung-zahl></p>
      </div>
      <button type="button" class="vb-sichtung__alle" data-sichtung-alle>Alle auswählen</button>
    </div>` : '';
  const h = schale({
    id: 'vb-sichtung-zurueck',
    title: 'Zurück an Creator',
    z,
    knopf: mehrere ? zurueckKnopfText(0) : 'Zurück an Creator',
    body: `
      <div class="vb-sichtung__inhalt">
        ${auswahlKopf}
        <ul class="vb-sichtung__dateien">${dateien.map(d => dateiHtml(d, { auswahl: mehrere })).join('')}</ul>
        ${hinweisHtml(mehrere
          ? 'In Sichtung sieht nur das Team. Zurückgegebene Dateien landen im Papierkorb, das verbraucht keine Feedbackschleife.'
          : 'In Sichtung sieht nur das Team. Zurückgeben verbraucht keine Feedbackschleife.')}
        ${kommentarHtml(`Kommentar an ${vorname} (Pflicht)`, `${vorname} sieht den Kommentar unter der Karte im Dashboard.`)}
      </div>`
  });
  const checks = [...h.panel.querySelectorAll('[data-sichtung-datei]')];
  const gewaehlt = () => (mehrere ? dateien.filter(d => checks.find(c => c.dataset.sichtungDatei === d.id)?.checked) : dateien);
  const aktualisieren = () => {
    const n = gewaehlt().length;
    if (mehrere) {
      h.panel.querySelector('[data-sichtung-zahl]').textContent =
        `${n} von ${dateien.length} Dateien in Sichtung gewählt. Die anderen bleiben in Sichtung.`;
      h.senden.querySelector('span').textContent = zurueckKnopfText(n);
    }
    h.senden.disabled = !n || !h.text.value.trim();
  };
  h.panel.addEventListener('input', aktualisieren);
  h.panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sichtung-ansehen], [data-sichtung-alle], [data-sichtung-senden]');
    if (!b) return;
    if (b.hasAttribute('data-sichtung-alle')) {
      checks.forEach(c => { c.checked = true; });
      aktualisieren();
    } else if (b.hasAttribute('data-sichtung-ansehen')) {
      const d = dateien.find(x => x.id === b.dataset.sichtungAnsehen);
      if (d) void ansehen(d);
    } else if (!b.disabled) {
      void absenden(h, () => senden(gewaehlt(), h.text.value.trim())).then(aktualisieren);
    }
  });
  aktualisieren();
  h.text.focus({ preventScroll: true });
  return h;
}

/**
 * @param {{ z: object, info: Promise<{ bisher: number, vereinbart: number|null }>,
 *           senden: (text: string, ueberarbeitung: boolean) => Promise<boolean> }} opts
 */
export function oeffneRueckmeldungDrawer({ z, info, senden }) {
  const vorname = z.koop?.vorname || 'den Creator';
  const h = schale({
    id: 'vb-sichtung-rueckmeldung',
    title: 'Rückmeldung an Creator',
    z,
    knopf: 'Rückmeldung senden',
    body: `
      <div class="vb-sichtung__inhalt">
        <p class="vb-sichtung__einleitung">${esc(`Fass das Feedback aus Kommentaren, Chat oder Meeting für ${vorname} zusammen.`)}</p>
        ${kommentarHtml('Rückmeldung an Creator', '')}
        <label class="vb-sichtung__option">
          <input type="checkbox" data-sichtung-ueberarbeitung>
          <span>
            <span class="vb-sichtung__label">Überarbeitung anfordern</span>
            <span class="vb-sichtung__hilfe" data-sichtung-schleife>${esc(ueberarbeitungHinweis())}</span>
          </span>
        </label>
      </div>`
  });
  const ueberarbeitung = h.panel.querySelector('[data-sichtung-ueberarbeitung]');
  void info?.then((i) => {
    const el = h.panel.querySelector('[data-sichtung-schleife]');
    if (el) el.textContent = ueberarbeitungHinweis(i);
  }).catch(() => {});
  const aktualisieren = () => { h.senden.disabled = !h.text.value.trim(); };
  h.text.addEventListener('input', aktualisieren);
  h.senden.addEventListener('click', () => {
    if (h.senden.disabled) return;
    void absenden(h, () => senden(h.text.value.trim(), ueberarbeitung.checked)).then(aktualisieren);
  });
  h.text.focus({ preventScroll: true });
  return h;
}
