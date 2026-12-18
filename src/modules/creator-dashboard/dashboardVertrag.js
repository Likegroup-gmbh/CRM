// dashboardVertrag.js
// Kooperation · Vertrag (Paper 03 · Vertrag: Bitte unterschreiben, Wird geprüft, Bitte erneut
// hochladen, Unterschrieben). Links die Aufgabe mit Schritten und Upload, rechts die Vertragsdetails.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { datumKurz } from './dashboardUebersicht.js';
import { kooperationsKopfHtml } from './dashboardKooperationKopf.js';
import { zustandHtml } from './dashboardRahmen.js';
import { SCHRITTE, dateiUnterzeile, vertragDetails, vertragZustandTexte } from './dashboardVertragModell.js';
import { bindeUploadFeld, uploadFeldHtml } from './dashboardUploadFeld.js';

const MAX_PDF = 20 * 1024 * 1024;

function schritteHtml(stati) {
  return `
    <ol class="cdash-schritte">
      ${SCHRITTE.map((label, i) => {
        const stand = stati[i];
        const marke = stand === 'fertig'
          ? `<span class="cdash-schritte__marke is-fertig">${icon('check-circle', { size: 20 })}</span>`
          : `<span class="cdash-schritte__marke is-${stand}">${i + 1}</span>`;
        const linie = i < SCHRITTE.length - 1
          ? `<span class="cdash-schritte__linie${stand === 'fertig' ? ' is-fertig' : ''}" aria-hidden="true"></span>` : '';
        return `<li class="cdash-schritte__schritt is-${stand}">${marke}<span>${escapeHtml(label)}</span></li>${linie}`;
      }).join('')}
    </ol>`;
}

function dateiKarteHtml(vertrag) {
  const unterschrieben = vertrag.zustand === 'unterschrieben';
  const knopf = unterschrieben
    ? `<button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-datei="vertrag_unterschrieben">${icon('arrow-down-tray', { size: 14 })}<span>Herunterladen</span></button>`
    : `<button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-datei="vertrag_eingereicht">${icon('eye-outline', { size: 14 })}<span>PDF ansehen</span></button>`;
  return `
    <div class="cdash-datei">
      <span class="cdash-datei__icon${unterschrieben ? ' is-erfolg' : ''}">${icon('icon-document', { size: 16 })}</span>
      <span class="cdash-datei__text">
        <span class="cdash-datei__name">${escapeHtml(vertrag.datei?.name || 'Vertrag.pdf')}</span>
        <span class="cdash-datei__unterzeile">${escapeHtml(dateiUnterzeile(vertrag))}</span>
      </span>
      ${knopf}
    </div>`;
}

function rueckmeldungHtml(r) {
  if (!r?.text) return '';
  const wann = r.am ? ` · ${datumKurz(r.am)}` : '';
  return `
    <div class="cdash-rueckmeldung">
      <p class="cdash-rueckmeldung__kopf">Rückmeldung vom Team${escapeHtml(wann)}</p>
      <p class="cdash-rueckmeldung__text">${escapeHtml(r.text)}</p>
    </div>`;
}

function listeHtml(titel, zeilen) {
  if (!zeilen.length) return '';
  return `
    <div class="cdash-details__liste">
      <p class="cdash-details__titel">${escapeHtml(titel)}</p>
      ${zeilen.map((z) => `
        <div class="cdash-details__zeile">
          ${icon(z.iconKey, { size: 16 })}
          <span class="cdash-details__label">${escapeHtml(z.label)}</span>
          <span class="cdash-details__wert">${escapeHtml(z.wert)}</span>
        </div>`).join('')}
    </div>`;
}

