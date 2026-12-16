import { beforeEach, describe, expect, it, vi } from 'vitest';
import { castingDetailSpaltenMethods } from '../modules/creator-auswahl/CastingDetailSpalten.js';
import {
  castingSichtbarkeitsPatch,
  isColumnVisibleForCustomer,
  migrateHiddenColumns
} from '../modules/creator-auswahl/sourcingSpaltenSichtbarkeit.js';
import { wendePresetAn } from '../modules/creator-auswahl/sourcingSpaltenPreset.js';
import { sichtbarkeitsPatch, wendePatchAn } from '../core/table/spaltenSichtbarkeit.js';
import { __resetSpaltenSichtbarkeitSpeichern } from '../core/table/spaltenSichtbarkeitSpeichern.js';
import { flush, installiereSichtbarkeitsDb } from './spaltenSichtbarkeitTestKit.js';

function castingDetail(roh) {
  const detail = Object.assign(Object.create(castingDetailSpaltenMethods), {
    listeId: 'l1',
    liste: { hidden_columns: roh },
    rerenderTable: vi.fn()
  });
  detail.loadColumnVisibilitySettings();
  return detail;
}

beforeEach(() => {
  window.toastSystem = { show: vi.fn() };
  __resetSpaltenSichtbarkeitSpeichern();
});

describe('Casting: Patch statt ganzer Liste', () => {
  it('schickt nur die eine Spalte und übernimmt Änderungen anderer vom Server', async () => {
    const db = installiereSichtbarkeitsDb({ 'creator_auswahl:l1': ['cp-col-mail', 'cp-col-typ'] });
    const detail = castingDetail(['cp-col-mail']);

    await detail.saveColumnVisibility(sichtbarkeitsPatch('cp-col-location', false));
    expect(db.rpcAufrufe[0].params).toMatchObject({
      p_tabelle: 'creator_auswahl',
      p_entfernen: ['cp-col-location', 'show:cp-col-location'],
      p_hinzufuegen: ['cp-col-location']
    });
    expect(db.updates).toEqual([]);
    expect(detail.hiddenColumns).toEqual(['cp-col-mail', 'cp-col-typ', 'cp-col-location']);
    expect(detail.liste.hidden_columns).toEqual(['cp-col-mail', 'cp-col-typ', 'cp-col-location']);
  });

  it('dreht bei Fehler zurück und meldet es', async () => {
    installiereSichtbarkeitsDb({ 'creator_auswahl:l1': ['cp-col-mail'] }, { rpcFehler: true, selectFehler: true });
    const detail = castingDetail(['cp-col-mail']);

    await detail.saveColumnVisibility(sichtbarkeitsPatch('cp-col-mail', true));
    await flush();
    expect(detail.hiddenColumns).toEqual(['cp-col-mail']);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Spalte konnte nicht gespeichert werden', 'error');
  });

  it('migriert Altbestand im selben Patch mit, damit der Schalter beim Neuladen hält', () => {
    const roh = ['cp-col-links', 'cp-col-mail'];
    const patch = castingSichtbarkeitsPatch(roh, sichtbarkeitsPatch('cp-col-link-ig', true));
    const gespeichert = wendePatchAn(roh, patch);

    expect(gespeichert).not.toContain('cp-col-links');
    const nachLaden = migrateHiddenColumns(gespeichert);
    expect(isColumnVisibleForCustomer('cp-col-link-ig', false, nachLaden)).toBe(true);
    expect(nachLaden).toContain('cp-col-link-tt');
    expect(nachLaden).toContain('cp-col-mail');
  });

  it('lässt den Patch unverändert, wenn nichts zu migrieren ist', () => {
    const patch = sichtbarkeitsPatch('cp-col-mail', false);
    expect(castingSichtbarkeitsPatch(['cp-col-typ'], patch)).toBe(patch);
  });
});

describe('Casting: Leser und Presets kennen show:', () => {
  it('zeigt eine Spalte mit show:-Eintrag und versteckt sie mit dem Key', () => {
    expect(isColumnVisibleForCustomer('cp-col-mail', false, ['show:cp-col-mail'])).toBe(true);
    expect(isColumnVisibleForCustomer('cp-col-mail', false, ['cp-col-mail'])).toBe(false);
    expect(isColumnVisibleForCustomer('cp-col-mail', false, null)).toBe(true);
  });

  it('Preset räumt veraltete show:-Einträge seiner Spalten ab', () => {
    const nachher = wendePresetAn(['show:cp-col-link-tt', 'show:cp-col-mail'], { liste_typ: 'mix' });
    expect(nachher).not.toContain('show:cp-col-link-tt');
    expect(nachher).toContain('show:cp-col-mail');
  });
});
