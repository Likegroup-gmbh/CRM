// SkriptEditorPdf.js
// PDF aus dem Doc-Kopf: dieses Skript direkt oder mehrere je Creator (Prototype-Mixin).

import { konzeptCreatorFromSkript, creatorsFuerKopf } from './skriptDocCreatorHtml.js';
import { SkriptEditorView } from './SkriptEditorViewCore.js';

SkriptEditorView.prototype.bindPdfButton = function(el) {
  el.querySelector('#ed-pdf')?.addEventListener('click', () => this.downloadPdf());
  el.querySelector('#ed-pdf-auswahl')?.addEventListener('click', () => this.openPdfAuswahl());
};

SkriptEditorView.prototype.kannPdfAuswahl = function() {
  return Boolean(window.isInternal?.() && this.skript?.id && this.skript?.kampagne_id);
};

SkriptEditorView.prototype.openPdfAuswahl = async function() {
  const { oeffnePdfAuswahlFuerSkript } = await import('../SkriptPdfAuswahlDrawer.js');
  await oeffnePdfAuswahlFuerSkript(this.skript);
};

/** Mehrere Creator: erst wählen, für wen; sonst direkt mit Hook-Varianten fürs Team. */
SkriptEditorView.prototype.downloadPdf = async function() {
  if (!this.skript?.id) return;
  const creators = creatorsFuerKopf(this.verknuepfungen, konzeptCreatorFromSkript(this.skript));
  if (creators.length > 1 && this.kannPdfAuswahl()) return this.openPdfAuswahl();
  const { downloadSkriptePdf, sanitizeSkriptFilename } = await import('../skriptPdfDownload.js');
  try {
    await downloadSkriptePdf([this.skript], {
      dateiname: sanitizeSkriptFilename(this.skript.titel),
      verknuepfungenNachId: new Map([[this.skript.id, this.verknuepfungen || []]]),
      mitHookVarianten: this.kannAiAktionen
    });
  } catch (err) {
    window.toastSystem?.error(err.message || 'PDF konnte nicht erstellt werden.');
  }
};
