// dashboardKonzepte.js
// Kooperation · Konzepte (Paper 04 · Konzepte · Tabelle / Leer): eingereichte Ideen mit Zustand,
// Content-Stück und Rückmeldung des Teams. „Konzept einreichen“ und „Ansehen“ öffnen den Drawer
// (dashboardKonzeptDrawer.js).

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { openFloatingMenu } from '../../core/components/FloatingMenu.js';
import { kooperationsKopfHtml } from './dashboardKooperationKopf.js';
import { abschnittKopfHtml } from './dashboardRohmaterial.js';
import { datumKurz } from './dashboardUebersicht.js';
import { EINLEITUNG, ZUSTAND } from './dashboardKonzepteModell.js';
import { oeffneAnsicht, oeffneEinreichen } from './dashboardKonzeptDrawer.js';

const STRICH = '<span class="cdash-ktabelle__leer">–</span>';

function einreichenKnopf(einreichen) {
  if (!einreichen?.moeglich) return '';
  return `<button type="button" class="mdc-btn mdc-btn--sm" data-einreichen>${icon('plus', { size: 14 })}<span>Konzept einreichen</span></button>`;
}

const gesperrtHtml = (einreichen) => (einreichen?.grund
  ? `<p class="cdash-konzepte__hinweis">${escapeHtml(einreichen.grund)}</p>`
  : '');

function leerHtml(einreichen) {
  return `
    <div class="cdash-zustand cdash-konzepte__leer">
      <span class="cdash-zustand__icon">${icon('light-bulb', { size: 16 })}</span>
      <h2 class="cdash-zustand__titel">Noch keine Konzepte</h2>
      <p class="cdash-zustand__text">${escapeHtml(einreichen?.moeglich ? EINLEITUNG : einreichen?.grund || EINLEITUNG)}</p>
      ${einreichenKnopf(einreichen)}
    </div>`;
}

function zeileHtml(k) {
  const zustand = ZUSTAND[k.zustand] || ZUSTAND.eingereicht;
  return `
    <tr data-konzept="${escapeHtml(k.id)}">
      <td class="cdash-vtab__zelle is-konzept">
        <span class="cdash-vtab__titel">${escapeHtml(k.titel)}</span>
        ${k.kurz ? `<span class="cdash-ktabelle__kurz">${escapeHtml(k.kurz)}</span>` : ''}
      </td>
      <td class="cdash-vtab__zelle is-status"><span class="cdash-tag ${zustand.klasse}">${zustand.label}</span></td>
      <td class="cdash-vtab__zelle is-datum">${escapeHtml(datumKurz(k.am))}</td>
      <td class="cdash-vtab__zelle is-stueck">${escapeHtml(k.contentStueck || 'Kein Stück gewählt')}</td>
      <td class="cdash-vtab__zelle is-rueckmeldung">${k.rueckmeldung ? `<span class="cdash-ktabelle__rueckmeldung">${escapeHtml(k.rueckmeldung)}</span>` : STRICH}</td>
      <td class="cdash-vtab__zelle is-aktionen">
        <button type="button" class="cdash-ktabelle__mehr" data-mehr aria-label="Mehr" aria-haspopup="menu">${icon('ellipsis-horizontal', { size: 16 })}</button>
      </td>
    </tr>`;
}

function listeHtml(konzepte, einreichen) {
  return `
    <div class="cdash-konzepte__kopf">
      ${abschnittKopfHtml('Deine Konzepte', EINLEITUNG)}
      ${einreichenKnopf(einreichen)}
    </div>
    ${einreichen?.moeglich ? '' : gesperrtHtml(einreichen)}
    <div class="cdash-vtab cdash-ktabelle">
      <table class="cdash-vtab__tabelle">
        <thead><tr>
          <th class="cdash-vtab__kopf is-konzept">Konzept</th>
          <th class="cdash-vtab__kopf is-status">Status</th>
          <th class="cdash-vtab__kopf is-datum">Datum</th>
          <th class="cdash-vtab__kopf is-stueck">Content-Stück</th>
          <th class="cdash-vtab__kopf is-rueckmeldung">Rückmeldung</th>
          <th class="cdash-vtab__kopf is-aktionen">Aktionen</th>
        </tr></thead>
        <tbody>${konzepte.map(zeileHtml).join('')}</tbody>
      </table>
    </div>
    <div class="crm-fmenu crm-fmenu--sm" data-menue hidden role="menu"></div>`;
}

/**
 * @param {{ inhalt: HTMLElement, links: HTMLElement }} rahmen
 * @param {object} koop - Kopf der Kooperation
 * @param {{ konzepte: object[], einreichen: { moeglich, grund }, contentStuecke: object[], marke: string|null }} daten
 * @param {{ onZurueck, senden: (formData) => Promise<object> }} opts - senden liefert die neue Antwort oder { fehler }
 * @returns {() => void} Aufräumen
 */
export function renderKonzepte(rahmen, koop, daten, opts) {
  const { inhalt: ziel, links } = rahmen;
  let stand = daten;
  let drawerZu = () => {};
  let menueWeg = () => {};
  links.innerHTML = '';
  ziel.innerHTML = `
    <article class="cdash-seite cdash-seite--band">
      ${kooperationsKopfHtml(koop)}
      <section class="cdash-abschnitt cdash-konzepte" data-konzepte></section>
    </article>`;
  ziel.querySelector('[data-zurueck]').addEventListener('click', opts.onZurueck);
  const bereich = ziel.querySelector('[data-konzepte]');

  const einreichen = () => {
    drawerZu = oeffneEinreichen({
      marke: stand.marke,
      contentStuecke: stand.contentStuecke,
      senden: async (formData) => {
        const antwort = await opts.senden(formData);
        if (antwort?.fehler) return antwort;
        stand = antwort;
        zeichne();
        return {};
      },
    });
  };

  const menue = (knopf, konzept) => {
    menueWeg();
    const el = bereich.querySelector('[data-menue]');
    openFloatingMenu({
      el,
      anchor: knopf,
      wrap: bereich,
      items: [{ id: 'ansehen', label: 'Ansehen', icon: 'eye' }],
      onSelect: () => { drawerZu = oeffneAnsicht(konzept, stand.marke); },
    });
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
    const konzepte = stand.konzepte || [];
    bereich.innerHTML = konzepte.length ? listeHtml(konzepte, stand.einreichen) : leerHtml(stand.einreichen);
    bereich.querySelectorAll('[data-einreichen]').forEach((b) => b.addEventListener('click', einreichen));
    bereich.querySelectorAll('[data-konzept]').forEach((zeile) => {
      const konzept = konzepte.find((k) => k.id === zeile.dataset.konzept);
      zeile.querySelector('[data-mehr]').addEventListener('click', (e) => menue(e.currentTarget, konzept));
    });
  }

  zeichne();
  return () => { menueWeg(); drawerZu(); };
}
