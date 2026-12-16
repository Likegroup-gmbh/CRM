import { describe, it, expect } from 'vitest';
import {
  isColumnPreferredVisible,
  isColumnVisible,
  setColumnPreferredVisible,
  showColumnKey,
  orderWithMovableSequence,
  getOrderedColumns,
  getConfigurableColumns,
  getDefaultColumnIds,
  TEAM_ONLY_COLUMNS
} from '../modules/kampagne/columns/ColumnRegistry.js';
import { videoSelect } from '../modules/kampagne/videoTableQueries.js';
import { renderEkInner } from '../modules/kampagne/videoTableKostenZellen.js';

describe('Video-Spalten Sichtbarkeit', () => {
  it('blendet Altspalten ohne Eintrag aus', () => {
    expect(isColumnPreferredVisible('col-organic-paid', [])).toBe(false);
    expect(isColumnPreferredVisible('col-organic-paid', ['col-organic-paid'])).toBe(false);
    expect(isColumnVisible('col-organic-paid', [], false)).toBe(false);
    expect(isColumnVisible('col-organic-paid', null, false)).toBe(false);
  });

  it('zeigt Altspalten nur mit show-Marker', () => {
    expect(isColumnPreferredVisible('col-organic-paid', ['show:col-organic-paid'])).toBe(true);
    expect(isColumnVisible('col-organic-paid', ['show:col-organic-paid'], false)).toBe(true);
  });

  it('lässt neue Spalten beim leeren Array sichtbar und versteckt sie über die ID', () => {
    expect(isColumnPreferredVisible('col-skript', [])).toBe(true);
    expect(isColumnPreferredVisible('col-skript', ['col-skript'])).toBe(false);
    expect(isColumnVisible('col-skript', [], false)).toBe(true);
    expect(isColumnVisible('custom:abc', ['custom:abc'], false)).toBe(false);
  });

  it('schreibt beim Einschalten den show-Marker und entfernt die Spalten-ID', () => {
    expect(setColumnPreferredVisible(['col-organic-paid'], 'col-organic-paid', true)).toEqual(['show:col-organic-paid']);
    expect(setColumnPreferredVisible(['show:col-organic-paid', 'col-skript'], 'col-organic-paid', false)).toEqual([
      'col-skript',
      'col-organic-paid'
    ]);
  });

  it('schreibt auch bei normalen Spalten einen ausdrücklichen Eintrag (ADR 0098)', () => {
    expect(setColumnPreferredVisible([], 'col-skript', false)).toEqual(['col-skript']);
    expect(setColumnPreferredVisible(['col-skript', 'show:col-skript'], 'col-skript', true)).toEqual(['show:col-skript']);
    expect(isColumnPreferredVisible('col-skript', ['show:col-skript'])).toBe(true);
  });
});

