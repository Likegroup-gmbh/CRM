// Kundenfeedback der Masterliste (Tabelle creator_list_member_feedback).
// list_id setzt ein Trigger aus dem Eintrag; der Client schickt nur Eintrag, Name und Text.
// RLS entscheidet, wer liest und schreibt: Team, Kunde des Unternehmens, Code-Gast mit Feedback-Recht.
// Einträge bleiben stehen: es gibt weder Löschen noch Bearbeiten.

const TABELLE = 'creator_list_member_feedback';
const SPALTEN = 'id, list_member_id, list_id, author_id, author_name, ist_kunde, text, created_at';

/** Name unter dem Eintrag; Gäste tragen „(Gast)“, damit das Team sie erkennt. */
function feedbackAutorName() {
  const name = window.currentUser?.name || 'Unbekannt';
  return window.isGast?.() ? `${name} (Gast)` : name;
}

/** Alle Einträge einer Liste, älteste zuerst. Fehlt die Tabelle noch oder fehlt das Recht, bleibt es leer. */
export async function ladeMasterlisteFeedback(listId, supabase = window.supabase) {
  if (!listId) return [];
  const { data, error } = await supabase
    .from(TABELLE)
    .select(SPALTEN)
    .eq('list_id', listId)
    .order('created_at', { ascending: true });
  if (error) {
    console.warn('Kundenfeedback der Masterliste konnte nicht geladen werden:', error.message || error);
    return [];
  }
  return data || [];
}

export async function addMasterlisteFeedback(memberId, text, supabase = window.supabase) {
  const inhalt = String(text || '').trim();
  if (!memberId || !inhalt) throw new Error('Kein Feedback eingegeben.');
  const { data, error } = await supabase
    .from(TABELLE)
    .insert({
      list_member_id: memberId,
      author_name: feedbackAutorName(),
      ist_kunde: !!window.isKunde?.(),
      text: inhalt
    })
    .select(SPALTEN)
    .single();
  if (error) throw new Error(error.message || 'Feedback konnte nicht gespeichert werden.');
  return data;
}
