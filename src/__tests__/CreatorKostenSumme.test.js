import { describe, it, expect } from 'vitest';
import { sumKooperationCreatorKosten } from '../modules/rechnung/creatorKostenSumme.js';

describe('sumKooperationCreatorKosten', () => {
  it('summiert den Kooperations-EK, auch ohne Rechnung', () => {
    expect(sumKooperationCreatorKosten([
      { id: 'k1', einkaufspreis_netto: 1000 },
      { id: 'k2', einkaufspreis_netto: '250.5', ksk_selbstzahler: false, ksk_betrag: 99 }
    ], [])).toBe(1250.5);
  });

  it('nimmt den Video-EK, sobald Videos gepflegt sind, und addiert Selbstzahler-KSK', () => {
    expect(sumKooperationCreatorKosten([
      { id: 'k1', einkaufspreis_netto: 9999, ksk_selbstzahler: true, ksk_betrag: 49 }
    ], [
      { kooperation_id: 'k1', einkaufspreis_netto: 400 },
      { kooperation_id: 'k1', einkaufspreis_netto: 600 }
    ])).toBe(1049);
  });

  it('Video-Zeilen ohne EK fallen auf den Kooperations-EK zurueck', () => {
    expect(sumKooperationCreatorKosten([
      { id: 'k1', einkaufspreis_netto: 800 }
    ], [
      { kooperation_id: 'k1', einkaufspreis_netto: null },
      { kooperation_id: 'k1', einkaufspreis_netto: '' }
    ])).toBe(800);
  });

  it('zaehlt EK-Zusatzkosten mit, damit die Summe zu Netto gesamt der Rechnungen passt', () => {
    expect(sumKooperationCreatorKosten([
      { id: 'k1', einkaufspreis_netto: 5700, einkaufspreis_zusatzkosten: 500 },
      { id: 'k2', einkaufspreis_netto: 1000, einkaufspreis_zusatzkosten: null, ksk_selbstzahler: true, ksk_betrag: 49 }
    ], [])).toBe(7249);
  });

  it('leere Listen ergeben 0', () => {
    expect(sumKooperationCreatorKosten()).toBe(0);
    expect(sumKooperationCreatorKosten([], [])).toBe(0);
  });
});
