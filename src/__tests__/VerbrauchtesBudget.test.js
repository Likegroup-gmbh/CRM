import { describe, it, expect } from 'vitest';
import { calculateBudgetOverview } from '../core/budget/calculateBudgetOverview.js';

// UGC-Kachel „Verbrauchtes Budget“ rechnet Creatoranteil + Agenturanteil + KSK
// + Zusatzkosten. Die Agenturmarge kennt nur Zeilen mit EK und VK. Ein
// gesetzter Verkaufspreis ohne Einkaufspreis fiel dadurch aus dem Verbrauch,
// obwohl die Produktion ihn bucht. Interne Leistungen haben bewusst keinen EK.

describe('Verbrauchtes Budget zählt Verkaufspreise ohne Einkauf', () => {
  it('liegt nicht unter dem Verbrauch der Produktion', () => {
    const result = calculateBudgetOverview({
      auftrag: { nettobetrag: 50000, creator_budget: 50000 },
      details: { campaign_type: ['ugc_paid'] },
      kooperationen: [
        { id: 'voll' },
        { id: 'nurVk', verkaufspreis_zusatzkosten: 50 }
      ],
      videos: [
        { kooperation_id: 'voll', einkaufspreis_netto: 1000, verkaufspreis_netto: 2500 },
        { kooperation_id: 'nurVk', einkaufspreis_netto: 0, verkaufspreis_netto: 3000 }
      ]
    });

    // Produktion: 2.500 + 3.000 + 50 Zusatz. Ohne die 3.000 zeigte die Karte 2.550.
    expect(result.vkOhneEk).toBe(3000);
    expect(result.verbrauchtesBudget).toBe(5550);
    expect(result.verfuegbaresBudget).toBe(50000 - 5550);
  });

  it('lässt einen Einkauf ohne Verkauf im Verbrauch', () => {
    const result = calculateBudgetOverview({
      auftrag: { nettobetrag: 10000 },
      details: { campaign_type: ['ugc_paid'] },
      kooperationen: [{ id: 'k1' }],
      videos: [{ kooperation_id: 'k1', einkaufspreis_netto: 800, verkaufspreis_netto: null }]
    });

    expect(result.vkOhneEk).toBe(0);
    expect(result.verbrauchtesBudget).toBe(800);
  });

  it('ändert voll bepreiste Videos nicht', () => {
    const result = calculateBudgetOverview({
      auftrag: { nettobetrag: 10000 },
      details: { campaign_type: ['ugc_paid'] },
      kooperationen: [{ id: 'k1', verkaufspreis_zusatzkosten: 100 }],
      videos: [{ kooperation_id: 'k1', einkaufspreis_netto: 1000, verkaufspreis_netto: 2000 }]
    });

    expect(result.vkOhneEk).toBe(0);
    expect(result.verbrauchtesBudget).toBe(2100);
    expect(result.verfuegbaresBudget).toBe(7900);
  });
});
