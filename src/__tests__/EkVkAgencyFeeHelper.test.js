import { describe, it, expect } from 'vitest';
import {
  isFilledPrice,
  collectEkVkPriceRows,
  calculateEkVkTotals,
  calculateAgencyFeeSummary,
  resolveAgencyFeeForViewer,
  filterPaidKooperationen,
  renderAgencyFeeCardHtml,
  renderKskCardHtml,
  sumPaidCreatorInvoices,
  calculateCreatorPaymentSummary,
  renderCreatorAnteilCardHtml,
} from '../core/budget/EkVkAgencyFeeHelper.js';

describe('isFilledPrice', () => {
  it('returns true for positive numbers', () => {
    expect(isFilledPrice(100)).toBe(true);
    expect(isFilledPrice('50.5')).toBe(true);
  });

  it('returns false for 0, null, undefined, empty string', () => {
    expect(isFilledPrice(0)).toBe(false);
    expect(isFilledPrice(null)).toBe(false);
    expect(isFilledPrice(undefined)).toBe(false);
    expect(isFilledPrice('')).toBe(false);
    expect(isFilledPrice(-10)).toBe(false);
  });
});

describe('collectEkVkPriceRows', () => {
  it('uses video-level when videos exist for a kooperation', () => {
    const koops = [{ id: 'k1', einkaufspreis_netto: 100, verkaufspreis_netto: 200 }];
    const videos = [
      { kooperation_id: 'k1', einkaufspreis_netto: 40, verkaufspreis_netto: 80 },
      { kooperation_id: 'k1', einkaufspreis_netto: 60, verkaufspreis_netto: 120 },
    ];
    const rows = collectEkVkPriceRows(koops, videos);
    expect(rows).toEqual([
      { ekNetto: 40, vkNetto: 80 },
      { ekNetto: 60, vkNetto: 120 },
    ]);
  });

  it('zaehlt Kooperationen ohne Video-Zeilen nicht (wie Produktions-Budget und DB-Guard)', () => {
    const koops = [{ id: 'k1', einkaufspreis_netto: 1575, verkaufspreis_netto: 4550 }];
    expect(collectEkVkPriceRows(koops, [])).toEqual([]);
  });

  it('handles mixed: some koops with videos, some without', () => {
    const koops = [
      { id: 'k1', einkaufspreis_netto: 100, verkaufspreis_netto: 200 },
      { id: 'k2', einkaufspreis_netto: 50, verkaufspreis_netto: 80 },
    ];
    const videos = [{ kooperation_id: 'k1', einkaufspreis_netto: 100, verkaufspreis_netto: 200 }];
    const rows = collectEkVkPriceRows(koops, videos);
    expect(rows).toEqual([{ ekNetto: 100, vkNetto: 200 }]);
  });

  it('ignoriert Videos fremder Kooperationen', () => {
    const koops = [{ id: 'k1' }];
    const videos = [
      { kooperation_id: 'k1', einkaufspreis_netto: 10, verkaufspreis_netto: 20 },
      { kooperation_id: 'k9', einkaufspreis_netto: 99, verkaufspreis_netto: 99 },
    ];
    expect(collectEkVkPriceRows(koops, videos)).toEqual([{ ekNetto: 10, vkNetto: 20 }]);
  });
});

