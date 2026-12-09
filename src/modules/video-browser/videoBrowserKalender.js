// videoBrowserKalender.js
// Kalender im Videos-Tab (dritte Darstellung, siehe CONTEXT.md "Kalender (Videos-Tab)"): derselbe Kalender
// wie die Sicht „Kalender“ der Kampagnenseite (kampagne/kampagneKalender.js), hier mit dem Umschalter
// „Umfang“ (gewählte Linie bzw. Produktion oder Gesamte Kampagne) rechts in der Leiste, der Textsuche des
// Tabs (`vb.suche`, videoBrowserSucheFeld.js) und dem Zustand in der URL des Tabs.
// Zustand am Controller (`vb`): kalender ({ umfang, modus, datum, dichte }), kal (der Kalender), kalEl.

import { bindSegmentSwitches, renderSegmentSwitch, syncSegmentThumbs } from '../../core/components/SegmentSwitch.js';
import { createKampagneKalender } from '../kampagne/kampagneKalender.js';
import { DEFAULT_KALENDER, EMPTY_SELECTION, kalenderFromSearch, selectionToSearch } from './videoBrowserSelection.js';

const UMFANG_ATTR = 'data-vb-kal-umfang-seg';

/**
 * Vor dem Gerüst: Einstellungen aus der URL.
 * @returns {boolean} true, wenn die URL den Kalender meint
 */
export function initKalenderState(vb) {
  const fromUrl = kalenderFromSearch(window.location.search);
  vb.kalender = fromUrl || { ...DEFAULT_KALENDER };
  vb.kal = null;
  return !!fromUrl;
}

export const kalenderSectionHtml = (vb) => `
  <section class="vb-kalender" data-vb-kalender aria-label="Kalender"${vb.view === 'kalender' ? '' : ' hidden'}></section>`;

/** Ohne Produktion (Kampagne ohne Linien-Kontext) gibt es nichts umzuschalten. */
const hatUmfang = (vb) => !!vb.detail?.produktionId;

/** `linieName` nur für den Titel des Kalender-PDF. */
function scope(vb) {
  const linieId = vb._linieId();
  return {
    umfang: hatUmfang(vb) ? vb.kalender.umfang : 'kampagne',
    produktionId: vb.detail.produktionId || null,
    linieId,
    linieName: linieId ? (vb.detail.linien || []).find(l => l.id === linieId)?.name || '' : ''
  };
}

/** Umschalter Umfang: bleibt als Element bestehen, der Kalender hängt ihn rechts in seine Leiste. */
function buildUmfang(vb) {
  if (!hatUmfang(vb)) return null;
  const el = document.createElement('div');
  el.className = 'vb-kalender__umfang';
  el.innerHTML = renderSegmentSwitch({
    id: 'umfang',
    options: [
      { value: 'auswahl', label: vb._linieId() ? 'Linie' : 'Produktion' },
      { value: 'kampagne', label: 'Gesamte Kampagne' }
    ],
    value: vb.kalender.umfang,
    attr: UMFANG_ATTR
  });
  vb.cleanups.push(bindSegmentSwitches(el, (_id, umfang) => {
    vb.kalender = { ...vb.kalender, umfang };
    vb.kal?.aktualisiere();
    vb._syncUrl();
  }, { attr: UMFANG_ATTR }));
  return el;
}

/** Klick auf eine Karte: Videos dieser Produktion im Ordner, Videos anderer Produktionen in deren Videos-Tab. */
function oeffne(vb, e) {
  const sel = { ...EMPTY_SELECTION, kooperationId: e.kooperationId, videoId: e.id };
  if (vb.tree.kooperationen.some(k => k.id === e.kooperationId)) {
    vb._openInFolder(sel);
    return;
  }
  if (e.produktion.id) window.navigateTo(`/produktion/${e.produktion.id}${selectionToSearch('?tab=videos', sel)}`);
}

/** Nach dem Gerüst, nach createMotion. */
export function mountKalender(vb) {
  vb.kalEl = vb.root.querySelector('[data-vb-kalender]');
  vb.kalUmfangEl = buildUmfang(vb);
  const { modus, datum, dichte } = vb.kalender;
  vb.kal = createKampagneKalender(vb.kalEl, {
    kampagneId: vb.detail.kampagneId,
    team: vb.team,
    suche: false,
    start: { modus, datum, dichte },
    scope: () => scope(vb),
    rechtsEl: vb.kalUmfangEl,
    onState: (state) => {
      vb.kalender = { ...vb.kalender, ...state };
      vb._syncUrl();
    },
    oeffne: (e) => oeffne(vb, e)
  });
  if (vb.view === 'kalender') showKalender(vb);
}

/** Einblenden (videoBrowserView.setView hat `vb.view` schon gesetzt). Lädt jedes Mal frisch nach. */
export function showKalender(vb) {
  vb.kalEl.hidden = false;
  vb.kal.setSuche(vb.suche);
  vb.kal.show();
  syncSegmentThumbs(vb.kalUmfangEl, { attr: UMFANG_ATTR });
}

export function hideKalender(vb) {
  vb.kalEl.hidden = true;
  vb.kal?.hide();
}

/** Suche des Tabs geändert. */
export function renderKalender(vb) {
  vb.kal?.setSuche(vb.suche);
}

/** Neu laden (Live-Update, Daten des Tabs neu geladen). */
export function reloadKalender(vb) {
  return vb.kal?.reload();
}

export function destroyKalender(vb) {
  vb.kal?.destroy();
  vb.kal = null;
}

/** Klicks im Kalender bindet der Kalender selbst. Alles in der Section gehört ihm, nicht dem Showcase. */
export function onKalenderClick(vb, e) {
  return !!vb.kalEl?.contains(e.target);
}
