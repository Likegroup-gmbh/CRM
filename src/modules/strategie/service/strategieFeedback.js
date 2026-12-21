// strategieFeedback.js
// Feedback-Verlauf je Konzept (Tabelle strategie_item_feedback).
// strategie_id setzt ein Trigger aus dem Item; der Client schickt nur Item, Name und Text.

const FEEDBACK_COLUMNS = 'id, strategie_item_id, strategie_id, author_id, author_name, ist_kunde, text, created_at';

/** Alle Einträge eines Konzepts, älteste zuerst. Fehlt die Tabelle noch, bleibt es leer. */
export async function getStrategieFeedback(strategieId) {
  if (!strategieId) return [];
  const { data, error } = await window.supabase
    .from('strategie_item_feedback')
    .select(FEEDBACK_COLUMNS)
    .eq('strategie_id', strategieId)
    .order('created_at', { ascending: true });
  if (error) {
    console.warn('Konzept-Feedback konnte nicht geladen werden:', error.message || error);
    return [];
  }
  return data || [];
}

export function feedbackAutorName() {
  const name = window.currentUser?.name || 'Unbekannt';
  return window.isGast?.() ? `${name} (Gast)` : name;
}

export async function addStrategieFeedback(itemId, text) {
  const inhalt = String(text || '').trim();
  if (!itemId || !inhalt) throw new Error('Kein Feedback eingegeben.');
  const { data, error } = await window.supabase
    .from('strategie_item_feedback')
    .insert({
      strategie_item_id: itemId,
      author_name: feedbackAutorName(),
      ist_kunde: !!window.isKunde?.(),
      text: inhalt
    })
    .select(FEEDBACK_COLUMNS)
    .single();
  if (error) throw new Error(error.message || 'Feedback konnte nicht gespeichert werden.');
  return data;
}

export async function deleteStrategieFeedback(feedbackId) {
  const { error } = await window.supabase
    .from('strategie_item_feedback')
    .delete()
    .eq('id', feedbackId);
  if (error) throw new Error(error.message || 'Feedback konnte nicht gelöscht werden.');
}
