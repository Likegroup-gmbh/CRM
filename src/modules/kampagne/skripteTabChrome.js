// Seitenaktionen des Skripte-Tabs in der Topbar: Teilen (Skript-Paket, zentrales Dropdown) und
// "Als PDF" (mehrere Skripte je Creator in einer PDF). Beides nur intern.

import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { renderSkripteTeilenKnopf } from '../skripte/skriptPaketTeilen.js';

function kampagneName(detail) {
  const k = detail?.kampagneData || {};
  return k.kampagnenname || k.eigener_name || '';
}

export function skripteChromeExtrasHtml(detail) {
  if (!window.isInternal?.()) return '';
  const teilen = window.canEdit?.('skripte') && detail?.kampagneId
    ? renderSkripteTeilenKnopf({ kampagneId: detail.kampagneId, kampagneName: kampagneName(detail) })
    : '';
  const pdf = renderSeitenButton({ icon: 'herunterladen', label: 'Als PDF', title: 'Skripte je Creator als PDF', attrs: { 'data-skripte-pdf': '' } });
  return `${teilen}${pdf}`;
}

/** @returns {boolean} true, wenn der Klick einer dieser Buttons war */
export function handleSkripteChromeClick(e, detail) {
  const btn = e.target.closest('[data-skripte-pdf]');
  if (!btn) return false;
  e.preventDefault();
  void import('../skripte/SkriptPdfAuswahlDrawer.js').then(({ skriptPdfAuswahlDrawer }) => skriptPdfAuswahlDrawer.open({
    kampagneId: detail.kampagneId,
    produktionId: detail.produktionId || null,
    scopeName: (detail.produktionId && detail.lineTitle) || kampagneName(detail)
  }));
  return true;
}
