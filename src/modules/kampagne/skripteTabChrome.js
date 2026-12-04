// Kopfzeile des Skripte-Tabs neben "Skript anlegen": Teilen (Skript-Paket) und
// "Als PDF" (mehrere Skripte je Creator in einer PDF). Beides nur intern.

export function skripteChromeExtrasHtml() {
  if (!window.isInternal?.()) return '';
  const teilen = window.canEdit?.('skripte')
    ? '<button type="button" class="mdc-btn mdc-btn--secondary" data-skripte-teilen>Teilen</button>'
    : '';
  return `${teilen}<button type="button" class="mdc-btn mdc-btn--secondary" data-skripte-pdf>Als PDF</button>`;
}

/** @returns {boolean} true, wenn der Klick einer dieser Buttons war */
export function handleSkripteChromeClick(e, detail) {
  const btn = e.target.closest('.kampagne-tab-chrome [data-skripte-teilen], .kampagne-tab-chrome [data-skripte-pdf]');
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
