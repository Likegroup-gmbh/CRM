import { beforeEach, describe, expect, it, vi } from 'vitest';
import { erstelleKooperationSpaltenMenue } from '../modules/kampagne/kooperationSpaltenMenue.js';
import { erstelleKonzeptSpaltenMenue } from '../modules/strategie/konzeptSpaltenMenue.js';
import { StrategieDetail } from '../modules/strategie/StrategieDetail.js';
import { renderProduktionHeaderActions } from '../modules/kampagne/kampagneHeaderActions.js';
import { renderWerkzeugleiste } from '../modules/kampagne/kampagneWerkzeugleiste.js';
import {
  baueStrategieSpaltenfolge,
  standardBeweglicheSpalten,
  uebernehmeEigeneReihenfolge
} from '../modules/strategie/strategieSpaltenfolge.js';
import { installiereSichtbarkeitsDb } from './spaltenSichtbarkeitTestKit.js';
import { ausloeser, checkbox, schalte, stubAnimationFrame, warte, zeile, zeilenIds, zeilenLabels, zieh } from './spaltenMenueTestKit.js';

beforeEach(() => {
  document.body.innerHTML = '';
  stubAnimationFrame(vi);
  window.toastSystem = { show: vi.fn() };
});

describe('Konzept – Spaltenfolge', () => {
  it('hängt eigene Spalten ohne gespeicherte Folge hinten an', () => {
    const folge = baueStrategieSpaltenfolge({ customColumnIds: ['custom:abc'] });
    expect(folge.at(-1)).toBe('custom:abc');
    expect(folge.slice(0, 2)).toEqual(standardBeweglicheSpalten().slice(0, 2));
  });

  it('behält eine gespeicherte Folge und setzt neue feste Spalten an ihren Platz', () => {
    const ohneDauer = standardBeweglicheSpalten().filter(id => id !== 'col-dauer');
    const folge = baueStrategieSpaltenfolge({
      columnOrder: ['custom:abc', ...ohneDauer],
      customColumnIds: ['custom:abc']
    });

    expect(folge[0]).toBe('custom:abc');
    expect(folge[folge.indexOf('col-funnel') + 1]).toBe('col-dauer');
  });

  it('zieht eigene Spalten nur untereinander um', () => {
    const next = uebernehmeEigeneReihenfolge(
      ['col-prio', 'custom:a', 'col-status', 'custom:b'],
      ['custom:b', 'custom:a', 'custom:c']
    );
    expect(next).toEqual(['col-prio', 'custom:b', 'col-status', 'custom:a', 'custom:c']);
  });
});

describe('Spalten-Menü Konzept', () => {
  function konzept({ hidden = [], columnOrder = null } = {}) {
    return {
      hiddenColumns: hidden,
      columnOrder,
      customColumns: { getOrderedColumns: () => [{ id: 'abc', name: 'Notiz' }] },
      columnContext: () => null,
      saveColumnVisibility: vi.fn(),
      saveColumnOrder: vi.fn(async function (order) { this.columnOrder = order; }),
      rerenderItemsTable: vi.fn()
    };
  }

  it('stellt Creator fest oben, lässt den Rest ziehen und führt Transkript als ausblendbare Spalte', async () => {
    const detail = konzept();
    erstelleKonzeptSpaltenMenue(detail).oeffne(ausloeser());

    const ids = zeilenIds();
    expect(ids[0]).toBe('col-creator');
    expect(zeile('col-creator').querySelector('[data-spalte-griff]')).toBeNull();
    expect(ids).toContain('custom:abc');
    expect(ids).toContain('col-transkript');
    expect(ids).not.toContain('col-auswahl');
    expect(zeile('custom:abc').querySelector('[data-spalte-bearbeiten]')).toBeNull();

    zieh(zeile('col-status'), zeile('col-prio'));
    await warte();
    const gemeldet = detail.saveColumnOrder.mock.calls[0][0];
    expect(gemeldet).not.toContain('col-creator');
    expect(gemeldet.indexOf('col-status')).toBeLessThan(gemeldet.indexOf('col-prio'));
    expect(detail.rerenderItemsTable).toHaveBeenCalledTimes(1);
  });

  it('schaltet feste Spalten über ihren fixed:-Schlüssel', () => {
    const detail = konzept();
    erstelleKonzeptSpaltenMenue(detail).oeffne(ausloeser());
    schalte('col-prio', false);
    expect(detail.saveColumnVisibility).toHaveBeenCalledWith({ entfernen: ['fixed:prio', 'show:fixed:prio'], hinzufuegen: ['fixed:prio'] });
    schalte('custom:abc', false);
    expect(detail.saveColumnVisibility).toHaveBeenLastCalledWith({ entfernen: ['custom:abc', 'show:custom:abc'], hinzufuegen: ['custom:abc'] });
  });

  it('liest die Sichtbarkeit fester Spalten aus fixed:-Einträgen', () => {
    erstelleKonzeptSpaltenMenue(konzept({ hidden: ['fixed:produkt', 'show:fixed:transkript', 'custom:abc'] })).oeffne(ausloeser());
    expect(checkbox('col-produkt').checked).toBe(false);
    expect(checkbox('custom:abc').checked).toBe(false);
    expect(checkbox('col-transkript').checked).toBe(true);
    expect(checkbox('col-caption').checked).toBe(false);
    expect(checkbox('col-prio').checked).toBe(true);
  });
});