function seitenspalteHtml(vertrag) {
  const d = vertragDetails(vertrag);
  return `
    <aside class="cdash-split__seite cdash-details">
      <div class="cdash-details__kopf">
        <span>
          <span class="cdash-details__name">Vertragsdetails</span>
          <span class="cdash-details__unterzeile">${escapeHtml(d.untertitel)}</span>
        </span>
        <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-datei="vertrag">
          ${icon('arrow-down-tray', { size: 14 })}<span>Vertrag herunterladen</span>
        </button>
      </div>
      ${listeHtml('Gebuchter Content', d.gebucht)}
      ${listeHtml('Konditionen', d.konditionen)}
    </aside>`;
}

function aufgabeHtml(vertrag) {
  const t = vertragZustandTexte(vertrag.zustand);
  const unten = t.upload
    ? uploadFeldHtml({ titel: t.upload.titel, hinweis: 'Nur PDF, max. 20 MB', knopf: t.upload.knopf, accept: 'application/pdf,.pdf' })
    : dateiKarteHtml(vertrag);
  return `
    <div class="cdash-split__haupt">
      <div class="cdash-aufgabe">
        <span class="cdash-pille is-${t.pille.ton}">${escapeHtml(t.pille.text)}</span>
        <h2 class="cdash-aufgabe__titel">${escapeHtml(t.titel)}</h2>
        <p class="cdash-aufgabe__text">${escapeHtml(t.text)}</p>
      </div>
      ${vertrag.zustand === 'erneut' ? rueckmeldungHtml(vertrag.rueckmeldung) : ''}
      ${schritteHtml(t.schritte)}
      ${t.herunterladen ? `
        <button type="button" class="mdc-btn mdc-btn--primary cdash-aufgabe__knopf" data-datei="vertrag">
          ${icon('arrow-down-tray', { size: 14 })}<span>Vertrag herunterladen</span>
        </button>` : ''}
      ${unten}
      <p class="cdash-hinweis-fehler" data-datei-fehler hidden></p>
    </div>`;
}

export function pruefePdf(file) {
  if (!/\.pdf$/i.test(file?.name || '')) return 'Dieser Dateityp ist hier nicht erlaubt';
  if (file.size > MAX_PDF) return 'Datei zu groß';
  return null;
}

/**
 * @param {{ inhalt: HTMLElement, links: HTMLElement }} rahmen
 * @param {object} koop - Kopf der Kooperation
 * @param {object|null} vertrag - Antwort der Aktion `vertrag`
 * @param {{ onZurueck, onDatei: (datei) => Promise<{ok, fehler?}>, onHochladen: (file, onProgress) => Promise<{ok, fehler?}> }} opts
 */
export function renderVertrag(rahmen, koop, vertrag, { onZurueck, onDatei, onHochladen }) {
  const { inhalt: ziel, links } = rahmen;
  links.innerHTML = '';
  const koerper = vertrag
    ? `<div class="cdash-split">${aufgabeHtml(vertrag)}${seitenspalteHtml(vertrag)}</div>`
    : zustandHtml({ iconKey: 'document-text', titel: 'Noch kein Vertrag', text: 'Sobald dein Vertrag fertig ist, findest du ihn hier.' });

  ziel.innerHTML = `
    <article class="cdash-seite cdash-seite--band">
      ${kooperationsKopfHtml(koop)}
      ${koerper}
    </article>`;

  ziel.querySelector('[data-zurueck]').addEventListener('click', onZurueck);
  const fehler = ziel.querySelector('[data-datei-fehler]');
  ziel.querySelectorAll('[data-datei]').forEach((knopf) => {
    knopf.addEventListener('click', async () => {
      knopf.disabled = true;
      const antwort = await onDatei(knopf.dataset.datei);
      knopf.disabled = false;
      if (fehler) {
        fehler.hidden = antwort.ok;
        fehler.textContent = antwort.ok ? '' : antwort.fehler;
      }
    });
  });
  const feld = ziel.querySelector('[data-upload]');
  if (feld) bindeUploadFeld(feld, { pruefen: pruefePdf, hochladen: onHochladen });
}
