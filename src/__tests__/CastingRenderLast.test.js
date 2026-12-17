import { describe, it, expect, vi } from 'vitest';
import { CreatorAuswahlDetail } from '../modules/creator-auswahl/CreatorAuswahlDetail.js';
import { renderSnapshot } from '../core/customColumns/customColumnsRenderSnapshot.js';
import { EntityCustomColumnsManager } from '../core/customColumns/EntityCustomColumnsManager.js';
import { SHACKLE_ORIGIN, SHACKLE_OFFEN_TRANSFORM } from '../core/animation/freigabePuls.js';
import { rowDoc, tableDoc } from './sourcingTabelleTestKit.js';

const MIT_RECHT = { canCreateKooperation: true, liste: { kampagne_id: 'k1', produktion_id: 'p1' } };

function freigabeTeile(item, ctx = MIT_RECHT) {
  const btn = rowDoc(item, ctx).querySelector('[data-freigabe-btn]');
  return {
    btn,
    shackle: btn.querySelector('[data-freigabe-shackle]'),
    lock: btn.querySelector('[data-freigabe-lock]'),
    check: btn.querySelector('[data-freigabe-check]')
  };
}

describe('Freigabe-Button: Ruhezustand kommt aus dem Markup', () => {
  it('gesperrt: Buegel zu, Schloss sichtbar, kein Inline-Zustand', () => {
    const { shackle, lock, check } = freigabeTeile({ prio_1: true });
    expect(shackle.getAttribute('data-svg-origin')).toBe(SHACKLE_ORIGIN);
    expect(shackle.hasAttribute('transform')).toBe(false);
    expect(lock.getAttribute('style')).toBeNull();
    expect(check.getAttribute('style')).toBeNull();
  });

  it('bereit: Buegel offen als SVG-Transform mit GSAP-Ursprung', () => {
    const { btn, shackle } = freigabeTeile({ prio_1: true, zusage: true });
    expect(btn.dataset.state).toBe('ready');
    expect(shackle.getAttribute('transform')).toBe(SHACKLE_OFFEN_TRANSFORM);
    expect(shackle.getAttribute('data-svg-origin')).toBe(SHACKLE_ORIGIN);
  });

  it('freigegeben: Buegel offen, Schloss aus, Haken an', () => {
    const { btn, shackle, lock, check } = freigabeTeile({ prio_1: true, gebucht: true, creator_id: 'c1' }, {
      ...MIT_RECHT, freigegebeneCreatorIds: new Set(['c1'])
    });
    expect(btn.dataset.state).toBe('done');
    expect(shackle.getAttribute('transform')).toBe(SHACKLE_OFFEN_TRANSFORM);
    expect(lock.style.opacity).toBe('0');
    expect(check.style.opacity).toBe('1');
  });
});

describe('Eigene Spalten: einmal pro Render geordnet', () => {
  function manager() {
    const m = new EntityCustomColumnsManager({
      parentType: 'sourcing', parentTable: 'creator_auswahl', anchorColumns: ['cp-col-notiz', 'cp-col-vk']
    });
    m.columns = [
      { id: 'a', name: 'A', type: 'text', position: 0 },
      { id: 'b', name: 'B', type: 'text', position: 1 }
    ];
    m.order = [{ id: 'custom:a', after: 'cp-col-notiz' }, 'custom:b'];
    return m;
  }

  it('zeichnet dieselben Zellen wie der Manager', () => {
    const m = manager();
    const snap = renderSnapshot(m);
    for (const anker of ['cp-col-notiz', 'cp-col-vk']) {
      expect(snap.renderCellsAt(anker, 'i1', [], false)).toBe(m.renderCellsAt(anker, 'i1', [], false));
      expect(snap.renderHeadersAt(anker, [], false)).toBe(m.renderHeadersAt(anker, [], false));
    }
    expect(snap.renderCells('i1', [], false)).toBe(m.renderCells('i1', [], false));
    expect(snap.visibleCount([], false)).toBe(2);
  });

  it('ordnet die Spalten fuer eine ganze Tabelle nur einmal', () => {
    const m = manager();
    const spy = vi.spyOn(m, 'getOrderedColumns');
    const items = Array.from({ length: 20 }, (_, i) => ({ id: `i${i}` }));
    tableDoc(items, { customManager: renderSnapshot(m) });
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('Render-Kontext: Filter und Zaehler einmal pro Render', () => {
  function detail() {
    const d = new CreatorAuswahlDetail();
    d.items = [{ id: '1', name: 'Anna' }, { id: '2', name: 'Ben', abgelehnt: true }];
    d.liste = { teilbereich: '' };
    d.activeTab = 'offen';
    return d;
  }

  it('filtert die Basismenge genau einmal und liefert Reiter und Zaehler daraus', () => {
    const d = detail();
    const spy = vi.spyOn(d, 'getBaseFilteredItems');
    const ctx = d.getRenderContext();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(ctx.items.map(i => i.id)).toEqual(['1']);
    expect(ctx.tabCounts.offen).toBe(1);
    expect(ctx.tabCounts.abgelehnt).toBe(1);
    expect(ctx.hasAnyItems).toBe(true);
  });

  it('der Zeilen-Kontext fuer Einzelzeilen filtert gar nicht', () => {
    const d = detail();
    const spy = vi.spyOn(d, 'getBaseFilteredItems');
    const ctx = d.getZeilenKontext();
    expect(spy).not.toHaveBeenCalled();
    expect(ctx.items).toBeUndefined();
    expect(ctx.tabCounts).toBeUndefined();
  });

  it('rechnet die Spaltenfolge nur bei eigener Reihenfolge vorab', () => {
    const d = detail();
    expect(d.getZeilenKontext().spaltenfolge).toBeNull();
    d.liste.column_order = ['cp-col-vk', 'cp-col-notiz'];
    const folge = d.getZeilenKontext().spaltenfolge;
    expect(folge.indexOf('cp-col-vk')).toBeLessThan(folge.indexOf('cp-col-notiz'));
  });
});
