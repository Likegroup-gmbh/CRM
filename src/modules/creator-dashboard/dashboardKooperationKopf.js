// dashboardKooperationKopf.js
// Kopf jeder Kooperations-Seite (Paper: Band / Kopf): zurück zu allen Kooperationen, Kicker
// „Unternehmen · Creator“, Titel. Dazu die Tabs der Kooperation als Segment in der Kopfleiste,
// mit Zähler, wo der Creator dran ist.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';

/** @param {{ key: string, label: string, zahl: number }[]} tabs */
export function kooperationsNav(tabs, aktiv) {
  return (tabs || []).map((t) => `
    <button type="button" class="cdash-nav__tab${t.key === aktiv ? ' is-aktiv' : ''}" data-tab="${escapeHtml(t.key)}"${t.key === aktiv ? ' aria-current="page"' : ''}>
      ${escapeHtml(t.label)}${t.zahl > 0 ? `<span class="cdash-nav__zahl">${t.zahl}</span>` : ''}
    </button>`).join('');
}

/** Gibt es den Tab für diese Kooperation? Sonst Briefing. */
export function gueltigerTab(tabs, wunsch) {
  return (tabs || []).some((t) => t.key === wunsch) ? wunsch : 'briefing';
}

export function kooperationsKopfHtml(koop, { aktion = '' } = {}) {
  const kicker = [koop.unternehmen, koop.creatorName].filter(Boolean).join(' · ');
  return `
    <div class="cdash-seite__kopf">
      <button type="button" class="cdash-zurueck" data-zurueck>${icon('chevron-left', { size: 14 })}Alle Kooperationen</button>
      ${kicker ? `<p class="cdash-seite__kicker">${escapeHtml(kicker)}</p>` : ''}
      <div class="cdash-seite__titelzeile">
        <h1 class="cdash-seite__titel">${escapeHtml(koop.titel)}</h1>
        ${aktion}
      </div>
    </div>`;
}
