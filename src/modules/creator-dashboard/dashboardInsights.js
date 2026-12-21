// dashboardInsights.js
// Kooperation · Insights (Paper 06 · Insights): je Content-Stück Format, Posting-Datum, was abgegeben
// ist und der Zustand. In der Zeile wird nichts eingegeben; „Bearbeiten“ im Menü öffnet den Drawer
// (dashboardInsightsDrawer.js). Bestätigte Stücke sind gesperrt, das Menü sagt warum.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { openFloatingMenu } from '../../core/components/FloatingMenu.js';
import { kooperationsKopfHtml } from './dashboardKooperationKopf.js';
import { abschnittKopfHtml } from './dashboardRohmaterial.js';
import { datumKurz } from './dashboardUebersicht.js';
import { EINLEITUNG, GESPERRT, HINWEIS, ZUSTAND, abgabeText } from './dashboardInsightsModell.js';
import { oeffneBearbeiten } from './dashboardInsightsDrawer.js';

const STRICH = '<span class="cdash-ktabelle__leer">–</span>';

function zeileHtml(z) {
  const zustand = ZUSTAND[z.zustand] || ZUSTAND.offen;
  const abgabe = abgabeText(z);
  return `
    <tr data-stueck="${escapeHtml(z.id)}">
      <td class="cdash-vtab__zelle is-stueck">
        <span class="cdash-vtab__titel">${escapeHtml(z.label)}</span>
        ${z.titel ? `<span class="cdash-itabelle__unter">${escapeHtml(z.titel)}</span>` : ''}
      </td>
      <td class="cdash-vtab__zelle is-format">${z.format ? escapeHtml(z.format) : STRICH}</td>
      <td class="cdash-vtab__zelle is-datum">${z.postingDatum ? escapeHtml(datumKurz(z.postingDatum)) : STRICH}</td>
      <td class="cdash-vtab__zelle is-abgabe">${abgabe ? escapeHtml(abgabe) : '<span class="cdash-itabelle__leer">Noch nichts abgegeben</span>'}</td>
      <td class="cdash-vtab__zelle is-status"><span class="cdash-tag ${zustand.klasse}">${zustand.label}</span></td>
      <td class="cdash-vtab__zelle is-aktionen">
        <button type="button" class="cdash-ktabelle__mehr" data-mehr aria-label="Mehr" aria-haspopup="menu">${icon('ellipsis-horizontal', { size: 16 })}</button>
      </td>
    </tr>`;
}

function seiteHtml(daten) {
  const stuecke = daten.stuecke || [];
  return `
    <div class="cdash-insights__kopf">
      ${abschnittKopfHtml('Insights', EINLEITUNG)}
      <span class="cdash-insights__stand">${daten.bestaetigt} von ${stuecke.length} bestätigt</span>
    </div>
    <div class="cdash-vtab cdash-ktabelle cdash-itabelle">
      <table class="cdash-vtab__tabelle">
        <thead><tr>
          <th class="cdash-vtab__kopf is-stueck">Content-Stück</th>
          <th class="cdash-vtab__kopf is-format">Format</th>
          <th class="cdash-vtab__kopf is-datum">Posting</th>
          <th class="cdash-vtab__kopf is-abgabe">Link oder Screenshots</th>
          <th class="cdash-vtab__kopf is-status">Zustand</th>
          <th class="cdash-vtab__kopf is-aktionen">Aktionen</th>
        </tr></thead>
        <tbody>${stuecke.map(zeileHtml).join('')}</tbody>
      </table>
    </div>
    <p class="cdash-insights__hinweis">${icon('information-circle', { size: 16 })}<span>${escapeHtml(HINWEIS)}</span></p>
    <div class="crm-fmenu crm-fmenu--sm" data-menue hidden role="menu"></div>`;
}

/**
 * @param {{ inhalt: HTMLElement, links: HTMLElement }} rahmen
 * @param {object} koop - Kopf der Kooperation
 * @param {{ stuecke: object[], bestaetigt: number }} daten
 * @param {{ onZurueck, ablegen: (videoId, postId, file) => Promise<object>, speichern: (body) => Promise<object> }} opts
 *   speichern lädt nach Erfolg die Kooperation neu (Zahl am Tab), sonst { fehler }
 * @returns {() => void} Aufräumen
 */
export function renderInsights(rahmen, koop, daten, opts) {
  const { inhalt: ziel, links } = rahmen;
  const stand = daten;
  let drawerZu = () => {};
  let menueWeg = () => {};
  links.innerHTML = '';
  ziel.innerHTML = `
    <article class="cdash-seite cdash-seite--band">
      ${kooperationsKopfHtml(koop)}
      <section class="cdash-abschnitt cdash-insights" data-insights></section>
    </article>`;
  ziel.querySelector('[data-zurueck]').addEventListener('click', opts.onZurueck);
  const bereich = ziel.querySelector('[data-insights]');

  const bearbeiten = (zeile) => {
    drawerZu = oeffneBearbeiten(zeile, {
      ablegen: (postId, file) => opts.ablegen(zeile.id, postId, file),
      speichern: async (body) => {
        const antwort = await opts.speichern(body);
        return antwort?.fehler ? antwort : {};
      },
    });
  };

  const menue = (knopf, zeile) => {
    menueWeg();
    const el = bereich.querySelector('[data-menue]');
    openFloatingMenu({
      el,
      anchor: knopf,
      wrap: bereich,
      items: [zeile.bearbeitbar
        ? { id: 'bearbeiten', label: 'Bearbeiten', icon: 'pencil-square' }
        : { id: 'bearbeiten', label: 'Bearbeiten', icon: 'pencil-square', layout: 'icon-label-sub', subtext: GESPERRT }],
      onSelect: () => bearbeiten(zeile),
    });
    if (!zeile.bearbeitbar) el.querySelector('[data-id="bearbeiten"]').disabled = true;
    const aussen = (e) => { if (!el.contains(e.target) && e.target !== knopf) el.hidden = true; };
    const taste = (e) => { if (e.key === 'Escape') el.hidden = true; };
    document.addEventListener('click', aussen, true);
    document.addEventListener('keydown', taste);
    menueWeg = () => {
      document.removeEventListener('click', aussen, true);
      document.removeEventListener('keydown', taste);
    };
  };

  function zeichne() {
    menueWeg();
    bereich.innerHTML = seiteHtml(stand);
    bereich.querySelectorAll('[data-stueck]').forEach((tr) => {
      const zeile = stand.stuecke.find((z) => z.id === tr.dataset.stueck);
      tr.querySelector('[data-mehr]').addEventListener('click', (e) => menue(e.currentTarget, zeile));
    });
  }

  zeichne();
  return () => { menueWeg(); drawerZu(); };
}