describe('calculateEkVkTotals', () => {
  it('sums EK, VK and calculates margin only for valid pairs (both > 0)', () => {
    const koops = [{ id: 'k1' }];
    const videos = [
      { kooperation_id: 'k1', einkaufspreis_netto: 100, verkaufspreis_netto: 200 },
      { kooperation_id: 'k1', einkaufspreis_netto: 50, verkaufspreis_netto: 80 },
    ];
    const result = calculateEkVkTotals(koops, videos);
    expect(result.ekSum).toBe(150);
    expect(result.vkSum).toBe(280);
    expect(result.marginSum).toBe(130);
  });

  it('ignores margin when EK is 0 and VK is set', () => {
    const koops = [{ id: 'k1' }];
    const result = calculateEkVkTotals(koops, [{ kooperation_id: 'k1', einkaufspreis_netto: 0, verkaufspreis_netto: 2000 }]);
    expect(result.ekSum).toBe(0);
    expect(result.vkSum).toBe(2000);
    expect(result.marginSum).toBe(0);
    expect(result.incompleteSum).toBe(2000);
    expect(result.incompleteRows).toBe(1);
    expect(result.vkOhneEk).toBe(2000);
  });

  it('ignores margin when VK is null', () => {
    const koops = [{ id: 'k1' }];
    const result = calculateEkVkTotals(koops, [{ kooperation_id: 'k1', einkaufspreis_netto: 100, verkaufspreis_netto: null }]);
    expect(result.marginSum).toBe(0);
    expect(result.incompleteSum).toBe(-100);
    expect(result.incompleteRows).toBe(1);
  });

  it('returns zeros for empty data', () => {
    const result = calculateEkVkTotals([], []);
    expect(result).toEqual({
      ekSum: 0, vkSum: 0, marginSum: 0, incompleteSum: 0, incompleteRows: 0, vkOhneEk: 0, rows: [],
    });
  });

  it('zaehlt vollstaendige Zeilen nicht als unvollstaendig', () => {
    const koops = [{ id: 'k1' }];
    const result = calculateEkVkTotals(koops, [{ kooperation_id: 'k1', einkaufspreis_netto: 100, verkaufspreis_netto: 300 }]);
    expect(result.marginSum).toBe(200);
    expect(result.incompleteSum).toBe(0);
    expect(result.incompleteRows).toBe(0);
  });

  it('vkSum - ekSum geht immer in marginSum + incompleteSum auf', () => {
    const koops = [{ id: 'k1' }];
    const videos = [
      { kooperation_id: 'k1', einkaufspreis_netto: 100, verkaufspreis_netto: 300 },
      { kooperation_id: 'k1', einkaufspreis_netto: 0, verkaufspreis_netto: 500 },
      { kooperation_id: 'k1', einkaufspreis_netto: 80, verkaufspreis_netto: null },
      { kooperation_id: 'k1', einkaufspreis_netto: null, verkaufspreis_netto: null },
    ];
    const r = calculateEkVkTotals(koops, videos);
    expect(r.vkSum - r.ekSum).toBe(r.marginSum + r.incompleteSum);
    expect(r.incompleteRows).toBe(2);
  });
});

