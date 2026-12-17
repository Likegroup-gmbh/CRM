import { describe, it, expect } from 'vitest';
import {
  rechnungNettoGesamt,
  sumRechnungNettoGesamt,
  sollAufschlagNettoGesamt,
} from '../core/budget/rechnungNettoGesamt.js';
import { calculateCreatorPaymentSummary, renderCreatorAnteilCardHtml } from '../core/budget/EkVkAgencyFeeHelper.js';
import { renderRechnungNettoGesamt } from '../modules/rechnung/rechnungZellen.js';
import { berechneKoopZusatzkosten, vkUstSatz } from '../core/budget/koopZusatzkosten.js';
import { calculateMonatsauswertung } from '../core/budget/monatsauswertung.js';

describe('rechnungNettoGesamt', () => {
  it('nimmt die generated column netto_gesamt', () => {
    expect(rechnungNettoGesamt({ nettobetrag: 5700, zusatzkosten: 500, netto_gesamt: 6200 })).toBe(6200);
  });

  it('rechnet ohne netto_gesamt aus Honorar, steuerfrei, KSK und Zusatzkosten', () => {
    expect(rechnungNettoGesamt({
      nettobetrag: 5700, nettobetrag_steuerfrei: 100, ksk_betrag: 49, zusatzkosten: 500,
    })).toBe(6349);
  });

  it('summiert Zeilen und vertraegt leere Eingaben', () => {
    expect(sumRechnungNettoGesamt([{ netto_gesamt: 6200 }, { nettobetrag: 300 }])).toBe(6500);
    expect(sumRechnungNettoGesamt(null)).toBe(0);
    expect(rechnungNettoGesamt(null)).toBe(0);
  });
});

describe('Spalte Netto gesamt', () => {
  it('zeigt Netto gesamt und darunter die Zusatzkosten', () => {
    const html = renderRechnungNettoGesamt({ nettobetrag: 5700, zusatzkosten: 500, netto_gesamt: 6200 });
    expect(html).toContain('6.200,00');
    expect(html).toContain('davon Zusatzkosten');
    expect(html).toContain('500,00');
  });

  it('ohne Zusatzkosten keine Unterzeile', () => {
    const html = renderRechnungNettoGesamt({ nettobetrag: 5700, netto_gesamt: 5700 });
    expect(html).toContain('5.700,00');
    expect(html).not.toContain('davon Zusatzkosten');
  });
});

describe('Soll inkl. EK-Zusatzkosten und KSK', () => {
  const koops = [
    { id: 'k1', creator_id: 'c1', einkaufspreis_zusatzkosten: 500 },
    { id: 'k2', creator_id: 'c2', ksk_selbstzahler: true, ksk_betrag: 49 },
    { id: 'k3', creator_id: null, einkaufspreis_zusatzkosten: 999 },
  ];

  it('Platzhalter zaehlen nicht', () => {
    expect(sollAufschlagNettoGesamt(koops)).toBe(549);
    expect(sollAufschlagNettoGesamt()).toBe(0);
  });

  it('Offen = EK + EK-Zusatzkosten + KSK − bezahltes Netto gesamt', () => {
    const rechnungen = [{ status: 'Bezahlt', nettobetrag: 5700, zusatzkosten: 500, netto_gesamt: 6200 }];
    expect(calculateCreatorPaymentSummary(5700, rechnungen, koops)).toEqual({ paid: 6200, open: 49, soll: 6249 });
  });

  it('Karte zeigt das Soll nur, wenn es vom Creatoranteil abweicht', () => {
    const fmt = (v) => `${v} €`;
    expect(renderCreatorAnteilCardHtml(5700, { paid: 0, open: 6249, soll: 6249 }, fmt)).toContain('inkl. Zusatzkosten/KSK');
    expect(renderCreatorAnteilCardHtml(5700, { paid: 0, open: 5700, soll: 5700 }, fmt)).not.toContain('inkl. Zusatzkosten/KSK');
  });
});

describe('Monatsauswertung: KSK-Selbstzahler aus der Rechnung', () => {
  const daten = (rechnung) => ({
    auftraege: [{ id: 'a1', auftragtype: 'Einmalprojekt', nettobetrag: 10000, rechnung_gestellt_am: '2026-03-10' }],
    blocks: [{ id: 'b1', auftrag_id: 'a1', campaign_type: 'ugc_paid' }],
    kampagnen: [{ id: 'k1', auftrag_id: 'a1' }],
    kooperationen: [{ id: 'ko1', kampagne_id: 'k1', einkaufspreis_netto: 5000, ksk_selbstzahler: false }],
    rechnungen: [{
      id: 'r1', auftrag_id: 'a1', kooperation_id: 'ko1', status: 'Bezahlt',
      nettobetrag: 5000, nettobetrag_steuerfrei: 0, zusatzkosten: 0, gestellt_am: '2026-06-01', ...rechnung,
    }],
    teilrechnungen: [],
  });
  const ksk = (r) => r.views.buchhaltung.bereiche.ugc_paid.ksk['2026-06'];

  it('nimmt den Aufschlag der Rechnung, auch wenn nur der Creator Selbstzahler ist', () => {
    expect(ksk(calculateMonatsauswertung(daten({ ksk_betrag: 245 })))).toBe(245);
  });

  it('ohne Aufschlag bleibt es die KSK-Abgabe der Agentur', () => {
    expect(ksk(calculateMonatsauswertung(daten({ ksk_betrag: null })))).toBeCloseTo(245, 2);
  });
});

describe('koopZusatzkosten: USt-Satz ohne Drift', () => {
  it('leitet den VK-Satz mit Zusatzkosten in der Basis ab', () => {
    // 19 % auf 1.000 + 100 Zusatz = 209; naiv 209/1000 waeren 20,9 %
    expect(vkUstSatz({ verkaufspreis_netto: 1000, verkaufspreis_zusatzkosten: 100, verkaufspreis_ust: 209 })).toBe(19);
  });

  it('erkennt 19 %, auch wenn Brutto-Zusatzkosten keine USt tragen', () => {
    expect(vkUstSatz({ verkaufspreis_netto: 1000, verkaufspreis_zusatzkosten: 119, verkaufspreis_ust: 190 })).toBe(19);
  });

  it('0 % bleibt 0 %', () => {
    expect(vkUstSatz({ verkaufspreis_netto: 1000, verkaufspreis_zusatzkosten: 50, verkaufspreis_ust: 0 })).toBe(0);
  });

  it('wiederholter Sync aendert nichts mehr', () => {
    const koop = { einkaufspreis_netto: 1000, verkaufspreis_netto: 1200, verkaufspreis_ust: 228 };
    const zusatz = { netto: 100, brutto: 0 };
    const erst = berechneKoopZusatzkosten(koop, zusatz, 19);
    const zweit = berechneKoopZusatzkosten({ ...koop, ...erst.ek, ...erst.vk }, zusatz, 19);
    expect(zweit).toEqual(erst);
  });
});