describe('Neue Kooperationstabelle (ADR 0088)', () => {
  const NEU = [
    'col-nr', 'col-creator', 'col-status', 'col-vertrag', 'col-produkt', 'col-content-format',
    'col-anzahl-videos', 'col-video-name', 'col-ek-video', 'col-vk-video', 'col-extra-kosten', 'col-idee-strategie',
    'col-skript', 'col-video-content-deadline', 'col-posting-datum', 'col-upload-feedback',
    'col-freigabe', 'col-link-live'
  ];
  const ALT = [
    'col-koop-name', 'col-tags', 'col-nutzungsrechte', 'col-start-datum', 'col-video-nr',
    'col-video-script-deadline', 'col-video-typ', 'col-thema', 'col-organic-paid',
    'col-lieferadresse', 'col-telefon', 'col-paket-tracking', 'col-drehort', 'col-link-skript',
    'col-skript-freigegeben', 'col-link-content', 'col-stills', 'col-feedback-cj-1', 'col-feedback-kunde-1',
    'col-caption', 'col-finale-version', 'col-stats-views', 'col-stats-likes', 'col-stats-comments'
  ];

  it('Standard-Reihenfolge beginnt mit den neuen Spalten, Aktionen hinten', () => {
    const ids = getOrderedColumns({ columnOrder: null, customColumns: [] }).map(c => c.id);
    expect(ids.slice(0, NEU.length)).toEqual(NEU);
    expect(ids.at(-1)).toBe('col-actions');
  });

  it('neue Spalten sind ohne Eintrag sichtbar, Altspalten nur mit show-Marker', () => {
    const vorher = window.permissionSystem;
    const vorherPreise = window.canSeePricing;
    window.permissionSystem = { canEdit: () => true };
    window.canSeePricing = () => true;
    for (const id of NEU) expect(isColumnVisible(id, [], false), id).toBe(true);
    window.permissionSystem = vorher;
    window.canSeePricing = vorherPreise;
    for (const id of ALT) {
      expect(isColumnVisible(id, [], false), id).toBe(false);
      expect(isColumnVisible(id, [showColumnKey(id)], false), id).toBe(true);
    }
  });

  it('Altspalten bleiben in „Tabelle anpassen“', () => {
    const ids = getConfigurableColumns({ columnOrder: null, customColumns: [] }).map(c => c.id);
    for (const id of ALT) expect(ids, id).toContain(id);
  });

  it('Kunden sehen weder Vertrag noch EK, Extrakosten oder Live-Link', () => {
    for (const id of ['col-vertrag', 'col-ek-video', 'col-extra-kosten', 'col-link-live']) {
      expect(isColumnVisible(id, [showColumnKey(id)], true), id).toBe(false);
    }
    for (const id of ['col-vk-video', 'col-produkt', 'col-idee-strategie', 'col-skript', 'col-freigabe', 'col-upload-feedback']) {
      expect(isColumnVisible(id, [], true), id).toBe(true);
    }
  });

  it('EK und VK sind getrennte Spalten, EK braucht das Preisrecht', () => {
    const ids = getDefaultColumnIds();
    expect(ids.indexOf('col-vk-video')).toBe(ids.indexOf('col-ek-video') + 1);
    const vorher = window.canSeePricing;
    window.canSeePricing = () => false;
    expect(isColumnVisible('col-ek-video', [], false)).toBe(false);
    expect(isColumnVisible('col-vk-video', [], false)).toBe(true);
    window.canSeePricing = () => true;
    expect(isColumnVisible('col-ek-video', [], false)).toBe(true);
    window.canSeePricing = vorher;
  });

  it('EK-Zelle zeigt den Einkaufspreis des Content-Stücks, ohne Wert einen Strich', () => {
    expect(renderEkInner({ einkaufspreis_netto: 1250 })).toContain('1.250,00 €');
    expect(renderEkInner({ einkaufspreis_netto: null })).toContain('—');
    expect(renderEkInner({ einkaufspreis_netto: 0 })).toContain('—');
  });

  it('Kunden laden den Verkaufspreis (VK), nie den Einkaufspreis', () => {
    expect(videoSelect(true)).toMatch(/\bverkaufspreis_netto\b/);
    expect(videoSelect(true)).not.toMatch(/einkaufspreis/);
    expect(videoSelect(false)).toMatch(/einkaufspreis_netto/);
  });
});

describe('Zurückgeholte Spalten', () => {
  it('kommen an ihre Default-Position, wenn eine gespeicherte Reihenfolge sie nicht kennt', () => {
    const gespeichert = ['col-nr', 'col-creator', 'col-vertrag', 'col-status', 'col-nutzungsrechte',
      'col-video-name', 'col-stills', 'col-freigabe', 'col-posting-datum', 'col-actions'];
    const store = { columnOrder: gespeichert, customColumns: [] };
    const ids = getOrderedColumns(store).map(c => c.id);

    for (const id of getDefaultColumnIds()) expect(ids, id).toContain(id);
    expect(ids.filter(id => gespeichert.includes(id))).toEqual(gespeichert);
    expect(ids.indexOf('col-start-datum')).toBe(ids.indexOf('col-nutzungsrechte') + 1);
    expect(ids.at(-1)).toBe('col-actions');
  });

  it('Gesamtanzahl „Videos“ ist raus, auch aus einer gespeicherten Reihenfolge', () => {
    const store = { columnOrder: ['col-nr', 'col-creator', 'col-videoanzahl', 'col-video-nr', 'col-actions'], customColumns: [] };
    expect(getDefaultColumnIds()).not.toContain('col-videoanzahl');
    expect(getOrderedColumns(store).map(c => c.id)).not.toContain('col-videoanzahl');
    expect(getOrderedColumns(store).map(c => c.id)).toContain('col-video-nr');
  });

  it('Live Link und Zahlen nur fürs Team, Kunden lesen kooperation_post nicht', () => {
    expect([...TEAM_ONLY_COLUMNS].sort()).toEqual(['col-link-live', 'col-stats-comments', 'col-stats-likes', 'col-stats-views']);
    expect(isColumnVisible('col-link-live', [], false)).toBe(true);
    for (const id of TEAM_ONLY_COLUMNS) {
      expect(isColumnVisible(id, [showColumnKey(id)], true), id).toBe(false);
    }
  });
});

describe('orderWithMovableSequence', () => {
  it('lässt Nr und Creator vorne und Aktionen hinten', () => {
    const store = { columnOrder: null, customColumns: [] };
    const order = orderWithMovableSequence(store, ['col-vertrag', 'col-status']);

    expect(order.slice(0, 4)).toEqual(['col-nr', 'col-creator', 'col-vertrag', 'col-status']);
    expect(order.at(-1)).toBe('col-actions');
    expect(order.filter(id => id === 'col-status')).toHaveLength(1);
  });
});
