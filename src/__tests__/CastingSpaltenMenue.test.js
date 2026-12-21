import { beforeEach, describe, expect, it, vi } from 'vitest';
import { castingSpaltenEintraege, erstelleCastingSpaltenMenue } from '../modules/creator-auswahl/castingSpaltenMenue.js';
import { PLATTFORM_ZEILEN } from '../modules/creator-auswahl/sourcingSpaltenKatalog.js';
import { TT_SPALTEN, wendePresetAn } from '../modules/creator-auswahl/sourcingSpaltenPreset.js';
import { ausloeser, checkbox, schalte, stubAnimationFrame, warte, zeile, zeilenIds, zieh } from './spaltenMenueTestKit.js';

function casting({ liste = { liste_typ: 'mix' }, hiddenColumns = [], eigene = [], dataLoader = null } = {}) {
  return {
    liste,
    hiddenColumns,
    customColumns: { getOrderedColumns: () => eigene, columns: eigene, order: [], dataLoader },
    saveColumnVisibility: vi.fn(),
    saveColumnOrder: vi.fn(async () => {}),
    rerenderTable: vi.fn()
  };
}

beforeEach(() => {
  document.body.innerHTML = '';
  stubAnimationFrame(vi);
  window.toastSystem = { show: vi.fn() };
});

describe('Casting: Spalten im Menü', () => {
  it('zeigt die beweglichen Spalten in Standardreihenfolge, ohne Bild, Name und Aktionen', () => {
    const ids = castingSpaltenEintraege({ liste: { liste_typ: 'mix' } }).map(e => e.id);

    expect(ids.slice(0, 4)).toEqual(['cp-col-plattform', 'cp-col-follower', 'cp-col-engagement', 'cp-col-views-12']);
    const abNotiz = ids.indexOf('cp-col-notiz');
    expect(ids.slice(abNotiz, abNotiz + 7)).toEqual([
      'cp-col-notiz', 'cp-col-angebot-intern', 'cp-col-kunden-feedback', 'cp-col-status',
      'cp-col-feedback', 'cp-col-location', 'cp-col-mail'
    ]);
    for (const weg of ['cp-col-bild', 'cp-col-name', 'cp-col-actions', 'cp-col-telefon', 'cp-col-nutzungsrechte', 'cp-col-reichweite-garantie', 'cp-col-matching']) {
      expect(ids, weg).not.toContain(weg);
    }
  });

  it('folgt einer gespeicherten Reihenfolge und lässt die alte Bild-Spalte weg', () => {
    const ids = castingSpaltenEintraege({ liste: { column_order: ['cp-col-status', 'cp-col-bild', 'cp-col-plattform'] } }).map(e => e.id);
    expect(ids.slice(0, 2)).toEqual(['cp-col-status', 'cp-col-plattform']);
    expect(ids).not.toContain('cp-col-bild');
  });

  it('nimmt eigene Spalten mit Stift auf', () => {
    const eintraege = castingSpaltenEintraege({
      liste: {},
      customColumns: { getOrderedColumns: () => [{ id: 'abc', name: 'Eigene Notiz', _anchor: null }] }
    });
    const eigene = eintraege.find(e => e.id === 'custom:abc');
    expect(eigene).toMatchObject({ label: 'Eigene Notiz', eigeneId: 'abc' });
    expect(eintraege.find(e => e.id === 'cp-col-notiz').eigeneId).toBeNull();
  });

  it('erklärt am Namen, wenn das Briefing alle Plattformen einer Spalte ausblendet', () => {
    const [id, zeilen] = Object.entries(PLATTFORM_ZEILEN)[0];
    const leer = castingSpaltenEintraege({ liste: {}, hiddenColumns: zeilen.map(z => z.key) }).find(e => e.id === id);
    const voll = castingSpaltenEintraege({ liste: {}, hiddenColumns: [] }).find(e => e.id === id);
    expect(leer.hinweis).toBe('Das Briefing blendet alle Plattformen dieser Spalte aus');
    expect(voll.hinweis).toBe('');
  });
});

describe('Casting: Menü speichert über das Detail', () => {
  it('meldet eine abgeschaltete Spalte als Patch', () => {
    const detail = casting({ hiddenColumns: ['cp-col-mail'] });
    erstelleCastingSpaltenMenue(detail).oeffne(ausloeser());

    expect(checkbox('cp-col-mail').checked).toBe(false);
    schalte('cp-col-location', false);
    expect(detail.saveColumnVisibility).toHaveBeenCalledWith({
      entfernen: ['cp-col-location', 'show:cp-col-location'],
      hinzufuegen: ['cp-col-location']
    });
  });

  it('meldet die neue Reihenfolge nach dem Ziehen', async () => {
    const detail = casting();
    erstelleCastingSpaltenMenue(detail).oeffne(ausloeser());

    zieh(zeile('cp-col-status'), zeile('cp-col-plattform'));
    await warte();
    expect(zeilenIds().indexOf('cp-col-status')).toBeLessThan(zeilenIds().indexOf('cp-col-plattform'));
    expect(detail.saveColumnOrder).toHaveBeenCalledTimes(1);
    expect(detail.saveColumnOrder.mock.calls[0][0][0]).toBe('cp-col-status');
  });

  it('bietet eigene Spalten nur mit geladenem Data-Loader an', () => {
    erstelleCastingSpaltenMenue(casting()).oeffne(ausloeser());
    expect(document.querySelector('[data-spalte-hinzufuegen]')).toBeNull();

    erstelleCastingSpaltenMenue(casting({ dataLoader: {} })).oeffne(ausloeser('b2'));
    expect(document.querySelector('[data-spalte-hinzufuegen]')).not.toBeNull();
  });
});

describe('wendePresetAn', () => {
  it('ersetzt nur die Preset-Spalten', () => {
    expect(wendePresetAn(['cp-col-mail', ...TT_SPALTEN], { liste_typ: 'mix' })).toEqual(['cp-col-mail']);
  });

  it('vertraegt fehlende Eingaben', () => {
    expect(wendePresetAn()).toEqual([]);
  });
});
