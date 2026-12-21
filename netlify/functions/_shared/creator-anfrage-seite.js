// Oeffentliche Antwortseite der Creator-Anfrage (ADR 0086): Token laden, Antworten
// je Casting-Eintrag speichern, Status setzen, Absender benachrichtigen.
// Service-Role only. Die Seite sieht nur die Eintraege ihrer eigenen Mail.

const { hashToken, loadBriefing } = require('./bewerbung');
const { anfrageAntwortHinweisMail } = require('./mail-system');
const regeln = require('./creator-anfrage-regeln');

const MAX_NACHRICHT = 2000;
const ANTWORTEN = new Set(['interesse', 'kein_interesse']);

function eintragName(item) {
  const creator = [item?.creator?.vorname, item?.creator?.nachname].filter(Boolean).join(' ');
  return creator || String(item?.name || '').trim() || 'Creator';
}

async function loadAnfrage(supabase, rawToken) {
  const { data: anfrage, error } = await supabase
    .from('creator_anfrage')
    .select(`
      id, empfaenger_typ, email, created_by, creator_auswahl_id,
      management:management_id(firmenname),
      ansprechpartner:ansprechpartner_id(vorname, nachname),
      casting:creator_auswahl_id(id, name, briefing_id)
    `)
    .eq('token_hash', hashToken(rawToken || ''))
    .maybeSingle();
  if (error) throw error;
  if (!anfrage) return null;

  const { data: eintraege, error: listError } = await supabase
    .from('creator_anfrage_eintrag')
    .select(`id, item_id, antwort, nachricht, beantwortet_am,
      item:item_id(${regeln.ITEM_SPALTEN}, creator:creator_id(vorname, nachname))`)
    .eq('anfrage_id', anfrage.id)
    .order('created_at', { ascending: true });
  if (listError) throw listError;

  return { anfrage, eintraege: (eintraege || []).filter((row) => row.item) };
}

function empfaengerName(anfrage, eintraege) {
  if (anfrage.empfaenger_typ === 'management') return anfrage.management?.firmenname || 'Management';
  return eintragName(eintraege[0]?.item);
}

async function buildPayload(supabase, found) {
  const { anfrage, eintraege } = found;
  const briefing = await loadBriefing(supabase, anfrage.casting?.briefing_id, anfrage.casting?.name);
  const person = [anfrage.ansprechpartner?.vorname, anfrage.ansprechpartner?.nachname].filter(Boolean).join(' ');
  return {
    empfaenger: empfaengerName(anfrage, eintraege),
    ansprechpartner: person || null,
    istManagement: anfrage.empfaenger_typ === 'management',
    casting: anfrage.casting?.name || '',
    briefing,
    creator: eintraege.map((row) => ({
      id: row.id,
      name: eintragName(row.item),
      antwort: row.antwort || null,
      nachricht: row.nachricht || '',
      gesperrt: regeln.antwortGesperrt(row.item),
    })),
  };
}

async function loadByToken(supabase, rawToken) {
  const found = await loadAnfrage(supabase, rawToken);
  if (!found) return null;
  return { ...found, payload: await buildPayload(supabase, found) };
}

async function benachrichtige({ supabase, sendMail, pageBase }, found, geaendert) {
  if (!found.anfrage.created_by || !geaendert.length) return;
  const { data: benutzer } = await supabase
    .from('benutzer')
    .select('email')
    .eq('id', found.anfrage.created_by)
    .maybeSingle();
  if (!benutzer?.email) return;
  const castingId = found.anfrage.creator_auswahl_id;
  const { betreff, html } = anfrageAntwortHinweisMail({
    casting: found.anfrage.casting?.name || 'Casting',
    empfaenger: empfaengerName(found.anfrage, found.eintraege),
    antworten: geaendert,
    link: pageBase ? `${pageBase}/castings/${castingId}` : '',
    basisUrl: pageBase,
  });
  const result = await sendMail({ to: benutzer.email, subject: betreff, html });
  if (!result?.ok) console.warn('[creator-anfrage] Hinweis-Mail fehlgeschlagen:', result?.error);
}

/**
 * Antworten speichern. Gesperrte Eintraege (Status ueber In Verhandlung hinaus)
 * und unveraenderte Antworten bleiben, wie sie sind.
 */
async function speichereAntworten(deps, rawToken, antworten, now = new Date()) {
  const { supabase } = deps;
  const found = await loadAnfrage(supabase, rawToken);
  if (!found) return { status: 404, body: { error: 'Link ungültig' } };

  const byId = new Map(found.eintraege.map((row) => [row.id, row]));
  const geaendert = [];
  for (const raw of Array.isArray(antworten) ? antworten : []) {
    const row = byId.get(raw?.id);
    const antwort = String(raw?.antwort || '');
    if (!row || !ANTWORTEN.has(antwort) || regeln.antwortGesperrt(row.item)) continue;
    const nachricht = String(raw?.nachricht || '').trim().slice(0, MAX_NACHRICHT);
    if (row.antwort === antwort && (row.nachricht || '') === nachricht) continue;

    const { error } = await supabase
      .from('creator_anfrage_eintrag')
      .update({ antwort, nachricht: nachricht || null, beantwortet_am: now.toISOString() })
      .eq('id', row.id);
    if (error) throw error;

    const ziel = regeln.antwortStatus(antwort);
    if (ziel && regeln.prozessStatus(row.item) !== ziel) {
      const { error: statusError } = await supabase
        .from('creator_auswahl_items')
        .update(regeln.statusUpdates(ziel, now))
        .eq('id', row.item_id);
      if (statusError) throw statusError;
    }
    geaendert.push({ name: eintragName(row.item), antwort, nachricht });
  }

  try {
    await benachrichtige(deps, found, geaendert);
  } catch (err) {
    console.error('[creator-anfrage] Hinweis-Mail:', err);
  }

  const again = await loadByToken(supabase, rawToken);
  return { status: 200, body: again.payload };
}

module.exports = { loadByToken, speichereAntworten };