describe('calculateAgencyFeeSummary', () => {
  it('combines base fee and EK/VK margin', () => {
    const details = { agency_services_enabled: true, percentage_fee_enabled: true, percentage_fee_value: '500' };
    const koops = [{ id: 'k1' }];
    const videos = [{ kooperation_id: 'k1', einkaufspreis_netto: 100, verkaufspreis_netto: 300 }];
    const result = calculateAgencyFeeSummary(details, koops, videos);
    expect(result.baseFee).toBe(500);
    expect(result.ekVkMargin).toBe(200);
    expect(result.total).toBe(700);
    expect(result.showAgencyFeeCard).toBe(true);
  });

  it('shows card when only margin exists (no base fee)', () => {
    const details = {};
    const koops = [{ id: 'k1' }];
    const videos = [{ kooperation_id: 'k1', einkaufspreis_netto: 100, verkaufspreis_netto: 300 }];
    const result = calculateAgencyFeeSummary(details, koops, videos);
    expect(result.baseFee).toBe(0);
    expect(result.ekVkMargin).toBe(200);
    expect(result.total).toBe(200);
    expect(result.showAgencyFeeCard).toBe(true);
  });

  it('shows card even when nothing contributes (immer sichtbar seit 436312c)', () => {
    const details = {};
    const result = calculateAgencyFeeSummary(details, [], []);
    expect(result.showAgencyFeeCard).toBe(true);
    expect(result.total).toBe(0);
  });

  it('shows KSK card when enabled and value > 0', () => {
    const details = { agency_services_enabled: true, ksk_enabled: true, ksk_value: '250' };
    const result = calculateAgencyFeeSummary(details, [], []);
    expect(result.showKskCard).toBe(true);
    expect(result.kskValue).toBe(250);
  });

  it('hides KSK card when value is 0', () => {
    const details = { agency_services_enabled: true, ksk_enabled: true, ksk_value: '0' };
    const result = calculateAgencyFeeSummary(details, [], []);
    expect(result.showKskCard).toBe(false);
  });

  it('UGC: nutzt den manuell hinterlegten KSK-Topf statt 4,9 %-Auto-Rechnung', () => {
    const details = { agency_services_enabled: true, ksk_enabled: true, ksk_value: '250' };
    const koops = [{ id: 'k1', einkaufspreis_netto: 2730, verkaufspreis_netto: 8000 }];
    const result = calculateAgencyFeeSummary(details, koops, [], { variant: 'ugc' });
    expect(result.kskAuto).toBe(false);
    expect(result.kskValue).toBe(250);
    expect(result.kskBasis).toBe(0);
    expect(result.showKskCard).toBe(true);
  });

  it('UGC: versteckt KSK-Card ohne manuellen KSK-Topf', () => {
    const koops = [{ id: 'k1', einkaufspreis_netto: 2730, verkaufspreis_netto: 8000 }];
    const result = calculateAgencyFeeSummary({}, koops, [], { variant: 'ugc' });
    expect(result.kskValue).toBe(0);
    expect(result.showKskCard).toBe(false);
  });

  it('Influencer: kein Auto-KSK, nur manueller Topf', () => {
    const koops = [{ id: 'k1', einkaufspreis_netto: 2730, verkaufspreis_netto: 8000 }];
    const result = calculateAgencyFeeSummary({}, koops, [], { variant: 'influencer' });
    expect(result.kskAuto).toBe(false);
    expect(result.kskValue).toBe(0);
    expect(result.showKskCard).toBeFalsy();
  });

  it('Influencer: manueller Topf bleibt massgeblich', () => {
    const details = { agency_services_enabled: true, ksk_enabled: true, ksk_value: '250' };
    const koops = [{ id: 'k1', einkaufspreis_netto: 2730, verkaufspreis_netto: 8000 }];
    const result = calculateAgencyFeeSummary(details, koops, [], { variant: 'influencer' });
    expect(result.kskValue).toBe(250);
    expect(result.showKskCard).toBe(true);
  });
});

describe('resolveAgencyFeeForViewer', () => {
  it('returns summary unchanged for internal users (canSeePricing=true)', () => {
    const summary = { baseFee: 500, ekVkMargin: 200, total: 700, showAgencyFeeCard: true };
    const result = resolveAgencyFeeForViewer(summary, true);
    expect(result).toBe(summary);
  });

  it('reduces to baseFee for Kunden (canSeePricing=false)', () => {
    const summary = { baseFee: 500, ekVkMargin: 200, total: 700, showAgencyFeeCard: true };
    const result = resolveAgencyFeeForViewer(summary, false);
    expect(result.total).toBe(500);
    expect(result.ekVkMargin).toBe(0);
    expect(result.showAgencyFeeCard).toBe(true);
  });

  it('zeigt Karte fuer Kunden auch bei baseFee 0 (nur reduziert auf baseFee)', () => {
    const summary = { baseFee: 0, ekVkMargin: 200, total: 200, showAgencyFeeCard: true };
    const result = resolveAgencyFeeForViewer(summary, false);
    expect(result.total).toBe(0);
    expect(result.ekVkMargin).toBe(0);
    expect(result.showAgencyFeeCard).toBe(true);
  });
});

