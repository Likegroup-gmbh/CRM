// Oeffentliche Bewerbungsseite: Token-Hash, Pruefung der Zeilen, Briefing als Creator-PDF-Inhalt
// (bewerbung-briefing.js).
// Service-Role only fuer Lesen und Anlegen. Das Team liest die Tabelle direkt.

const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const { BEWERBUNG_BRIEFING_SPALTEN, briefingAbschnitte } = require('./bewerbung-briefing');

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

function clean(value) {
  return String(value ?? '').trim();
}

function profileUrl(value, build) {
  const raw = clean(value);
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return build(raw.replace(/^@/, ''));
}

function validateZeile(row) {
  const vorname = clean(row?.vorname);
  const nachname = clean(row?.nachname);
  const linkInstagram = profileUrl(
    row?.link_instagram ?? row?.instagram,
    (handle) => `https://instagram.com/${handle}`
  );
  const linkTiktok = profileUrl(
    row?.link_tiktok ?? row?.tiktok,
    (handle) => `https://www.tiktok.com/@${handle}`
  );
  if (!vorname || !nachname) return { ok: false, error: 'Vorname und Nachname sind Pflicht.' };
  if (!linkInstagram && !linkTiktok) {
    return { ok: false, error: 'Mindestens ein Instagram- oder TikTok-Link ist Pflicht.' };
  }
  return {
    ok: true,
    zeile: {
      vorname,
      nachname,
      link_instagram: linkInstagram || null,
      link_tiktok: linkTiktok || null,
    },
  };
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(body),
  };
}

function parseBody(event) {
  try {
    return JSON.parse(event.body || '{}');
  } catch {
    return null;
  }
}

let _client = null;
function getServiceClient() {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    throw new Error('Supabase Service-Konfiguration fehlt');
  }
  if (!_client) {
    _client = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return _client;
}

/** Briefing einer Linie fuer eine oeffentliche Seite: Titel und Abschnitte. */
async function loadBriefing(supabase, briefingId, fallbackTitle) {
  let briefing = null;
  let produkte = [];
  if (briefingId) {
    const [{ data }, { data: links }] = await Promise.all([
      supabase.from('campaign_briefings').select(BEWERBUNG_BRIEFING_SPALTEN).eq('id', briefingId).maybeSingle(),
      supabase.from('campaign_briefing_produkt').select('produkt:produkt_id(name, url)').eq('briefing_id', briefingId)
    ]);
    briefing = data;
    produkte = (links || []).map((l) => l.produkt).filter(Boolean);
  }
  return {
    title: briefing?.aktivierung_name || fallbackTitle || 'Briefing',
    sections: briefingAbschnitte(briefing, produkte),
  };
}

async function loadByToken(supabase, rawToken) {
  const tokenHash = hashToken(rawToken || '');
  const { data: link, error } = await supabase
    .from('management_anfrage_link')
    .select(`
      id, email, creator_auswahl_id, management_id, ansprechpartner_id, betreff,
      management:management_id(firmenname),
      ansprechpartner:ansprechpartner_id(vorname, nachname),
      casting:creator_auswahl_id(id, name, briefing_id)
    `)
    .eq('token_hash', tokenHash)
    .maybeSingle();
  if (error) throw error;
  if (!link) return null;

  const { data: bewerbungen, error: listError } = await supabase
    .from('bewerbung')
    .select('id, vorname, nachname, link_instagram, link_tiktok, created_at')
    .eq('link_id', link.id)
    .order('created_at', { ascending: true });
  if (listError) throw listError;

  const briefing = await loadBriefing(supabase, link.casting?.briefing_id, link.casting?.name);

  const person = [link.ansprechpartner?.vorname, link.ansprechpartner?.nachname].filter(Boolean).join(' ');
  return {
    link,
    payload: {
      management: link.management?.firmenname || '',
      ansprechpartner: person || null,
      casting: link.casting?.name || '',
      briefing,
      bewerbungen: bewerbungen || [],
    },
  };
}

module.exports = {
  hashToken,
  validateZeile,
  briefingAbschnitte,
  json,
  parseBody,
  getServiceClient,
  loadBriefing,
  loadByToken,
};
