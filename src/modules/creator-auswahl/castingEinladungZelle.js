// castingEinladungZelle.js
// Spalte Einladung: Stand der Creator-Anfrage (ADR 0086) als Tag. Nur intern,
// fuer Kunden wird der Stand gar nicht erst geladen. Solange die Creator-Anfrage
// nicht ausgeliefert ist, laedt niemand ctx.anfrageStand und die Zelle zeigt "–".

import { escapeHtml } from '../../core/format.js';

const ANTWORT_TAG = {
  interesse: { label: 'Interesse', klasse: 'tag--einladung-interesse' },
  kein_interesse: { label: 'Kein Interesse', klasse: 'tag--einladung-absage' }
};

function datumKurz(iso) {
  const date = new Date(iso || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('de-DE');
}

/** @returns {{label: string, klasse: string}|null} null = noch nicht eingeladen */
export function einladungStand(stand) {
  if (!stand?.letzte) return null;
  const antwort = ANTWORT_TAG[stand.antwort?.antwort];
  if (antwort) return antwort;
  return { label: `Eingeladen ${datumKurz(stand.letzte.datum)}`.trim(), klasse: 'tag--einladung-offen' };
}

export function renderEinladungZelle(ctx, item, { hide }) {
  const tag = ctx.isKunde ? null : einladungStand(ctx.anfrageStand?.[item.id]);
  const inhalt = tag
    ? `<span class="tag tag--nowrap ${tag.klasse}">${escapeHtml(tag.label)}</span>`
    : '<span class="cell-text-readonly">–</span>';
  return `<td class="cp-col-einladung" style="${hide('cp-col-einladung')}"><div class="tags tags-compact">${inhalt}</div></td>`;
}
