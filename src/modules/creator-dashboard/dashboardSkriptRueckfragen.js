// dashboardSkriptRueckfragen.js
// Kooperation · Skripte, Seitenspalte „Rückfragen“ (Paper 04 · Skripte · Offen / Rückfrage schreiben /
// Stelle im Skript): Verlauf, Eingabe, Senden erst mit Text. Markierter Text im Skript wird als Zitat
// über der Eingabe gezeigt (mit X zum Entfernen), ein Klick auf eine Rückfrage mit Zitat hebt die
// Stelle im Skript hervor.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { datumKurz } from './dashboardUebersicht.js';
import { findeStelle, hebeHervor, markierteStelle, zeigeStelle } from './dashboardSkriptStelle.js';

const HINWEIS = 'Markier eine Stelle im Text, um dazu eine Rückfrage zu stellen.';

export function initialen(name) {
  const teile = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!teile.length) return '?';
  return (teile[0][0] + (teile.length > 1 ? teile[teile.length - 1][0] : '')).toUpperCase();
}

function eintragHtml({ kuerzel, name, am, text, zitat }) {
  return `
    <div class="cdash-frage__eintrag">
      <span class="cdash-frage__avatar">${escapeHtml(kuerzel)}</span>
      <div class="cdash-frage__rumpf">
        <div class="cdash-frage__meta">
          <span class="cdash-frage__name">${escapeHtml(name)}</span>
          <span class="cdash-frage__datum">${escapeHtml(datumKurz(am))}</span>
        </div>
        ${zitat ? `<span class="cdash-frage__zitat">„${escapeHtml(zitat)}“</span>` : ''}
        <p class="cdash-frage__text">${escapeHtml(text)}</p>
      </div>
    </div>`;
}

function threadHtml(r, ichName) {
  const eigen = !r.name || r.name === ichName;
  return `
    <div class="cdash-frage${r.zitat ? ' is-stelle' : ''}${r.erledigt ? ' is-erledigt' : ''}" data-frage="${escapeHtml(r.id)}"
      ${r.zitat ? 'role="button" tabindex="0" title="Stelle im Skript zeigen"' : ''}>
      ${eintragHtml({ kuerzel: initialen(r.name || ichName), name: eigen ? 'Du' : r.name, am: r.am, text: r.text, zitat: r.zitat })}
      ${r.antworten.map((a) => eintragHtml({ kuerzel: 'LB', name: a.name, am: a.am, text: a.text })).join('')}
    </div>`;
}

export function verlaufHtml(rueckfragen, ichName) {
  return rueckfragen.map((r) => threadHtml(r, ichName)).join('');
}

export function rueckfragenHtml(rueckfragen, ichName) {
  return `
    <aside class="cdash-fragen">
      <h3 class="cdash-fragen__titel">Rückfragen</h3>
      <div class="cdash-fragen__verlauf" data-verlauf>${verlaufHtml(rueckfragen, ichName)}</div>
      <div class="cdash-fragen__trenner"${rueckfragen.length ? '' : ' hidden'} data-trenner></div>
      <div class="cdash-fragen__eingabe">
        <div class="cdash-fragen__stelle" data-stelle>${stelleHtml(null)}</div>
        <textarea class="cdash-fragen__feld" rows="3" maxlength="2000" placeholder="Rückfrage an das Team" data-feld></textarea>
        <div class="cdash-fragen__fuss">
          <span class="cdash-fragen__info" data-info>Nur das Team sieht deine Rückfragen.</span>
          <button type="button" class="mdc-btn mdc-btn--sm" data-senden disabled>${icon('arrow-up', { size: 16 })}<span>Senden</span></button>
        </div>
      </div>
    </aside>`;
}

