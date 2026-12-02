// Netlify Function: produkt-link-vorschau
// Mini-Preview für den Drawer "Produkt hinzufügen": lädt die Produktseite einmal per fetch
// (kein Browser, keine KI) und liefert Name, Shop, Preis und Bilder.
//
// POST { url } -> { ok: true, vorschau } | { ok: false, error }
// Blockt der Shop den einfachen Abruf, kommt ok: false. Der Drawer zeigt dann nur die Domain,
// das volle Auslesen nach dem Anlegen versucht es mit Browser erneut.

const { verifyAuth, authErrorBody } = require('./_shared/verify-auth');
const { createPageFetcher } = require('./site-extract-utils/page-fetcher');
const { produktVorschau } = require('./_shared/produkt-vorschau');

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body)
});

function absolut(raw) {
  const wert = String(raw || '').trim();
  if (!wert) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(wert) ? wert : `https://${wert}`);
    return url.hostname.includes('.') ? url.href : null;
  } catch {
    return null;
  }
}

function createHandler({ auth = verifyAuth, fetcher = createPageFetcher } = {}) {
  return async (event) => {
    if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Nur POST' });

    const pruefung = await auth(event);
    if (!pruefung.user) return json(401, authErrorBody(pruefung));

    let url;
    try {
      url = absolut(JSON.parse(event.body || '{}').url);
    } catch {
      url = null;
    }
    if (!url) return json(400, { ok: false, error: 'Kein gültiger Link' });

    try {
      // remainingMs 0: load bleibt beim einfachen fetch und startet keinen Browser
      const seite = await fetcher().load(url, { remainingMs: 0 });
      if (seite.degraded) return json(200, { ok: false, error: 'Seite liefert ohne Browser keinen Inhalt' });
      return json(200, { ok: true, vorschau: produktVorschau(seite.html, seite.finalUrl || url) });
    } catch (error) {
      console.warn(`⚠️ produkt-link-vorschau: ${url} nicht geladen (${error.message})`);
      return json(200, { ok: false, error: error.message });
    }
  };
}

exports.handler = createHandler();
exports.createHandler = createHandler;
