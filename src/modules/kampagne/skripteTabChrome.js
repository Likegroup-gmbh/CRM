// Seitenaktionen des Skripte-Tabs in der Topbar: Teilen (Skript-Paket) und
// "Als PDF" (mehrere Skripte je Creator in einer PDF). Beides nur intern.

import { renderSeitenButton } from '../../core/components/SeitenButton.js';

export function skripteChromeExtrasHtml() {
  if (!window.isInternal?.()) return '';
  const teilen = window.canEdit?.('skripte')
    ? renderSeitenButton({ icon: 'teilen', label: 'Teilen', title: 'Skripte teilen', attrs: { 'data-skripte-teilen': '' } })
    : '';
  const pdf = renderSeitenButton({ icon: 'herunterladen', label: 'Als PDF', title: 'Skripte je Creator als PDF', attrs: { 'data-skripte-pdf': '' } });
  return `${teilen}${pdf}`;
}

/** @returns {boolean} true, wenn der Klick einer dieser Buttons war */
export function handleSkripteChromeClick(e, detail) {
  const btn = e.target.closest('[data-skripte-teilen], [data-skripte-pdf]');
  if (!btn) return false;
  e.preventDefault();
  const k = detail.kampagneData || {};
  const kampagneName = k.kampagnenname || k.eigener_name || '';
  if (btn.hasAttribute('data-skripte-teilen')) {
    window.skriptPaketDrawer?.open({ kampagneId: detail.kampagneId, kampagneName });
    return true;
  }
  void import('../skripte/SkriptPdfAuswahlDrawer.js').then(({ skriptPdfAuswahlDrawer }) => skriptPdfAuswahlDrawer.open({
    kampagneId: detail.kampagneId,
    produktionId: detail.produktionId || null,
    scopeName: (detail.produktionId && detail.lineTitle) || kampagneName
  }));
  return true;
}
