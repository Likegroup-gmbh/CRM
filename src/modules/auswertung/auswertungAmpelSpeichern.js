// auswertungAmpelSpeichern.js
// Ampel der Kampagne in kampagne.cpm_grenzen (ADR 0099): lesen für Report, Tabelle und PDF, schreiben
// aus „Ampel anpassen“. Der Standard steht als NULL in der Datenbank.

import { istStandard, normiereGrenzen } from './auswertungAmpel.js';

/**
 * Gespeicherte Grenzen der Kampagne, null für Standard. Fehlt die Spalte noch (Migration nicht
 * eingespielt), gilt der Standard, statt den ganzen Report scheitern zu lassen.
 * @returns {Promise<number[]|null>}
 */
export async function ladeAmpel(kampagneId) {
  if (!kampagneId || !window.supabase) return null;
  const { data, error } = await window.supabase.from('kampagne').select('cpm_grenzen').eq('id', kampagneId).maybeSingle();
  if (error) {
    console.warn('Auswertung: Ampel der Kampagne nicht geladen, Standard gilt', error.message);
    return null;
  }
  return data?.cpm_grenzen ?? null;
}

/**
 * @param {string} kampagneId
 * @param {number[]} grenzen - vier aufsteigende Grenzen
 * @returns {Promise<number[]>} die gespeicherten Grenzen
 */
export async function speichereAmpel(kampagneId, grenzen) {
  const werte = normiereGrenzen(grenzen);
  const { data, error } = await window.supabase.from('kampagne')
    .update({ cpm_grenzen: istStandard(werte) ? null : werte })
    .eq('id', kampagneId)
    .select('id');
  if (error) throw error;
  // RLS lässt ein verbotenes UPDATE ohne Fehler auf null Zeilen laufen
  if (!data?.length) throw new Error('keine Berechtigung für diese Kampagne');
  return werte;
}
