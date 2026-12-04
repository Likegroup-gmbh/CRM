// UGC-Budgetkacheln der Kampagne. Dieselbe Rechnung wie die Auftragsdetails.

import { renderAgencyFeeCardHtml, renderKskCardHtml, renderCreatorAnteilCardHtml, renderVkOhneEkCardHtml } from '../../core/budget/EkVkAgencyFeeHelper.js';
import { CARD_HINTS, renderSummaryLabelHtml } from '../../core/budget/cardHints.js';

export function renderUgcBudgetCardsHtml(overview, { canSeePricing, formatCurrency }) {
  const fmt = formatCurrency;
  // Formel-Tooltips nur intern: die Zusammensetzung (Creatoranteil, Agenturanteil,
  // KSK, Zusatzleistungen) ist Kalkulationswissen, das Kunden nicht sehen.
  const hint = (h) => (canSeePricing ? h : null);
  const auftragsvolumen = overview.auftragsvolumen || 0;
  const verbrauchtesBudget = overview.verbrauchtesBudget || 0;
  const verfuegbaresBudget = overview.verfuegbaresBudget || 0;
  const spendableBudget = overview.spendableBudget ?? auftragsvolumen;
  const budgetPct = spendableBudget > 0 ? Math.min(100, Math.round((verbrauchtesBudget / spendableBudget) * 100)) : 0;
  const openPct = spendableBudget > 0 ? Math.max(0, 100 - budgetPct) : 0;

  const getBudgetColorClass = (pct) => {
    if (pct >= 90) return 'summary-progress-fill--danger';
    if (pct >= 75) return 'summary-progress-fill--warning';
    return '';
  };
  const getOpenBudgetColorClass = (pct) => {
    if (pct <= 10) return 'summary-progress-fill--danger';
    if (pct <= 25) return 'summary-progress-fill--warning';
    return 'summary-progress-fill--success';
  };

  const d = overview.details || {};
  const extraServices = Array.isArray(d.extra_services) ? d.extra_services : [];
  const validExtraServices = (d.extra_services_enabled !== false)
    ? extraServices.filter(s => s && typeof s.name === 'string' && s.name.trim())
    : [];
  const sanitize = (v) => window.validatorSystem?.sanitizeHtml(v) || v || '';
  const zusatzleistungenCardsHtml = canSeePricing
    ? validExtraServices.map(s => `
        <div class="summary-card">
          <div class="summary-value">${fmt(parseFloat(s.amount) || 0)}</div>
          ${renderSummaryLabelHtml(sanitize(s.name), hint(CARD_HINTS.extras))}
        </div>
      `).join('')
    : '';

  return `
        <div class="summary-card" data-summary-card="gesamt-netto">
          <div class="summary-value">${fmt(auftragsvolumen)}</div>
          ${renderSummaryLabelHtml('Auftragsvolumen', hint(CARD_HINTS.volumen))}
        </div>
        <div class="summary-card" data-summary-card="spent-budget">
          <div class="summary-value" data-summary-value="spent-budget">${fmt(verbrauchtesBudget)}</div>
          ${renderSummaryLabelHtml('Verbrauchtes Budget', hint(CARD_HINTS.verbraucht))}
          <div class="summary-progress">
            <div class="summary-progress-fill ${getBudgetColorClass(budgetPct)}" data-summary-progress="spent-budget"
                 style="width: ${budgetPct}%">
            </div>
          </div>
        </div>
        <div class="summary-card" data-summary-card="open-budget">
          <div class="summary-value" data-summary-value="open-budget">${fmt(verfuegbaresBudget)}</div>
          ${renderSummaryLabelHtml('Verfügbares Budget', hint(CARD_HINTS.verfuegbar))}
          <div class="summary-progress">
            <div class="summary-progress-fill ${getOpenBudgetColorClass(openPct)}" data-summary-progress="open-budget"
                 style="width: ${openPct}%">
            </div>
          </div>
        </div>
        ${canSeePricing ? renderCreatorAnteilCardHtml(overview.creatorAnteil, { paid: 0, open: overview.creatorAnteil }, fmt) : ''}
        ${canSeePricing ? renderAgencyFeeCardHtml(overview.agencyFeeSummary, fmt, { canSeePricing: true, hideEkVk: true }) : ''}
        ${canSeePricing ? renderKskCardHtml(overview.agencyFeeSummary, fmt) : ''}
        ${zusatzleistungenCardsHtml}
        <div class="summary-card" data-summary-card="extra-kosten-vk">
          <div class="summary-value" data-summary-value="extra-kosten-vk">${fmt(overview.extraKostenVkSum || 0)}</div>
          ${renderSummaryLabelHtml('Zusatzkosten', hint(CARD_HINTS.zusatz))}
        </div>
        ${renderVkOhneEkCardHtml(overview.vkOhneEk, fmt, { canSeePricing })}`;
}
