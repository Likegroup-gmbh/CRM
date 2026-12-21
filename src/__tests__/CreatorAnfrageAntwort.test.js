// Antwortseite der Creator-Anfrage: Token laden, Antwort speichern, Status, Sperre, Hinweis-Mail.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { BENUTZER, NOW, PAGE, TEXTE, fakeMail, makeDb, tokenFrom } from './CreatorAnfrageTestKit.js';

const require = createRequire(import.meta.url);
const { sendCreatorAnfragen } = require('../../netlify/functions/creator-anfrage-send.js');
const { loadByToken, speichereAntworten } = require('../../netlify/functions/_shared/creator-anfrage-seite.js');

/** Verschickt eine echte Anfrage und liefert den Token aus der Mail. */
async function anfrage(db, eintraege) {
  const { mails, sendMail } = fakeMail();
  await sendCreatorAnfragen(
    { supabase: db, sendMail, benutzer: BENUTZER, pageBase: PAGE, now: NOW },
    { castingId: 'cast-1', eintraege, texte: TEXTE }
  );
  return tokenFrom(mails[0].html);
}

const item = (db, id) => db.tables.creator_auswahl_items.find((row) => row.id === id);

describe('loadByToken', () => {
  it('zeigt dem Management nur seine Creator, ohne fremde Einträge', async () => {
    const db = makeDb();
    const token = await anfrage(db, ['i-ben', 'i-cem']);
    await anfrage(db, ['i-anna']);
    const { payload } = await loadByToken(db, token);
    expect(payload).toMatchObject({ empfaenger: 'Studio One', istManagement: true, casting: 'Sommer', ansprechpartner: null });
    expect(payload.creator.map((row) => row.name)).toEqual(['Ben Kurz', 'Cem Yilmaz']);
    expect(payload.creator.every((row) => !row.gesperrt && row.antwort === null)).toBe(true);
    expect(payload.briefing.title).toBe('Sommer');
  });

  it('kennt einen fremden Token nicht', async () => {
    expect(await loadByToken(makeDb(), 'f'.repeat(64))).toBeNull();
  });
});

describe('speichereAntworten', () => {
  it('speichert die Antwort, setzt In Verhandlung bzw. Absage und benachrichtigt den Absender', async () => {
    const db = makeDb();
    const token = await anfrage(db, ['i-ben', 'i-cem']);
    const { payload } = await loadByToken(db, token);
    const [ben, cem] = payload.creator;
    const { mails, sendMail } = fakeMail();

    const result = await speichereAntworten({ supabase: db, sendMail, pageBase: PAGE }, token, [
      { id: ben.id, antwort: 'interesse', nachricht: '  ab 800 Euro ' },
      { id: cem.id, antwort: 'kein_interesse' },
    ], NOW());

    expect(result.status).toBe(200);
    expect(result.body.creator.map((row) => row.antwort)).toEqual(['interesse', 'kein_interesse']);
    expect(item(db, 'i-ben')).toMatchObject({ in_verhandlung: true, angefragt: false });
    expect(item(db, 'i-cem')).toMatchObject({ absage: true, absage_am: NOW().toISOString() });
    expect(db.tables.creator_anfrage_eintrag.find((row) => row.id === ben.id)).toMatchObject({ nachricht: 'ab 800 Euro', beantwortet_am: NOW().toISOString() });

    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: 'mia@likebase.test', subject: 'Antwort auf die Anfrage: Sommer' });
    expect(mails[0].html).toContain('Studio One hat geantwortet');
    expect(mails[0].html).toContain('ab 800 Euro');
    expect(mails[0].html).toContain(`${PAGE}/castings/cast-1`);
  });

  it('lässt die Antwort ändern und schickt bei unveränderter Antwort nichts', async () => {
    const db = makeDb();
    const token = await anfrage(db, ['i-anna']);
    const [anna] = (await loadByToken(db, token)).payload.creator;
    const deps = (sendMail) => ({ supabase: db, sendMail, pageBase: PAGE });

    await speichereAntworten(deps(fakeMail().sendMail), token, [{ id: anna.id, antwort: 'kein_interesse' }], NOW());
    expect(item(db, 'i-anna').absage).toBe(true);
    await speichereAntworten(deps(fakeMail().sendMail), token, [{ id: anna.id, antwort: 'interesse' }], NOW());
    expect(item(db, 'i-anna')).toMatchObject({ in_verhandlung: true, absage: false });

    const leer = fakeMail();
    await speichereAntworten(deps(leer.sendMail), token, [{ id: anna.id, antwort: 'interesse' }], NOW());
    expect(leer.mails).toEqual([]);
  });

  it('sperrt die Antwort, sobald das Team weiter als In Verhandlung ist', async () => {
    const db = makeDb();
    const token = await anfrage(db, ['i-anna']);
    Object.assign(item(db, 'i-anna'), { angefragt: false, zusage: true });
    const [anna] = (await loadByToken(db, token)).payload.creator;
    expect(anna.gesperrt).toBe(true);

    const { mails, sendMail } = fakeMail();
    await speichereAntworten({ supabase: db, sendMail, pageBase: PAGE }, token, [{ id: anna.id, antwort: 'kein_interesse' }], NOW());
    expect(item(db, 'i-anna')).toMatchObject({ zusage: true });
    expect(item(db, 'i-anna').absage).toBe(false);
    expect(mails).toEqual([]);
  });

  it('ignoriert fremde Einträge und ungültige Antworten, kennt keinen fremden Token', async () => {
    const db = makeDb();
    const token = await anfrage(db, ['i-anna']);
    const fremd = await anfrage(db, ['i-ben']);
    const [ben] = (await loadByToken(db, fremd)).payload.creator;
    const [anna] = (await loadByToken(db, token)).payload.creator;
    const deps = { supabase: db, sendMail: fakeMail().sendMail, pageBase: PAGE };

    await speichereAntworten(deps, token, [{ id: ben.id, antwort: 'interesse' }, { id: anna.id, antwort: 'vielleicht' }], NOW());
    expect(item(db, 'i-ben')).toMatchObject({ angefragt: true, in_verhandlung: false });
    expect(db.tables.creator_anfrage_eintrag.every((row) => !row.antwort)).toBe(true);
    expect((await speichereAntworten(deps, 'f'.repeat(64), [], NOW())).status).toBe(404);
  });
});
