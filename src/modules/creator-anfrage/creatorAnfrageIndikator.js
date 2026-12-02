// Indikator der Creator-Anfrage in der Status-Zelle: Mail-Icon mit Datum, Tooltip mit
// Empfänger und Antwort. Nur intern. Antworten kommen per Realtime ohne Neuladen.

import { escapeHtml } from '../../core/format.js';
import { MAIL_ICON } from '../creator-auswahl/sourcingIcons.js';
import { ladeAnfrageStand } from '../../../supabase/functions/_shared/creator-anfrage/kontext.ts';
import { datumKurz } from './creatorAnfrageEmpfaenger.js';

const ANTWORT = {
  interesse: { label: 'Interesse', klasse: 'is-interesse' },
  kein_interesse: { label: 'Kein Interesse', klasse: 'is-kein-interesse' },
};

/** Empfänger, Anzahl der Mails und Antwort, eine Angabe je Zeile. */
export function anfrageTooltip(stand) {
  if (!stand?.letzte) return '';
  const { letzte, antwort, anzahl } = stand;
  const an = letzte.typ === 'management'
    ? `an Management ${letzte.managementName || ''}`.trim()
    : 'an Creator';
  return [
    `Angeschrieben ${datumKurz(letzte.datum)} ${an} (${letzte.email})`,
    anzahl > 1 ? `${anzahl} Mails` : '',
    antwort ? `Antwort: ${ANTWORT[antwort.antwort]?.label || ''}${antwort.nachricht ? ` – „${antwort.nachricht}“` : ''}` : 'Noch keine Antwort',
  ].filter(Boolean).join('\n');
}

export function renderAnfrageIndikator(stand) {
  if (!stand?.letzte) return '';
  const { letzte, antwort } = stand;
  const klasse = antwort ? ANTWORT[antwort.antwort]?.klasse || '' : '';
  return `<span class="anfrage-indikator ${klasse}" title="${escapeHtml(anfrageTooltip(stand))}">${MAIL_ICON}<span>${escapeHtml(datumKurz(letzte.datum))}</span></span>`;
}

export async function ladeIndikatorStand(detail) {
  if (detail.isKunde || !detail.listeId) return {};
  try {
    return await ladeAnfrageStand(window.supabase, detail.listeId);
  } catch (err) {
    console.warn('Creator-Anfrage-Stand laden fehlgeschlagen:', err);
    return {};
  }
}

/** Lädt den Stand neu, sobald für dieses Casting eine Anfrage oder Antwort eingeht. */
export function subscribeAnfrageStand(detail, onChange) {
  if (detail.isKunde || !window.supabase?.channel || !detail.listeId) return () => {};
  let timer = null;
  const reload = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      detail.anfrageStand = await ladeIndikatorStand(detail);
      onChange();
    }, 300);
  };
  const channel = window.supabase
    .channel(`casting-anfrage-${detail.listeId}`)
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'creator_anfrage_eintrag',
      filter: `creator_auswahl_id=eq.${detail.listeId}`,
    }, reload)
    .subscribe();
  return () => {
    clearTimeout(timer);
    window.supabase.removeChannel(channel);
  };
}