function stelleHtml(stelle) {
  if (!stelle) {
    return `<span class="cdash-fragen__hinweis">${icon('chat-bubble-left', { size: 14 })}<span>${HINWEIS}</span></span>`;
  }
  return `
    <div class="cdash-fragen__zitat">
      <span class="cdash-fragen__zitat-text">„${escapeHtml(stelle.zitat)}“</span>
      <button type="button" class="cdash-fragen__weg" data-stelle-weg aria-label="Stelle entfernen" title="Stelle entfernen">${icon('x-mark', { size: 14 })}</button>
    </div>`;
}

/**
 * @param {HTMLElement} panel - .cdash-fragen
 * @param {HTMLElement} lesen - Lese-Karte des Skripts
 * @param {{ rueckfragen: object[], ichName: string, senden: (body) => Promise<{ rueckfragen?: object[], fehler?: string }> }} opts
 * @returns {() => void} Aufräumen (Hervorhebung entfernen)
 */
export function bindeRueckfragen(panel, lesen, { rueckfragen, ichName, senden }) {
  let liste = rueckfragen;
  let stelle = null;
  let aktiv = null;
  const feld = panel.querySelector('[data-feld]');
  const knopf = panel.querySelector('[data-senden]');
  const info = panel.querySelector('[data-info]');
  const stelleEl = panel.querySelector('[data-stelle]');
  const verlauf = panel.querySelector('[data-verlauf]');

  const zeigeAktiv = (id) => {
    aktiv = id;
    verlauf.querySelectorAll('[data-frage]').forEach((el) => el.classList.toggle('is-aktiv', el.dataset.frage === id));
  };
  const setzeStelle = (neu) => {
    stelle = neu;
    stelleEl.innerHTML = stelleHtml(stelle);
    hebeHervor(stelle?.range || null);
    if (stelle) zeigeAktiv(null);
  };
  const pruefeKnopf = () => { knopf.disabled = !feld.value.trim(); };

  const beiMarkierung = () => {
    const neu = markierteStelle(lesen);
    if (neu) setzeStelle(neu);
  };
  lesen.addEventListener('mouseup', beiMarkierung);
  lesen.addEventListener('keyup', (e) => { if (e.shiftKey) beiMarkierung(); });

  stelleEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-stelle-weg]')) setzeStelle(null);
  });

  const oeffneStelle = (id) => {
    const r = liste.find((x) => x.id === id);
    if (!r?.zitat) return;
    if (aktiv === id) {
      zeigeAktiv(null);
      hebeHervor(stelle?.range || null);
      return;
    }
    const range = findeStelle(lesen, r);
    zeigeAktiv(id);
    hebeHervor(range);
    if (range) zeigeStelle(range);
  };
  verlauf.addEventListener('click', (e) => {
    const el = e.target.closest('[data-frage].is-stelle');
    if (el) oeffneStelle(el.dataset.frage);
  });
  verlauf.addEventListener('keydown', (e) => {
    const el = e.target.closest('[data-frage].is-stelle');
    if (el && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      oeffneStelle(el.dataset.frage);
    }
  });

  feld.addEventListener('input', pruefeKnopf);
  knopf.addEventListener('click', async () => {
    const text = feld.value.trim();
    if (!text) return;
    knopf.disabled = true;
    feld.disabled = true;
    info.classList.remove('is-fehler');
    info.textContent = 'Wird gesendet …';
    const antwort = await senden({ text, zitat: stelle?.zitat || null, sektion: stelle?.sektion || null, istVisuell: Boolean(stelle?.istVisuell) });
    feld.disabled = false;
    if (antwort?.rueckfragen) {
      liste = antwort.rueckfragen;
      verlauf.innerHTML = verlaufHtml(liste, ichName);
      panel.querySelector('[data-trenner]').hidden = !liste.length;
      feld.value = '';
      setzeStelle(null);
      info.textContent = 'Nur das Team sieht deine Rückfragen.';
    } else {
      info.classList.add('is-fehler');
      info.textContent = antwort?.fehler || 'Die Rückfrage konnte nicht gesendet werden.';
    }
    pruefeKnopf();
  });

  return () => hebeHervor(null);
}
