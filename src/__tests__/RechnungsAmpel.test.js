import { describe, it, expect } from 'vitest';
import { berechneRechnungsAmpel, rechnungsAmpelNachAuftrag } from '../core/budget/rechnungsAmpel.js';

const koop = (over = {}) => ({
  id: 'k1',
  kampagne_id: 'ka1',
  einkaufspreis_netto: 1000,
  ...over,
});

const rechnung = (over = {}) => ({
  kooperation_id: 'k1',
  status: 'Bezahlt',
  nettobetrag: 1000,
  nettobetrag_steuerfrei: 0,
  ist_schlussrechnung: false,
  created_at: '2026-09-01',
  ...over,
});

describe('berechneRechnungsAmpel', () => {
  it('ist grau ohne Kooperation', () => {
    expect(berechneRechnungsAmpel()).toEqual({
      farbe: 'grau',
      anzahlKoops: 0,
      anzahlBezahlt: 0,
      anzahlOhneRechnung: 0,
    });
  });

  it('ist rot, wenn Kooperationen noch keine Rechnung haben', () => {
    const ampel = berechneRechnungsAmpel({
      kooperationen: [koop(), koop({ id: 'k2' })],
    });
    expect(ampel).toEqual({
      farbe: 'rot',
      anzahlKoops: 2,
      anzahlBezahlt: 0,
      anzahlOhneRechnung: 2,
    });
  });

  it('ist gruen, wenn jede Kooperation in Hoehe des Solls bezahlt ist', () => {
    const ampel = berechneRechnungsAmpel({
      kooperationen: [koop(), koop({ id: 'k2' })],
      rechnungen: [
        rechnung(),
        rechnung({ kooperation_id: 'k2' }),
      ],
    });
    expect(ampel.farbe).toBe('gruen');
    expect(ampel.anzahlBezahlt).toBe(2);
    expect(ampel.anzahlOhneRechnung).toBe(0);
  });

  it('ist orange, wenn eine Kooperation bezahlt ist und eine noch keine Rechnung hat', () => {
    const ampel = berechneRechnungsAmpel({
      kooperationen: [koop(), koop({ id: 'k2' })],
      rechnungen: [rechnung()],
    });
    expect(ampel).toMatchObject({
      farbe: 'orange',
      anzahlKoops: 2,
      anzahlBezahlt: 1,
      anzahlOhneRechnung: 1,
    });
  });

  it('ist orange, wenn Rechnungen gestellt, aber noch nicht bezahlt sind', () => {
    const ampel = berechneRechnungsAmpel({
      kooperationen: [koop(), koop({ id: 'k2' })],
      rechnungen: [
        rechnung({ status: 'Offen', nettobetrag: 1000 }),
        rechnung({ kooperation_id: 'k2', status: 'Offen', nettobetrag: 1000 }),
      ],
    });
    expect(ampel.farbe).toBe('orange');
    expect(ampel.anzahlBezahlt).toBe(0);
    expect(ampel.anzahlOhneRechnung).toBe(0);
  });

  it('ist orange bei teilweise bezahlter Kooperation', () => {
    const ampel = berechneRechnungsAmpel({
      kooperationen: [koop()],
      rechnungen: [rechnung({ nettobetrag: 400 })],
    });
    expect(ampel.farbe).toBe('orange');
    expect(ampel.anzahlBezahlt).toBe(0);
  });

  it('ignoriert Rechnungen ohne Kooperation', () => {
    const ampel = berechneRechnungsAmpel({
      kooperationen: [koop()],
      rechnungen: [rechnung({ kooperation_id: null, status: 'Bezahlt' })],
    });
    expect(ampel.farbe).toBe('rot');
  });
});

describe('rechnungsAmpelNachAuftrag', () => {
  it('bewertet Auftraege getrennt und setzt Grau ohne Kampagne', () => {
    const map = rechnungsAmpelNachAuftrag({
      auftragIds: ['a1', 'a2', 'a3'],
      kampagnen: [
        { id: 'ka1', auftrag_id: 'a1' },
        { id: 'ka2', auftrag_id: 'a2' },
      ],
      kooperationen: [
        koop({ id: 'k1', kampagne_id: 'ka1' }),
        koop({ id: 'k2', kampagne_id: 'ka2' }),
      ],
      rechnungen: [rechnung({ kooperation_id: 'k1' })],
    });

    expect(map.get('a1').farbe).toBe('gruen');
    expect(map.get('a2').farbe).toBe('rot');
    expect(map.get('a3')).toEqual({
      farbe: 'grau',
      anzahlKoops: 0,
      anzahlBezahlt: 0,
      anzahlOhneRechnung: 0,
    });
  });
});
