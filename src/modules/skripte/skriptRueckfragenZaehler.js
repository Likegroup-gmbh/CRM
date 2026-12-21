// skriptRueckfragenZaehler.js
// Offene Rückfragen der Creator als Zähler neben dem Skript-Status in den Skriptlisten.
// Der Status selbst bleibt unverändert; nur das Team sieht den Zähler.

import { skriptRueckfragenService } from './SkriptRueckfragenService.js';

/** Setzt `rueckfragen_offen` an jedem Skript. Fehler lassen die Liste ohne Zähler. */
export async function ergaenzeRueckfragen(skripte) {
  if (!window.isInternal?.() || !skripte?.length) return skripte;
  try {
    const zahl = await skriptRueckfragenService.offeneJeSkript(skripte.map((s) => s.id));
    for (const s of skripte) s.rueckfragen_offen = zahl.get(s.id) || 0;
  } catch (err) {
    console.warn('Rückfragen-Zähler nicht geladen:', err.message);
  }
  return skripte;
}

export function rueckfragenZaehlerHtml(skript) {
  const n = skript?.rueckfragen_offen || 0;
  if (!n) return '';
  return `<span class="tag tag--status tag--warning tag--nowrap skript-rueckfragen-zaehler"
    title="Offene Rückfragen von Creatorn">${n} ${n === 1 ? 'Rückfrage' : 'Rückfragen'}</span>`;
}

/** Status-Zelle mit Zähler daneben. */
export function statusMitRueckfragenHtml(statusHtml, skript) {
  const zaehler = rueckfragenZaehlerHtml(skript);
  return zaehler ? `<div class="skript-status-mit-rueckfragen">${statusHtml}${zaehler}</div>` : statusHtml;
}
