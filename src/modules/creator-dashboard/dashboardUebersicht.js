// dashboardUebersicht.js
// Übersicht "Deine Kooperationen" (Paper: Creator-Dashboard · 01).
// Spalten dieser ersten Ausbaustufe: Kooperation, Lieferart, Content-Abgabe.
// "Du bist dran", Content-Stücke und "Deine Aufgabe" folgen mit Vertrag und Upload.

import { escapeHtml } from '../../core/format.js';
import { initialen, zustandHtml } from './dashboardRahmen.js';

const LIEFERART_UGC = {
  fertig_geschnitten: 'Fertiges Video',
  raw_cut: 'Raw Cut',
  rohmaterial: 'Rohmaterial'
};

export function lieferartLabel(vertragTyp, lieferart) {
  if (vertragTyp === 'UGC') return LIEFERART_UGC[lieferart] || null;
  if (vertragTyp === 'Influencer Kooperation') return 'Fertiges Video';
  return null;
}

export function datumKurz(wert) {
  if (!wert) return '';
  const d = new Date(String(wert).length === 10 ? `${wert}T00:00:00` : wert);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function teileKooperationen(liste = []) {
  return {
    laufend: liste.filter(k => !k.abgeschlossen),
    abgeschlossen: liste.filter(k => k.abgeschlossen)
  };
}

function zeileHtml(k) {
  const lieferart = lieferartLabel(k.vertragTyp, k.lieferart);
  const avatarText = initialen(k.unternehmen || k.titel);
  return `
    <tr class="cdash-tabelle__zeile" data-koop="${escapeHtml(k.id)}" tabindex="0">
      <td>
        <span class="cdash-koop">
          <span class="cdash-avatar">${escapeHtml(avatarText)}</span>
          <span class="cdash-koop__text">
            <span class="cdash-koop__titel">${escapeHtml(k.titel)}</span>
            ${k.unternehmen ? `<span class="cdash-koop__firma">${escapeHtml(k.unternehmen)}</span>` : ''}
          </span>
        </span>
      </td>
      <td>${lieferart ? `<span class="cdash-tag">${escapeHtml(lieferart)}</span>` : '<span class="cdash-leer">–</span>'}</td>
      <td>${k.contentAbgabe ? escapeHtml(datumKurz(k.contentAbgabe)) : '<span class="cdash-leer">noch offen</span>'}</td>
    </tr>`;
}

function tabelleHtml(liste, leer) {
  if (!liste.length) return zustandHtml(leer);
  return `
    <div class="cdash-tabelle__huelle">
      <table class="cdash-tabelle">
        <thead>
          <tr><th>Kooperation</th><th>Lieferart</th><th>Content-Abgabe</th></tr>
        </thead>
        <tbody>${liste.map(zeileHtml).join('')}</tbody>
      </table>
    </div>`;
}

const LEER = {
  laufend: {
    titel: 'Noch keine Kooperation freigeschaltet',
    text: 'Sobald das LikeGroup-Team eine Kooperation für dich freischaltet, findest du sie hier mit Briefing, Vertrag und Upload.'
  },
  abgeschlossen: {
    titel: 'Noch keine abgeschlossene Kooperation',
    text: 'Hier erscheinen Kooperationen, deren Rechnung bezahlt ist.'
  }
};

/**
 * @param {HTMLElement} ziel
 * @param {object} daten - Antwort der Aktion `uebersicht`
 * @param {{ tab: 'laufend'|'abgeschlossen', onTab: Function, onOeffnen: Function }} opts
 */
export function renderUebersicht(ziel, daten, { tab = 'laufend', onTab, onOeffnen }) {
  const teile = teileKooperationen(daten.kooperationen);
  const aktiverCreator = daten.creator?.find(c => c.id === daten.aktiverCreator);
  const kicker = daten.art === 'management' ? daten.name : 'Deine Kooperationen';
  const titel = daten.art === 'management'
    ? (aktiverCreator?.name || 'Keine Creator zugeordnet')
    : `Willkommen ${daten.name}`;

  const tabKnopf = (id, label) => `
    <button type="button" class="cdash-tabs__tab${tab === id ? ' is-aktiv' : ''}" data-tab="${id}">
      ${label} <span class="cdash-tabs__zahl">${teile[id].length}</span>
    </button>`;

  ziel.innerHTML = `
    <section class="cdash-seite">
      <div class="cdash-seite__kopf">
        <p class="cdash-seite__kicker">${escapeHtml(kicker)}</p>
        <h1 class="cdash-seite__titel">${escapeHtml(titel)}</h1>
      </div>
      <div class="cdash-tabs" role="tablist">
        ${tabKnopf('laufend', 'Laufend')}
        ${tabKnopf('abgeschlossen', 'Abgeschlossen')}
      </div>
      ${tabelleHtml(teile[tab], LEER[tab])}
    </section>`;

  ziel.querySelectorAll('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => onTab(b.dataset.tab));
  });
  ziel.querySelectorAll('[data-koop]').forEach((zeile) => {
    const oeffnen = () => onOeffnen(zeile.dataset.koop);
    zeile.addEventListener('click', oeffnen);
    zeile.addEventListener('keydown', (e) => { if (e.key === 'Enter') oeffnen(); });
  });
}
