// Spalte "Kooperation" der Produkt-Tabelle: zwischen Erstellt und Personas,
// Chip mit Dropdown ab zwei Einträgen, Linien-Filter, Laden ohne Tabelle.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProduktList } from '../modules/produkt/ProduktList.js';
import { renderItemsView } from '../modules/produkt/ProduktFolderRenderer.js';
import { kooperationenAnhaengen, ladeProduktKooperationen } from '../modules/produkt/produktKooperationen.js';

const koop = (id, name, briefingId = null) => ({ id, name, briefing_id: briefingId });

const headers = (html) => [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)]
  .map((match) => match[1].replace(/<[^>]+>/g, '').trim())
  .filter(Boolean);

beforeEach(() => {
  window.validatorSystem = { sanitizeHtml: (value) => String(value ?? '') };
  window.canBulkDelete = () => false;
  window.isAdmin = () => true;
  window.isKunde = () => false;
  window.currentUser = { rolle: 'admin', permissions: {} };
});

afterEach(() => {
  document.body.innerHTML = '';
  delete window.supabase;
  vi.restoreAllMocks();
});

describe('Spalte Kooperation', () => {
  it('steht in Grid und Liste zwischen Erstellt und Personas', () => {
    const grid = headers(renderItemsView({}));
    const liste = headers(new ProduktList().renderShellContent());
    for (const kopf of [grid, liste]) {
      const erstellt = kopf.indexOf('Erstellt');
      expect(erstellt).toBeGreaterThan(-1);
      expect(kopf.slice(erstellt, erstellt + 3)).toEqual(['Erstellt', 'Kooperation', 'Personas']);
    }
  });

  it('colspan passt zur Spaltenzahl', () => {
    expect(renderItemsView({})).toContain('colspan="11"');
    expect(new ProduktList().renderShellContent()).toContain('colspan="11"');
    expect(new ProduktList().options.tableColspan).toBe(12);
  });

  it('eine Kooperation ist eine Pill, mehrere ein Chip mit Dropdown', () => {
    const list = new ProduktList();
    const eine = list.renderSingleRow({ id: 'pr1', name: 'Serum', _kooperationen: [koop('k1', 'Serum x Anna')] }, { checkbox: false });
    expect(eine).toContain('href="/kooperation/k1"');
    expect(eine).toContain('Serum x Anna');
    expect(eine).not.toContain('verknuepfung-chip');

    const mehrere = list.renderSingleRow({
      id: 'pr1',
      name: 'Serum',
      _kooperationen: [koop('k1', 'Serum x Anna'), koop('k2', 'Serum x Ben'), koop('k3', 'Serum x Cara')]
    }, { checkbox: false });
    expect(mehrere).toContain('verknuepfung-chip');
    expect(mehrere).toContain('3 Kooperationen');
    for (const id of ['k1', 'k2', 'k3']) expect(mehrere).toContain(`href="/kooperation/${id}"`);
  });

  it('ohne Kooperation steht ein Strich', () => {
    const html = new ProduktList().renderSingleRow({ id: 'pr1', name: 'Serum' }, { checkbox: false });
    expect(html).not.toContain('/kooperation/');
    expect(html).toContain('>-<');
  });

  it('übernommenes Produkt einer Linie zeigt nur die Kooperationen dieser Linie', () => {
    const list = new ProduktList();
    list.embedScope = { briefingId: 'ugc' };
    list._embedLinie = { standardProduktIds: new Set(['standard']), personas: [] };
    const produkt = {
      id: 'uebernommen',
      _kooperationen: [koop('k-ugc', 'UGC Koop', 'ugc'), koop('k-nano', 'Nano Koop', 'nano'), koop('k-alt', 'Alt', null)]
    };

    expect(list.verknuepfungenFuerLinie(produkt).kooperationen.map((k) => k.id)).toEqual(['k-ugc']);
    expect(list.verknuepfungenFuerLinie({ ...produkt, id: 'standard' }).kooperationen).toHaveLength(3);
  });
});

describe('ladeProduktKooperationen', () => {
  function client(rows, { fehler = null } = {}) {
    const aufrufe = [];
    const q = {
      select: () => q,
      order: () => q,
      in: (spalte, ids) => { aufrufe.push([spalte, ids]); return q; },
      range: () => q,
      then: (resolve, reject) => Promise.resolve(
        fehler ? { data: null, error: fehler } : { data: rows, error: null, count: rows.length }
      ).then(resolve, reject)
    };
    return { sb: { from: vi.fn(() => q) }, aufrufe };
  }

  it('gruppiert je Produkt und sortiert nach Name', async () => {
    const { sb, aufrufe } = client([
      { id: 'l1', produkt_id: 'p1', kooperation: koop('k2', 'Zoe') },
      { id: 'l2', produkt_id: 'p1', kooperation: koop('k1', 'Anna') },
      { id: 'l3', produkt_id: 'p2', kooperation: koop('k3', 'Ben') },
      { id: 'l4', produkt_id: 'p2', kooperation: null }
    ]);

    const map = await ladeProduktKooperationen(sb, ['p1', 'p2', 'p1']);
    expect(sb.from).toHaveBeenCalledWith('kooperation_produkt');
    expect(aufrufe).toEqual([['produkt_id', ['p1', 'p2']]]);
    expect(map.get('p1').map((k) => k.name)).toEqual(['Anna', 'Zoe']);
    expect(map.get('p2').map((k) => k.id)).toEqual(['k3']);
  });

  it('teilt viele Produkte auf mehrere Anfragen auf', async () => {
    const { sb, aufrufe } = client([]);
    const ids = Array.from({ length: 250 }, (_, i) => `p${i}`);
    await ladeProduktKooperationen(sb, ids);
    expect(aufrufe.map(([, teil]) => teil.length)).toEqual([100, 100, 50]);
  });

  it('bleibt leer statt zu werfen, wenn die Abfrage scheitert', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { sb } = client([], { fehler: { message: 'relation "kooperation_produkt" does not exist' } });

    const produkte = [{ id: 'p1' }];
    await expect(kooperationenAnhaengen(sb, produkte)).resolves.toBe(produkte);
    expect(produkte[0]._kooperationen).toEqual([]);
    expect(warn).toHaveBeenCalled();
  });
});
