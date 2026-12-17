/**
 * RechnungZusatzkostenSync.js
 *
 * Synchronisiert rechnung.zusatzkosten -> kooperationen (EK + VK).
 * Rechnungen = Source of Truth: die Kooperation traegt die Summe der
 * Zusatzkosten aller ihrer Rechnungen, Brutto-Zusatzkosten voll (ADR 0100).
 * USt/Gesamt werden jeweils konsistent neu berechnet (koopZusatzkosten.js).
 *
 * Nachziehen bestehender Daten: scripts/zusatzkosten-nachziehen.js
 */

import {
  berechneKoopZusatzkosten,
  hatZusatzkosten,
  zusatzAusRechnungen,
} from './budget/koopZusatzkosten.js';

export const KOOP_ZUSATZ_SELECT =
  'id, einkaufspreis_netto, einkaufspreis_zusatzkosten, einkaufspreis_ust, verkaufspreis_netto, verkaufspreis_zusatzkosten, verkaufspreis_ust, ksk_selbstzahler, ksk_betrag';

function resolveSupabase(sb) {
  return sb || (typeof window !== 'undefined' ? window.supabase : null);
}

function dispatchKooperationUpdated(kooperationId, rechnungId) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('entityUpdated', {
    detail: {
      entity: 'kooperation',
      id: kooperationId,
      action: 'updated',
      source: 'rechnung_zusatzkosten_sync',
      rechnungId,
    },
  }));
}

async function applyKooperationUpdate(supabase, kooperationId, payload, label) {
  const { data, error } = await supabase
    .from('kooperationen')
    .update(payload)
    .eq('id', kooperationId)
    .select('id, einkaufspreis_zusatzkosten, verkaufspreis_zusatzkosten')
    .single();

  if (error) {
    console.warn(`Zusatzkosten-Sync (${label}): Update fehlgeschlagen:`, error);
    return { success: false, error: error.message || String(error) };
  }

  return { success: true, data };
}

/**
 * Schreibt die Zusatzkosten { netto, brutto } in EK und VK der Kooperation.
 * Ohne Zusatzkosten bleibt die Kooperation unveraendert (geplanter Wert).
 */
export async function syncKoopZusatzkosten({
  kooperationId,
  zusatz,
  ustProzent,
  supabase: sb,
  rechnungId = null,
} = {}) {
  if (!kooperationId) {
    return { success: false, error: 'Keine kooperationId' };
  }
  if (!hatZusatzkosten(zusatz)) {
    return { success: true, skipped: 'no_zusatzkosten' };
  }

  const supabase = resolveSupabase(sb);
  if (!supabase) {
    return { success: false, error: 'Kein Supabase-Client verfuegbar' };
  }

  try {
    const { data: koop, error: loadErr } = await supabase
      .from('kooperationen')
      .select(KOOP_ZUSATZ_SELECT)
      .eq('id', kooperationId)
      .single();

    if (loadErr) {
      console.warn('Zusatzkosten-Sync: Kooperation laden fehlgeschlagen:', loadErr);
      return { success: false, error: loadErr.message || String(loadErr) };
    }

    const neu = berechneKoopZusatzkosten(koop, zusatz, ustProzent);
    const updated = {};
    const updatedSides = [];
    let lastError = null;

    const ekResult = await applyKooperationUpdate(supabase, kooperationId, neu.ek, 'EK');
    if (!ekResult.success) {
      lastError = ekResult.error;
    } else {
      updatedSides.push('ek');
      Object.assign(updated, neu.ek, { ek_ust_satz: neu.ekUstSatz });
    }

    // VK immer separat schreiben, damit ein EK-Fehler VK nicht blockiert
    const vkResult = await applyKooperationUpdate(supabase, kooperationId, neu.vk, 'VK');
    if (!vkResult.success) {
      lastError = lastError || vkResult.error;
    } else {
      updatedSides.push('vk');
      Object.assign(updated, neu.vk, { vk_ust_satz: neu.vkUstSatz });

      if (vkResult.data?.verkaufspreis_zusatzkosten == null) {
        console.warn('Zusatzkosten-Sync (VK): Update ohne Fehler, aber verkaufspreis_zusatzkosten weiterhin null', vkResult.data);
        lastError = lastError || 'VK-Zusatzkosten nach Update weiterhin leer';
      }
    }

    if (updatedSides.length === 0) {
      return { success: false, error: lastError || 'Kein Feld aktualisiert' };
    }

    dispatchKooperationUpdated(kooperationId, rechnungId);

    return {
      success: true,
      updated,
      updatedSides,
      partial: Boolean(lastError),
      warning: lastError || null,
    };
  } catch (err) {
    console.warn('Zusatzkosten-Sync Exception:', err);
    return { success: false, error: err?.message || String(err) };
  }
}

