// "Warum passend?" (creator_auswahl_items.notiz) ist Freitext des Teams. Der Instagram-Abruf liest
// Mail, Telefon und Wohnort weiter aus der Bio, setzt die Bio aber nie in die Kurzbeschreibung.

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { buildItemUpdate, bauePoolRecord, vorschauAntwort } = require('../../netlify/functions/_shared/sourcing-instagram-apply.js');

const JETZT = '2026-12-08T09:00:00.000Z';
const BIO = 'Anfragen: ada@example.com | Tel +49 170 1234567 | Hamburg';

function poolAusBio(bio = BIO) {
  const profil = { username: 'ada', name: 'Ada', followers_count: 1000, media_count: 12, biography: bio };
  const stats = { views_12: 1000, views_30: 2000, cpm_12: 5, cpm_30: 4 };
  const engagement = { engagement_rate: 1.2, engagement_rate_clean: 1.2 };
  const { poolRecord } = bauePoolRecord({
    username: 'ada', profile: profil, stats, engagement, karten: { raw: [], clean: null },
    mapPost: (post) => post, bild: null, pool: null, item: {}, jetzt: JETZT
  });
  return poolRecord;
}

const leereZeile = { name: '', email: '', telefon: '', wohnort: '', notiz: '' };

describe('Kurzbeschreibung beim Instagram-Abruf', () => {
  it('liest Mail und Telefon aus der Bio in die eigenen Spalten', () => {
    const pool = poolAusBio();
    expect(pool.ig_stats.biography).toBe(BIO);
    expect(pool.email).toBe('ada@example.com');
    expect(pool.telefon).toContain('1234567');

    const update = buildItemUpdate(pool, leereZeile);
    expect(update.email).toBe('ada@example.com');
    expect(update.telefon).toContain('1234567');
  });

  it('setzt die Bio nicht in eine leere Kurzbeschreibung', () => {
    expect(buildItemUpdate(poolAusBio(), leereZeile)).not.toHaveProperty('notiz');
    expect(buildItemUpdate(poolAusBio(), { ...leereZeile, notiz: '   ' })).not.toHaveProperty('notiz');
    expect(buildItemUpdate(poolAusBio(), {})).not.toHaveProperty('notiz');
  });

  it('laesst einen getippten Text stehen', () => {
    expect(buildItemUpdate(poolAusBio(), { ...leereZeile, notiz: 'Passt zur Zielgruppe' })).not.toHaveProperty('notiz');
  });

  it('schickt die Bio auch in der Vorschau (Creator hinzufuegen) nicht als Kurzbeschreibung', async () => {
    const antwort = vorschauAntwort(poolAusBio(), { link_instagram: 'https://www.instagram.com/ada/' }, { username: 'ada', source: 'meta' });
    const body = JSON.parse(antwort.body);

    expect(body.preview).toBe(true);
    expect(body.fields.email).toBe('ada@example.com');
    expect(body.fields).not.toHaveProperty('notiz');
  });
});
