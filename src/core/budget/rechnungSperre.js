// rechnungSperre.js
// Ob an einer Kooperation eine Creator-Rechnung angelegt werden darf (CONTEXT.md „Rechnung“):
// Der Vertrag ist unterschrieben, und bei im Creator-Dashboard freigeschalteten Kooperationen liegt
// eine Anlieferung vor (Video, Raw Cut oder Rohmaterial). Die Regel steht nur in der Datenbank
// (rechnung_sperren); CRM, Creator-Dashboard und Trigger fragen dieselbe Funktion.

export const SPERRE_TEXT = Object.freeze({
  vertrag: Object.freeze({
    titel: 'Kein unterschriebener Vertrag',
    text: 'Eine Rechnung lässt sich erst anlegen, wenn der Vertrag zur Kooperation unterschrieben ist.'
  }),
  anlieferung: Object.freeze({
    titel: 'Noch nichts angeliefert',
    text: 'Eine Rechnung lässt sich erst anlegen, wenn der Creator zur Kooperation ein Video, einen Raw Cut oder Rohmaterial hochgeladen hat.'
  })
});

const PAKET = 200;

/** Map Kooperations-ID -> 'vertrag' | 'anlieferung', nur gesperrte Kooperationen. Wirft bei Fehlern. */
export async function ladeRechnungSperren(supabase, kooperationIds = []) {
  const ids = [...new Set((kooperationIds || []).filter(Boolean))];
  const sperren = new Map();
  for (let i = 0; i < ids.length; i += PAKET) {
    const { data, error } = await supabase.rpc('rechnung_sperren', { p_kooperation_ids: ids.slice(i, i + PAKET) });
    if (error) throw error;
    (data || []).forEach((z) => { if (z.sperre) sperren.set(z.kooperation_id, z.sperre); });
  }
  return sperren;
}

/** Einzelprüfung vor dem Anlegen. Kann die Sperre nicht gelesen werden, gilt die Kooperation als gesperrt. */
export async function pruefeRechnungSperre(supabase, kooperationId) {
  if (!kooperationId) return { ok: false, titel: null, message: 'Bitte zuerst eine gültige Kooperation auswählen.' };
  try {
    const sperre = (await ladeRechnungSperren(supabase, [kooperationId])).get(kooperationId);
    if (!sperre) return { ok: true, titel: null, message: null };
    const t = SPERRE_TEXT[sperre] || SPERRE_TEXT.vertrag;
    return { ok: false, titel: t.titel, message: t.text };
  } catch (err) {
    console.warn('[Rechnung] Sperre nicht lesbar:', err);
    return { ok: false, titel: null, message: 'Ob die Kooperation abgerechnet werden darf, ließ sich nicht prüfen. Bitte erneut versuchen.' };
  }
}

/** Fehlertext für die Trigger-Meldungen beim Anlegen, sonst null. */
export function sperreAusFehler(message) {
  const m = String(message || '');
  if (m.includes('RECHNUNG_ANLIEFERUNG_REQUIRED')) return SPERRE_TEXT.anlieferung.text;
  if (m.includes('RECHNUNG_VERTRAG_REQUIRED')) return SPERRE_TEXT.vertrag.text;
  return null;
}
