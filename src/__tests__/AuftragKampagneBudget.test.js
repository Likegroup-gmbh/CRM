// Auftrag bearbeiten zieht Volumen und Creator-Budget der Kampagne mit.

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../modules/auth/CurrentUser.js', () => ({
  getCurrentBenutzerId: vi.fn(async () => 'user-1')
}));

import { ProjektErstellenPersistence } from '../modules/projekt-erstellen/services/ProjektErstellenPersistence.js';

function mockSupabase(kampagneUpdates) {
  const chainEq = () => ({ eq: vi.fn(async () => ({ error: null })) });
  window.supabase = {
    from: vi.fn((table) => {
      if (table === 'kampagne') {
        return {
          update: vi.fn((payload) => ({
            eq: vi.fn(async (_col, id) => {
              kampagneUpdates.push({ id, ...payload });
              return { error: null };
            })
          }))
        };
      }
      if (table === 'kampagne_art_typen') {
        return { select: vi.fn(() => ({ in: vi.fn(async () => ({ data: [], error: null })) })) };
      }
      if (table === 'auftrag_teilrechnung') {
        return {
          select: vi.fn(() => ({ eq: vi.fn(async () => ({ data: [], error: null })) })),
          update: vi.fn(() => chainEq()),
          insert: vi.fn(async () => ({ error: null })),
          delete: vi.fn(() => ({ in: vi.fn(async () => ({ error: null })) }))
        };
      }
      return {
        update: vi.fn(() => chainEq()),
        upsert: vi.fn(async () => ({ error: null })),
        delete: vi.fn(() => chainEq()),
        insert: vi.fn(async () => ({ error: null }))
      };
    })
  };
}

const feeDetails = (fee) => ({
  campaign_type: [],
  agency_services_enabled: true,
  percentage_fee_enabled: true,
  percentage_fee_value: fee
});

function bearbeite(persistence, { netto, details, kampagnen }) {
  return persistence.submitEdit({
    auftragId: 'auftrag-1',
    kampagneId: kampagnen[0].id,
    existingRaw: {
      auftrag: { status: 'Beauftragt', is_draft: false, nettobetrag: 100000 },
      details: {},
      kampagnen
    },
    formData: {
      auftrag: { titel: 'Telekom', nettobetrag: netto },
      details,
      kampagnen
    }
  });
}

describe('Auftrag bearbeiten zieht die Kampagne mit', () => {
  let persistence;
  let updates;

  beforeEach(() => {
    persistence = new ProjektErstellenPersistence();
    updates = [];
    mockSupabase(updates);
  });

  it('schreibt neues Netto als Volumen und das neue Creator-Budget', async () => {
    const result = await bearbeite(persistence, {
      netto: 120000,
      details: feeDetails(20000),
      kampagnen: [{ id: 'k1', kampagnen_nummer: 1, volumen: 100000, campaign_blocks: [] }]
    });

    expect(result.success).toBe(true);
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ id: 'k1', volumen: 120000, creator_budget: 100000 });
  });

  it('schreibt das Creator-Budget neu, wenn nur die Fee sich aendert', async () => {
    await bearbeite(persistence, {
      netto: 100000,
      details: feeDetails(10000),
      kampagnen: [{ id: 'k1', kampagnen_nummer: 1, volumen: 100000, campaign_blocks: [] }]
    });

    expect(updates[0]).toMatchObject({ volumen: 100000, creator_budget: 90000 });
  });

  it('korrigiert ein stehengebliebenes Volumen auch bei gleichem Netto', async () => {
    await bearbeite(persistence, {
      netto: 100000,
      details: feeDetails(20000),
      kampagnen: [{ id: 'k1', kampagnen_nummer: 1, volumen: 60000, campaign_blocks: [] }]
    });

    expect(updates[0]).toMatchObject({ volumen: 100000, creator_budget: 80000 });
  });

  it('laesst die Volumen mehrerer Kampagnen stehen', async () => {
    await bearbeite(persistence, {
      netto: 100000,
      details: feeDetails(20000),
      kampagnen: [
        { id: 'k1', kampagnen_nummer: 1, volumen: 25000, campaign_blocks: [] },
        { id: 'k2', kampagnen_nummer: 2, volumen: 75000, campaign_blocks: [] }
      ]
    });

    expect(updates.map(u => [u.id, u.volumen, u.creator_budget])).toEqual([
      ['k1', 25000, 20000],
      ['k2', 75000, 60000]
    ]);
  });
});
