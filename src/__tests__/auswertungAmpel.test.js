// Ampel des Ist-CPM je Kampagne (ADR 0104): Regeln für die vier Grenzen, Lesen und Speichern in
// kampagne.cpm_grenzen.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  STANDARD_GRENZEN, bereichText, grenzenSpanne, istStandard, normiereGrenzen, schritt, setzeGrenze, zaehleAenderungen
} from '../modules/auswertung/auswertungAmpel.js';
import { ladeAmpel, speichereAmpel } from '../modules/auswertung/auswertungAmpelSpeichern.js';

const nb = (text) => text.replace(/\u00a0/g, ' ');

describe('Grenzen der Ampel', () => {
  it('Standard ist 20, 30, 50 und 60 €, eingefroren', () => {
    expect(STANDARD_GRENZEN).toEqual([20, 30, 50, 60]);
    expect(Object.isFrozen(STANDARD_GRENZEN)).toBe(true);
    expect(istStandard(null)).toBe(true);
    expect(istStandard([20, 30, 50, 60])).toBe(true);
    expect(istStandard([18, 30, 50, 60])).toBe(false);
  });

  it('gespeicherte Werte: gerundet, aufsteigend, 1 bis 999, sonst Standard', () => {
    expect(normiereGrenzen([18.4, '30', 50, 60])).toEqual([18, 30, 50, 60]);
    expect(normiereGrenzen([20, 20, 50, 60])).toEqual([20, 30, 50, 60]);
    expect(normiereGrenzen([0, 30, 50, 60])).toEqual([20, 30, 50, 60]);
    expect(normiereGrenzen([20, 30, 50, 1000])).toEqual([20, 30, 50, 60]);
    expect(normiereGrenzen([20, 30, 50])).toEqual([20, 30, 50, 60]);
    expect(normiereGrenzen('kaputt')).toEqual([20, 30, 50, 60]);
    expect(normiereGrenzen([20, 'x', 50, 60])).toEqual([20, 30, 50, 60]);
  });

  it('jede Grenze bleibt zwischen ihren Nachbarn', () => {
    expect(grenzenSpanne([20, 30, 50, 60], 0)).toEqual({ min: 1, max: 29 });
    expect(grenzenSpanne([20, 30, 50, 60], 1)).toEqual({ min: 21, max: 49 });
    expect(grenzenSpanne([20, 30, 50, 60], 3)).toEqual({ min: 51, max: 999 });
    expect(setzeGrenze([20, 30, 50, 60], 1, 70)).toEqual([20, 49, 50, 60]);
    expect(setzeGrenze([20, 30, 50, 60], 1, 5)).toEqual([20, 21, 50, 60]);
    expect(setzeGrenze([20, 30, 50, 60], 2, '44,6')).toEqual([20, 30, 50, 60]);
    expect(setzeGrenze([20, 30, 50, 60], 2, '')).toEqual([20, 30, 50, 60]);
    expect(setzeGrenze([20, 30, 50, 60], 2, 'abc')).toEqual([20, 30, 50, 60]);
  });

  it('Schritte stoppen an der Nachbargrenze und an 1 €', () => {
    expect(schritt([20, 30, 50, 60], 0, -1)).toEqual([19, 30, 50, 60]);
    expect(schritt([20, 21, 50, 60], 1, -1)).toEqual([20, 21, 50, 60]);
    expect(schritt([1, 30, 50, 60], 0, -1)).toEqual([1, 30, 50, 60]);
    expect(schritt([20, 30, 50, 60], 2, 5)).toEqual([20, 30, 55, 60]);
    expect(schritt([20, 30, 58, 60], 2, 5)).toEqual([20, 30, 59, 60]);
  });

  it('Änderungen zählen je Grenze', () => {
    expect(zaehleAenderungen([20, 30, 50, 60], [20, 30, 50, 60])).toBe(0);
    expect(zaehleAenderungen([18, 30, 52, 60], [20, 30, 50, 60])).toBe(2);
  });

  it('Bereichstexte je Stufe', () => {
    const g = [18, 30, 50, 60];
    expect([0, 1, 2, 3, 4].map(i => nb(bereichText(g, i))))
      .toEqual(['bis 18 €', 'über 18 bis 30 €', 'über 30 bis 50 €', 'über 50 bis 60 €', 'über 60 €']);
  });
});

describe('Ampel lesen und speichern', () => {
  afterEach(() => {
    delete window.supabase;
    vi.restoreAllMocks();
  });

  const kette = (ergebnis) => {
    const q = {
      calls: [],
      from: vi.fn(() => q),
      select: vi.fn(() => q),
      update: vi.fn((werte) => { q.calls.push(werte); return q; }),
      eq: vi.fn(() => q),
      maybeSingle: vi.fn(async () => ergebnis),
      then: (resolve, reject) => Promise.resolve(ergebnis).then(resolve, reject)
    };
    return q;
  };

  it('lesen: gespeicherte Grenzen, null bei Standard, Fehler oder ohne Spalte', async () => {
    window.supabase = kette({ data: { cpm_grenzen: [18, 30, 50, 60] }, error: null });
    expect(await ladeAmpel('k1')).toEqual([18, 30, 50, 60]);
    expect(window.supabase.eq).toHaveBeenCalledWith('id', 'k1');

    window.supabase = kette({ data: { cpm_grenzen: null }, error: null });
    expect(await ladeAmpel('k1')).toBeNull();

    vi.spyOn(console, 'warn').mockImplementation(() => {});
    window.supabase = kette({ data: null, error: { message: 'column kampagne.cpm_grenzen does not exist' } });
    expect(await ladeAmpel('k1')).toBeNull();
    expect(await ladeAmpel(null)).toBeNull();
  });

  it('speichern: eigene Grenzen als Array, der Standard als NULL', async () => {
    window.supabase = kette({ data: [{ id: 'k1' }], error: null });
    expect(await speichereAmpel('k1', [18, 30, 50, 60])).toEqual([18, 30, 50, 60]);
    expect(await speichereAmpel('k1', [20, 30, 50, 60])).toEqual([20, 30, 50, 60]);
    expect(window.supabase.calls).toEqual([{ cpm_grenzen: [18, 30, 50, 60] }, { cpm_grenzen: null }]);
  });

  it('speichern: Fehler und ein von RLS verschlucktes UPDATE werfen', async () => {
    window.supabase = kette({ data: null, error: new Error('kaputt') });
    await expect(speichereAmpel('k1', [18, 30, 50, 60])).rejects.toThrow('kaputt');
    window.supabase = kette({ data: [], error: null });
    await expect(speichereAmpel('k1', [18, 30, 50, 60])).rejects.toThrow(/Berechtigung/);
  });
});
