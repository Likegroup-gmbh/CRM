// Das 30er-Fenster (Ø Views 30, Prognose-CPM 30, Preis 30) ist in der Casting-Ansicht ausgeblendet.
// Daten, Berechnung und Zell-Markup bleiben, ein Schalter in sourcingSpaltenKatalog.js holt alles zurück.

import { describe, it, expect } from 'vitest';
import {
  DEAKTIVIERTE_SPALTEN,
  FENSTER_30_SICHTBAR,
  SOURCING_SPALTEN,
  sichtbareViews
} from '../modules/creator-auswahl/sourcingSpaltenKatalog.js';
import { isColumnVisibleForCustomer } from '../modules/creator-auswahl/sourcingSpaltenSichtbarkeit.js';
import { SourcingTabelleAnpassenDrawer } from '../modules/creator-auswahl/SourcingTabelleAnpassenDrawer.js';
import { renderBody } from '../modules/creator-auswahl/castingDetailDrawerView.js';
import { baseCtx, cell, tableDoc } from './sourcingTabelleTestKit.js';

const SPALTEN_30 = ['cp-col-views-30', 'cp-col-cpm-30', 'cp-col-prognose-cpm-30'];
const ITEM = { id: 'i1', name: 'Ada', ig_views_12: 1000, ig_views_30: 2000, cpm_ig_12: 5, cpm_ig_30: 4 };

function klassen(selector, doc) {
  return Array.from(doc.querySelectorAll(selector))
    .map(el => Array.from(el.classList).find(c => c.startsWith('cp-col-')));
}

describe('30er-Fenster ausgeblendet', () => {
  it('steht im Schalter auf aus und die drei 30er-Spalten sind abgeschaltet', () => {
    expect(FENSTER_30_SICHTBAR).toBe(false);
    for (const spalte of SPALTEN_30) {
      expect(DEAKTIVIERTE_SPALTEN).toContain(spalte);
      expect(isColumnVisibleForCustomer(spalte, false, [])).toBe(false);
      expect(isColumnVisibleForCustomer(spalte, true, [])).toBe(false);
    }
  });

  it('lässt Views 12, Prognose-CPM 12 und Preis/Stück aktiv', () => {
    for (const spalte of ['cp-col-views-12', 'cp-col-prognose-cpm-12', 'cp-col-preis-stueck']) {
      expect(DEAKTIVIERTE_SPALTEN).not.toContain(spalte);
    }
  });

  it('behält die Spalten im Katalog, damit der Schalter sie wieder einblenden kann', () => {
    expect(SOURCING_SPALTEN).toContain('cp-col-views-30');
    expect(SOURCING_SPALTEN).toContain('cp-col-prognose-cpm-30');
  });

  it('versteckt Kopf und Zellen, ohne das Markup zu verlieren', () => {
    const zelle = cell('cp-col-views-30', ITEM);
    expect(zelle).not.toBeNull();
    expect(zelle.getAttribute('style')).toContain('display:none');

    const prognose = cell('cp-col-prognose-cpm-30', ITEM);
    expect(prognose.getAttribute('style')).toContain('display:none');

    const doc = tableDoc([ITEM]);
    for (const th of doc.querySelectorAll('thead th.cp-col-views-30, thead th.cp-col-prognose-cpm-30')) {
      expect(th.getAttribute('style')).toContain('display:none');
    }
  });

  it('zeigt die 12er-Spalten weiter', () => {
    const doc = tableDoc([ITEM]);
    const sichtbar = klassen('thead th', doc).filter((c, i) => {
      const th = doc.querySelectorAll('thead th')[i];
      return !th.getAttribute('style')?.includes('display:none');
    });

    for (const spalte of SPALTEN_30) expect(sichtbar).not.toContain(spalte);
    expect(sichtbar).toContain('cp-col-views-12');
    expect(sichtbar).toContain('cp-col-prognose-cpm-12');
  });

  it('bietet die 30er-Spalten nicht unter "Tabelle anpassen" an', () => {
    const drawer = new SourcingTabelleAnpassenDrawer({ liste: {}, hiddenColumns: [] });
    const angeboten = drawer.columns.map(c => c.className);

    for (const spalte of SPALTEN_30) expect(angeboten).not.toContain(spalte);
    expect(angeboten).toContain('cp-col-views-12');
  });

  it('nennt in der Detailansicht nur noch die 12er-Preise', () => {
    const detail = { liste: {}, isKunde: false, canEdit: true, items: [ITEM], ...baseCtx() };
    const html = renderBody(detail, { ...ITEM, tt_views_12: 900, tt_views_30: 1100, link_tiktok: 'https://www.tiktok.com/@ada' });

    expect(html).toContain('Preis 12 Reels');
    expect(html).not.toContain('Preis 30 Reels');
    expect(html).not.toContain('Preis 30 Videos TikTok');
  });

  it('sichtbareViews nimmt ohne 30er-Fenster immer den 12er-Schnitt', () => {
    expect(sichtbareViews(2000, 1000)).toBe(1000);
    expect(sichtbareViews(2000, null)).toBeNull();
    expect(sichtbareViews(null, 900)).toBe(900);
  });
});
