// Oeffentlich: Token zeigt Briefing und die angefragten Creator dieser Mail.

const { getServiceClient, json, parseBody } = require('./_shared/bewerbung');
const { loadByToken } = require('./_shared/creator-anfrage-seite');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
  const body = parseBody(event);
  if (!body?.token) return json(400, { error: 'Link fehlt' });
  try {
    const found = await loadByToken(getServiceClient(), body.token);
    if (!found) return json(404, { error: 'Link ungültig' });
    return json(200, found.payload);
  } catch (err) {
    console.error('[creator-anfrage-resolve]', err);
    return json(500, { error: 'Die Seite konnte nicht geladen werden' });
  }
};
