// dashboardRahmen.js
// Seitengerüst des Creator-Dashboards wie in Paper (Creator-Dashboard · 01): Kopfzeile mit Logo,
// Mitte (Navigation), rechts Creator-Wahl (Management), Person und Abmelden; darunter drei Spalten
// (links Inhaltsverzeichnis, Mitte Inhalt, rechts frei) und die Fußzeile.

import logoUrl from '../../images/logo/like-base.svg';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';

export function initialen(name) {
  const teile = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!teile.length) return '?';
  return ((teile[0][0] || '') + (teile.length > 1 ? teile[teile.length - 1][0] : '')).toUpperCase();
}

function creatorWahl(zustand) {
  if (zustand.art !== 'management' || zustand.creator.length < 1) return '';
  const aktiv = zustand.creator.find(c => c.id === zustand.creatorId) || zustand.creator[0];
  const optionen = zustand.creator.map(c => `
    <button type="button" class="cdash-wahl__option${c.id === aktiv.id ? ' is-aktiv' : ''}" data-creator="${escapeHtml(c.id)}">
      <span class="cdash-avatar cdash-avatar--klein">${escapeHtml(initialen(c.name))}</span>
      <span>${escapeHtml(c.name)}</span>
    </button>`).join('');
  return `
    <div class="cdash-wahl" data-wahl>
      <button type="button" class="cdash-kopf__knopf" data-wahl-toggle aria-expanded="false">
        <span class="cdash-avatar cdash-avatar--klein">${escapeHtml(initialen(aktiv.name))}</span>
        <span>${escapeHtml(aktiv.name)}</span>
        ${icon('chevron-down', { size: 14 })}
      </button>
      <div class="cdash-wahl__panel" data-wahl-panel hidden>
        <p class="cdash-wahl__titel">Creator mit aktiver Zuordnung</p>
        ${optionen}
      </div>
    </div>`;
}

/** Person mit Menü: „Meine Daten“, beim Management die Daten des gewählten Creators. */
function personMenue(zustand) {
  return `
    <div class="cdash-wahl" data-wahl>
      <button type="button" class="cdash-kopf__knopf cdash-person" data-wahl-toggle aria-expanded="false" aria-haspopup="menu">
        <span class="cdash-avatar cdash-avatar--klein">${escapeHtml(initialen(zustand.name))}</span>
        <span class="cdash-person__name">${escapeHtml(zustand.name)}</span>
        ${icon('chevron-down', { size: 14 })}
      </button>
      <div class="cdash-wahl__panel" data-wahl-panel role="menu" hidden>
        <button type="button" role="menuitem" class="cdash-wahl__option" data-meine-daten>
          ${icon('user', { size: 16 })}<span>${escapeHtml(zustand.datenLabel || 'Meine Daten')}</span>
        </button>
      </div>
    </div>`;
}

function klappbar(wahl) {
  const panel = wahl.querySelector('[data-wahl-panel]');
  const toggle = wahl.querySelector('[data-wahl-toggle]');
  const zu = () => {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    document.removeEventListener('click', zu);
  };
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!panel.hidden) return zu();
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    document.addEventListener('click', zu);
  });
}

/**
 * Rendert das Gerüst und gibt die Einhängepunkte zurück.
 * @param {HTMLElement} root
 * @param {{ nav?: string, zustand?: object, mitPerson?: boolean }} opts
 */
export function renderRahmen(root, { nav = '', zustand = null, mitPerson = true } = {}) {
  const person = mitPerson && zustand ? `
    ${creatorWahl(zustand)}
    ${personMenue(zustand)}
    <button type="button" class="cdash-kopf__icon" data-abmelden title="Abmelden" aria-label="Abmelden">
      ${icon('arrow-left-on-rectangle', { size: 16 })}
    </button>` : '';

  root.innerHTML = `
    <div class="cdash">
      <div class="cdash__panel">
        <header class="cdash-kopf">
          <div class="cdash-kopf__links">
            <img src="${logoUrl}" alt="LikeBase" class="cdash-kopf__logo">
            <span class="cdash-kopf__produkt">Creator-Dashboard</span>
          </div>
          <nav class="cdash-kopf__mitte" data-nav>${nav}</nav>
          <div class="cdash-kopf__rechts">${person}</div>
        </header>
        <div class="cdash-raster">
          <aside class="cdash-raster__links" data-links></aside>
          <main class="cdash-raster__mitte" data-inhalt></main>
          <div class="cdash-raster__rechts"></div>
        </div>
        <footer class="cdash-fuss">
          <span>© ${new Date().getFullYear()} LikeBase</span>
          <span class="cdash-fuss__links">
            <a href="https://likegroup.de/datenschutz" target="_blank" rel="noopener noreferrer">Datenschutz</a>
            <a href="https://likegroup.de/impressum" target="_blank" rel="noopener noreferrer">Impressum</a>
          </span>
        </footer>
      </div>
    </div>`;

  root.querySelectorAll('[data-wahl]').forEach(klappbar);

  return {
    inhalt: root.querySelector('[data-inhalt]'),
    links: root.querySelector('[data-links]'),
    nav: root.querySelector('[data-nav]'),
    abmelden: root.querySelector('[data-abmelden]'),
    meineDaten: root.querySelector('[data-meine-daten]'),
    creatorKnoepfe: Array.from(root.querySelectorAll('[data-creator]'))
  };
}

/** Zentrierter Zustand: Icon, Titel, Text (Leer, Fehler, Laden). */
export function zustandHtml({ iconKey = 'folder-open', titel, text = '' }) {
  return `
    <div class="cdash-zustand">
      <span class="cdash-zustand__icon">${icon(iconKey, { size: 16 })}</span>
      <h2 class="cdash-zustand__titel">${escapeHtml(titel)}</h2>
      ${text ? `<p class="cdash-zustand__text">${escapeHtml(text)}</p>` : ''}
    </div>`;
}
