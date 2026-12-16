// Masterliste für Code-Gäste (/share/:token → /creator-lists/:id): nur lesen.
// Gäste sehen keine Tabellen der Masterliste; die RPC masterliste_gast_lesen prüft den Gast-JWT
// (share_claim_has_access) und liefert dieselbe feste Spaltenliste wie der Link-Zugang.
// Gekürzt wird mit demselben Leser wie in share-view, dargestellt mit derselben Tabelle.

import { listeBereinigen } from '../../../supabase/functions/share-view/leser/liste.ts';
import { linkZugangTabelleHtml, profilbildFehlerAbfangen } from '../share/linkZugangTabelle.js';

export function istMasterlistenGast() {
  return window.guestShare?.entityType === 'creator_list';
}

export async function ladeMasterlisteAlsGast(listId, supabase = window.supabase) {
  const { data, error } = await supabase.rpc('masterliste_gast_lesen', { p_list_id: listId });
  if (error) {
    console.error('Masterliste (Gast) konnte nicht geladen werden:', error);
    return null;
  }
  return listeBereinigen('creator_list', data);
}

export async function renderMasterlisteGast(listId) {
  const liste = await ladeMasterlisteAlsGast(listId);
  window.setHeadline?.(liste?.titel || 'Masterliste');
  window.setContentSafely(window.content, liste
    ? `<div class="list-container masterliste-gast">${linkZugangTabelleHtml(liste)}</div>`
    : '<div class="error-message"><p>Die Masterliste konnte nicht geladen werden.</p></div>');
  if (liste) profilbildFehlerAbfangen(window.content?.querySelector('.masterliste-gast'));
}
