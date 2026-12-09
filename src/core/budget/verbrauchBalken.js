// verbrauchBalken.js
// Balken in der Spalte „Verbrauch“ der Listen (Kampagne → Produktionen, Produktionen, Kampagnen, Unternehmen).
// Farbe nach Auslastung: grün unter 75 %, orange ab 75 %, rot ab 90 % (Paper „Kampagne · 00 Übersicht ·
// Produktionen“). Optik: .budget-progress-cell und .summary-progress-fill--* in components.css.

/** Modifier von .summary-progress-fill für die Auslastung in Prozent. */
export function verbrauchFuellKlasse(pct) {
  if (pct >= 90) return 'summary-progress-fill--danger';
  if (pct >= 75) return 'summary-progress-fill--warning';
  return 'summary-progress-fill--success';
}

/**
 * @param {number} pct - Auslastung 0–100
 * @param {string} label - fertiger, bereits sicherer Text rechts vom Balken
 */
export function renderVerbrauchBalken(pct, label) {
  return `
    <div class="budget-progress-cell">
      <div class="summary-progress">
        <div class="summary-progress-fill ${verbrauchFuellKlasse(pct)}" style="width: ${pct}%"></div>
      </div>
      <span class="budget-progress-label">${label}</span>
    </div>`;
}
