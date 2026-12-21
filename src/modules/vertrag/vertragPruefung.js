// vertragPruefung.js
// Vertrag zur Prüfung (Paper 09 · Vertrag zur Prüfung): Der Creator hat im Dashboard ein
// unterschriebenes PDF hochgeladen (eingereicht_*). Im ⋯-Menü: PDF ansehen, Unterschrift
// bestätigen (Datei wird zum unterschriebenen Vertrag), Zurückweisen mit Pflicht-Grund
// (Datei in den Papierkorb, der Creator sieht den Grund und lädt neu hoch).

import { escapeHtml } from '../../core/format.js';
import { syncVertragFlags } from './deckung/vertragDeckung.js';
import { backfillRechnungVertragId } from '../rechnung/RechnungVertragZuordnung.js';
import {
  DOKUMENT, dokumentDateienLoeschen, dokumentOeffnen, dokumentSpaltenLeeren, mitDokumentAblage
} from '../../core/ablage/dokumentAblage.js';

const EINGEREICHT = DOKUMENT.vertrag_eingereicht.spalten;
const SIGNIERT = DOKUMENT.vertrag_unterschrieben.spalten;

async function ladeEingereicht(vertragId) {
  const spalten = mitDokumentAblage(
    `id, status, kooperation_id, ${EINGEREICHT.url}, ${EINGEREICHT.pfad}, creator:creator_id(vorname)`,
    'vertrag_eingereicht'
  );
  const { data, error } = await window.supabase.from('vertraege').select(spalten).eq('id', vertragId).maybeSingle();
  if (error) throw error;
  if (!data || data.status !== 'zur_pruefung' || !(data[EINGEREICHT.item] || data[EINGEREICHT.url])) {
    throw new Error('Der Vertrag wartet nicht mehr auf eine Prüfung.');
  }
  return data;
}

/** Spalten für das Bestätigen: eingereichte Datei wird zur unterschriebenen. */
export function bestaetigenSpalten(row, benutzerId, jetzt = new Date()) {
  return {
    [SIGNIERT.ablage]: row[EINGEREICHT.ablage],
    [SIGNIERT.drive]: row[EINGEREICHT.drive],
    [SIGNIERT.item]: row[EINGEREICHT.item],
    [SIGNIERT.url]: row[EINGEREICHT.url],
    [SIGNIERT.pfad]: row[EINGEREICHT.pfad],
    ...dokumentSpaltenLeeren('vertrag_eingereicht'),
    bestaetigt_am: jetzt.toISOString(),
    bestaetigt_von: benutzerId || null,
    status: 'unterschrieben'
  };
}

export function zurueckweisenSpalten(grund, benutzerId, jetzt = new Date()) {
  return {
    ...dokumentSpaltenLeeren('vertrag_eingereicht'),
    eingereicht_am: null,
    eingereicht_von: null,
    zurueckgewiesen_grund: grund,
    zurueckgewiesen_am: jetzt.toISOString(),
    zurueckgewiesen_von: benutzerId || null
  };
}

const benutzerId = () => window.currentUser?.id || null;

async function bestaetigen(row) {
  const { error } = await window.supabase.from('vertraege')
    .update(bestaetigenSpalten(row, benutzerId()))
    .eq('id', row.id).eq('status', 'zur_pruefung');
  if (error) throw error;
  await syncVertragFlags(row.id, true, { extraKooperationIds: row.kooperation_id ? [row.kooperation_id] : [] });
  try {
    await backfillRechnungVertragId(row.id);
  } catch (err) {
    console.warn('[VertragPruefung] Backfill der Rechnungen fehlgeschlagen (nicht kritisch):', err);
  }
  window.toastSystem?.show('Unterschrift bestätigt', 'success');
}

async function zurueckweisen(row) {
  const vorname = row.creator?.vorname || 'Der Creator';
  const antwort = await window.confirmationModal?.open({
    title: 'Vertrag zurückweisen',
    message: escapeHtml(`${vorname} sieht den Grund im Creator-Dashboard und lädt den Vertrag neu hoch.`),
    confirmText: 'Zurückweisen',
    cancelText: 'Abbrechen',
    danger: false,
    feld: { label: 'Grund (Pflicht)', pflicht: true }
  });
  if (!antwort?.confirmed || !antwort.wert) return false;
  await dokumentDateienLoeschen('vertrag_eingereicht', row);
  const { error } = await window.supabase.from('vertraege')
    .update(zurueckweisenSpalten(antwort.wert, benutzerId()))
    .eq('id', row.id);
  if (error) throw error;
  window.toastSystem?.show('Vertrag zurückgewiesen', 'success');
  return true;
}

/**
 * @param {{ reloadData: Function, getVertragPermissions: Function }} list
 */
export async function handleVertragPruefung(list, action, vertragId) {
  if (!list.getVertragPermissions?.().canEdit) {
    window.toastSystem?.show('Sie haben keine Berechtigung, Verträge zu bearbeiten.', 'warning');
    return;
  }
  try {
    const row = await ladeEingereicht(vertragId);
    if (action === 'vertrag-eingereicht-ansehen') {
      dokumentOeffnen('vertrag_eingereicht', row);
      return;
    }
    const geaendert = action === 'vertrag-bestaetigen' ? (await bestaetigen(row), true) : await zurueckweisen(row);
    if (geaendert) await list.reloadData();
  } catch (err) {
    console.error('❌ Vertrag prüfen fehlgeschlagen:', err);
    window.toastSystem?.show(`Fehler: ${err.message}`, 'error');
  }
}
