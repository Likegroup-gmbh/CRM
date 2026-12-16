import { beforeEach, describe, expect, it, vi } from 'vitest';
import { istSichtbar, sichtbarkeitsPatch, setzeSichtbar, wendePatchAn } from '../core/table/spaltenSichtbarkeit.js';
import {
  __resetSpaltenSichtbarkeitSpeichern,
  ladeSichtbarkeit,
  speichereSichtbarkeit,
  toggleMitRollback
} from '../core/table/spaltenSichtbarkeitSpeichern.js';
import { installiereSichtbarkeitsDb } from './spaltenSichtbarkeitTestKit.js';

describe('Spalten-Sichtbarkeit: Eintrag schlägt Standard', () => {
  it('ohne Eintrag gilt der Standard', () => {
    expect(istSichtbar([], 'a', true)).toBe(true);
    expect(istSichtbar(null, 'a', false)).toBe(false);
  });

  it('ein Eintrag gilt unabhängig vom Standard', () => {
    expect(istSichtbar(['a'], 'a', true)).toBe(false);
    expect(istSichtbar(['show:a'], 'a', false)).toBe(true);
    expect(istSichtbar(['show:a'], 'a', true)).toBe(true);
  });

  it('jeder Toggle schreibt genau einen ausdrücklichen Eintrag', () => {
    expect(setzeSichtbar(['x', 'a'], 'a', true)).toEqual(['x', 'show:a']);
    expect(setzeSichtbar(['show:a', 'x'], 'a', false)).toEqual(['x', 'a']);
    expect(setzeSichtbar(null, 'a', true)).toEqual(['show:a']);
  });

  it('der Patch nennt nur die eine Spalte', () => {
    expect(sichtbarkeitsPatch('custom:1', false)).toEqual({ entfernen: ['custom:1', 'show:custom:1'], hinzufuegen: ['custom:1'] });
    expect(wendePatchAn(['b', 'custom:1'], sichtbarkeitsPatch('custom:1', true))).toEqual(['b', 'show:custom:1']);
  });
});

describe('Spalten-Sichtbarkeit speichern', () => {
  beforeEach(() => {
    __resetSpaltenSichtbarkeitSpeichern();
    window.toastSystem = { show: vi.fn() };
  });

  it('schickt per RPC nur den Patch und liefert den Serverstand mit fremden Änderungen', async () => {
    const db = installiereSichtbarkeitsDb({ 'kampagne:k1': ['custom:a'] });
    db.listen['kampagne:k1'] = ['custom:a', 'custom:b'];
    const server = await speichereSichtbarkeit({ tabelle: 'kampagne', id: 'k1', patch: sichtbarkeitsPatch('col-tags', true) });

    expect(db.rpcAufrufe[0].params).toEqual({
      p_tabelle: 'kampagne', p_id: 'k1', p_entfernen: ['col-tags', 'show:col-tags'], p_hinzufuegen: ['show:col-tags']
    });
    expect(server).toEqual(['custom:a', 'custom:b', 'show:col-tags']);
    expect(db.updates).toEqual([]);
  });

  it('ohne RPC liest es frisch, wendet den Patch an und merkt sich das Fehlen', async () => {
    const db = installiereSichtbarkeitsDb({ 'strategie:s1': ['fixed:prio'] }, { rpcFehlt: true });
    const server = await speichereSichtbarkeit({ tabelle: 'strategie', id: 's1', patch: sichtbarkeitsPatch('custom:x', false) });
    expect(server).toEqual(['fixed:prio', 'custom:x']);
    await speichereSichtbarkeit({ tabelle: 'strategie', id: 's1', patch: sichtbarkeitsPatch('custom:x', true) });
    expect(db.rpcAufrufe).toHaveLength(1);
    expect(db.listen['strategie:s1']).toEqual(['fixed:prio', 'show:custom:x']);
  });

  it('ohne RPC und mit Ladefehler schreibt es nichts', async () => {
    const db = installiereSichtbarkeitsDb({ 'creator_list:l1': ['ml-col-ort'] }, { rpcFehlt: true, selectFehler: true });
    await expect(speichereSichtbarkeit({ tabelle: 'creator_list', id: 'l1', patch: sichtbarkeitsPatch('a', false) })).rejects.toBeTruthy();
    expect(db.updates).toEqual([]);
  });

  it('ladeSichtbarkeit wirft bei Fehler statt eine leere Liste zu liefern', async () => {
    installiereSichtbarkeitsDb({}, { selectFehler: true });
    await expect(ladeSichtbarkeit('kampagne', 'k1')).rejects.toBeTruthy();
  });

  it('toggleMitRollback: optimistisch, dann Serverstand', async () => {
    installiereSichtbarkeitsDb({ 'kampagne:k1': ['custom:b'] });
    let lokal = [];
    const stand = [];
    const server = await toggleMitRollback({
      lesen: () => lokal,
      setzen: (liste) => { lokal = liste; stand.push(liste); },
      tabelle: 'kampagne', id: 'k1', patch: sichtbarkeitsPatch('custom:a', false)
    });
    expect(stand[0]).toEqual(['custom:a']);
    expect(server).toEqual(['custom:b', 'custom:a']);
    expect(lokal).toEqual(['custom:b', 'custom:a']);
  });

  it('toggleMitRollback: bei Fehler gilt der frische Stand und es kommt ein Toast', async () => {
    installiereSichtbarkeitsDb({ 'kampagne:k1': ['custom:b'] }, { rpcFehler: { code: '42501', message: 'nein' } });
    let lokal = ['custom:b'];
    const server = await toggleMitRollback({
      lesen: () => lokal, setzen: (liste) => { lokal = liste; },
      tabelle: 'kampagne', id: 'k1', patch: sichtbarkeitsPatch('custom:a', false)
    });
    expect(server).toBeNull();
    expect(lokal).toEqual(['custom:b']);
    expect(window.toastSystem.show).toHaveBeenCalledWith(expect.any(String), 'error');
  });

  it('toggleMitRollback: überschneidende Aufträge enden auf dem Serverstand, egal in welcher Reihenfolge', async () => {
    const db = installiereSichtbarkeitsDb({ 'kampagne:k1': [] });
    const antworten = [];
    window.supabase.rpc = (name, params) => new Promise((resolve) => {
      antworten.push(() => {
        const key = `${params.p_tabelle}:${params.p_id}`;
        db.listen[key] = wendePatchAn(db.listen[key], { entfernen: params.p_entfernen, hinzufuegen: params.p_hinzufuegen });
        resolve({ data: db.listen[key], error: null });
      });
    });
    let lokal = [];
    const ctx = { lesen: () => lokal, setzen: (liste) => { lokal = liste; }, tabelle: 'kampagne', id: 'k1' };
    const erster = toggleMitRollback({ ...ctx, patch: sichtbarkeitsPatch('a', false) });
    const zweiter = toggleMitRollback({ ...ctx, patch: sichtbarkeitsPatch('b', false) });
    antworten[1]();
    antworten[0]();
    await Promise.all([erster, zweiter]);
    expect(lokal).toEqual(['b', 'a']);
    expect(db.listen['kampagne:k1']).toEqual(['b', 'a']);
  });
});
