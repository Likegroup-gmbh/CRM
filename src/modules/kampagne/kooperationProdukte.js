// kooperationProdukte.js
// Produkte der Kooperation (kooperation_produkt): laden, verknüpfen, lösen, "versendet" setzen.
// Tracking und Lieferadresse bleiben in kooperation_versand.

const PRODUKT_LINK_SELECT = 'id, kooperation_id, produkt_id, versendet, versendet_am, created_at, produkt:produkt_id(id, name, url)';

/** Verknüpfungen je Kooperation, älteste zuerst. Ohne Tabelle (Migration fehlt) eine leere Map. */
export async function ladeKooperationProdukte(sb, koopIds) {
  const map = new Map();
  if (!koopIds?.length) return map;
  const { data, error } = await sb
    .from('kooperation_produkt')
    .select(PRODUKT_LINK_SELECT)
    .in('kooperation_id', koopIds)
    .order('created_at', { ascending: true });
  if (error) {
    console.warn('⚠️ Produkte der Kooperationen konnten nicht geladen werden:', error);
    return map;
  }
  for (const row of data || []) {
    if (!map.has(row.kooperation_id)) map.set(row.kooperation_id, []);
    map.get(row.kooperation_id).push(row);
  }
  return map;
}

/** Hängt die Verknüpfungen als `_produkte` an jede Kooperation. */
export function produkteAnhaengen(kooperationen, map) {
  for (const koop of kooperationen || []) koop._produkte = map.get(koop.id) || [];
}

/** Verknüpft ein Produkt; ist es schon verknüpft, kommt die vorhandene Zeile zurück. */
export async function produktVerknuepfen(kooperationId, produktId) {
  const sb = window.supabase;
  const { data, error } = await sb
    .from('kooperation_produkt')
    .upsert({ kooperation_id: kooperationId, produkt_id: produktId }, { onConflict: 'kooperation_id,produkt_id', ignoreDuplicates: false })
    .select(PRODUKT_LINK_SELECT)
    .single();
  if (error) throw error;
  return data;
}

export async function produktLoesen(linkId) {
  const { error } = await window.supabase.from('kooperation_produkt').delete().eq('id', linkId);
  if (error) throw error;
}

export async function produktVersendetSetzen(linkId, versendet) {
  const { data, error } = await window.supabase
    .from('kooperation_produkt')
    .update({ versendet: !!versendet })
    .eq('id', linkId)
    .select('id, versendet, versendet_am')
    .single();
  if (error) throw error;
  return data;
}

/** Produkt der Videoidee als Hinweis, solange die Kooperation kein eigenes hat. */
export function produkteDerVideoideen(videos) {
  const seen = new Map();
  for (const video of videos || []) {
    const produkt = video?.strategie_item?.produkt;
    if (produkt?.id && !seen.has(produkt.id)) seen.set(produkt.id, produkt);
  }
  return [...seen.values()];
}
