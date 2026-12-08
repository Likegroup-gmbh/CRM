// uploadFinal.js
// Gemeinsame Bausteine von "Als final" in den Tabs des Upload-Drawers (Video, Storys, Stills):
// Texte des Menüs und das Sperren einer Zeile, solange ein Verweis angelegt oder gelöst wird.

export const MENUE_TITEL = 'Als Finale Version übernehmen';
export const HINWEIS = 'Wird verknüpft, nicht neu hochgeladen.';

/**
 * Zeile sperren (`data-key` des Eintrags). Die Rückgabe hebt die Sperre wieder auf, z. B. nach einem
 * Fehler; nach erfolgreichem Neu-Rendern ist die Zeile ohnehin neu.
 * @param {{ _pane: () => HTMLElement|null }} h
 * @param {string} key
 */
export function zeileSperren(h, key) {
  const zeile = h._pane()?.querySelector(`[data-key="${key}"]`);
  zeile?.classList.add('is-beschaeftigt');
  return () => zeile?.classList.remove('is-beschaeftigt');
}