/** Sync mit den Zusatzkosten genau einer Rechnung. */
export async function syncEkZusatzkostenFromRechnung({
  kooperationId,
  zusatzkosten,
  zusatzkostenBrutto = false,
  ustProzent,
  supabase,
  rechnungId = null,
} = {}) {
  return syncKoopZusatzkosten({
    kooperationId,
    zusatz: zusatzAusRechnungen([{ zusatzkosten, zusatzkosten_brutto: zusatzkostenBrutto }]),
    ustProzent,
    supabase,
    rechnungId,
  });
}

/**
 * Laedt die gespeicherte Rechnung und synchronisiert die Summe der
 * Zusatzkosten aller Rechnungen ihrer Kooperation.
 */
export async function syncEkZusatzkostenFromRechnungId(rechnungId, { supabase: sb } = {}) {
  if (!rechnungId) {
    return { success: false, error: 'Keine rechnungId' };
  }

  const supabase = resolveSupabase(sb);
  if (!supabase) {
    return { success: false, error: 'Kein Supabase-Client verfuegbar' };
  }

  const { data: rechnung, error } = await supabase
    .from('rechnung')
    .select('id, kooperation_id, ust_prozent')
    .eq('id', rechnungId)
    .single();

  if (error) {
    console.warn('Zusatzkosten-Sync: Rechnung laden fehlgeschlagen:', error);
    return { success: false, error: error.message || String(error) };
  }
  if (!rechnung?.kooperation_id) {
    return { success: false, error: 'Keine kooperationId' };
  }

  const { data: alle, error: alleErr } = await supabase
    .from('rechnung')
    .select('id, zusatzkosten, zusatzkosten_brutto')
    .eq('kooperation_id', rechnung.kooperation_id);

  if (alleErr) {
    console.warn('Zusatzkosten-Sync: Rechnungen der Kooperation laden fehlgeschlagen:', alleErr);
    return { success: false, error: alleErr.message || String(alleErr) };
  }

  return syncKoopZusatzkosten({
    kooperationId: rechnung.kooperation_id,
    zusatz: zusatzAusRechnungen(alle),
    ustProzent: rechnung.ust_prozent,
    supabase,
    rechnungId,
  });
}

/** Nach Rechnung-Save: Sync aus DB + sichtbares Feedback. */
export async function syncEkZusatzkostenAfterRechnungSave(rechnungId, { supabase: sb } = {}) {
  const result = await syncEkZusatzkostenFromRechnungId(rechnungId, { supabase: sb });

  if (result.success && result.updated) {
    const sides = (result.updatedSides || []).join(' + ').toUpperCase() || 'EK/VK';
    console.log(`Zusatzkosten-Sync: Kooperation aktualisiert (${sides})`, result.updated);

    if (typeof window !== 'undefined') {
      if (result.partial) {
        window.toastSystem?.show?.(
          `Zusatzkosten teilweise übernommen (${sides}). Bitte Konsole prüfen: ${result.warning}`,
          'warning'
        );
      } else {
        window.toastSystem?.show?.(
          `Zusatzkosten in Kooperation übernommen (${sides})`,
          'success'
        );
      }
    }
    return result;
  }

  if (result.skipped) {
    console.log('Zusatzkosten-Sync uebersprungen:', result.skipped);
    return result;
  }

  if (!result.success) {
    const rawError = result.error || 'Unbekannter Fehler';
    const looksLikeRls = /permission|denied|policy|JSON object requested|0 rows|PGRST116/i.test(rawError);
    const hint = looksLikeRls
      ? ' (moeglicherweise fehlt UPDATE-Permission/RLS auf kooperationen)'
      : '';
    console.warn('Zusatzkosten-Sync fehlgeschlagen:', rawError, hint);
    if (typeof window !== 'undefined') {
      window.toastSystem?.show?.(
        `Rechnung gespeichert, aber Zusatzkosten konnten nicht in die Kooperation übernommen werden: ${rawError}${hint}`,
        'warning'
      );
    }
  }

  return result;
}
