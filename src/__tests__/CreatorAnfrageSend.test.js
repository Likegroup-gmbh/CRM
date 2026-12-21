// Kern von creator-anfrage-send: Server löst auf, bündelt, verschickt, setzt Status, rollt zurück.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import crypto from 'crypto';
import { BENUTZER, NOW, PAGE, TEXTE, fakeMail, makeDb, tokenFrom } from './CreatorAnfrageTestKit.js';

const require = createRequire(import.meta.url);
const { sendCreatorAnfragen } = require('../../netlify/functions/creator-anfrage-send.js');

const ALLE = ['i-anna', 'i-ben', 'i-cem', 'i-dora'];

function senden(db, sendMail, payload = {}) {
  return sendCreatorAnfragen(
    { supabase: db, sendMail, benutzer: BENUTZER, pageBase: PAGE, now: NOW },
    { castingId: 'cast-1', eintraege: ALLE, texte: TEXTE, ...payload }
  );
}

const item = (db, id) => db.tables.creator_auswahl_items.find((row) => row.id === id);

describe('sendCreatorAnfragen', () => {
  it('schickt eine Mail je Creator und eine gebündelte je Management', async () => {
    const db = makeDb();
    const { mails, sendMail } = fakeMail();
    const result = await senden(db, sendMail);

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ sent: 2, failed: 1, total: 2 });
    expect(result.body.errors).toEqual([{ name: 'Dora Lang', email: '', error: 'Keine E-Mail' }]);

    const byTo = Object.fromEntries(mails.map((mail) => [mail.to, mail]));
    expect(Object.keys(byTo).sort()).toEqual(['anna@creator.test', 'hallo@studio.test']);
    expect(byTo['anna@creator.test'].subject).toBe('Anfrage Sommer');
    expect(byTo['anna@creator.test'].html).toContain('Hi Anna');
    expect(byTo['anna@creator.test'].html).toContain('für Forgeworks');
    expect(byTo['anna@creator.test'].html).toContain('Mia Roth');
    expect(byTo['hallo@studio.test'].html).toContain('Hallo zusammen');
    expect(byTo['hallo@studio.test'].html).toContain('- Ben Kurz');
    expect(byTo['hallo@studio.test'].html).toContain('- Cem Yilmaz');
    for (const mail of mails) {
      expect(mail.replyTo).toBe('mia@likebase.test');
      expect(mail.html).toContain(`${PAGE}/src/creator-anfrage/anfrage.html?token=`);
    }

    const anfragen = db.tables.creator_anfrage;
    expect(anfragen).toHaveLength(2);
    const mgmt = anfragen.find((row) => row.empfaenger_typ === 'management');
    expect(mgmt).toMatchObject({ management_id: 'm-1', creator_id: null, art: 'anfrage', vorlage_id: 'v-m', created_by: 'user-1', resend_id: 're_1' });
    expect(mgmt.token_hash).toBe(crypto.createHash('sha256').update(tokenFrom(byTo['hallo@studio.test'].html)).digest('hex'));
    expect(db.tables.creator_anfrage_eintrag.filter((row) => row.anfrage_id === mgmt.id).map((row) => row.item_id)).toEqual(['i-ben', 'i-cem']);
  });

  it('setzt Angefragt nur bei offenen Einträgen', async () => {
    const db = makeDb();
    item(db, 'i-ben').in_verhandlung = true;
    await senden(db, fakeMail().sendMail);
    expect(item(db, 'i-anna')).toMatchObject({ angefragt: true, angefragt_am: NOW().toISOString() });
    expect(item(db, 'i-cem').angefragt).toBe(true);
    expect(item(db, 'i-ben')).toMatchObject({ in_verhandlung: true });
    expect(item(db, 'i-ben').angefragt).toBeUndefined();
    expect(item(db, 'i-dora').angefragt).toBeUndefined();
  });

  it('löscht die Anfrage und lässt den Status, wenn der Versand fehlschlägt', async () => {
    const db = makeDb();
    const { sendMail } = fakeMail(() => ({ ok: false, error: 'Resend 422' }));
    const result = await senden(db, sendMail, { eintraege: ['i-anna'] });
    expect(result.body).toMatchObject({ sent: 0, failed: 1 });
    expect(result.body.errors[0]).toMatchObject({ email: 'anna@creator.test', error: 'Resend 422' });
    expect(db.tables.creator_anfrage).toEqual([]);
    expect(item(db, 'i-anna').angefragt).toBeUndefined();
  });

  it('rollt zurück, wenn die Einträge nicht angelegt werden können, und schickt nichts', async () => {
    const db = makeDb();
    db.fail['creator_anfrage_eintrag.insert'] = 'FK kaputt';
    const { mails, sendMail } = fakeMail();
    const result = await senden(db, sendMail, { eintraege: ['i-anna'] });
    expect(result.body.errors[0].error).toBe('FK kaputt');
    expect(mails).toEqual([]);
    expect(db.tables.creator_anfrage).toEqual([]);
  });

  it('schickt an den gewählten Ansprechpartner und merkt ihn am Management', async () => {
    const db = makeDb();
    const { mails, sendMail } = fakeMail();
    await senden(db, sendMail, { eintraege: ['i-ben'], wahl: { ansprechpartner: { 'm-1': 'ap-lea' } } });
    expect(mails[0].to).toBe('lea@studio.test');
    expect(mails[0].html).toContain('Hallo Lea');
    expect(db.tables.management[0].anfrage_ansprechpartner_id).toBe('ap-lea');
    expect(db.tables.creator_anfrage[0].ansprechpartner_id).toBe('ap-lea');
  });

  it('verlangt einen Text je vorkommendem Empfängertyp', async () => {
    const db = makeDb();
    const result = await senden(db, fakeMail().sendMail, { texte: { creator: TEXTE.creator } });
    expect(result).toMatchObject({ status: 400, body: { error: 'Betreff und Text sind Pflicht.' } });
    expect(db.tables.creator_anfrage).toEqual([]);
    const nurCreator = await senden(db, fakeMail().sendMail, { eintraege: ['i-anna'], texte: { creator: TEXTE.creator } });
    expect(nurCreator.status).toBe(200);
  });

  it('fasst an der Adresse der letzten Anfrage nach und lässt Nie-Angefragte weg', async () => {
    const db = makeDb();
    await senden(db, fakeMail().sendMail, { eintraege: ['i-anna'] });
    db.tables.creator[0].mail = 'neu@anna.test';
    const { mails, sendMail } = fakeMail();
    const result = await senden(db, sendMail, { art: 'nachfassen', eintraege: ['i-anna', 'i-ben'] });
    expect(result.body).toMatchObject({ sent: 1, failed: 1 });
    expect(result.body.errors[0].error).toBe('Noch nicht angefragt');
    expect(mails.map((mail) => mail.to)).toEqual(['anna@creator.test']);
    expect(db.tables.creator_anfrage.map((row) => row.art)).toEqual(['anfrage', 'nachfassen']);
  });

  it('weist unvollständige Payloads ab', async () => {
    const db = makeDb();
    expect((await senden(db, fakeMail().sendMail, { castingId: '' })).status).toBe(400);
    expect((await senden(db, fakeMail().sendMail, { eintraege: [] })).status).toBe(400);
    expect((await senden(db, fakeMail().sendMail, { castingId: 'fehlt' })).body.error).toBe('Casting nicht gefunden');
  });
});