describe('Spalten-Menü Kooperation', () => {
  it('speichert die gezogene Reihenfolge in kampagne.column_order', async () => {
    const db = installiereSichtbarkeitsDb({ 'kampagne:kampagne-a': [] });
    const store = { columnOrder: null, customColumns: [], setColumnOrder(order) { this.columnOrder = order; } };
    const refilter = vi.fn();
    const detail = { kampagneId: 'kampagne-a', store, kampagneData: { video_table_hidden_columns: [] }, kooperationenVideoTable: { refilter } };
    erstelleKooperationSpaltenMenue(detail).oeffne(ausloeser());
    await warte();

    zieh(zeile('col-vertrag'), zeile('col-status'));
    await warte();
    expect(store.columnOrder.slice(0, 5)).toEqual(['col-nr', 'col-creator', 'col-vertrag', 'col-status', 'col-produkt']);
    expect(store.columnOrder.at(-1)).toBe('col-actions');
    expect(db.updates.at(-1)).toMatchObject({ tabelle: 'kampagne', id: 'kampagne-a' });
    expect(refilter).toHaveBeenCalledTimes(1);
  });

  it('listet alle Spalten', () => {
    installiereSichtbarkeitsDb({ 'kampagne:kampagne-a': [] });
    const store = { columnOrder: null, customColumns: [], setColumnOrder() {} };
    erstelleKooperationSpaltenMenue({ kampagneId: 'kampagne-a', store, kampagneData: {} }).oeffne(ausloeser());

    const labels = zeilenLabels();
    const erwartet = ['Tags', 'Thema', 'Konzept', 'Link Skript / Briefing', 'Skript', 'Stills', 'Finale Content-Freigabe',
      'Content', 'Caption', 'Finale Version', 'LG Feedback 1', 'Kunde Feedback 1', 'LG Feedback 3', 'Kunde Feedback 3',
      'Erstellt', 'Video-Nr', 'Live-Link', 'Views', 'Likes', 'Kommentare'];
    for (const label of erwartet) expect(labels, label).toContain(label);
    expect(labels).not.toContain('Videos');
    expect(labels.filter(label => label.startsWith('CJ'))).toEqual([]);
    expect(document.querySelector('[data-spalte-hinzufuegen]')).not.toBeNull();
  });
});

describe('Menüpunkt Spalten', () => {
  it('heißt im Konzept-Menü wie der Button', () => {
    const detail = new StrategieDetail();
    detail.canEdit = true;
    detail.strategie = {};
    const html = detail.renderAddItemActions();
    expect(html).toContain('id="btn-strategie-detail-column-visibility"');
    expect(html).toContain('Spalten');
    expect(html).not.toContain('Tabelle anpassen');
    expect(html).not.toContain('Sichtbarkeit anpassen');
    expect(html).not.toContain('btn-strategie-custom-columns');
    expect(html).not.toContain('Eigene Spalten');
  });

  it('steht als Spalten-Button in der Werkzeugleiste der Kooperationen, nicht mehr im ⋯', () => {
    window.canFeature = (name) => name === 'kampagneTableLayout';
    window.isInternal = () => false;
    const leiste = renderWerkzeugleiste({ linienDetail: {}, kooperationen: [] });
    const topbar = renderProduktionHeaderActions({ strategien: [], sourcingListenCount: 0 });
    expect(leiste).toContain('id="btn-column-visibility"');
    expect(leiste).toContain('<span>Spalten</span>');
    expect(leiste).not.toContain('Sichtbarkeit anpassen');
    expect(leiste).not.toContain('btn-custom-columns');
    expect(topbar).not.toContain('btn-column-visibility');
  });
});
