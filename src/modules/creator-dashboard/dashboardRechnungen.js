// dashboardRechnungen.js
// Kooperation · Rechnungen (Paper 07 · Rechnungen): Schritt 1 „Rechnung schreiben“ mit den Werten
// zum Abschreiben, Schritt 2 „PDF hochladen“ (dashboardRechnungSchritt.js), darunter „Deine Rechnungen“.

import { escapeHtml, formatEuro } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { textKopieren } from '../../core/ablage/linkKopieren.js';
import { datumKurz } from './dashboardUebersicht.js';
import { kooperationsKopfHtml } from './dashboardKooperationKopf.js';
import { abschnittKopfHtml } from './dashboardRohmaterial.js';
import { ZUSTAND } from './dashboardRechnungenModell.js';
import { schrittKopfHtml } from './dashboardRechnungSchrittHtml.js';
import { bindeSchritt2 } from './dashboardRechnungSchritt.js';

const GUT_ZU_WISSEN = [
  'Steuernummer oder USt-ID angeben',
  'Umsatzsteuer: 19 % ausweisen. Bist du Kleinunternehmer:in, stattdessen den Hinweis nach § 19 UStG',
  'Zusatzkosten nur nach Absprache und getrennt aufführen',
  'Die Künstlersozialkasse (KSK) übernimmt LikeGroup',
];

function schritt1Html(angaben) {
  return `
    <section class="cdash-rschritt">
      ${schrittKopfHtml(1, 'Rechnung schreiben', 'Diese Angaben brauchen wir auf deiner Rechnung.')}
      <div class="cdash-rwerte">
        ${angaben.map((a, i) => `
          <div class="cdash-rwert">
            <span class="cdash-rwert__text">
              <span class="cdash-rwert__label">${escapeHtml(a.label)}</span>
              <span class="cdash-rwert__wert">${escapeHtml(a.wert)}</span>
            </span>
            <button type="button" class="cdash-textknopf" data-kopieren="${i}">${icon('duplizieren', { size: 14 })}<span>Kopieren</span></button>
          </div>`).join('')}
      </div>
      <div class="cdash-rwissen">
        <span class="cdash-rwissen__titel">Gut zu wissen</span>
        ${GUT_ZU_WISSEN.map((t) => `
          <span class="cdash-rwissen__punkt">${icon('information-circle', { size: 14 })}<span>${escapeHtml(t)}</span></span>`).join('')}
      </div>
    </section>`;
}

function meldungHtml(meldung) {
  if (!meldung) return '';
  const faellig = meldung.faelligAm ? ` Fällig ab Rechnungsdatum: ${datumKurz(meldung.faelligAm)}.` : '';
  return `
    <div class="cdash-rmeldung">
      ${icon('check-circle', { size: 16 })}
      <span class="cdash-rmeldung__text">
        <span class="cdash-rmeldung__titel">Rechnung ${escapeHtml(meldung.nummer)} eingereicht</span>
        <span class="cdash-rmeldung__unterzeile">Wir prüfen sie und melden uns hier.${escapeHtml(faellig)}</span>
      </span>
    </div>`;
}

const strich = '<span class="cdash-vtab__strich">–</span>';

function zeileHtml(r, { neuMoeglich }) {
  const z = ZUSTAND[r.zustand] || ZUSTAND.angenommen;
  const aktion = r.zustand === 'zurueckgewiesen' && neuMoeglich
    ? `<button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-neu="${escapeHtml(r.id)}">${icon('arrow-up-tray', { size: 16 })}<span>Neu hochladen</span></button>`
    : '';
  return `
    <tr>
      <td class="cdash-vtab__zelle is-nummer"><span class="cdash-rtabelle__nummer" title="${escapeHtml(r.nummer || '')}">${escapeHtml(r.nummer || '–')}</span></td>
      <td class="cdash-vtab__zelle is-datum">${r.datum ? escapeHtml(datumKurz(r.datum)) : strich}</td>
      <td class="cdash-vtab__zelle is-betrag">${r.betrag === null ? strich : escapeHtml(formatEuro(r.betrag))}</td>
      <td class="cdash-vtab__zelle is-status"><span class="cdash-tag is-${z.ton}">${escapeHtml(z.text)}</span></td>
      <td class="cdash-vtab__zelle is-grund">${r.grund ? `<span class="cdash-rtabelle__grund">${escapeHtml(r.grund)}</span>` : strich}</td>
      <td class="cdash-vtab__zelle is-aktion">${aktion}</td>
    </tr>`;
}

