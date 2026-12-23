import { describe, it, expect } from 'vitest';
import { findeVolumenAbweichungen } from '../core/budget/volumenAbweichung.js';
import { calculateDatenqualitaet } from '../core/budget/datenqualitaet.js';

// Auftragsdetails lesen auftrag.nettobetrag, die Kampagne kampagne.volumen.
// Weichen beide ab (Telekom AOC: 225.000 € gegen 240.000 €), zeigen die
// Seiten verschiedene Budgets.

const auftrag = (over = {}) => ({
  id: 'a1',
  auftragsname: 'AOC Q4',
  nettobetrag: 225000,
  creator_budget: 214500,
  ...over,
});

const kampagne = (over = {}) => ({
  id: 'k1',
  kampagnenname: 'AOC Q4',
  auftrag_id: 'a1',
  volumen: 240000,
  ...over,
});

const ugcDetails = { auftrag_id: 'a1', campaign_type: ['ugc_paid'] };

const bestand = (over = {}) => ({
  auftraege: [auftrag()],
  kampagnen: [kampagne()],
  kooperationen: [{ id: 'koop1', kampagne_id: 'k1', creator_id: 'c1', verkaufspreis_zusatzkosten: 0 }],
  videos: [{ id: 'v1', kooperation_id: 'koop1', einkaufspreis_netto: 236000, verkaufspreis_netto: 236000 }],
  details: [ugcDetails],
  ...over,
});

describe('findeVolumenAbweichungen', () => {
  it('meldet 225.000 € gegen 240.000 € mit +15.000 € Differenz und 11.000 € überbucht', () => {
    const [treffer, ...rest] = findeVolumenAbweichungen(bestand());

    expect(rest).toHaveLength(0);
    expect(treffer.auftrag.id).toBe('a1');
    expect(treffer.netto).toBe(225000);
    expect(treffer.kampagnenVolumen).toBe(240000);
    expect(treffer.differenz).toBe(15000);
    expect(treffer.frei).toBe(-11000);
  });

  it('meldet nichts bei gleichem Volumen', () => {
    expect(findeVolumenAbweichungen(bestand({ kampagnen: [kampagne({ volumen: 225000 })] }))).toEqual([]);
  });

  it('meldet nichts, wenn keine Kampagne ein Volumen hat', () => {
    expect(findeVolumenAbweichungen(bestand({ kampagnen: [kampagne({ volumen: null })] }))).toEqual([]);
  });

  it('meldet nichts, wenn zwei Kampagnen zusammen das Auftragsvolumen ergeben', () => {
    const kampagnen = [kampagne({ volumen: 150000 }), kampagne({ id: 'k2', volumen: 75000 })];
    expect(findeVolumenAbweichungen(bestand({ kampagnen }))).toEqual([]);
  });

  it('zählt eine Kampagne ohne Volumen als 0, wenn eine andere eins hat', () => {
    const kampagnen = [kampagne({ volumen: 100000 }), kampagne({ id: 'k2', volumen: null })];
    const [treffer] = findeVolumenAbweichungen(bestand({ kampagnen }));
    expect(treffer.differenz).toBe(-125000);
    expect(treffer.kampagnen.map(k => k.id)).toEqual(['k1', 'k2']);
  });

  it('rechnet den freien Betrag bei Influencer als Creator-Budget minus VK', () => {
    const details = [{ auftrag_id: 'a1', campaign_type: ['influencer'] }];
    const [treffer] = findeVolumenAbweichungen(bestand({ details }));
    expect(treffer.frei).toBe(214500 - 236000);
  });
});

describe('Datenqualitaet: Volumen-Abgleich', () => {
  it('fuehrt die Abweichung als Mangel der Kampagne mit der Differenz als Volumen', () => {
    const ergebnis = calculateDatenqualitaet(bestand());

    expect(ergebnis.proPruefung.volumen_abweichung).toEqual({ anzahl: 1, volumen: 15000 });
    const gruppe = ergebnis.gruppen.find(g => g.kampagneId === 'k1');
    const mangel = gruppe.maengel.find(m => m.pruefung === 'volumen_abweichung');
    expect(mangel.details[0]).toMatchObject({
      typ: 'auftrag',
      id: 'a1',
      betrag: 15000,
      extra: { netto: 225000, kampagnenVolumen: 240000, frei: -11000 },
    });
  });

  it('ohne Abweichung bleibt die Pruefung leer', () => {
    const ergebnis = calculateDatenqualitaet(bestand({ kampagnen: [kampagne({ volumen: 225000 })] }));
    expect(ergebnis.proPruefung.volumen_abweichung).toEqual({ anzahl: 0, volumen: 0 });
  });
});