describe('renderAgencyFeeCardHtml', () => {
  const fmt = (v) => `${v} €`;

  it('returns empty string when card should not show', () => {
    const summary = { showAgencyFeeCard: false, baseFee: 0, ekVkMargin: 0, total: 0 };
    expect(renderAgencyFeeCardHtml(summary, fmt)).toBe('');
  });

  it('renders breakdown even when only base fee', () => {
    const summary = { showAgencyFeeCard: true, baseFee: 500, ekVkMargin: 0, total: 500 };
    const html = renderAgencyFeeCardHtml(summary, fmt);
    expect(html).toContain('500 €');
    expect(html).toContain('Agenturanteil');
    expect(html).toContain('Festgelegt');
    expect(html).toContain('EK/VK-Differenz');
    expect(html).toContain('0 €');
  });

  it('hideEkVk blendet die EK/VK-Zeile aus, Summe und Festgelegt bleiben', () => {
    const summary = { showAgencyFeeCard: true, baseFee: 500, ekVkMargin: 200, total: 700 };
    const html = renderAgencyFeeCardHtml(summary, fmt, { hideEkVk: true });
    expect(html).toContain('700 €');
    expect(html).toContain('Festgelegt');
    expect(html).not.toContain('EK/VK-Differenz');
  });

  it('renders breakdown even when only EK/VK margin', () => {
    const summary = { showAgencyFeeCard: true, baseFee: 0, ekVkMargin: 200, total: 200 };
    const html = renderAgencyFeeCardHtml(summary, fmt);
    expect(html).toContain('Festgelegt');
    expect(html).toContain('0 €');
    expect(html).toContain('EK/VK-Differenz');
    expect(html).toContain('200 €');
  });

  it('renders with breakdown when both base and margin', () => {
    const summary = { showAgencyFeeCard: true, baseFee: 500, ekVkMargin: 200, total: 700 };
    const html = renderAgencyFeeCardHtml(summary, fmt);
    expect(html).toContain('700 €');
    expect(html).toContain('Festgelegt');
    expect(html).toContain('500 €');
    expect(html).toContain('EK/VK-Differenz');
    expect(html).toContain('200 €');
  });

  it('shows only baseFee without breakdown for Kunden (canSeePricing=false)', () => {
    const summary = { showAgencyFeeCard: true, baseFee: 500, ekVkMargin: 200, total: 700 };
    const html = renderAgencyFeeCardHtml(summary, fmt, { canSeePricing: false });
    expect(html).toContain('500 €');
    expect(html).toContain('Agenturanteil');
    expect(html).not.toContain('Festgelegt');
    expect(html).not.toContain('EK/VK-Differenz');
  });

  it('zeigt fuer Kunden bei baseFee 0 die Karte mit 0 ohne Breakdown', () => {
    const summary = { showAgencyFeeCard: true, baseFee: 0, ekVkMargin: 200, total: 200 };
    const html = renderAgencyFeeCardHtml(summary, fmt, { canSeePricing: false });
    expect(html).toContain('0 €');
    expect(html).toContain('Agenturanteil');
    expect(html).not.toContain('EK/VK-Differenz');
  });
});

describe('sumPaidCreatorInvoices', () => {
  it('summiert nur bezahlte Kampagnen-Rechnungen', () => {
    const rechnungen = [
      { status: 'Bezahlt', nettobetrag: 100, rechnungstyp: 'kampagne' },
      { status: 'Offen', nettobetrag: 50, rechnungstyp: 'kampagne' },
      { status: 'Bezahlt', nettobetrag: 25 },
    ];
    expect(sumPaidCreatorInvoices(rechnungen)).toBe(125);
  });

  it('ignoriert Contracting-Rechnungen', () => {
    const rechnungen = [
      { status: 'Bezahlt', nettobetrag: 400, rechnungstyp: 'contracting' },
      { status: 'Bezahlt', nettobetrag: 80, rechnungstyp: 'kampagne' },
    ];
    expect(sumPaidCreatorInvoices(rechnungen)).toBe(80);
  });

  it('liefert 0 bei leeren/null Eingaben', () => {
    expect(sumPaidCreatorInvoices([])).toBe(0);
    expect(sumPaidCreatorInvoices(null)).toBe(0);
  });
});

describe('calculateCreatorPaymentSummary', () => {
  it('teilt Creatoranteil in bezahlt und offen', () => {
    const rechnungen = [
      { status: 'Bezahlt', nettobetrag: 400 },
      { status: 'Offen', nettobetrag: 100 },
      { status: 'Rückfrage', nettobetrag: 50 },
    ];
    expect(calculateCreatorPaymentSummary(1000, rechnungen)).toEqual({ paid: 400, open: 600, soll: 1000 });
  });

  it('ohne Rechnung ist alles offen', () => {
    expect(calculateCreatorPaymentSummary(800, [])).toEqual({ paid: 0, open: 800, soll: 800 });
  });

  it('weist Ueberzahlung negativ aus statt sie auf 0 zu klemmen', () => {
    const rechnungen = [{ status: 'Bezahlt', nettobetrag: 1500 }];
    expect(calculateCreatorPaymentSummary(1000, rechnungen)).toEqual({ paid: 1500, open: -500, soll: 1000 });
  });

  it('zaehlt An Qonto gesendet als offen', () => {
    const rechnungen = [{ status: 'An Qonto gesendet', nettobetrag: 200 }];
    expect(calculateCreatorPaymentSummary(200, rechnungen)).toEqual({ paid: 0, open: 200, soll: 200 });
  });

  it('zaehlt Marc an Qonto gesendet als offen', () => {
    const rechnungen = [{ status: 'Marc an Qonto gesendet', nettobetrag: 200 }];
    expect(calculateCreatorPaymentSummary(200, rechnungen)).toEqual({ paid: 0, open: 200, soll: 200 });
  });
});

