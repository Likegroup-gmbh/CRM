// ProduktAuslesenServer.test.js
// Auslesen auf dem Server anwenden (ADR 0092): gleiche Regeln wie im Browser (ADR 0074),
// Schreibrecht über den JWT des Aufrufers, Bilder nur für ein Produkt ohne Bilder.

import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import { auslesenAenderungen as imBrowser } from '../modules/briefing/create/briefingProduktSync.js';

const require = createRequire(import.meta.url);
const {
  wendeProduktAuslesenAn,
  auslesenAenderungen: aufDemServer,
  AUSLESE_SPALTEN
} = require('../../netlify/functions/_shared/produkt-auslesen-anwenden.js');

const felder = (werte) => Object.fromEntries(Object.entries(werte).map(([k, value]) => [k, { value }]));

describe('auslesenAenderungen: Server und Browser', () => {
  const faelle = [
    [{ name: 'Produkt von glow.de', usp: '' }, { name: 'Serum', usp: 'Zieht schnell ein', preis_von: '24,90' }],
    [{ name: 'Mein Serum', kurzbeschreibung: 'Schon da' }, { name: 'Serum', kurzbeschreibung: 'Neu', loesung: 'Feuchtigkeit' }],
    [{ name: 'Produkt', preis_uvp: null }, { name: '  ', preis_uvp: 'kein Preis', inhaltsstoffe: ' Aloe ' }],
    [{}, Object.fromEntries(AUSLESE_SPALTEN.map(s => [s, s.startsWith('preis_') ? '9.5' : `Wert ${s}`]))],
    [{ name: 'X' }, { fremde_spalte: 'nie', name: 'Y' }]
  ];

  it.each(faelle)('liefert denselben Patch (%#)', (produkt, werte) => {
    expect(aufDemServer(produkt, felder(werte))).toEqual(imBrowser(produkt, felder(werte)));
  });

  it('füllt nur Leeres und ersetzt nur einen Platzhalter-Namen', () => {
    expect(aufDemServer({ name: 'Produkt von glow.de', usp: 'Eigener USP' }, felder({ name: 'Serum', usp: 'Shop-USP', preis_von: '24,90' })))
      .toEqual({ name: 'Serum', preis_von: 24.9 });
  });
});

/** Fake-Client: produkt per select/update, produkt_bilder per count/insert, Storage per move. */
function fakeClient({ produkt = null, schreibrecht = true, bilderAnzahl = 0 } = {}) {
  const log = { updates: [], moves: [], inserts: [] };
  const from = (table) => {
    let patch = null;
    const q = {
      select: (_spalten, opts) => (opts?.head ? { eq: async () => ({ count: bilderAnzahl, error: null }) } : q),
      eq: () => q,
      maybeSingle: async () => ({ data: produkt, error: null }),
      update: (p) => { patch = p; log.updates.push({ table, patch: p }); return q; },
      insert: async (row) => { log.inserts.push(row); return { error: null }; },
      then: (res, rej) => Promise.resolve({ data: patch && schreibrecht ? [{ id: produkt?.id }] : [], error: null }).then(res, rej)
    };
    return q;
  };
  const storage = { from: () => ({ move: async (von, nach) => { log.moves.push([von, nach]); return { error: null }; } }) };
  return { from, storage, log };
}

const bilder = [
  { storage_pfad: '_temp/a.avif', quelle_url: 'https://cdn/a.jpg' },
  { storage_pfad: '_temp/b.webp', quelle_url: 'https://cdn/b.jpg' }
];

describe('wendeProduktAuslesenAn', () => {
  it('schreibt leere Spalten als Aufrufer und übernimmt die Bilder mit der Service-Rolle', async () => {
    const caller = fakeClient({ produkt: { id: 'p1', name: 'Produkt von glow.de', usp: 'Eigener' } });
    const service = fakeClient();
    const ergebnis = await wendeProduktAuslesenAn({
      caller, service, produktId: 'p1', fields: felder({ name: 'Serum', usp: 'Shop' }), images: bilder
    });

    expect(ergebnis).toEqual({ felder: ['name'], bilder: 2 });
    expect(caller.log.updates).toEqual([{ table: 'produkt', patch: { name: 'Serum' } }]);
    expect(service.log.updates).toEqual([]);
    expect(service.log.moves.map(([von, nach]) => [von, nach.split('/')[0], nach.split('.').pop()]))
      .toEqual([['_temp/a.avif', 'p1', 'avif'], ['_temp/b.webp', 'p1', 'webp']]);
    expect(service.log.inserts.map(r => [r.position, r.ist_hauptbild, r.quelle_url]))
      .toEqual([[0, true, 'https://cdn/a.jpg'], [1, false, 'https://cdn/b.jpg']]);
  });

  it('lässt Bilder liegen, wenn das Produkt schon welche hat', async () => {
    const caller = fakeClient({ produkt: { id: 'p1', name: 'Serum' } });
    const service = fakeClient({ bilderAnzahl: 3 });
    const ergebnis = await wendeProduktAuslesenAn({ caller, service, produktId: 'p1', fields: {}, images: bilder });
    expect(ergebnis).toEqual({ felder: [], bilder: 0 });
    expect(service.log.moves).toEqual([]);
  });

  it('prüft das Schreibrecht auch ohne Patch, bevor Bilder übernommen werden', async () => {
    const caller = fakeClient({ produkt: { id: 'p1', name: 'Serum' }, schreibrecht: false });
    const service = fakeClient();
    const ergebnis = await wendeProduktAuslesenAn({ caller, service, produktId: 'p1', fields: {}, images: bilder });
    expect(caller.log.updates).toEqual([{ table: 'produkt', patch: { id: 'p1' } }]);
    expect(ergebnis.grund).toBe('Kein Schreibrecht am Produkt');
    expect(service.log.moves).toEqual([]);
  });

  it('bricht ab, wenn der Aufrufer das Produkt nicht sieht', async () => {
    const service = fakeClient();
    const spy = vi.spyOn(service, 'from');
    const ergebnis = await wendeProduktAuslesenAn({ caller: fakeClient(), service, produktId: 'p1', fields: felder({ name: 'X' }), images: bilder });
    expect(ergebnis).toEqual({ felder: [], bilder: 0, grund: 'Produkt nicht sichtbar' });
    expect(spy).not.toHaveBeenCalled();
  });
});
