// _shared/produkt-vorschau.js
// Mini-Preview einer Produktseite ohne KI: Name, Shop, Preis und Bilder aus den
// Daten, die Shops für Suchmaschinen und Social-Previews ohnehin mitliefern
// (JSON-LD Product, OpenGraph, <title>). Das volle Auslesen bleibt bei
// site-extract-background.

const { extractTitle, extractMeta, extractJsonLd } = require('../site-extract-utils/html-distill');
const { findProductImageCandidates } = require('../site-extract-utils/product-images');

const MAX_NAME = 160;
// Häufige Anhängsel im <title>: "Produkt | Shop", "Produkt – Shop kaufen"
const TITEL_TRENNER = /\s+[|–—·-]\s+/;

function text(v) {
  if (v == null) return '';
  return String(Array.isArray(v) ? v[0] : v).replace(/\s+/g, ' ').trim();
}

function istProdukt(node) {
  const typ = node?.['@type'];
  return (Array.isArray(typ) ? typ : [typ]).some((t) => /^(Product|ProductGroup)$/i.test(String(t || '')));
}

function erstesAngebot(offers) {
  if (!offers) return null;
  const liste = Array.isArray(offers) ? offers : [offers];
  for (const o of liste) {
    if (!o || typeof o !== 'object') continue;
    const preis = o.price ?? o.lowPrice ?? o.priceSpecification?.price;
    if (preis != null && preis !== '') return { preis, waehrung: o.priceCurrency || o.priceSpecification?.priceCurrency };
    if (o.offers) {
      const tiefer = erstesAngebot(o.offers);
      if (tiefer) return tiefer;
    }
  }
  return null;
}

function zahl(v) {
  const n = Number.parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function shopAusUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

const kern = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');

/** "Zahnbuerste Shop | Bürste Soft" auf zahnbuerste-shop.de -> "Bürste Soft" */
function nameAusTitel(titel, shops) {
  const teile = text(titel).split(TITEL_TRENNER).filter(Boolean);
  if (teile.length < 2) return teile[0] || '';
  const schluessel = shops.map((s) => kern(String(s).split('.')[0])).filter(Boolean);
  const istShop = (t) => {
    const teil = kern(t);
    return teil.length > 3 && schluessel.some((k) => teil.includes(k) || k.includes(teil));
  };
  const ohneShop = teile.filter((t) => !istShop(t));
  return (ohneShop[0] || teile[0]).trim();
}

/**
 * @param {string} html
 * @param {string} url - finale URL nach Redirects
 * @returns {{ name: string|null, shop: string, preis: number|null, waehrung: string|null, bildUrl: string|null, bilderAnzahl: number }}
 */
function produktVorschau(html, url) {
  const meta = extractMeta(html || '');
  const produkt = extractJsonLd(html || '').find(istProdukt) || null;
  const shop = text(meta['og:site_name']) || shopAusUrl(url);
  const hostShop = shopAusUrl(url);

  const name = text(produkt?.name) || text(meta['og:title']) || nameAusTitel(extractTitle(html || ''), [hostShop, shop]);
  const angebot = erstesAngebot(produkt?.offers);
  const preis = zahl(angebot?.preis ?? meta['product:price:amount'] ?? meta['og:price:amount']);
  const waehrung = text(angebot?.waehrung || meta['product:price:currency'] || meta['og:price:currency']) || null;
  const bilder = findProductImageCandidates(html || '', url);

  return {
    name: name ? name.slice(0, MAX_NAME) : null,
    shop,
    preis,
    waehrung: preis != null ? (waehrung || 'EUR').toUpperCase() : null,
    bildUrl: bilder[0]?.url || null,
    bilderAnzahl: bilder.length
  };
}

module.exports = { produktVorschau, shopAusUrl };