describe('renderCreatorAnteilCardHtml', () => {
  const fmt = (v) => `${v} €`;

  it('rendert Total plus Bezahlt/Offen-Breakdown', () => {
    const html = renderCreatorAnteilCardHtml(1000, { paid: 400, open: 600 }, fmt);
    expect(html).toContain('1000 €');
    expect(html).toContain('Creator-Anteil');
    expect(html).toContain('Bezahlt');
    expect(html).toContain('400 €');
    expect(html).toContain('Offen');
    expect(html).toContain('600 €');
  });
});

describe('filterPaidKooperationen', () => {
  it('includes only kooperationen with Bezahlt status', () => {
    const koops = [{ id: 'k1' }, { id: 'k2' }, { id: 'k3' }];
    const videos = [
      { kooperation_id: 'k1', einkaufspreis_netto: 100 },
      { kooperation_id: 'k2', einkaufspreis_netto: 200 },
      { kooperation_id: 'k3', einkaufspreis_netto: 300 },
    ];
    const statusMap = { k1: 'Bezahlt', k2: 'Offen', k3: 'Bezahlt' };
    const result = filterPaidKooperationen(koops, videos, statusMap);
    expect(result.kooperationen).toHaveLength(2);
    expect(result.kooperationen.map(k => k.id)).toEqual(['k1', 'k3']);
    expect(result.videos).toHaveLength(2);
    expect(result.videos.map(v => v.kooperation_id)).toEqual(['k1', 'k3']);
  });

  it('excludes kooperationen without any rechnung', () => {
    const koops = [{ id: 'k1' }, { id: 'k2' }];
    const videos = [{ kooperation_id: 'k1' }, { kooperation_id: 'k2' }];
    const statusMap = { k1: 'Bezahlt' };
    const result = filterPaidKooperationen(koops, videos, statusMap);
    expect(result.kooperationen).toHaveLength(1);
    expect(result.kooperationen[0].id).toBe('k1');
    expect(result.videos).toHaveLength(1);
  });

  it('returns empty arrays when no kooperation is paid', () => {
    const koops = [{ id: 'k1' }];
    const videos = [{ kooperation_id: 'k1' }];
    const result = filterPaidKooperationen(koops, videos, { k1: 'Offen' });
    expect(result.kooperationen).toHaveLength(0);
    expect(result.videos).toHaveLength(0);
  });

  it('handles empty/null inputs gracefully', () => {
    const result = filterPaidKooperationen(null, null, null);
    expect(result.kooperationen).toEqual([]);
    expect(result.videos).toEqual([]);
  });
});

describe('renderKskCardHtml', () => {
  const fmt = (v) => `${v} €`;

  it('returns empty string when card should not show', () => {
    expect(renderKskCardHtml({ showKskCard: false, kskValue: 0 }, fmt)).toBe('');
  });

  it('renders KSK card with value', () => {
    const html = renderKskCardHtml({ showKskCard: true, kskValue: 250 }, fmt);
    expect(html).toContain('250 €');
    expect(html).toContain('KSK');
  });

  it('rendert KSK-Card immer ueber den Topf (kein 4,9 %-Auto-Breakdown)', () => {
    const html = renderKskCardHtml({ showKskCard: true, kskValue: 250, kskUmgebucht: 0 }, fmt);
    expect(html).toContain('250 €');
    expect(html).not.toContain('4,9 % vom Creator-Anteil');
  });
});
