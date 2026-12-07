// kampagneSicht.js
// Kampagnenseite: Umschalter „Produktionen | Kalender | Auswertung“ im Seitenkopf. Jede Sicht ist ein
// Pane mit data-kampagne-sicht-pane, Kalender (kampagneKalender.js) und Auswertung
// (auswertungKampagne.js) laden erst beim ersten Einblenden. ?sicht= hält die Wahl in der URL.
// Die Auswertung sieht nur das Team; die Kachel „Live-Performance“ öffnet sie.

import { bindSegmentSwitches, moveSegmentThumb, renderSegmentSwitch, setSegmentValue } from '../../core/components/SegmentSwitch.js';
import { createKampagnenAuswertung } from '../auswertung/auswertungKampagne.js';
import { zeigtAuswertung } from '../auswertung/auswertungPane.js';
import { createKampagneKalender } from './kampagneKalender.js';

const SICHT_ATTR = 'data-kampagne-sicht-seg';
const BODY = '.kampagne-detail-body[data-kampagne-sicht]';
const STANDARD = 'produktionen';

function sichten() {
  return [
    { value: 'produktionen', label: 'Produktionen' },
    { value: 'kalender', label: 'Kalender' },
    ...(zeigtAuswertung() ? [{ value: 'auswertung', label: 'Auswertung' }] : [])
  ];
}

export function kampagneSichtAusUrl(search = window.location.search) {
  const sicht = new URLSearchParams(search || '').get('sicht');
  return sichten().some(o => o.value === sicht) ? sicht : STANDARD;
}

export function renderKampagneSichtSchalter(sicht) {
  return renderSegmentSwitch({ id: 'sicht', options: sichten(), value: sicht, attr: SICHT_ATTR });
}

/** Panes der Sichten Kalender und Auswertung, die Produktionsliste rendert der Aufrufer selbst. */
export function renderKampagneSichtPanes(sicht) {
  const pane = (name, klasse) => `<div class="${klasse}" data-kampagne-sicht-pane="${name}"${sicht === name ? '' : ' hidden'}></div>`;
  return `${pane('kalender', 'kampagne-kalender')}${zeigtAuswertung() ? pane('auswertung', 'kampagne-auswertung') : ''}`;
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

/**
 * Nach dem Rendern der Kampagnenseite binden. Räumt sich mit `signal` (Teardown der Seite) ab.
 * @param {object} detail - KampagneDetail
 * @param {AbortSignal} signal
 */
export function bindKampagneSicht(detail, signal) {
  const body = document.querySelector(BODY);
  if (detail.mode !== 'overview' || !body) return;
  const controller = new Map();
  let aktiv = body.dataset.kampagneSicht;

  const zeige = (sicht) => {
    if (sicht !== aktiv) controller.get(aktiv)?.hide();
    aktiv = sicht;
    body.dataset.kampagneSicht = sicht;
    body.querySelectorAll('[data-kampagne-sicht-pane]').forEach((p) => {
      p.hidden = p.dataset.kampagneSichtPane !== sicht;
    });
    syncUrl(sicht);
    const pane = body.querySelector(`[data-kampagne-sicht-pane="${sicht}"]`);
    if (!pane) return;
    if (!controller.has(sicht)) controller.set(sicht, erzeuge(detail, sicht, pane));
    controller.get(sicht)?.show();
  };

  const loeseSchalter = bindSegmentSwitches(body.querySelector('.page-header-right'), (_id, sicht) => zeige(sicht), { attr: SICHT_ATTR });

  // Kachel „Live-Performance“: Umschalter mitziehen und zur Auswertung scrollen
  const oeffneAuswertung = () => {
    const gruppe = body.querySelector(`[${SICHT_ATTR}]`);
    if (setSegmentValue(gruppe, 'auswertung', { attr: SICHT_ATTR })) moveSegmentThumb(gruppe);
    zeige('auswertung');
    body.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const kachel = (e) => zeigtAuswertung() && e.target.closest?.('[data-auswertung-oeffnen]');
  document.addEventListener('click', (e) => { if (kachel(e)) oeffneAuswertung(); }, { signal });
  document.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || !kachel(e)) return;
    e.preventDefault();
    oeffneAuswertung();
  }, { signal });

  signal.addEventListener('abort', () => {
    controller.forEach(c => c?.destroy());
    controller.clear();
    loeseSchalter();
  }, { once: true });

  if (aktiv !== STANDARD) zeige(aktiv);
}
