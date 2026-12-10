// kampagneSicht.js
// Kampagnenseite: Tab-Leiste „Produktionen | Kalender | Auswertung“ unter dem Titel (Z3, Paper
// „Kampagne · 00 Übersicht“). Jede Sicht ist ein Tabpanel mit data-kampagne-sicht-pane, Kalender
// (kampagneKalender.js) und Auswertung (auswertungKampagne.js) laden erst beim ersten Einblenden.
// ?sicht= hält die Wahl in der URL. Die Auswertung sehen Team und Kunde (auswertungRolle.js).

import { createKampagnenAuswertung } from '../auswertung/auswertungKampagne.js';
import { darfAuswertungLesen } from '../auswertung/auswertungRolle.js';
import { createKampagneKalender } from './kampagneKalender.js';

const TAB_ATTR = 'data-kampagne-sicht-tab';
const BODY = '.kampagne-detail-body[data-kampagne-sicht]';
const STANDARD = 'produktionen';

function sichten() {
  return [
    { value: 'produktionen', label: 'Produktionen' },
    { value: 'kalender', label: 'Kalender' },
    ...(darfAuswertungLesen() ? [{ value: 'auswertung', label: 'Auswertung' }] : [])
  ];
}

export function kampagneSichtAusUrl(search = window.location.search) {
  const sicht = new URLSearchParams(search || '').get('sicht');
  return sichten().some(o => o.value === sicht) ? sicht : STANDARD;
}

/** Roving Tabindex: nur der aktive Tab liegt in der Tab-Reihenfolge, Pfeiltasten wechseln. */
export function renderKampagneSichtTabs(sicht) {
  const tabs = sichten().map(({ value, label }) => {
    const an = value === sicht;
    return `<button type="button" class="tab-button${an ? ' active' : ''}" role="tab" id="kampagne-sicht-tab-${value}"
      aria-selected="${an}" aria-controls="kampagne-sicht-${value}" tabindex="${an ? 0 : -1}" ${TAB_ATTR}="${value}">${label}</button>`;
  }).join('');
  return `<div class="tab-navigation kampagne-sicht-tabs" role="tablist" aria-label="Sichten der Kampagne">${tabs}</div>`;
}

/** Attribute eines Sicht-Panels, damit Tab und Panel sich gegenseitig benennen. */
export function sichtPaneAttrs(name, sicht) {
  return `id="kampagne-sicht-${name}" role="tabpanel" aria-labelledby="kampagne-sicht-tab-${name}" data-kampagne-sicht-pane="${name}"${sicht === name ? '' : ' hidden'}`;
}

/** Panels der Sichten Kalender und Auswertung, das Produktionen-Panel rendert der Aufrufer selbst. */
export function renderKampagneSichtPanes(sicht) {
  const pane = (name, klasse) => `<section class="${klasse}" ${sichtPaneAttrs(name, sicht)}></section>`;
  return `${pane('kalender', 'kampagne-kalender')}${darfAuswertungLesen() ? pane('auswertung', 'kampagne-auswertung') : ''}`;
}

function syncUrl(sicht) {
  if (!window.history?.replaceState) return;
  const url = new URL(window.location.href);
  if (sicht === STANDARD) url.searchParams.delete('sicht');
  else url.searchParams.set('sicht', sicht);
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

function erzeuge(detail, sicht, pane) {
  if (sicht === 'kalender') {
    return createKampagneKalender(pane, {
      kampagneId: detail.kampagneId,
      produktionen: detail.produktionen || [],
      team: !!window.canFeature?.('videoTeamSicht')
    });
  }
  if (sicht === 'auswertung') return createKampagnenAuswertung(pane, { kampagneId: detail.kampagneId });
  return null;
}

function markiereTabs(leiste, sicht) {
  leiste?.querySelectorAll(`[${TAB_ATTR}]`).forEach((tab) => {
    const an = tab.getAttribute(TAB_ATTR) === sicht;
    tab.classList.toggle('active', an);
    tab.setAttribute('aria-selected', String(an));
    tab.tabIndex = an ? 0 : -1;
  });
}

function naechsterTab(tabs, i, key) {
  if (key === 'ArrowRight') return tabs[(i + 1) % tabs.length];
  if (key === 'ArrowLeft') return tabs[(i - 1 + tabs.length) % tabs.length];
  if (key === 'Home') return tabs[0];
  if (key === 'End') return tabs[tabs.length - 1];
  return null;
}

/**
 * Nach dem Rendern der Kampagnenseite binden. Räumt sich mit `signal` (Teardown der Seite) ab.
 * @param {object} detail - KampagneDetail
 * @param {AbortSignal} signal
 */
export function bindKampagneSicht(detail, signal) {
  const body = document.querySelector(BODY);
  if (detail.mode !== 'overview' || !body) return;
  const leiste = body.querySelector('.kampagne-sicht-tabs');
  const controller = new Map();
  let aktiv = body.dataset.kampagneSicht;

  const zeige = (sicht) => {
    if (sicht !== aktiv) controller.get(aktiv)?.hide();
    aktiv = sicht;
    body.dataset.kampagneSicht = sicht;
    markiereTabs(leiste, sicht);
    body.querySelectorAll('[data-kampagne-sicht-pane]').forEach((p) => {
      p.hidden = p.dataset.kampagneSichtPane !== sicht;
    });
    syncUrl(sicht);
    const pane = body.querySelector(`[data-kampagne-sicht-pane="${sicht}"]`);
    if (!pane) return;
    if (!controller.has(sicht)) controller.set(sicht, erzeuge(detail, sicht, pane));
    controller.get(sicht)?.show();
  };

  leiste?.addEventListener('click', (e) => {
    const tab = e.target.closest?.(`[${TAB_ATTR}]`);
    if (tab && tab.getAttribute(TAB_ATTR) !== aktiv) zeige(tab.getAttribute(TAB_ATTR));
  }, { signal });
  leiste?.addEventListener('keydown', (e) => {
    const tabs = [...leiste.querySelectorAll(`[${TAB_ATTR}]`)];
    const ziel = naechsterTab(tabs, tabs.indexOf(e.target), e.key);
    if (!ziel) return;
    e.preventDefault();
    ziel.focus();
    zeige(ziel.getAttribute(TAB_ATTR));
  }, { signal });

  signal.addEventListener('abort', () => {
    controller.forEach(c => c?.destroy());
    controller.clear();
  }, { once: true });

  if (aktiv !== STANDARD) zeige(aktiv);
}
