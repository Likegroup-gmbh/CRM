// ProduktLinkVorschau.test.js
// Mini-Preview für den Drawer "Produkt hinzufügen": Parser ohne KI (JSON-LD, OpenGraph, <title>)
// und die Function produkt-link-vorschau, die nur per fetch lädt und nie einen Browser startet.

import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { produktVorschau } = require('../../netlify/functions/_shared/produkt-vorschau.js');
const { createHandler } = require('../../netlify/functions/produkt-link-vorschau.js');

const ld = (obj) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`;

describe('produktVorschau', () => {
  it('nimmt Name, Preis und Bild aus JSON-LD Product', () => {
    const html = `<html><head>
      <meta property="og:site_name" content="Glowshop">
      ${ld({ '@type': 'Product', name: 'Hyaluron Serum 30 ml', image: ['https://cdn.glow.de/serum.jpg'],
        offers: { '@type': 'Offer', price: '24.9', priceCurrency: 'eur' } })}
    </head></html>`;
    expect(produktVorschau(html, 'https://www.glow.de/p/serum')).toEqual({
      name: 'Hyaluron Serum 30 ml',
      shop: 'Glowshop',
      preis: 24.9,
      waehrung: 'EUR',
      bildUrl: 'https://cdn.glow.de/serum.jpg',
      bilderAnzahl: 1
    });
  });

  it('findet den Preis auch in @graph, ProductGroup und verschachtelten Angeboten', () => {
    const html = ld({ '@graph': [
      { '@type': 'WebPage', name: 'Seite' },
      { '@type': ['ProductGroup'], name: 'Duschgel', offers: [{ offers: { lowPrice: '3,49' } }] }
    ] });
    const v = produktVorschau(html, 'https://shop.example.com/duschgel');
    expect(v.name).toBe('Duschgel');
    expect(v.preis).toBe(3.49);
    expect(v.waehrung).toBe('EUR');
  });

  it('fällt auf OpenGraph und dann auf den <title> ohne Shopnamen zurück', () => {
    const og = '<meta property="og:title" content="Bambuszahnbürste"><meta property="product:price:amount" content="5.00">';
    expect(produktVorschau(og, 'https://zahn.de/x')).toMatchObject({ name: 'Bambuszahnbürste', preis: 5, shop: 'zahn.de' });

    const titel = '<title>Zahnbuerste Shop | Bambuszahnbürste Soft</title>';
    expect(produktVorschau(titel, 'https://www.zahnbuerste-shop.de/x').name).toBe('Bambuszahnbürste Soft');
  });

  it('liefert ohne verwertbare Daten nur den Shop', () => {
    expect(produktVorschau('<html></html>', 'https://www.leer.de/a')).toEqual({
      name: null, shop: 'leer.de', preis: null, waehrung: null, bildUrl: null, bilderAnzahl: 0
    });
  });
});

describe('produkt-link-vorschau', () => {
  const event = (body, httpMethod = 'POST') => ({ httpMethod, headers: {}, body: JSON.stringify(body) });
  const angemeldet = async () => ({ user: { id: 'u1' } });
  const parse = (res) => ({ status: res.statusCode, body: JSON.parse(res.body) });

  it('lädt nur per fetch (remainingMs 0) und macht den Link absolut', async () => {
    const load = vi.fn(async () => ({ html: '<meta property="og:title" content="Serum">', finalUrl: 'https://glow.de/serum' }));
    const handler = createHandler({ auth: angemeldet, fetcher: () => ({ load }) });
    const { status, body } = parse(await handler(event({ url: 'glow.de/serum' })));
    expect(status).toBe(200);
    expect(load).toHaveBeenCalledWith('https://glow.de/serum', { remainingMs: 0 });
    expect(body).toMatchObject({ ok: true, vorschau: { name: 'Serum', shop: 'glow.de' } });
  });

  it('meldet ok:false, wenn der Shop ohne Browser nichts liefert oder der Abruf scheitert', async () => {
    const degraded = createHandler({ auth: angemeldet, fetcher: () => ({ load: async () => ({ html: '', degraded: true }) }) });
    expect(parse(await degraded(event({ url: 'https://shop.de/p' }))).body.ok).toBe(false);

    const kaputt = createHandler({ auth: angemeldet, fetcher: () => ({ load: async () => { throw new Error('403'); } }) });
    const res = parse(await kaputt(event({ url: 'https://shop.de/p' })));
    expect(res).toEqual({ status: 200, body: { ok: false, error: '403' } });
  });

  it('lehnt GET, fehlende Anmeldung und ungültige Links ab', async () => {
    const load = vi.fn();
    const handler = createHandler({ auth: angemeldet, fetcher: () => ({ load }) });
    expect((await handler(event({ url: 'https://a.de' }, 'GET'))).statusCode).toBe(405);
    expect((await handler(event({ url: 'kein link' }))).statusCode).toBe(400);
    expect((await handler(event({}))).statusCode).toBe(400);

    const ohneLogin = createHandler({ auth: async () => ({ user: null, error: 'Nicht angemeldet' }), fetcher: () => ({ load }) });
    expect((await ohneLogin(event({ url: 'https://a.de' }))).statusCode).toBe(401);
    expect(load).not.toHaveBeenCalled();
  });
});
