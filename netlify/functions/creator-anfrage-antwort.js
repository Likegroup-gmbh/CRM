// Oeffentlich: Interesse oder Kein Interesse je Creator dieser Mail speichern.

const { getServiceClient, json, parseBody } = require('./_shared/bewerbung');
const { sendResendMail } = require('./_shared/resend');
const { pageBaseFromEvent } = require('./management-anfrage-send');
const { speichereAntworten } = require('./_shared/creator-anfrage-seite');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
  const body = parseBody(event);
  if (!body?.token) return json(400, { error: 'Link fehlt' });
  if (!Array.isArray(body.antworten) || !body.antworten.length) {
    return json(400, { error: 'Wähle für mindestens einen Creator eine Antwort.' });
  }
  try {
    const result = await speichereAntworten(
      { supabase: getServiceClient(), sendMail: sendResendMail, pageBase: pageBaseFromEvent(event) },
      body.token,
      body.antworten
    );
    return json(result.status, result.body);
  } catch (err) {
    console.error('[creator-anfrage-antwort]', err);
    return json(500, { error: 'Die Antwort konnte nicht gespeichert werden' });
  }
};
