// rechnungsAmpelZelle.js
// Punkt ohne Text. Der Tooltip nennt die Zaehler aus berechneRechnungsAmpel.
// Der Spaltenkopf erklaert die Farben mit dem Fragezeichen der Budget-Kacheln
// (card-hint aus cards.css) und der Punkt-Legende aus KennzahlGruppen.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { renderKennzahlLegende } from '../../core/components/KennzahlGruppen.js';

const HINTERGRUND = {
  grau: 'var(--gray-400)',
  rot: 'var(--error-500)',
  orange: 'var(--orange-500)',
  gruen: 'var(--success-500)',
};

export const RECHNUNGSAMPEL_LEGENDE = [
  { id: 'grau', farbe: HINTERGRUND.grau, text: 'Noch keine Kooperation' },
  { id: 'rot', farbe: HINTERGRUND.rot, text: 'Noch keine Rechnung gestellt' },
  { id: 'orange', farbe: HINTERGRUND.orange, text: 'Gestellt, nicht alle bezahlt' },
  { id: 'gruen', farbe: HINTERGRUND.gruen, text: 'Alle bezahlt' },
];

const TOOLTIP_ABSTAND = 6;
const TOOLTIP_RAND = 8;

function koopWort(anzahl) {
  return anzahl === 1 ? 'Kooperation' : 'Kooperationen';
}

export function renderRechnungsAmpelKopf() {
  return `
    <span class="rechnungs-ampel-kopf">
      Rechnungen gestellt
      <button type="button" class="card-hint" aria-label="Was bedeuten die Farben?">
        ${icon('question-mark-circle', { stroke: 1, size: 16 })}
        <span class="card-hint-tooltip" role="tooltip">
          <strong>Stand der Creator-Rechnungen</strong>
          ${renderKennzahlLegende(RECHNUNGSAMPEL_LEGENDE)}
        </span>
      </button>
    </span>`;
}

// Der Tabellenbereich scrollt seitlich (ADR 0098) und schnitte ein absolut
// platziertes Fenster ab. Deshalb fixed, beim Hover/Fokus am Knopf ausgerichtet.
export function platziereRechnungsAmpelTooltip(ziel) {
  const knopf = ziel?.closest?.('.rechnungs-ampel-kopf .card-hint');
  const tooltip = knopf?.querySelector('.card-hint-tooltip');
  if (!tooltip) return;
  const k = knopf.getBoundingClientRect();
  const halbe = tooltip.offsetWidth / 2;
  const mitte = k.left + k.width / 2;
  const links = Math.min(Math.max(mitte, TOOLTIP_RAND + halbe), window.innerWidth - TOOLTIP_RAND - halbe);
  tooltip.style.top = `${Math.round(k.bottom + TOOLTIP_ABSTAND)}px`;
  tooltip.style.left = `${Math.round(links)}px`;
}

export function rechnungsAmpelHinweis(ampel) {
  const anzahl = ampel.anzahlKoops;
  if (ampel.farbe === 'grau') return 'Noch keine Kooperation';
  if (ampel.farbe === 'rot') return `${anzahl} ${koopWort(anzahl)}, noch keine Rechnung`;
  if (ampel.farbe === 'gruen') return `Alle ${anzahl} ${koopWort(anzahl)} bezahlt`;
  return `${ampel.anzahlBezahlt} von ${anzahl} bezahlt, ${ampel.anzahlOhneRechnung} ohne Rechnung`;
}

export function renderRechnungsAmpel(ampel) {
  if (!ampel) return '-';
  const hinweis = escapeHtml(rechnungsAmpelHinweis(ampel));
  const farbe = HINTERGRUND[ampel.farbe] || HINTERGRUND.grau;
  return `<span class="rechnungs-ampel" title="${hinweis}" aria-label="${hinweis}"><span class="auftrag-ampel__dot" style="background:${farbe};"></span></span>`;
}