function listeHtml(rechnungen, opts) {
  const kopf = abschnittKopfHtml('Deine Rechnungen', 'Du kannst mehrere Rechnungen je Kooperation stellen.');
  if (!rechnungen.length) return `<section class="cdash-abschnitt">${kopf}<div class="cdash-rleer">Noch keine Rechnungen</div></section>`;
  const spalten = [['Rechnung', 'is-nummer'], ['Datum', 'is-datum'], ['Betrag', 'is-betrag'], ['Status', 'is-status'], ['Grund', 'is-grund'], ['Aktion', 'is-aktion']];
  return `
    <section class="cdash-abschnitt">
      ${kopf}
      <div class="cdash-vtab cdash-rtabelle">
        <table class="cdash-vtab__tabelle">
          <thead><tr>${spalten.map(([t, k]) => `<th class="cdash-vtab__kopf ${k}">${t}</th>`).join('')}</tr></thead>
          <tbody>${rechnungen.map((r) => zeileHtml(r, opts)).join('')}</tbody>
        </table>
      </div>
    </section>`;
}

/**
 * @param {{ inhalt: HTMLElement, links: HTMLElement }} rahmen
 * @param {object} koop - Kopf der Kooperation
 * @param {{ sperre, angaben, rechnungen, zahlung }} daten - Antwort der Aktion `rechnungen`
 * @param {{ onZurueck, meldung, ablegen, lesen, einreichen, onTab, onEingereicht }} opts
 */
export function renderRechnungen(rahmen, koop, daten, opts) {
  const { inhalt: ziel, links } = rahmen;
  links.innerHTML = '';
  ziel.innerHTML = `
    <article class="cdash-seite cdash-seite--band">
      ${kooperationsKopfHtml(koop)}
      <div class="cdash-rechnungen">
        ${meldungHtml(opts.meldung)}
        <div class="cdash-rschritte">
          ${schritt1Html(daten.angaben || [])}
          <section class="cdash-rschritt" data-schritt2></section>
        </div>
        ${listeHtml(daten.rechnungen || [], { neuMoeglich: !daten.sperre })}
      </div>
    </article>`;

  ziel.querySelector('[data-zurueck]').addEventListener('click', opts.onZurueck);
  ziel.querySelectorAll('[data-kopieren]').forEach((knopf) => knopf.addEventListener('click', async () => {
    const ok = await textKopieren(daten.angaben[Number(knopf.dataset.kopieren)].wert);
    if (!ok) return;
    knopf.querySelector('span').textContent = 'Kopiert';
    setTimeout(() => { knopf.querySelector('span').textContent = 'Kopieren'; }, 1500);
  }));

  const schritt2 = bindeSchritt2(ziel.querySelector('[data-schritt2]'), daten, {
    ablegen: opts.ablegen,
    lesen: opts.lesen,
    einreichen: opts.einreichen,
    onSperreTab: opts.onTab,
    onEingereicht: opts.onEingereicht,
  });
  ziel.querySelectorAll('[data-neu]').forEach((knopf) => knopf.addEventListener('click', () => {
    schritt2.neuHochladen((daten.rechnungen || []).find((r) => r.id === knopf.dataset.neu) || { id: knopf.dataset.neu });
  }));
}
